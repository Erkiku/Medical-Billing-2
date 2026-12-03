// ============================================================================
// api/inventory.js — Medicines & Stock Middleware (Catalog + FEFO Batches)
// ============================================================================
const { withSectionMiddleware } = require("./_lib/middleware");

module.exports = withSectionMiddleware("inventory", { methods: ["GET", "POST", "PUT", "DELETE"] }, async (ctx, req, res) => {
  if (ctx.method === "GET") {
    const medId = String(ctx.query.medicine_id || "").trim();
    if (medId) {
      const { data, error } = await ctx.sbFetch("medicine_batches", {
        method: "GET",
        params: {
          select: "*",
          medicine_id: `eq.${medId}`,
          order: "expiry_date.asc"
        }
      });
      if (error) {
        res.status(502).json({ ok: false, middleware: "inventory", retryable: true, error: error.message || "Failed to fetch batches" });
        return;
      }
      return { batches: Array.isArray(data) ? data : [] };
    }

    let mRes = await ctx.sbQueryByStore(
      "medicine_stock",
      { select: "*", is_active: "neq.false", order: "name.asc" },
      ctx.storeId
    );
    if (mRes.error || !Array.isArray(mRes.data)) {
      mRes = await ctx.sbQueryByStore(
        "medicines",
        { select: "*", is_active: "neq.false", order: "name.asc" },
        ctx.storeId
      );
    }
    if (mRes.error) {
      res.status(502).json({ ok: false, middleware: "inventory", retryable: true, error: mRes.error.message || "Failed to fetch medicines" });
      return;
    }
    return { medicines: Array.isArray(mRes.data) ? mRes.data : [] };
  }

  const b = ctx.body || {};
  if (ctx.method === "POST") {
    // Action: add_batch vs create_medicine
    if (b.action === "add_batch" && b.medicine_id) {
      const medicineId = String(b.medicine_id).trim();
      const batchData = b.batch || b;
      const qty = Number(batchData.quantity) || 0;
      const batchNo = String(batchData.batch_no || `BT-${Date.now().toString().slice(-4)}`).trim();
      const normExp = ctx.normalizeDateForPg(batchData.expiry_date || "2027-12") || "2027-12-01";
      const purRate = Number(batchData.purchase_price) || 0;
      const selRate = Number(batchData.selling_price) || 0;

      if (ctx.isUuid(medicineId)) {
        const batchTask = (async () => {
          const curRes = await ctx.sbFetch("medicine_batches", {
            method: "GET",
            params: { select: "id,quantity", medicine_id: `eq.${medicineId}`, batch_no: `eq.${batchNo}`, limit: "1" }
          });
          const cur = Array.isArray(curRes.data) && curRes.data[0];
          if (cur && cur.id) {
            const nextQty = Number(((Number(cur.quantity) || 0) + qty).toFixed(4));
            const upd = { quantity: nextQty, expiry_date: normExp };
            if (purRate > 0) upd.purchase_price = purRate;
            if (selRate > 0) upd.selling_price = selRate;
            const uRes = await ctx.sbFetch("medicine_batches", { method: "PATCH", params: { id: `eq.${cur.id}` }, body: upd });
            if (uRes.error && !Number.isInteger(upd.quantity)) {
              upd.quantity = upd.quantity > 0 ? Math.max(1, Math.round(upd.quantity)) : 0;
              await ctx.sbFetch("medicine_batches", { method: "PATCH", params: { id: `eq.${cur.id}` }, body: upd });
            }
          } else {
            const ins = {
              medicine_id: medicineId,
              batch_no: batchNo,
              expiry_date: normExp,
              purchase_price: purRate,
              selling_price: selRate,
              quantity: qty
            };
            if (ctx.storeId) ins.store_id = ctx.storeId;
            let bRes = await ctx.sbFetch("medicine_batches", { method: "POST", body: ins });
            if (bRes.error && ins.store_id && ctx.isSchemaError(bRes.error)) {
              delete ins.store_id;
              bRes = await ctx.sbFetch("medicine_batches", { method: "POST", body: ins });
            }
            if (bRes.error && !Number.isInteger(ins.quantity)) {
              ins.quantity = ins.quantity > 0 ? Math.max(1, Math.round(ins.quantity)) : 0;
              await ctx.sbFetch("medicine_batches", { method: "POST", body: ins });
            }
          }
        })();

        const medUpd = {};
        if (purRate > 0) medUpd.purchase_price = purRate;
        if (selRate > 0) {
          medUpd.selling_rate = selRate;
          medUpd.mrp = Number(batchData.mrp) > 0 ? Number(batchData.mrp) : selRate;
        }
        const medTask = Object.keys(medUpd).length
          ? ctx.sbFetch("medicines", { method: "PATCH", params: { id: `eq.${medicineId}` }, body: medUpd })
          : Promise.resolve();

        await Promise.all([batchTask, medTask]);
      }

      return { added: true, medicine_id: medicineId, batch_no: batchNo };
    }

    // Create Medicine + Optional Initial Batch
    const medData = b.medicine || b;
    const initialBatch = b.initialBatch || null;
    const basePayload = {
      name: medData.name,
      company: medData.company || "",
      generic_name: medData.generic_name || "",
      category: medData.category || "Tablet",
      mrp: Number(medData.mrp) || 0,
      gst_percent: Number(medData.gst_percent) || 12,
      reorder_level: Number(medData.reorder_level) || 10,
      is_active: true
    };
    const fullPayload = { ...basePayload };
    if (ctx.storeId) fullPayload.store_id = ctx.storeId;
    if (medData.salt_composition) fullPayload.salt_composition = medData.salt_composition;
    if (medData.drug_schedule) fullPayload.drug_schedule = medData.drug_schedule;
    if (medData.pack_size) fullPayload.pack_size = medData.pack_size;
    if (medData.barcode) fullPayload.barcode = medData.barcode;
    if (medData.purchase_price) fullPayload.purchase_price = Number(medData.purchase_price);
    if (medData.selling_rate) fullPayload.selling_rate = Number(medData.selling_rate);

    const noStorePayload = { ...fullPayload };
    delete noStorePayload.store_id;

    let createdMed = null;
    for (const candidate of [fullPayload, noStorePayload, basePayload]) {
      const ins = await ctx.sbFetch("medicines", { method: "POST", body: candidate });
      if (!ins.error && ins.data) {
        createdMed = Array.isArray(ins.data) ? ins.data[0] : ins.data;
        break;
      }
      if (!ctx.isSchemaError(ins.error)) break;
    }

    if (createdMed && createdMed.id && initialBatch && initialBatch.batch_no) {
      const normExp = ctx.normalizeDateForPg(initialBatch.expiry_date) || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
      const bPayload = {
        medicine_id: createdMed.id,
        batch_no: initialBatch.batch_no,
        expiry_date: normExp,
        purchase_price: Number(medData.purchase_price) || 0,
        selling_price: Number(medData.selling_rate) || Number(medData.mrp) || 0,
        quantity: Math.max(0, Number(initialBatch.quantity) || 0)
      };
      if (ctx.storeId) bPayload.store_id = ctx.storeId;
      let bRes = await ctx.sbFetch("medicine_batches", { method: "POST", body: bPayload });
      if (bRes.error && bPayload.store_id && ctx.isSchemaError(bRes.error)) {
        delete bPayload.store_id;
        bRes = await ctx.sbFetch("medicine_batches", { method: "POST", body: bPayload });
      }
      if (bRes.error && !Number.isInteger(bPayload.quantity)) {
        bPayload.quantity = bPayload.quantity > 0 ? Math.max(1, Math.round(bPayload.quantity)) : 0;
        await ctx.sbFetch("medicine_batches", { method: "POST", body: bPayload });
      }
    }

    return { medicine: createdMed };
  }

  if (ctx.method === "PUT") {
    const medId = String(b.id || ctx.query.id || "").trim();
    const medData = b.medicine || b;
    const batchPatch = b.batch || null;

    const tasks = [];
    let updatedMed = null;

    if (ctx.isUuid(medId) && medData && medData.name) {
      const payload = {
        name: medData.name,
        company: medData.company || "",
        generic_name: medData.generic_name || "",
        category: medData.category || "Tablet",
        mrp: Number(medData.mrp) || 0,
        gst_percent: Number(medData.gst_percent) || 12,
        reorder_level: Number(medData.reorder_level) || 10
      };
      if (medData.salt_composition !== undefined) payload.salt_composition = medData.salt_composition;
      if (medData.drug_schedule !== undefined) payload.drug_schedule = medData.drug_schedule;
      if (medData.pack_size !== undefined) payload.pack_size = medData.pack_size;
      if (medData.barcode !== undefined) payload.barcode = medData.barcode;
      if (medData.purchase_price !== undefined) payload.purchase_price = Number(medData.purchase_price);
      if (medData.selling_rate !== undefined) payload.selling_rate = Number(medData.selling_rate);
      if (medData.rack_location !== undefined) payload.rack_location = medData.rack_location;

      tasks.push((async () => {
        const uRes = await ctx.sbFetch("medicines", { method: "PATCH", params: { id: `eq.${medId}` }, body: payload });
        if (!uRes.error && uRes.data) {
          updatedMed = Array.isArray(uRes.data) ? uRes.data[0] : uRes.data;
        }
      })());
    }

    if (batchPatch && ctx.isUuid(medId)) {
      const batchId = String(batchPatch.batch_id || "").trim();
      const expPg = batchPatch.expiry_date ? (ctx.normalizeDateForPg(batchPatch.expiry_date) || batchPatch.expiry_date) : null;
      const qty = batchPatch.quantity !== undefined ? Math.max(0, Number(batchPatch.quantity) || 0) : undefined;
      const batchNo = batchPatch.batch_no ? String(batchPatch.batch_no).trim() : undefined;

      if (ctx.isUuid(batchId)) {
        const upd = {};
        if (batchNo !== undefined) upd.batch_no = batchNo;
        if (expPg) upd.expiry_date = expPg;
        if (qty !== undefined) upd.quantity = qty;
        if (Object.keys(upd).length) {
          tasks.push((async () => {
            const br = await ctx.sbFetch("medicine_batches", { method: "PATCH", params: { id: `eq.${batchId}` }, body: upd });
            if (br.error && upd.quantity !== undefined && !Number.isInteger(upd.quantity)) {
              upd.quantity = upd.quantity > 0 ? Math.max(1, Math.round(upd.quantity)) : 0;
              await ctx.sbFetch("medicine_batches", { method: "PATCH", params: { id: `eq.${batchId}` }, body: upd });
            }
          })());
        }
      } else if (expPg) {
        const insPayload = {
          medicine_id: medId,
          batch_no: batchNo || `BT-${Date.now().toString().slice(-4)}`,
          expiry_date: expPg,
          purchase_price: Number(batchPatch.purchase_price) || 0,
          selling_price: Number(batchPatch.selling_price) || 0,
          quantity: qty !== undefined ? qty : 0
        };
        tasks.push((async () => {
          const ir = await ctx.sbFetch("medicine_batches", { method: "POST", body: insPayload });
          if (ir.error && !Number.isInteger(insPayload.quantity)) {
            insPayload.quantity = insPayload.quantity > 0 ? Math.max(1, Math.round(insPayload.quantity)) : 0;
            await ctx.sbFetch("medicine_batches", { method: "POST", body: insPayload });
          }
        })());
      }
    }

    await Promise.all(tasks);
    return { medicine: updatedMed || { id: medId, ...medData } };
  }

  // DELETE medicine cleanly
  const delId = String(ctx.query.id || b.id || "").trim();
  if (ctx.isUuid(delId)) {
    await ctx.sbFetch("medicine_batches", { method: "DELETE", params: { medicine_id: `eq.${delId}` } });
    const delRes = await ctx.sbFetch("medicines", { method: "DELETE", params: { id: `eq.${delId}` } });
    if (delRes.error) {
      await ctx.sbFetch("medicines", { method: "PATCH", params: { id: `eq.${delId}` }, body: { is_active: false } });
    }
  }
  return { deleted: true, id: delId };
});
