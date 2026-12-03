// ============================================================================
// api/suppliers.js — Suppliers CRUD Middleware
// ============================================================================
const { withSectionMiddleware } = require("./_lib/middleware");

module.exports = withSectionMiddleware("suppliers", { methods: ["GET", "POST", "PUT", "DELETE"] }, async (ctx, req, res) => {
  if (ctx.method === "GET") {
    const { data, error } = await ctx.sbQueryByStore(
      "suppliers",
      { select: "*", order: "name.asc" },
      ctx.storeId
    );
    if (error) {
      res.status(502).json({ ok: false, middleware: "suppliers", retryable: true, error: error.message || "Failed to fetch suppliers" });
      return;
    }
    return { suppliers: Array.isArray(data) ? data : [] };
  }

  const b = ctx.body || {};
  const sup = b.supplier || b;

  if (ctx.method === "POST") {
    const baseSup = {
      name: sup.name,
      phone: sup.phone || null,
      email: sup.email || null,
      gstin: sup.gstin || null,
      dl_no: sup.dl_no || null,
      address: sup.address || null,
      balance: Number(sup.balance) || 0
    };
    const extSup = ctx.storeId ? { ...baseSup, store_id: ctx.storeId } : baseSup;
    let ins = await ctx.sbFetch("suppliers", { method: "POST", body: extSup });
    if (ins.error && extSup.store_id && ctx.isSchemaError(ins.error)) {
      ins = await ctx.sbFetch("suppliers", { method: "POST", body: baseSup });
    }
    const created = Array.isArray(ins.data) ? ins.data[0] : ins.data;
    return { supplier: created || baseSup };
  }

  if (ctx.method === "PUT") {
    const id = String(b.id || ctx.query.id || "").trim();
    const cleanSup = {
      name: sup.name,
      phone: sup.phone || null,
      email: sup.email || null,
      gstin: sup.gstin || null,
      dl_no: sup.dl_no || null,
      address: sup.address || null,
      balance: Number(sup.balance) || 0
    };
    let updated = null;
    if (ctx.isUuid(id)) {
      const uRes = await ctx.sbFetch("suppliers", { method: "PATCH", params: { id: `eq.${id}` }, body: cleanSup });
      updated = Array.isArray(uRes.data) ? uRes.data[0] : uRes.data;
    } else {
      const insSup = ctx.storeId ? { ...cleanSup, store_id: ctx.storeId } : cleanSup;
      let ins = await ctx.sbFetch("suppliers", { method: "POST", body: insSup });
      if (ins.error && insSup.store_id && ctx.isSchemaError(ins.error)) {
        ins = await ctx.sbFetch("suppliers", { method: "POST", body: cleanSup });
      }
      updated = Array.isArray(ins.data) ? ins.data[0] : ins.data;
    }
    return { supplier: updated || { id, ...cleanSup } };
  }

  const delId = String(ctx.query.id || b.id || "").trim();
  if (ctx.isUuid(delId)) {
    await ctx.sbFetch("suppliers", { method: "DELETE", params: { id: `eq.${delId}` } });
  }
  return { deleted: true, id: delId };
});
