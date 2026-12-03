// ============================================================================
// api/ledger.js — Customers & Credit (Udhaar) Ledger Middleware
// Parallel fetch of customers + due bills and instant due collection settlement
// ============================================================================
const { withSectionMiddleware } = require("./_lib/middleware");

module.exports = withSectionMiddleware("ledger", { methods: ["GET", "POST"] }, async (ctx, req, res) => {
  if (ctx.method === "GET") {
    const [{ data: customers }, { data: bills }] = await Promise.all([
      ctx.sbQueryByStore("customers", { select: "*", order: "name.asc" }, ctx.storeId),
      ctx.sbQueryByStore(
        "bills",
        { select: "id,bill_no,bill_date,customer_id,customer_name,customer_mobile,grand_total,paid_amount,due_amount,payment_status,payment_mode,is_cancelled,notes", order: "bill_date.desc" },
        ctx.storeId
      )
    ]);
    return {
      customers: Array.isArray(customers) ? customers : [],
      bills: Array.isArray(bills) ? bills : []
    };
  }

  // POST: Collect due / partial payment against a bill
  const b = ctx.body || {};
  const billId = String(b.bill_id || "").trim();
  const amount = Math.max(0, Number(b.amount) || 0);
  const mode = String(b.mode || "CASH").toUpperCase();
  const safeMode = ["CASH", "UPI", "CARD"].includes(mode) ? mode : "CASH";

  if (!ctx.isUuid(billId) || amount <= 0) {
    res.status(400).json({ ok: false, middleware: "ledger", error: "Valid bill UUID and payment amount > 0 required" });
    return;
  }

  await ctx.sbFetch("payments", {
    method: "POST",
    body: { bill_id: billId, amount, mode: safeMode }
  });
  return { collected: true, bill_id: billId, amount, mode: safeMode };
});
