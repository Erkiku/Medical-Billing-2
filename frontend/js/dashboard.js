// ============================================================================
// MedEduHub - Dashboard Overview Screen (js/dashboard.js)
// ============================================================================

window.MedHub = window.MedHub || {};

MedHub.dashboard = {
  computeStats(medicines = [], bills = [], refDate = new Date(), purchases = []) {
    const activeBills = (bills || []).filter(b => !b?.is_cancelled);
    const curY = refDate.getFullYear();
    const curM = refDate.getMonth();
    const curD = refDate.getDate();

    let totalSales = 0;
    let totalCollected = 0;
    let totalDue = 0;
    let dailyIncome = 0;
    let dailyCollected = 0;
    let dailyBillsCount = 0;
    let monthlyIncome = 0;
    let monthlyCollected = 0;
    let monthlyBillsCount = 0;

    for (const b of activeBills) {
      const gt = Math.max(0, Number(b.grand_total) || 0);
      const pd = Math.max(0, Number(b.paid_amount) || 0);
      const collected = Math.min(gt, pd);
      const due = Math.max(
        0,
        b.due_amount !== undefined && b.due_amount !== null ? Number(b.due_amount) : (gt - pd)
      );

      totalSales += gt;
      totalCollected += collected;
      totalDue += due;

      const rawDate = b.bill_date || b.created_at;
      if (rawDate) {
        const dt = new Date(rawDate);
        if (!isNaN(dt.getTime()) && dt.getFullYear() === curY && dt.getMonth() === curM) {
          monthlyIncome += gt;
          monthlyCollected += collected;
          monthlyBillsCount += 1;
          if (dt.getDate() === curD) {
            dailyIncome += gt;
            dailyCollected += collected;
            dailyBillsCount += 1;
          }
        }
      }
    }

    const normalizedMeds = (medicines || []).map(m => {
      const qty = Number(m.available_qty) || 0;
      const status = MedHub.computeStockStatus
        ? MedHub.computeStockStatus(qty)
        : (qty <= 0 ? "out" : (qty <= 1 ? "low" : "in"));
      return { ...m, status };
    });

    const lowStockCount = normalizedMeds.filter(m => m.status === "low" || m.status === "out").length;
    const totalPacks = Number(normalizedMeds.reduce((sum, m) => sum + (Number(m.available_qty) || 0), 0).toFixed(2));
    const totalUnits = Number(normalizedMeds.reduce((sum, m) => sum + (MedHub.convertPacksToUnits ? MedHub.convertPacksToUnits(m.available_qty, m.pack_size || "1x10") : (Number(m.available_qty) || 0)), 0).toFixed(0));
    const expiringSoonCount = normalizedMeds.filter(m =>
      Number(m.available_qty || 0) > 0 &&
      MedHub.isExpiringWithinMonths &&
      MedHub.isExpiringWithinMonths(m.nearest_expiry, 2, refDate)
    ).length;

    const sortedBills = [...activeBills].sort((a, b) => {
      const bnDiff = (Number(b.bill_no) || 0) - (Number(a.bill_no) || 0);
      if (bnDiff !== 0) return bnDiff;
      return new Date(b.bill_date || b.created_at || 0).getTime() - new Date(a.bill_date || a.created_at || 0).getTime();
    });

    const monthLabel = refDate.toLocaleDateString("en-IN", { month: "short", year: "numeric" }).toUpperCase();
    const sellReturnStats = (MedHub.api && typeof MedHub.api.getSellReturnStats === "function")
      ? MedHub.api.getSellReturnStats(medicines, purchases, bills)
      : { totalReturnPacks: 0, totalReturnUnits: 0, totalReturnValue: 0, returnSkuCount: 0 };

    return {
      totalSales: Number(totalSales.toFixed(2)),
      totalCollected: Number(totalCollected.toFixed(2)),
      totalDue: Number(totalDue.toFixed(2)),
      dailyIncome: Number(dailyIncome.toFixed(2)),
      dailyCollected: Number(dailyCollected.toFixed(2)),
      dailyBillsCount,
      monthlyIncome: Number(monthlyIncome.toFixed(2)),
      monthlyCollected: Number(monthlyCollected.toFixed(2)),
      monthlyBillsCount,
      monthLabel,
      billCount: activeBills.length,
      lowStockCount,
      totalPacks,
      totalUnits,
      expiringSoonCount,
      sellReturnQty: sellReturnStats.totalReturnPacks || 0,
      sellReturnUnits: sellReturnStats.totalReturnUnits ?? sellReturnStats.totalReturnPacks ?? 0,
      sellReturnValue: sellReturnStats.totalReturnValue || 0,
      sellReturnSkus: sellReturnStats.returnSkuCount || 0,
      normalizedMeds,
      sortedBills
    };
  },

  async render(container) {
    let medicines, bills, purchases = [];
    if (MedHub.api.getDashboardSnapshot && this._useSnapshot !== false) {
      const snap = await MedHub.api.getDashboardSnapshot();
      medicines = snap.medicines;
      bills = snap.bills;
      purchases = Array.isArray(snap.purchases) ? snap.purchases : [];
    } else {
      [medicines, bills, purchases] = await Promise.all([
        MedHub.api.getMedicines(),
        MedHub.api.getBills(),
        MedHub.api.getPurchases ? MedHub.api.getPurchases() : Promise.resolve([])
      ]);
    }

    const stats = this.computeStats(medicines, bills, new Date(), purchases);
    const lockActive = MedHub.api.isEditSecurityEnabled();
    const canEdit = MedHub.api.canShowEditControls("dashboard");
    const lockedPanelHtml = (lockActive && !canEdit)
      ? (typeof MedHub.renderSecurityLockedPanel === "function"
          ? MedHub.renderSecurityLockedPanel({
              title: "Dashboard Financial & Stock KPIs Locked",
              message: "Daily Income, Monthly Income, Total Revenue, Catalog Medicines, Low/Out Stock, Customer Dues & Live Sell Return sirf Security Password enter karne ke baad dikhenge.",
              metaBadge: "Protected • Enter PIN to View",
              buttonId: "btn-unlock-dashboard-panel",
              buttonLabel: "🔒 Enter Security Password to Show Dashboard"
            })
          : `<div class="card" style="padding:28px;text-align:center;margin-top:20px;"><h3>🔒 Dashboard Locked</h3><p>Enter Security Password to view KPIs.</p><button type="button" class="btn-primary" id="btn-unlock-dashboard-panel">🔒 Unlock Dashboard</button></div>`)
      : "";

    container.innerHTML = `
      <div class="dashboard-wrap">
        <div class="page-header-flex">
          <div>
            <h2 class="page-title">Pharmacy Management Dashboard</h2>
            <p class="page-subtitle">Real-time overview of daily/monthly income, stock alerts, invoices & fast billing</p>
          </div>
          <div class="header-action-btns">
            <button type="button" class="btn-outline" id="btn-dash-refresh" title="Refresh live sales & stock data">
              ↻ Refresh
            </button>
            ${lockActive && !canEdit ? `
              <button type="button" class="btn-unlock-edit" id="btn-dash-unlock">
                🔒 Enter Security Password
              </button>
            ` : (lockActive ? `
              <button type="button" class="btn-lock-edit" id="btn-dash-lock">
                🔓 Lock Dashboard
              </button>
            ` : "")}
            <button type="button" class="btn-primary" id="btn-dash-pos">
              ${MedHub.icons.pos} Open POS Billing
            </button>
          </div>
        </div>

        ${(lockActive && !canEdit) ? lockedPanelHtml : `
        <div class="stats-grid" style="margin-top: 20px;">
          <div class="stat-card stat-income stat-card-clickable" id="dash-kpi-card-daily" data-nav="invoices" title="View today's invoices">
            <span class="stat-label">Daily Income (Today)</span>
            <span class="stat-value" id="dash-kpi-daily">${MedHub.rupee(stats.dailyIncome)}</span>
            <span class="stat-note">${stats.dailyBillsCount} bill${stats.dailyBillsCount === 1 ? "" : "s"} today • Recd ${MedHub.rupee(stats.dailyCollected)}</span>
          </div>
          <div class="stat-card stat-monthly stat-card-clickable" id="dash-kpi-card-monthly" data-nav="invoices" title="View this month's invoices">
            <span class="stat-label">Monthly Income (${stats.monthLabel})</span>
            <span class="stat-value" id="dash-kpi-monthly">${MedHub.rupee(stats.monthlyIncome)}</span>
            <span class="stat-note">${stats.monthlyBillsCount} bill${stats.monthlyBillsCount === 1 ? "" : "s"} this month • Recd ${MedHub.rupee(stats.monthlyCollected)}</span>
          </div>
          <div class="stat-card stat-card-clickable" id="dash-kpi-card-total" data-nav="invoices" title="View all invoices">
            <span class="stat-label">Total Revenue</span>
            <span class="stat-value" id="dash-kpi-total">${MedHub.rupee(stats.totalSales)}</span>
            <span class="stat-note">${stats.billCount} invoices • Recd ${MedHub.rupee(stats.totalCollected)}</span>
          </div>
          <div class="stat-card stat-card-clickable" id="dash-kpi-card-meds" data-nav="inventory" title="Open Medicine Inventory">
            <span class="stat-label">Catalog Medicines</span>
            <span class="stat-value" id="dash-kpi-meds">${stats.normalizedMeds.length}</span>
            <span class="stat-note">${stats.totalUnits} tabs/units (${stats.totalPacks} pks) • ${stats.expiringSoonCount} exp ≤ 2M</span>
          </div>
          <div class="stat-card ${stats.lowStockCount > 0 ? 'stat-low' : ''} stat-card-clickable" id="dash-kpi-card-low" data-nav="inventory" title="View Low & Out of Stock">
            <span class="stat-label">Low / Out of Stock</span>
            <span class="stat-value" id="dash-kpi-low">${stats.lowStockCount}</span>
            <span class="stat-note">Needs urgent reorder</span>
          </div>
          <div class="stat-card ${stats.totalDue > 0 ? 'stat-out' : ''} stat-card-clickable" id="dash-kpi-card-dues" data-nav="ledger" title="View Customer Credit Ledger">
            <span class="stat-label">Customer Dues (Credit)</span>
            <span class="stat-value" id="dash-kpi-dues">${MedHub.rupee(stats.totalDue)}</span>
            <span class="stat-note">Credit pending collection</span>
          </div>
          <div class="stat-card stat-return stat-card-clickable" id="dash-kpi-card-sell-return" data-nav="inventory" data-inv-tab="returns" title="View Live Sell Returns in Medicines & Stock">
            <span class="stat-label">Sell Return (Live)</span>
            <span class="stat-value" id="dash-kpi-sell-return">${stats.sellReturnQty}</span>
            <span class="stat-note">${stats.sellReturnSkus} med${stats.sellReturnSkus === 1 ? "" : "s"} • ${stats.sellReturnUnits} tabs/units • Value ${MedHub.rupee(stats.sellReturnValue)}</span>
          </div>
        </div>

        <!-- RECENT ACTIVITY GRID -->
        <div class="dashboard-bottom-grid" style="margin-top: 24px;">
          <!-- Recent Invoices -->
          <div class="card">
            <div class="card-header-flex" style="margin-bottom: 12px;">
              <h3 class="card-title">Recent Invoices</h3>
              <button type="button" class="btn-link-sm" id="link-all-invoices">View all</button>
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>Bill #</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${stats.sortedBills.slice(0, 5).map(b => {
                  const gt = Number(b.grand_total) || 0;
                  const pd = Number(b.paid_amount) || 0;
                  const statusCls = pd >= gt ? "status-paid" : (pd > 0 ? "status-low" : "status-out");
                  const statusTxt = pd >= gt ? "PAID" : (pd > 0 ? "PARTIAL" : "DUE");
                  return `
                  <tr>
                    <td><strong>#${b.bill_no}</strong></td>
                    <td>${b.customer_name || "Walk-in Customer"}</td>
                    <td><strong>${MedHub.rupee(gt)}</strong></td>
                    <td><span class="badge-status ${statusCls}">${statusTxt}</span></td>
                  </tr>
                `;
                }).join("") || `<tr><td colspan="4" class="table-empty">Koi invoice nahi mila.</td></tr>`}
              </tbody>
            </table>
          </div>

          <!-- Stock Alerts -->
          <div class="card">
            <div class="card-header-flex" style="margin-bottom: 12px;">
              <h3 class="card-title">Low Stock Alerts</h3>
              <button type="button" class="btn-link-sm" id="link-all-stock">View stock</button>
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Pack</th>
                  <th>Available</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${stats.normalizedMeds.filter(m => m.status !== "in").slice(0, 5).map(m => {
                  const availFmt = MedHub.formatPackStockSmart ? MedHub.formatPackStockSmart(Number(m.available_qty || 0), m.pack_size || "1x10", m).shortText : (m.available_qty || 0);
                  return `
                  <tr>
                    <td><strong>${m.name}</strong></td>
                    <td>${m.pack_size || "1x10"}</td>
                    <td><strong>${availFmt}</strong></td>
                    <td><span class="badge-status ${m.status === 'out' ? 'status-out' : 'status-low'}">${m.status.toUpperCase()}</span></td>
                  </tr>
                `;
                }).join("") || `<tr><td colspan="4" class="table-empty">Sabhi medicines stock me hain!</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
        `}
      </div>
    `;

    container.querySelector("#btn-dash-refresh")?.addEventListener("click", async () => {
      MedHub.api.invalidateCache("bills:", "medicines:", "batches:", "purchases:", "dashboard:");
      await this.render(container);
      MedHub.toast("Dashboard stats updated!", "success");
    });
    const handleUnlockDashboard = async () => {
      if (await MedHub.api.promptUnlockEditMode("Dashboard Overview & KPIs", "dashboard")) {
        this.render(container);
      }
    };
    container.querySelector("#btn-dash-unlock")?.addEventListener("click", handleUnlockDashboard);
    container.querySelector("#btn-unlock-dashboard-panel")?.addEventListener("click", handleUnlockDashboard);
    container.querySelector("#btn-dash-lock")?.addEventListener("click", () => {
      MedHub.api.lockEditSession("dashboard");
      MedHub.toast("Dashboard edit mode locked.", "info");
      this.render(container);
    });
    container.querySelector("#btn-dash-pos")?.addEventListener("click", () => {
      MedHub.router.navigate("billing");
    });
    container.querySelector("#link-all-invoices")?.addEventListener("click", () => {
      MedHub.router.navigate("invoices");
    });
    container.querySelector("#link-all-stock")?.addEventListener("click", () => {
      MedHub.router.navigate("inventory");
    });
    container.querySelectorAll(".dashboard-wrap .stat-card-clickable").forEach(card => {
      card.addEventListener("click", () => {
        const nav = card.dataset.nav;
        if (card.dataset.invTab && MedHub.inventory) {
          MedHub.inventory.currentTab = card.dataset.invTab;
        }
        if (nav && MedHub.router?.navigate) MedHub.router.navigate(nav);
      });
    });
  }
};

const _refreshDashboardIfActive = () => {
  if (window.MedHub && window.MedHub.router && window.MedHub.router.currentPage === "dashboard") {
    const pageContent = document.getElementById("page-content");
    if (pageContent) window.MedHub.dashboard.render(pageContent);
  }
};
window.addEventListener("medhub:stock_updated", _refreshDashboardIfActive);
window.addEventListener("medhub:data_updated", _refreshDashboardIfActive);
