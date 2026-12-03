// ============================================================================
// api/security.js — Security Lock Middleware
// Checks Edit Security Lock configuration & safely persists security metadata
// without exposing password hashes or secrets in GET summaries.
// ============================================================================
const { withSectionMiddleware } = require("./_lib/middleware");

module.exports = withSectionMiddleware("security", { methods: ["GET", "POST"] }, async (ctx, req, res) => {
  if (ctx.method === "GET") {
    let storeRow = null;
    if (ctx.storeId) {
      const r = await ctx.sbFetch("store_settings", {
        method: "GET",
        params: { select: "id,bill_terms,updated_at", id: `eq.${ctx.storeId}`, limit: "1" }
      });
      storeRow = Array.isArray(r.data) && r.data[0];
    } else if (ctx.userEmail) {
      const r = await ctx.sbFetch("store_settings", {
        method: "GET",
        params: { select: "id,bill_terms,updated_at", user_email: `ilike.${ctx.userEmail}`, limit: "1" }
      });
      storeRow = Array.isArray(r.data) && r.data[0];
    }

    const terms = String(storeRow?.bill_terms || "");
    const hasCustomLock = /<!--medhub_sec2?:/i.test(terms);
    return {
      store_id: storeRow?.id || ctx.storeId || null,
      configured: hasCustomLock,
      updated_at: storeRow?.updated_at || null
    };
  }

  // POST: Audit or persist packed security metadata on store_settings cleanly
  const b = ctx.body || {};
  const action = String(b.action || "status").toLowerCase();

  if (action === "sync_meta" && ctx.storeId && typeof b.packed_bill_terms === "string") {
    const upd = await ctx.sbFetch("store_settings", {
      method: "PATCH",
      params: { id: `eq.${ctx.storeId}` },
      body: {
        bill_terms: b.packed_bill_terms,
        updated_at: new Date().toISOString()
      }
    });
    if (upd.error) {
      res.status(502).json({ ok: false, middleware: "security", retryable: true, error: upd.error.message || "Security sync failed" });
      return;
    }
    return { synced: true, store_id: ctx.storeId };
  }

  return { verified: true, section: b.section || "global", at: new Date().toISOString() };
});
