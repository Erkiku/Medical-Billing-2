// ============================================================================
// api/invoices.js — Invoices & Bills Middleware (List, Fetch, Delete)
// ============================================================================
const { withSectionMiddleware } = require("./_lib/middleware");

module.exports = withSectionMiddleware("invoices", { methods: ["GET", "DELETE"] }, async (ctx, req, res) => {
  if (ctx.method === "GET") {
    const PAGE_SIZE = 1000;
    const allBills = [];
    let offset = 0;
    while (true) {
      const { data, error } = await ctx.sbQueryByStore(
        "bills",
        {
          select: "*, bill_items(*), customers(name, mobile, address)",
          order: "bill_date.desc,bill_no.desc",
          limit: String(PAGE_SIZE),
          offset: String(offset)
        },
        ctx.storeId
      );
      if (error) {
        res.status(502).json({ ok: false, middleware: "invoices", retryable: true, error: error.message || "Failed to fetch bills" });
        return;
      }
      const chunk = Array.isArray(data) ? data : [];
      allBills.push(...chunk);
      if (chunk.length < PAGE_SIZE || offset >= 10000) break;
      offset += PAGE_SIZE;
    }
    return { bills: allBills };
  }

  // DELETE bill + restore batch quantities concurrently
  const billIdOrNo = String(ctx.query.id || ctx.body?.id || "").trim();
  if (!billIdOrNo) {
    res.status(400).json({ ok: false, middleware: "invoices", error: "Bill id is required" });
    return;
  }

  let billUuid = ctx.isUuid(billIdOrNo) ? billIdOrNo : null;
  if (!billUuid) {
    const lookup = await ctx.sbFetch("bills", {
      method: "GET",
      params: { select: "id", bill_no: `eq.${billIdOrNo}`, limit: "1" }
    });
    billUuid = Array.isArray(lookup.data) && lookup.data[0]?.id ? lookup.data[0].id : null;
  }

  if (billUuid) {
    const itemsRes = await ctx.sbFetch("bill_items", {
      method: "GET",
      params: { select: "batch_id,quantity", bill_id: `eq.${billUuid}` }
    });
    const oldItems = Array.isArray(itemsRes.data) ? itemsRes.data : [];
    const restoreTasks = oldItems
      .filter(oi => ctx.isUuid(oi.batch_id))
      .map(async (oi) => {
        const cur = await ctx.sbFetch("medicine_batches", {
          method: "GET",
          params: { select: "quantity", id: `eq.${oi.batch_id}`, limit: "1" }
        });
        const row = Array.isArray(cur.data) && cur.data[0];
        if (row) {
          await ctx.sbFetch("medicine_batches", {
            method: "PATCH",
            params: { id: `eq.${oi.batch_id}` },
            body: { quantity: Number(((Number(row.quantity) || 0) + (Number(oi.quantity) || 0)).toFixed(4)) }
          });
        }
      });

    await Promise.all([
      ...restoreTasks,
      ctx.sbFetch("payments", { method: "DELETE", params: { bill_id: `eq.${billUuid}` } }),
      ctx.sbFetch("bill_items", { method: "DELETE", params: { bill_id: `eq.${billUuid}` } })
    ]);
    await ctx.sbFetch("bills", { method: "DELETE", params: { id: `eq.${billUuid}` } });
  }

  return { deleted: true, id: billUuid || billIdOrNo };
});
