// ============================================================================
// api/settings.js — Store Settings & Profile Middleware
// Fetches and updates active store profile, licenses, print logo & billing terms
// ============================================================================
const { withSectionMiddleware } = require("./_lib/middleware");

module.exports = withSectionMiddleware("settings", { methods: ["GET", "POST", "PUT"] }, async (ctx, req, res) => {
  if (ctx.method === "GET") {
    let store = null;
    if (ctx.storeId) {
      const r = await ctx.sbFetch("store_settings", {
        method: "GET",
        params: { select: "*", id: `eq.${ctx.storeId}`, limit: "1" }
      });
      if (Array.isArray(r.data) && r.data[0]) store = r.data[0];
    }
    if (!store && ctx.userEmail) {
      const r = await ctx.sbFetch("store_settings", {
        method: "GET",
        params: { select: "*", user_email: `ilike.${ctx.userEmail}`, limit: "1" }
      });
      if (Array.isArray(r.data) && r.data[0]) store = r.data[0];
    }
    return { store };
  }

  // POST / PUT: Persist pre-validated store_settings dbPayload safely
  const b = ctx.body || {};
  const dbPayload = b.dbPayload || b;
  const targetId = b.id || ctx.storeId;
  const email = String(dbPayload.user_email || ctx.userEmail || "").trim().toLowerCase();

  let existingId = typeof targetId === "number" || (/^\d+$/.test(String(targetId || "")) && Number(targetId) > 0)
    ? Number(targetId)
    : null;

  if (!existingId && email) {
    const q = await ctx.sbFetch("store_settings", {
      method: "GET",
      params: { select: "id", user_email: `ilike.${email}`, limit: "1" }
    });
    if (Array.isArray(q.data) && q.data[0]?.id) {
      existingId = q.data[0].id;
    }
  }

  let savedStore = null;
  if (existingId) {
    const upd = await ctx.sbFetch("store_settings", {
      method: "PATCH",
      params: { id: `eq.${existingId}` },
      body: { ...dbPayload, updated_at: new Date().toISOString() }
    });
    if (!upd.error && Array.isArray(upd.data) && upd.data[0]) {
      savedStore = upd.data[0];
    }
  }

  if (!savedStore) {
    const ins = await ctx.sbFetch("store_settings", {
      method: "POST",
      body: { ...dbPayload, updated_at: new Date().toISOString() }
    });
    if (!ins.error && Array.isArray(ins.data) && ins.data[0]) {
      savedStore = ins.data[0];
    } else if (ins.error) {
      res.status(502).json({ ok: false, middleware: "settings", retryable: true, error: ins.error.message || "Store settings save failed" });
      return;
    }
  }

  return { store: savedStore };
});
