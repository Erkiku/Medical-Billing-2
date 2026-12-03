// ============================================================================
// api/billing.js — POS Billing Middleware (Create & Edit Invoice)
// Fast bulk bill_items insert + parallel batch stock decrements + payment insert
// ============================================================================
const { withSectionMiddleware } = require("./_lib/middleware");

async function upsertCustomer(ctx, billData) {
  const mobile = String(billData.customer_mobile || "").trim();
  const name = String(billData.customer_name || "").trim();
  const address = String(billData.patient_address || "").trim();
  if (!/^[0-9]{10}$/.test(mobile)) return null;

  const qRes = await ctx.sbQueryByStore(
    "customers",
    { select: "id", mobile: `eq.${mobile}`, limit: "1" },
    ctx.storeId
  );
  const existing = Array.isArray(qRes.data) && qRes.data[0];
  if (existing && existing.id) {
    if (name || address) {
      const upd = {};
      if (name) upd.name = name;
      if (address) upd.address = address;
      ctx.sbFetch("customers", {
        method: "PATCH",
        params: { id: `eq.${existing.id}` },
        body: upd
      }).catch(() => {});
    }
    return existing.id;
  }

  if (!name) return null;
  const payload = { name, mobile, address };
  if (ctx.storeId) payload.store_id = ctx.storeId;
  let ins = await ctx.sbFetch("customers", { method: "POST", body: payload });
  if (ins.error && payload.store_id && ctx.isSchemaError(ins.error)) {
    delete payload.store_id;
    ins = await ctx.sbFetch("customers", { method: "POST", body: payload });
  }
  const row = Array.isArray(ins.data) ? ins.data[0] : ins.data;
  return row?.id || null;
}

function packNotes(notes, docPhone) {
  const clean = String(notes || "").trim();
  const phone = String(docPhone || "").replace(/\D/g, "").slice(-10);
  if (!phone) return clean;
  return `${clean}${clean ? "\n" : ""}<!--medhub_doc_phone:${phone}-->`;
}

