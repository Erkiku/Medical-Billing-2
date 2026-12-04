// ============================================================================
// api/purchases.js — Purchases & Inward Stock Middleware
// Handles Purchase CRUD + bulk purchase_items sync + concurrent stock inward
// ============================================================================
const { withSectionMiddleware } = require("./_lib/middleware");

async function syncPurchaseItems(ctx, purchaseId, items) {
  if (!ctx.isUuid(String(purchaseId)) || !Array.isArray(items)) return;
  await ctx.sbFetch("purchase_items", { method: "DELETE", params: { purchase_id: `eq.${purchaseId}` } });
  if (!items.length) return;

  const baseItems = [];
  const extItems = [];
  for (const it of items) {
    const baseItem = {
      purchase_id: purchaseId,
      medicine_name: it.medicine_name || it.name || "Medicine",
      batch_no: it.batch_no || "BT-01",
      expiry_date: ctx.normalizeDateForPg(it.expiry_date) || "2028-12-01",
      quantity: Math.max(1, Number(it.quantity) || 1),
      purchase_rate: Number(it.purchase_rate) || 0,
      mrp: Number(it.mrp) || 0,
      line_total: Number(it.line_total) || 0
    };
    const extItem = {
      ...baseItem,
      free_qty: Math.max(0, Number(it.free_qty) || 0),
      pack_size: it.pack_size || "1x10",
      discount_percent: Number(it.discount_percent) || 0,
      discount_amount: Number(it.discount_amount) || 0,
      gst_percent: Number(it.gst_percent) || 0,
      taxable_amount: Number(it.taxable_amount) || 0,
      gst_amount: Number(it.gst_amount) || 0
    };
    if (ctx.storeId) extItem.store_id = ctx.storeId;
    baseItems.push(baseItem);
    extItems.push(extItem);
  }

  const r1 = await ctx.sbFetch("purchase_items", { method: "POST", body: extItems });
  if (r1.error && ctx.isSchemaError(r1.error)) {
    await ctx.sbFetch("purchase_items", { method: "POST", body: baseItems });
  }
}

async function upsertBatch(ctx, medicineId, batchNo, normExp, rate, mrp, qty) {
  if (!ctx.isUuid(String(medicineId))) return;
  const ex = await ctx.sbFetch("medicine_batches", {
    method: "GET",
    params: { select: "id,quantity", medicine_id: `eq.${medicineId}`, batch_no: `eq.${batchNo}`, limit: "1" }
  });
  const cur = Array.isArray(ex.data) && ex.data[0];
  if (cur && cur.id) {
    const upd = { quantity: (Number(cur.quantity) || 0) + qty, expiry_date: normExp };
    if (rate > 0) upd.purchase_price = rate;
    if (mrp > 0) upd.selling_price = mrp;
    await ctx.sbFetch("medicine_batches", { method: "PATCH", params: { id: `eq.${cur.id}` }, body: upd });
  } else {
    const ins = {
      medicine_id: medicineId,
      batch_no: batchNo,
      expiry_date: normExp,
      purchase_price: rate,
      selling_price: mrp,
      quantity: qty
    };
    if (ctx.storeId) ins.store_id = ctx.storeId;
    const bRes = await ctx.sbFetch("medicine_batches", { method: "POST", body: ins });
    if (bRes.error && ins.store_id && ctx.isSchemaError(bRes.error)) {
      delete ins.store_id;
      await ctx.sbFetch("medicine_batches", { method: "POST", body: ins });
    }
  }
}

