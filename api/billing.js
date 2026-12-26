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
    if ((name && name !== "Walk-in Customer") || address) {
      const upd = {};
      if (name && name !== "Walk-in Customer") upd.name = name;
      if (address) upd.address = address;
      if (Object.keys(upd).length) {
        ctx.sbFetch("customers", {
          method: "PATCH",
          params: { id: `eq.${existing.id}` },
          body: upd
        }).catch(() => { });
      }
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

function packNotes(notes, docPhone, salesReturnMeta = null, items = null, nrxMeta = null) {
  const clean = String(notes || "")
    .replace(/\n?<!--medhub_doc_phone:[^>-]+-->/gi, "")
    .replace(/\n?<!--medhub_docp:[^>-]+-->/gi, "")
    .replace(/\n?<!--medhub_sret:[A-Za-z0-9+/=_-]+-->/gi, "")
    .replace(/\n?<!--medhub_items:[A-Za-z0-9+/=_-]+-->/gi, "")
    .replace(/\n?<!--medhub_nrx:[A-Za-z0-9+/=_-]+-->/gi, "")
    .trim();
  const tags = [];
  const phone = String(docPhone || "").replace(/\D/g, "").slice(-10);
  if (phone) tags.push(`<!--medhub_doc_phone:${phone}-->`);
  if (salesReturnMeta && typeof salesReturnMeta === "object") {
    try {
      tags.push(`<!--medhub_sret:${Buffer.from(JSON.stringify(salesReturnMeta), "utf8").toString("base64")}-->`);
    } catch (e) { }
  }
  if (nrxMeta && typeof nrxMeta === "object") {
    try {
      tags.push(`<!--medhub_nrx:${Buffer.from(JSON.stringify(nrxMeta), "utf8").toString("base64")}-->`);
    } catch (e) { }
  }
  if (Array.isArray(items) && items.length) {
    try {
      const compactItems = items.map(it => ({
        medicine_id: it.medicine_id || null,
        batch_id: it.batch_id || null,
        medicine_name: it.medicine_name || it.name || "Medicine",
        name: it.name || it.medicine_name || "Medicine",
        batch_no: it.batch_no || "",
        expiry_date: it.expiry_date || "",
        pack_size: it.pack_size || "1x10",
        units_per_pack: it.units_per_pack || undefined,
        qty_unit: it.qty_unit || "tablet",
        drug_schedule: it.drug_schedule || "General (OTC / Non-Rx)",
        salt_composition: it.salt_composition || "",
        old_mrp: Number(it.old_mrp) || 0,
        quantity: Math.max(1, Number(it.quantity) || 1),
        free_qty: Math.max(0, Number(it.free_qty) || 0),
        mrp: Number(it.mrp ?? it.rate) || 0,
        rate: Number(it.rate ?? it.mrp) || 0,
        discount_percent: Number(it.discount_percent ?? it.discount) || 0,
        gst_percent: Number(it.gst_percent) || 0,
        line_total: Number(it.line_total) || 0
      }));
      tags.push(`<!--medhub_items:${Buffer.from(JSON.stringify(compactItems), "utf8").toString("base64")}-->`);
    } catch (e) { }
  }
  if (!tags.length) return clean;
  return clean ? `${clean}\n${tags.join("\n")}` : tags.join("\n");
}

function parsePackSizeUnits(packStr) {
  const raw = String(packStr || "").trim();
  if (!raw) return 10;
  const parts = raw.split(/[xX×*]/).map(s => s.trim()).filter(Boolean);
  const measureRegex = /(?:[0-9]\s*|\b)(ml|l|ltr|gm|g|mg|kg|drop|drops)\b/i;
  if (parts.length >= 2) {
    const aNum = Math.max(1, parseFloat(parts[0]) || 1);
    const bStr = parts[1];
    if (measureRegex.test(bStr)) return aNum;
    const bNumMatch = bStr.match(/^([0-9]+(?:\.[0-9]+)?)/);
    const bNum = bNumMatch ? Math.max(1, parseFloat(bNumMatch[1])) : 1;
    return Math.max(1, Number((aNum * bNum).toFixed(2)));
  }
  const m = raw.match(/^([0-9]+(?:\.[0-9]+)?)/);
  if (!measureRegex.test(raw) && m) return Math.max(1, parseFloat(m[1]) || 1);
  return 1;
}

function resolveItemPacksQty(item, packSizeFallback = null) {
  const rawUnits = Math.max(0, (Number(item?.return_qty ?? item?.quantity) || 0) + Math.max(0, Number(item?.free_qty) || 0));
  if (rawUnits <= 0) return 0;
  if (item?.qty_unit === "pack") return Number(rawUnits.toFixed(4));
  const hasUnitSignal = Boolean(
    item?.qty_unit === "tablet" ||
    item?.qty_unit === "unit" ||
    item?.pack_size ||
    Number(item?.units_per_pack) >= 1 ||
    item?.per_tab_mrp !== undefined ||
    packSizeFallback
  );
  if (!hasUnitSignal) return Number(rawUnits.toFixed(4));
  const upp = Math.max(1, Number(item?.units_per_pack) || parsePackSizeUnits(item?.pack_size || packSizeFallback || "1x10") || 1);
  return Number((rawUnits / upp).toFixed(4));
}

async function resolveBillItemRefs(ctx, items) {
  if (!Array.isArray(items) || !items.length) return;
  const todayIso = new Date().toISOString().slice(0, 10);
  const queryStoreMed = async (medName) => {
    const clean = String(medName || "").trim();
    if (!clean) return null;
    for (const pattern of [clean, `%${clean}%`]) {
      const r = ctx.storeId
        ? await ctx.sbQueryByStore("medicines", { select: "id,pack_size", name: `ilike.${pattern}`, limit: "1" }, ctx.storeId)
        : await ctx.sbFetch("medicines", { method: "GET", params: { select: "id,pack_size", name: `ilike.${pattern}`, limit: "1" } });
      if (Array.isArray(r?.data) && r.data[0]?.id) return r.data[0];
    }
    return null;
  };

  for (const item of items) {
    let medId = ctx.isUuid(item._resolvedMedId || item.medicine_id) ? String(item._resolvedMedId || item.medicine_id) : null;
    if (!medId) {
      const row = await queryStoreMed(item.name || item.medicine_name);
      if (row?.id) {
        medId = row.id;
        if (!item.pack_size && row.pack_size) item.pack_size = row.pack_size;
      }
    } else if (!item.pack_size && !item.units_per_pack) {
      const mRes = await ctx.sbFetch("medicines", {
        method: "GET",
        params: { select: "id,pack_size", id: `eq.${medId}`, limit: "1" }
      });
      if (Array.isArray(mRes.data) && mRes.data[0]?.pack_size) {
        item.pack_size = mRes.data[0].pack_size;
      }
    }
    if (medId) item._resolvedMedId = medId;

    if (medId) {
      const bRes = await ctx.sbFetch("medicine_batches", {
        method: "GET",
        params: {
          select: "id,medicine_id,batch_no,expiry_date,quantity",
          medicine_id: `eq.${medId}`,
          order: "expiry_date.asc"
        }
      });
      const batches = Array.isArray(bRes.data) ? bRes.data : [];
      if (batches.length) {
        item._medBatchesSnapshot = batches;
        const reqBatchId = ctx.isUuid(item._resolvedBatchId || item.batch_id) ? String(item._resolvedBatchId || item.batch_id) : null;
        const normBt = String(item.batch_no || "").trim().toLowerCase();
        const isNotExpired = (b) => !b?.expiry_date || String(b.expiry_date).slice(0, 10) > todayIso;
        const chosen =
          (reqBatchId && batches.find(b => String(b.id) === reqBatchId && Number(b.quantity) > 0 && isNotExpired(b))) ||
          (normBt && batches.find(b => String(b.batch_no || "").trim().toLowerCase() === normBt && Number(b.quantity) > 0 && isNotExpired(b))) ||
          batches.find(b => Number(b.quantity) > 0 && isNotExpired(b)) ||
          (reqBatchId && batches.find(b => String(b.id) === reqBatchId && Number(b.quantity) > 0)) ||
          (normBt && batches.find(b => String(b.batch_no || "").trim().toLowerCase() === normBt && Number(b.quantity) > 0)) ||
          batches.find(b => Number(b.quantity) > 0) ||
          (reqBatchId && batches.find(b => String(b.id) === reqBatchId)) ||
          batches[0];
        if (chosen?.id) {
          item._resolvedBatchId = chosen.id;
          if (!item.batch_no && chosen.batch_no) item.batch_no = chosen.batch_no;
        }
      }
    }
  }
}

async function patchBatchQty(ctx, batchId, nextRawQty, medId = null, outUpdates = null) {
  const safeRaw = Math.max(0, Number(Number(nextRawQty).toFixed(4)));
  let wholePacks = Math.floor(safeRaw + 1e-6);
  let remFrac = Number((safeRaw - wholePacks).toFixed(4));
  if (remFrac >= 0.9995) {
    wholePacks += 1;
    remFrac = 0;
  } else if (remFrac <= 0.0005) {
    remFrac = 0;
  }
  const r = await ctx.sbFetch("medicine_batches", {
    method: "PATCH",
    params: { id: `eq.${batchId}` },
    body: { quantity: remFrac === 0 ? wholePacks : safeRaw }
  });
  if (!r.error) {
    if (Array.isArray(outUpdates)) {
      outUpdates.push({ batchId, medId, nextRawQty: safeRaw, wholePacks, remFrac: 0, intFallback: false });
    }
    return;
  }
  if (remFrac > 0) {
    await ctx.sbFetch("medicine_batches", {
      method: "PATCH",
      params: { id: `eq.${batchId}` },
      body: { quantity: wholePacks }
    });
    if (Array.isArray(outUpdates)) {
      outUpdates.push({ batchId, medId, nextRawQty: safeRaw, wholePacks, remFrac, intFallback: true });
    }
  }
}

async function deductMedicineDirectFallback(ctx, medId, qtySum) {
  if (!medId || qtySum <= 0) return;
  try {
    const mRes = await ctx.sbFetch("medicines", {
      method: "GET",
      params: { select: "id,available_qty", id: `eq.${medId}`, limit: "1" }
    });
    const row = Array.isArray(mRes?.data) && mRes.data[0];
    if (row && row.available_qty !== undefined && row.available_qty !== null) {
      const cur = Number(row.available_qty) || 0;
      const next = Math.max(0, Number((cur - qtySum).toFixed(4)));
      const p = await ctx.sbFetch("medicines", {
        method: "PATCH",
        params: { id: `eq.${medId}` },
        body: { available_qty: next }
      });
      if (p?.error) {
        await ctx.sbFetch("medicines", {
          method: "PATCH",
          params: { id: `eq.${medId}` },
          body: { available_qty: Math.max(0, Math.floor(next)) }
        });
      }
    }
  } catch (e) {}
}

async function deductBatchFefo(ctx, batchId, info, outUpdates = null) {
  const qtySum = Number(info?.qtySum) || 0;
  if (qtySum <= 0) return;
  const todayIso = new Date().toISOString().slice(0, 10);
  const sortFefo = (list, primaryId) => {
    const isNotExpired = (b) => !b?.expiry_date || String(b.expiry_date).slice(0, 10) > todayIso;
    return [...(list || [])].sort((a, b) => {
      const aExpOk = isNotExpired(a) ? 1 : 0;
      const bExpOk = isNotExpired(b) ? 1 : 0;
      if (aExpOk !== bExpOk) return bExpOk - aExpOk;
      const aPrim = (primaryId && String(a.id) === String(primaryId)) ? 1 : 0;
      const bPrim = (primaryId && String(b.id) === String(primaryId)) ? 1 : 0;
      if (aPrim !== bPrim) return bPrim - aPrim;
      return String(a.expiry_date || "9999").localeCompare(String(b.expiry_date || "9999"));
    });
  };

  let batches = Array.isArray(info?.batches) ? info.batches.map(b => ({ ...b })) : null;
  let resolvedMedId = info?.medId || null;

  if (!batches && resolvedMedId) {
    const allRes = await ctx.sbFetch("medicine_batches", {
      method: "GET",
      params: {
        select: "id,medicine_id,quantity,expiry_date",
        medicine_id: `eq.${resolvedMedId}`,
        order: "expiry_date.asc"
      }
    });
    if (Array.isArray(allRes?.data) && allRes.data.length) batches = allRes.data;
  }

  if (!batches && batchId) {
    const curRes = await ctx.sbFetch("medicine_batches", {
      method: "GET",
      params: { select: "id,medicine_id,quantity,expiry_date", id: `eq.${batchId}`, limit: "1" }
    });
    const curRow = Array.isArray(curRes.data) && curRes.data[0];
    if (curRow) {
      resolvedMedId = resolvedMedId || curRow.medicine_id || null;
      const curQty = Number(curRow.quantity) || 0;
      if (curQty >= qtySum || !resolvedMedId) {
        await patchBatchQty(ctx, batchId, curQty - qtySum, resolvedMedId, outUpdates);
        return;
      }
      const allRes = await ctx.sbFetch("medicine_batches", {
        method: "GET",
        params: {
          select: "id,medicine_id,quantity,expiry_date",
          medicine_id: `eq.${resolvedMedId}`,
          quantity: "gt.0",
          order: "expiry_date.asc"
        }
      });
      const extra = Array.isArray(allRes.data) ? allRes.data.filter(x => String(x.id) !== String(batchId)) : [];
      batches = [curRow, ...extra];
    }
  }

  if (!batches || !batches.length) {
    if (resolvedMedId) await deductMedicineDirectFallback(ctx, resolvedMedId, qtySum);
    return;
  }

  const ordered = sortFefo(batches, batchId);
  let remaining = qtySum;
  for (const b of ordered) {
    if (remaining <= 0.0001) break;
    const curQty = Number(b.quantity) || 0;
    if (curQty <= 0) continue;
    const take = Math.min(curQty, remaining);
    b.quantity = Math.max(0, Number((curQty - take).toFixed(4)));
    remaining = Number((remaining - take).toFixed(4));
    await patchBatchQty(ctx, b.id, b.quantity, resolvedMedId || b.medicine_id || null, outUpdates);
  }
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
    sales_return_meta: billData.sales_return_meta || null,
    nrx_meta: billData.nrx_meta || null,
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
      notes: packNotes(billData.notes, billData.doctor_phone, billData.sales_return_meta || null, items, billData.nrx_meta || null)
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

    await resolveBillItemRefs(ctx, items);

    const baseItems = [];
    const extItems = [];
    const batchDelta = new Map();

    for (const item of items) {
      const medId = ctx.isUuid(item._resolvedMedId || item.medicine_id) ? (item._resolvedMedId || item.medicine_id) : null;
      const batchId = ctx.isUuid(item._resolvedBatchId || item.batch_id) ? (item._resolvedBatchId || item.batch_id) : null;
      const qty = Math.max(1, Number(item.quantity) || 1);
      const qtyUsed = resolveItemPacksQty(item);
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
      if ((batchId || medId) && qtyUsed > 0) {
        const key = batchId ? String(batchId) : `MED:${medId}`;
        const prev = batchDelta.get(key);
        if (prev) {
          prev.qtySum += qtyUsed;
        } else {
          batchDelta.set(key, {
            batchId: batchId || null,
            qtySum: qtyUsed,
            medId,
            batches: item._medBatchesSnapshot || null
          });
        }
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

    const batchUpdates = [];
    const batchPromises = b.skipStockDeduct
      ? []
      : Array.from(batchDelta.values()).map((info) =>
        deductBatchFefo(ctx, info.batchId, info, batchUpdates)
      );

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
      }).catch(() => { });
    }

    return {
      bill: {
        ...billRow,
        customer_name: billRow.customer_name || custName,
        customer_mobile: billRow.customer_mobile || billData.customer_mobile || "",
        payment_mode: billRow.payment_mode || payMode,
        notes: billData.notes || "",
        items
      },
      batchUpdates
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
    ctx.sbFetch("bill_items", { method: "GET", params: { select: "medicine_id,batch_id,quantity,rate", bill_id: `eq.${billId}` } }),
    upsertCustomer(ctx, billData)
  ]);

  const oldMedPackMap = new Map();
  const oldMedIds = Array.from(new Set((oldItems || []).map(oi => oi.medicine_id).filter(Boolean)));
  if (oldMedIds.length) {
    const mRes = await ctx.sbFetch("medicines", {
      method: "GET",
      params: { select: "id,pack_size", id: `in.(${oldMedIds.join(",")})` }
    });
    if (Array.isArray(mRes.data)) {
      mRes.data.forEach(m => oldMedPackMap.set(String(m.id), m.pack_size || "1x10"));
    }
  }

  const netBatchDelta = new Map();
  const batchMedMap = new Map();
  if (Array.isArray(oldItems)) {
    oldItems.forEach(oi => {
      if (ctx.isUuid(oi.batch_id)) {
        const pStr = oldMedPackMap.get(String(oi.medicine_id || "")) || "1x10";
        const packs = resolveItemPacksQty(oi, pStr);
        netBatchDelta.set(oi.batch_id, Number(((netBatchDelta.get(oi.batch_id) || 0) + packs).toFixed(4)));
        if (oi.medicine_id) batchMedMap.set(oi.batch_id, oi.medicine_id);
      }
    });
  }

  await resolveBillItemRefs(ctx, items);
  const rowsToInsert = [];
  items.forEach(it => {
    const medId = ctx.isUuid(it._resolvedMedId || it.medicine_id) ? (it._resolvedMedId || it.medicine_id) : null;
    const batchId = ctx.isUuid(it._resolvedBatchId || it.batch_id) ? (it._resolvedBatchId || it.batch_id) : null;
    const qty = Math.max(1, Number(it.quantity) || 1);
    const qtyUsed = resolveItemPacksQty(it, oldMedPackMap.get(String(medId || "")) || null);
    if (batchId && qtyUsed > 0) {
      netBatchDelta.set(batchId, Number(((netBatchDelta.get(batchId) || 0) - qtyUsed).toFixed(4)));
      if (medId) batchMedMap.set(batchId, medId);
    }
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
    notes: packNotes(billData.notes, billData.doctor_phone, billData.sales_return_meta || null, items, billData.nrx_meta || null),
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

  let replaceItemsFailed = rowsToInsert.length < items.length;
  const replaceItems = async () => {
    const delR = await ctx.sbFetch("bill_items", { method: "DELETE", params: { bill_id: `eq.${billId}` } });
    if (delR.error) replaceItemsFailed = true;
    if (rowsToInsert.length) {
      const insR = await ctx.sbFetch("bill_items", { method: "POST", body: rowsToInsert });
      if (insR.error) replaceItemsFailed = true;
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

  const batchUpdates = [];
  const batchAdjusts = Array.from(netBatchDelta.entries())
    .filter(([, d]) => Math.abs(d) > 0.0001)
    .map(async ([batchId, delta]) => {
      if (delta < 0) {
        await deductBatchFefo(
          ctx,
          batchId,
          { qtySum: Number(Math.abs(delta).toFixed(4)), medId: batchMedMap.get(batchId) || null },
          batchUpdates
        );
        return;
      }
      const curRes = await ctx.sbFetch("medicine_batches", {
        method: "GET",
        params: { select: "id,medicine_id,quantity", id: `eq.${batchId}`, limit: "1" }
      });
      const curRow = Array.isArray(curRes.data) && curRes.data[0];
      if (curRow) {
        await patchBatchQty(
          ctx,
          batchId,
          Math.max(0, Number(((Number(curRow.quantity) || 0) + delta).toFixed(4))),
          batchMedMap.get(batchId) || curRow.medicine_id || null,
          batchUpdates
        );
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
    },
    batchUpdates
  };
});