module.exports = withSectionMiddleware("billing", { methods: ["POST", "PUT"] }, async (ctx, req, res) => {
  const b = ctx.body || {};
  const billData = b.bill || b;
  const items = Array.isArray(billData.items) ? billData.items : [];
  if (!items.length) {
    res.status(400).json({ ok: false, middleware: "billing", error: "Bill items cannot be empty" });
    return;
  }

  const payMode = String(billData.payment_mode || "CASH").toUpperCase();
  const safePayMode = ["CASH", "UPI", "CARD"].includes(payMode) ? payMode : "CASH";
  const custName = String(billData.customer_name || "").trim() || "Walk-in Customer";

  const billMetaJson = JSON.stringify({
    __medhub_bill_meta: true,
    customer_name: custName,
    customer_mobile: billData.customer_mobile || "",
    patient_address: billData.patient_address || "",
    doctor_phone: String(billData.doctor_phone || "").trim(),
    payment_mode: payMode,
    user_notes: billData.notes || "",
    items
  });

  if (ctx.method === "POST") {
    const customerId = await upsertCustomer(ctx, billData);
    const baseBillPayload = {
      customer_id: customerId,
      doctor_name: billData.doctor_name || "",
      doctor_hospital: billData.doctor_hospital || "",
      patient_address: billData.patient_address || "",
      subtotal: Number(billData.subtotal) || 0,
      discount: Number(billData.discount) || 0,
      gst_amount: Number(billData.gst_amount) || 0,
      grand_total: Number(billData.grand_total) || 0,
      paid_amount: Number(billData.paid_amount) || 0,
      notes: billMetaJson
    };

    const extPayload = {
      ...baseBillPayload,
      customer_name: custName,
      customer_mobile: billData.customer_mobile || "",
      payment_mode: payMode,
      notes: packNotes(billData.notes, billData.doctor_phone)
    };
    if (ctx.storeId) extPayload.store_id = ctx.storeId;

    const candidates = [];
    if (ctx.storeId) candidates.push(extPayload);
    const extNoStore = { ...extPayload };
    delete extNoStore.store_id;
    candidates.push(extNoStore);
    if (ctx.storeId) candidates.push({ ...baseBillPayload, store_id: ctx.storeId });
    candidates.push(baseBillPayload);

    let billRow = null;
    let lastErr = null;
    for (const payload of candidates) {
      const ins = await ctx.sbFetch("bills", {
        method: "POST",
        body: payload,
        prefer: "return=representation"
      });
      if (!ins.error && ins.data) {
        billRow = Array.isArray(ins.data) ? ins.data[0] : ins.data;
        break;
      }
      lastErr = ins.error;
      if (!ctx.isSchemaError(lastErr)) break;
    }

    if (!billRow || !billRow.id) {
      res.status(502).json({
        ok: false,
        middleware: "billing",
        retryable: true,
        error: lastErr?.message || "Failed to persist bill header"
      });
      return;
    }

    const baseItems = [];
    const extItems = [];
    const batchDelta = new Map();

    for (const item of items) {
      const medId = ctx.isUuid(item.medicine_id) ? item.medicine_id : null;
      const batchId = ctx.isUuid(item.batch_id) ? item.batch_id : null;
      const qty = Math.max(1, Number(item.quantity) || 1);
      const baseItem = {
        bill_id: billRow.id,
        medicine_id: medId,
        batch_id: batchId,
        medicine_name: item.name || item.medicine_name || "Medicine",
        batch_no: item.batch_no || "",
        expiry_date: ctx.normalizeDateForPg(item.expiry_date),
        quantity: qty,
        rate: Number(item.rate) || 0,
        discount: Number(item.discount_percent || item.discount || 0),
        gst_percent: Number(item.gst_percent || 0),
        line_total: Number(item.line_total) || 0
      };
      baseItems.push(baseItem);
      extItems.push({
        ...baseItem,
        pack_size: item.pack_size || "1x10",
        drug_schedule: item.drug_schedule || "General (OTC / Non-Rx)",
        salt_composition: item.salt_composition || null
      });
      if (batchId) {
        batchDelta.set(batchId, (batchDelta.get(batchId) || 0) + qty);
      }
    }

    let anyItemFailed = false;
    const bulkItemsPromise = (async () => {
      const r1 = await ctx.sbFetch("bill_items", { method: "POST", body: extItems });
      if (r1.error) {
        const r2 = await ctx.sbFetch("bill_items", { method: "POST", body: baseItems });
        if (r2.error) anyItemFailed = true;
      }
    })();

    const batchPromises = Array.from(batchDelta.entries()).map(async ([batchId, qtySum]) => {
      const rpcRes = await ctx.sbFetch("decrement_batch_qty", {
        method: "POST",
        isRpc: true,
        body: { b_id: batchId, qty: qtySum }
      });
      if (rpcRes.error) {
        const curRes = await ctx.sbFetch("medicine_batches", {
          method: "GET",
          params: { select: "quantity", id: `eq.${batchId}`, limit: "1" }
        });
        const curRow = Array.isArray(curRes.data) && curRes.data[0];
        if (curRow) {
          await ctx.sbFetch("medicine_batches", {
            method: "PATCH",
            params: { id: `eq.${batchId}` },
            body: { quantity: Math.max(0, (Number(curRow.quantity) || 0) - qtySum) }
          });
        }
      }
    });

    const payPromise = Number(billData.paid_amount) > 0
      ? ctx.sbFetch("payments", {
          method: "POST",
          body: { bill_id: billRow.id, amount: Number(billData.paid_amount), mode: safePayMode }
        })
      : Promise.resolve();

    await Promise.all([bulkItemsPromise, payPromise, ...batchPromises]);

    if (anyItemFailed && billRow.notes !== billMetaJson) {
      await ctx.sbFetch("bills", {
        method: "PATCH",
        params: { id: `eq.${billRow.id}` },
        body: { notes: billMetaJson }
      }).catch(() => {});
    }

    return {
      bill: {
        ...billRow,
        customer_name: billRow.customer_name || custName,
        customer_mobile: billRow.customer_mobile || billData.customer_mobile || "",
        payment_mode: billRow.payment_mode || payMode,
        notes: billData.notes || "",
        items
      }
    };
  }

  // PUT: Edit existing invoice cleanly
  const billId = String(b.id || ctx.query.id || "").trim();
  if (!ctx.isUuid(billId)) {
    res.status(400).json({ ok: false, middleware: "billing", error: "Valid bill UUID required for update" });
    return;
  }

  const paidAmount = Math.max(0, Number(billData.paid_amount) || 0);
  const grandTotal = Number(billData.grand_total) || 0;
  const [{ data: oldItems }, customerId] = await Promise.all([
    ctx.sbFetch("bill_items", { method: "GET", params: { select: "batch_id,quantity", bill_id: `eq.${billId}` } }),
    upsertCustomer(ctx, billData)
  ]);

  const netBatchDelta = new Map();
  if (Array.isArray(oldItems)) {
    oldItems.forEach(oi => {
      if (ctx.isUuid(oi.batch_id)) {
        netBatchDelta.set(oi.batch_id, (netBatchDelta.get(oi.batch_id) || 0) + (Number(oi.quantity) || 0));
      }
    });
  }

  const rowsToInsert = [];
  items.forEach(it => {
    const medId = ctx.isUuid(it.medicine_id) ? it.medicine_id : null;
    const batchId = ctx.isUuid(it.batch_id) ? it.batch_id : null;
    const qty = Math.max(1, Number(it.quantity) || 1);
    if (batchId) netBatchDelta.set(batchId, (netBatchDelta.get(batchId) || 0) - qty);
    if (medId && batchId) {
      rowsToInsert.push({
        bill_id: billId,
        medicine_id: medId,
        batch_id: batchId,
        medicine_name: it.medicine_name || it.name || "Medicine",
        batch_no: it.batch_no || "",
        expiry_date: ctx.normalizeDateForPg(it.expiry_date),
        quantity: qty,
        rate: Number(it.rate) || 0,
        discount: Number(it.discount_percent ?? it.discount ?? 0),
        gst_percent: Number(it.gst_percent) || 0,
        line_total: Number(it.line_total) || 0
      });
    }
  });

  const baseUpd = {
    doctor_name: billData.doctor_name || "",
    doctor_hospital: billData.doctor_hospital || "",
    patient_address: billData.patient_address || "",
    subtotal: Number(billData.subtotal) || 0,
    discount: Number(billData.discount) || 0,
    gst_amount: Number(billData.gst_amount) || 0,
    grand_total: grandTotal,
    notes: billMetaJson
  };
  if (customerId) baseUpd.customer_id = customerId;

  const extUpd = {
    ...baseUpd,
    notes: packNotes(billData.notes, billData.doctor_phone),
    customer_name: custName,
    customer_mobile: billData.customer_mobile || "",
    payment_mode: payMode
  };

  const updHeader = async () => {
    const r = await ctx.sbFetch("bills", { method: "PATCH", params: { id: `eq.${billId}` }, body: extUpd });
    if (r.error && ctx.isSchemaError(r.error)) {
      await ctx.sbFetch("bills", { method: "PATCH", params: { id: `eq.${billId}` }, body: baseUpd });
    }
  };

  const replaceItems = async () => {
    await ctx.sbFetch("bill_items", { method: "DELETE", params: { bill_id: `eq.${billId}` } });
    if (rowsToInsert.length) {
      await ctx.sbFetch("bill_items", { method: "POST", body: rowsToInsert });
    }
  };

  const reconcilePay = async () => {
    await ctx.sbFetch("payments", { method: "DELETE", params: { bill_id: `eq.${billId}` } });
    if (paidAmount > 0) {
      await ctx.sbFetch("payments", { method: "POST", body: { bill_id: billId, amount: paidAmount, mode: safePayMode } });
    } else {
      await ctx.sbFetch("bills", { method: "PATCH", params: { id: `eq.${billId}` }, body: { paid_amount: 0 } });
    }
  };

  const batchAdjusts = Array.from(netBatchDelta.entries())
    .filter(([, d]) => Math.abs(d) > 0.0001)
    .map(async ([batchId, delta]) => {
      const curRes = await ctx.sbFetch("medicine_batches", {
        method: "GET",
        params: { select: "quantity", id: `eq.${batchId}`, limit: "1" }
      });
      const curRow = Array.isArray(curRes.data) && curRes.data[0];
      if (curRow) {
        await ctx.sbFetch("medicine_batches", {
          method: "PATCH",
          params: { id: `eq.${batchId}` },
          body: { quantity: Math.max(0, Number(((Number(curRow.quantity) || 0) + delta).toFixed(4))) }
        });
      }
    });

  await Promise.all([updHeader(), replaceItems(), reconcilePay(), ...batchAdjusts]);
  return {
    bill: {
      id: billId,
      ...billData,
      customer_name: custName,
      payment_mode: payMode,
      items
    }
  };
});