async function inwardStock(ctx, items) {
  if (!Array.isArray(items) || !items.length) return;
  const medsRes = await ctx.sbQueryByStore(
    "medicines",
    { select: "id,name", is_active: "neq.false" },
    ctx.storeId
  );
  const medByName = new Map();
  if (Array.isArray(medsRes.data)) {
    medsRes.data.forEach(m => {
      if (m && m.name) medByName.set(String(m.name).trim().toLowerCase(), m);
    });
  }

  const tasks = items.map((item) => async () => {
    const medName = String(item.medicine_name || item.name || "").trim();
    if (!medName) return;
    const paidQty = Math.max(0, Number(item.quantity) || 0);
    const freeQty = Math.max(0, Number(item.free_qty) || 0);
    const retQty = Math.max(0, Number(item.sell_return_qty) || 0);
    const qty = item.total_stock_packs !== undefined ? Math.max(0, Number(item.total_stock_packs) || 0) : Math.max(0, paidQty + freeQty - retQty);
    if (qty <= 0) return;
    const rate = Number(item.purchase_rate) || 0;
    const mrp = Number(item.mrp) || rate || 0;
    const gstPct = item.gst_percent !== undefined ? Number(item.gst_percent) : 12;
    const batchNo = String(item.batch_no || `BT-${Date.now().toString().slice(-4)}`).trim();
    const normExp = ctx.normalizeDateForPg(item.expiry_date || "2028-12-31") || "2028-12-31";

    const existing = medByName.get(medName.toLowerCase());
    if (existing && ctx.isUuid(String(existing.id))) {
      await upsertBatch(ctx, existing.id, batchNo, normExp, rate, mrp, qty);
      return;
    }

    const medPayload = {
      name: medName,
      generic_name: medName,
      company: item.company || "Pharma Distributor",
      category: item.category || "Tablet",
      pack_size: item.pack_size || "1x10",
      hsn_code: item.hsn_code || null,
      purchase_price: rate,
      selling_rate: mrp,
      mrp,
      gst_percent: gstPct,
      is_active: true
    };
    if (ctx.storeId) medPayload.store_id = ctx.storeId;
    let ins = await ctx.sbFetch("medicines", { method: "POST", body: medPayload });
    if (ins.error && medPayload.store_id && ctx.isSchemaError(ins.error)) {
      delete medPayload.store_id;
      ins = await ctx.sbFetch("medicines", { method: "POST", body: medPayload });
    }
    const created = Array.isArray(ins.data) ? ins.data[0] : ins.data;
    if (created && created.id) {
      medByName.set(medName.toLowerCase(), created);
      await upsertBatch(ctx, created.id, batchNo, normExp, rate, mrp, qty);
    }
  });

  for (let i = 0; i < tasks.length; i += 6) {
    await Promise.all(tasks.slice(i, i + 6).map(fn => fn()));
  }
}

