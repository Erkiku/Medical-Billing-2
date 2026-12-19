// ============================================================================
// api/dashboard.js — Dashboard KPI & Live Summary Middleware
// Fetches medicines stock + store bills concurrently in 1 serverless roundtrip
// ============================================================================
const { withSectionMiddleware } = require("./_lib/middleware");

module.exports = withSectionMiddleware("dashboard", { methods: ["GET"] }, async (ctx) => {
  const [{ data: medStock, error: medErr }, { data: bills, error: billErr }, { data: purchases, error: purErr }] = await Promise.all([
    ctx.sbQueryByStore(
      "medicine_stock",
      { select: "*", is_active: "neq.false", order: "name.asc" },
      ctx.storeId
    ),
    ctx.sbQueryByStore(
      "bills",
      { select: "id,bill_no,bill_date,grand_total,paid_amount,due_amount,payment_status,payment_mode,is_cancelled,customer_name,notes", order: "bill_date.desc", limit: "2000" },
      ctx.storeId
    ),
    ctx.sbQueryByStore(
      "purchases",
      { select: "id,invoice_no,purchase_date,total_amount,notes", order: "created_at.desc", limit: "1000" },
      ctx.storeId
    )
  ]);

  let medicines = Array.isArray(medStock) ? medStock : null;
  if (!medicines || medErr) {
    const rawRes = await ctx.sbQueryByStore(
      "medicines",
      { select: "*", is_active: "neq.false", order: "name.asc" },
      ctx.storeId
    );
    medicines = Array.isArray(rawRes.data) ? rawRes.data : [];
  }

  return {
    medicines,
    bills: (!billErr && Array.isArray(bills)) ? bills : [],
    purchases: (!purErr && Array.isArray(purchases)) ? purchases : []
  };
});
