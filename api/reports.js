// ============================================================================
// api/reports.js — Reports & GST Analytics Middleware
// Parallel server-side snapshot of bills, purchases & medicines for fast reporting
// ============================================================================
const { withSectionMiddleware } = require("./_lib/middleware");

module.exports = withSectionMiddleware("reports", { methods: ["GET"] }, async (ctx) => {
  const [billsRes, purchasesRes, medsRes] = await Promise.all([
    ctx.sbQueryByStore(
      "bills",
      { select: "id,bill_no,bill_date,subtotal,discount,gst_amount,grand_total,paid_amount,due_amount,payment_status,payment_mode,is_cancelled,customer_name,notes", order: "bill_date.desc" },
      ctx.storeId
    ),
    ctx.sbQueryByStore(
      "purchases",
      { select: "id,invoice_no,supplier_name,purchase_date,total_amount,paid_amount,status,notes", order: "created_at.desc" },
      ctx.storeId
    ),
    ctx.sbQueryByStore(
      "medicine_stock",
      { select: "*", is_active: "neq.false", order: "name.asc" },
      ctx.storeId
    )
  ]);

  let medicines = Array.isArray(medsRes.data) ? medsRes.data : null;
  if (!medicines || medsRes.error) {
    const rawMeds = await ctx.sbQueryByStore(
      "medicines",
      { select: "*", is_active: "neq.false", order: "name.asc" },
      ctx.storeId
    );
    medicines = Array.isArray(rawMeds.data) ? rawMeds.data : [];
  }

  return {
    bills: Array.isArray(billsRes.data) ? billsRes.data : [],
    purchases: Array.isArray(purchasesRes.data) ? purchasesRes.data : [],
    medicines
  };
});