module.exports = withSectionMiddleware("purchases", { methods: ["GET", "POST", "PUT", "DELETE"] }, async (ctx, req, res) => {
  if (ctx.method === "GET") {
    let pRes = await ctx.sbQueryByStore(
      "purchases",
      { select: "*, purchase_items(*)", order: "created_at.desc" },
      ctx.storeId
    );
    if (pRes.error) {
      pRes = await ctx.sbQueryByStore(
        "purchases",
        { select: "*", order: "created_at.desc" },
        ctx.storeId
      );
    }
    if (pRes.error) {
      res.status(502).json({ ok: false, middleware: "purchases", retryable: true, error: pRes.error.message || "Failed to fetch purchases" });
      return;
    }
    return { purchases: Array.isArray(pRes.data) ? pRes.data : [] };
  }

  const b = ctx.body || {};
  const pur = b.purchase || b;

  if (ctx.method === "POST") {
    const items = Array.isArray(pur.items) ? pur.items : [];
    const metaBundle = {
      __medhub_meta: true,
      payment_mode: pur.payment_mode || "BANK TRANSFER",
      taxable_amount: Number(pur.taxable_amount) || 0,
      discount_amount: Number(pur.discount_amount) || 0,
      extra_discount: Number(pur.extra_discount) || 0,
      extra_discount_type: pur.extra_discount_type || "AMOUNT",
      sgst_amount: Number(pur.sgst_amount) || 0,
      cgst_amount: Number(pur.cgst_amount) || 0,
      gst_amount: Number(pur.gst_amount) || 0,
      items
    };

    const compatPayload = {
      supplier_name: pur.supplier_name || "",
      invoice_no: pur.invoice_no || "",
      purchase_date: ctx.normalizeDateForPg(pur.purchase_date) || new Date().toISOString().slice(0, 10),
      total_amount: Number(pur.total_amount) || 0,
      paid_amount: Number(pur.paid_amount) || 0,
      status: pur.status || "RECEIVED",
      notes: JSON.stringify(metaBundle)
    };
    const extPayload = {
      ...compatPayload,
      payment_mode: metaBundle.payment_mode,
      taxable_amount: metaBundle.taxable_amount,
      discount_amount: metaBundle.discount_amount,
      extra_discount: metaBundle.extra_discount,
      extra_discount_type: metaBundle.extra_discount_type,
      gst_amount: metaBundle.gst_amount,
      items: metaBundle.items
    };
    if (ctx.storeId) extPayload.store_id = ctx.storeId;

    let inserted = null;
    let ins = await ctx.sbFetch("purchases", { method: "POST", body: extPayload });
    if (ins.error && ctx.isSchemaError(ins.error)) {
      ins = await ctx.sbFetch("purchases", { method: "POST", body: compatPayload });
    }
    if (!ins.error && ins.data) {
      inserted = Array.isArray(ins.data) ? ins.data[0] : ins.data;
    }

    const postTasks = [];
    if (inserted?.id) {
      postTasks.push(syncPurchaseItems(ctx, inserted.id, items));
    }
    if (items.length) {
      postTasks.push(inwardStock(ctx, items));
    }
    await Promise.all(postTasks);
    return { purchase: inserted || pur };
  }

  if (ctx.method === "PUT") {
    const id = String(b.id || ctx.query.id || "").trim();
    const items = Array.isArray(pur.items) ? pur.items : [];
    const deltaItems = Array.isArray(b.deltaItems) ? b.deltaItems : [];
    const metaBundle = {
      __medhub_meta: true,
      payment_mode: pur.payment_mode || "BANK TRANSFER",
      taxable_amount: Number(pur.taxable_amount) || 0,
      discount_amount: Number(pur.discount_amount) || 0,
      extra_discount: Number(pur.extra_discount) || 0,
      extra_discount_type: pur.extra_discount_type || "AMOUNT",
      sgst_amount: Number(pur.sgst_amount) || 0,
      cgst_amount: Number(pur.cgst_amount) || 0,
      gst_amount: Number(pur.gst_amount) || 0,
      items
    };
    const compatUpdate = {
      supplier_name: pur.supplier_name,
      invoice_no: pur.invoice_no,
      purchase_date: ctx.normalizeDateForPg(pur.purchase_date) || pur.purchase_date,
      total_amount: Number(pur.total_amount) || 0,
      paid_amount: Number(pur.paid_amount) || 0,
      status: pur.status,
      notes: JSON.stringify(metaBundle)
    };
    Object.keys(compatUpdate).forEach(k => compatUpdate[k] === undefined && delete compatUpdate[k]);
    const extUpdate = {
      ...compatUpdate,
      payment_mode: metaBundle.payment_mode,
      taxable_amount: metaBundle.taxable_amount,
      discount_amount: metaBundle.discount_amount,
      extra_discount: metaBundle.extra_discount,
      extra_discount_type: metaBundle.extra_discount_type,
      gst_amount: metaBundle.gst_amount,
      items: metaBundle.items
    };

    const tasks = [];
    if (ctx.isUuid(id)) {
      tasks.push((async () => {
        const uRes = await ctx.sbFetch("purchases", { method: "PATCH", params: { id: `eq.${id}` }, body: extUpdate });
        if (uRes.error && ctx.isSchemaError(uRes.error)) {
          await ctx.sbFetch("purchases", { method: "PATCH", params: { id: `eq.${id}` }, body: compatUpdate });
        }
      })());
      if (items.length) tasks.push(syncPurchaseItems(ctx, id, items));
    }
    if (deltaItems.length) tasks.push(inwardStock(ctx, deltaItems));
    await Promise.all(tasks);
    return { updated: true, id };
  }

  // DELETE purchase
  const delId = String(ctx.query.id || b.id || "").trim();
  if (ctx.isUuid(delId)) {
    await ctx.sbFetch("purchase_items", { method: "DELETE", params: { purchase_id: `eq.${delId}` } });
    await ctx.sbFetch("purchases", { method: "DELETE", params: { id: `eq.${delId}` } });
  }
  return { deleted: true, id: delId };
});
