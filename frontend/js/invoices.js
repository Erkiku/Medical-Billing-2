// ============================================================================
// MedEduHub - Invoices & Bills Screen (js/invoices.js)
// Supports Viewing, Printing, Exporting, and Full Invoice / Bill Editing
// ============================================================================

window.MedHub = window.MedHub || {};

MedHub.invoices = {
  billsList: [],
  searchFilter: "",
  selectedMonth: "",
  unpaidOnly: false,
  _userPickedMonth: false,

  _getBillDueAmount(b) {
    if (!b || b.is_cancelled) return 0;
    const grand = Number(b.grand_total) || 0;
    const paid = Number(b.paid_amount) || 0;
    return Math.max(0, Number(b.due_amount !== undefined ? b.due_amount : (grand - paid)) || 0);
  },

  _getCurrentMonthKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  },

  _resolveSelectedMonth(buckets = null) {
    const curKey = this._getCurrentMonthKey();
    if (!this._userPickedMonth && !this.selectedMonth) {
      this.selectedMonth = curKey;
    }
    if (!this.selectedMonth) {
      this.selectedMonth = curKey;
    }
    if (this.selectedMonth !== "ALL" && Array.isArray(buckets) && buckets.length) {
      const exists = buckets.some(bk => bk.key === this.selectedMonth);
      if (!exists && this.selectedMonth !== curKey) {
        this.selectedMonth = curKey;
      }
    }
    return this.selectedMonth;
  },

  _getBillMonthKey(bill) {
    const raw = bill?.bill_date || bill?.created_at || "";
    const s = String(raw || "").trim();
    if (!s) return "unknown";
    if (/^\d{4}-\d{2}(?:-\d{2})?$/.test(s)) {
      return s.slice(0, 7);
    }
    const dt = new Date(s);
    if (isNaN(dt.getTime())) return "unknown";
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  },

  _formatMonthLabel(key, short = false) {
    if (!key || key === "unknown") return "Other / Undated";
    const match = String(key).match(/^(\d{4})-(\d{2})$/);
    if (!match) return String(key);
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    const d = new Date(y, m, 1);
    if (isNaN(d.getTime())) return String(key);
    return d.toLocaleDateString("en-IN", { month: short ? "short" : "long", year: "numeric" });
  },

  _getMonthBuckets(bills = this.billsList) {
    const map = new Map();
    for (const b of (bills || [])) {
      const k = this._getBillMonthKey(b);
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          label: this._formatMonthLabel(k, false),
          shortLabel: this._formatMonthLabel(k, true),
          totalCount: 0,
          activeCount: 0,
          totalSales: 0,
          totalPaid: 0,
          totalDue: 0
        });
      }
      const bucket = map.get(k);
      bucket.totalCount += 1;
      if (!b?.is_cancelled) {
        const gt = Number(b.grand_total) || 0;
        const pd = Number(b.paid_amount) || 0;
        const due = Math.max(0, b.due_amount !== undefined ? Number(b.due_amount) : (gt - pd));
        bucket.activeCount += 1;
        bucket.totalSales = Number((bucket.totalSales + gt).toFixed(2));
        bucket.totalPaid = Number((bucket.totalPaid + pd).toFixed(2));
        bucket.totalDue = Number((bucket.totalDue + due).toFixed(2));
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.key === "unknown") return 1;
      if (b.key === "unknown") return -1;
      return b.key.localeCompare(a.key);
    });
  },

  _buildMonthControlsHtml() {
    const curKey = this._getCurrentMonthKey();
    const buckets = this._getMonthBuckets(this.billsList);
    if (!buckets.some(bk => bk.key === curKey)) {
      buckets.unshift({
        key: curKey,
        label: this._formatMonthLabel(curKey, false),
        shortLabel: this._formatMonthLabel(curKey, true),
        totalCount: 0,
        activeCount: 0,
        totalSales: 0,
        totalPaid: 0,
        totalDue: 0
      });
    }
    const selMonth = this._resolveSelectedMonth(buckets);
    const lockActive = MedHub.api.isEditSecurityEnabled();
    const canEdit = MedHub.api.canShowEditControls("invoices");
    const showMoneyInUi = !lockActive || canEdit;
    const allCount = (this.billsList || []).length;
    const pills = `
      ${buckets.map(bk => `
        <button type="button" class="tab-pill ${selMonth === bk.key ? "active" : ""}" data-month="${bk.key}" title="${bk.label}: ${bk.activeCount} active bills${showMoneyInUi ? ` • ${MedHub.rupee(bk.totalSales)}` : ""}">
          ${bk.key === curKey ? `📅 ${bk.shortLabel}` : bk.shortLabel} (${bk.totalCount})
        </button>
      `).join("")}
      <button type="button" class="tab-pill ${selMonth === "ALL" ? "active" : ""}" data-month="ALL">
        All Months (${allCount})
      </button>
    `;
    const selectOpts = `
      ${buckets.map(bk => `
        <option value="${bk.key}" ${selMonth === bk.key ? "selected" : ""}>
          ${bk.shortLabel}${bk.key === curKey ? " (Current)" : ""} (${bk.totalCount}${showMoneyInUi ? ` • ${MedHub.rupee(bk.totalSales)}` : ""})
        </option>
      `).join("")}
      <option value="ALL" ${selMonth === "ALL" ? "selected" : ""}>All Months (${allCount})</option>
    `;
    return { pills, selectOpts, buckets };
  },

  _renderInvoicesKpiArea(canEdit, lockActive, selMonth) {
    if (lockActive && !canEdit) {
      return `
        <div class="card" id="bills-kpi-locked-card" style="margin-top: 16px; padding: 16px 20px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; background: linear-gradient(90deg, #fff7ed 0%, #fefce8 100%); border: 1.5px dashed #f59e0b;">
          <div>
            <div style="font-weight: 800; color: #92400e; font-size: 14px;">🔒 Monthly Invoices &amp; Financial Summary Locked</div>
            <div style="font-size: 12.5px; color: #78350f; margin-top: 2px;">Total Invoices, Revenue (₹), Outstanding Dues (₹) aur Unpaid Bills count sirf Security Password enter karne par dikhenge.</div>
          </div>
          <button type="button" class="btn-unlock-edit" id="btn-unlock-bills-kpi">🔒 Enter Security Password</button>
        </div>
      `;
    }
    const scopedList = selMonth === "ALL"
      ? this.billsList
      : this.billsList.filter(b => this._getBillMonthKey(b) === selMonth);
    const activeBills = scopedList.filter(b => !b?.is_cancelled);
    const totalBills = activeBills.length;
    const totalSales = activeBills.reduce((sum, b) => sum + (Number(b.grand_total) || 0), 0);
    const totalDue = activeBills.reduce((sum, b) => sum + this._getBillDueAmount(b), 0);
    const unpaidCount = activeBills.filter(b => this._getBillDueAmount(b) > 0.01).length;
    const scopeLabel = selMonth === "ALL" ? "All months combined" : this._formatMonthLabel(selMonth, false);
    return `
      <div class="stats-grid" id="bills-kpi-grid" style="margin-top: 16px;">
        <div class="stat-card">
          <span class="stat-label">Total Invoices</span>
          <span class="stat-value" id="bills-kpi-count">${totalBills}</span>
          <span class="stat-note" id="bills-kpi-count-note">${scopeLabel}</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">Total Revenue</span>
          <span class="stat-value" id="bills-kpi-sales">${MedHub.rupee(totalSales)}</span>
          <span class="stat-note" id="bills-kpi-sales-note">${scopeLabel}</span>
        </div>
        <div class="stat-card ${totalDue > 0 ? 'stat-out' : ''}" id="bills-kpi-due-card">
          <span class="stat-label">Total Outstanding Dues</span>
          <span class="stat-value" id="bills-kpi-due">${MedHub.rupee(totalDue)}</span>
          <span class="stat-note">Customer credit balance</span>
        </div>
        <div class="stat-card stat-card-clickable ${unpaidCount > 0 ? 'stat-out' : ''} ${this.unpaidOnly ? 'active-filter' : ''}" id="bills-kpi-unpaid-card" title="Click to filter Unpaid / Partial Bills for this month">
          <span class="stat-label">Unpaid Bills</span>
          <span class="stat-value" id="bills-kpi-unpaid-count" style="${unpaidCount > 0 ? 'color:#dc2626;' : 'color:#16a34a;'}">${unpaidCount}</span>
          <span class="stat-note" id="bills-kpi-unpaid-note">${unpaidCount > 0 ? `${scopeLabel} • ${this.unpaidOnly ? 'Showing unpaid only (Click to show all)' : 'Click to view unpaid bills'}` : `All bills paid in ${scopeLabel}`}</span>
        </div>
      </div>
    `;
  },

  async render(container) {
    this.billsList = await MedHub.api.getBills();
    if (!this._userPickedMonth) {
      this.selectedMonth = this._getCurrentMonthKey();
    }
    const monthUi = this._buildMonthControlsHtml();
    const selMonth = this._resolveSelectedMonth(monthUi.buckets);

    const scopedList = selMonth === "ALL"
      ? this.billsList
      : this.billsList.filter(b => this._getBillMonthKey(b) === selMonth);
    const activeBills = scopedList.filter(b => !b?.is_cancelled);
    const unpaidCount = activeBills.filter(b => this._getBillDueAmount(b) > 0.01).length;
    const lockActive = MedHub.api.isEditSecurityEnabled();
    const canEdit = MedHub.api.canShowEditControls("invoices");

    container.innerHTML = `
      <div class="invoices-page-wrap">
        <div class="page-header-flex">
          <div>
            <h2 class="page-title">Invoices & Bills</h2>
            <p class="page-subtitle">View past sales receipts, edit bills & customer dues, print duplicate invoices & export GST records</p>
          </div>
          <div class="header-action-btns">
            <button type="button" class="btn-outline" id="btn-refresh-bills" title="Reload all months' bills">
              🔄 Refresh
            </button>
            <button type="button" class="btn-outline" id="btn-export-bills-excel">
              ${MedHub.icons.download} Download Excel
            </button>
            <button type="button" class="btn-outline" id="btn-export-bills-pdf">
              ${MedHub.icons.print} Download PDF
            </button>
            ${lockActive && !canEdit ? `
              <button type="button" class="btn-unlock-edit" id="btn-unlock-invoice-edit">
                🔒 Unlock Bill Edit
              </button>
            ` : (lockActive ? `
              <button type="button" class="btn-lock-edit" id="btn-lock-invoice-edit" title="Hide and lock bill edit option">
                🔓 Lock Edit
              </button>
            ` : "")}
          </div>
        </div>

        <!-- STATS (Gated behind Security Password when active) -->
        <div id="bills-kpi-section">
          ${this._renderInvoicesKpiArea(canEdit, lockActive, selMonth)}
        </div>

        <!-- FILTER & MONTH-WISE SWITCHER -->
        <div class="card filter-bar-card" style="margin-top: 16px;">
          <div class="filter-bar-flex" style="gap: 10px; align-items: center; justify-content: space-between; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <div class="tab-pills" id="bill-month-tabs-wrap" style="flex-wrap: wrap;">
                ${monthUi.pills}
              </div>
              <button type="button" class="tab-pill ${this.unpaidOnly ? 'active' : ''}" id="btn-bill-unpaid-toggle" style="${unpaidCount > 0 && !this.unpaidOnly ? 'border-color:#fca5a5;color:#b91c1c;background:#fff5f5;' : ''}" title="Show only Unpaid & Partial Bills in selected month">
                ⚠️ Unpaid (<span id="bill-filter-unpaid-count">${unpaidCount}</span>)
              </button>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex: 0 1 auto; flex-wrap: wrap;">
              <select id="bill-month-select" class="input-inline" style="width: 210px; font-weight: 700; padding: 6px 10px; border-radius: 8px;">
                ${monthUi.selectOpts}
              </select>
              <div class="search-input-wrap-sm" style="width: 235px;">
                <span class="search-icon">${MedHub.icons.search}</span>
                <input type="text" id="bill-search-input" placeholder="Search Bill No, Customer, Mobile..." value="${this.searchFilter}" />
              </div>
            </div>
          </div>
        </div>

        <!-- BILLS TABLE -->
        <div class="card table-card" style="margin-top: 16px;">
          <div class="table-wrap" id="printable-bills-table">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Bill #</th>
                  <th>Date & Time</th>
                  <th>Customer</th>
                  <th>Doctor</th>
                  <th>Total (₹)</th>
                  <th>Paid (₹)</th>
                  <th>Due (₹)</th>
                  <th>Status</th>
                  <th style="width: 220px; text-align: center;">Action</th>
                </tr>
              </thead>
              <tbody id="bills-tbody">
                ${this.renderRows()}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- EDIT INVOICE MODAL CONTAINER -->
      <div id="edit-invoice-modal-wrap"></div>
    `;

    this.bindEvents(container);
  },

  getFilteredBills() {
    let list = Array.isArray(this.billsList) ? [...this.billsList] : [];
    const selMonth = this._resolveSelectedMonth();
    if (selMonth && selMonth !== "ALL") {
      list = list.filter(b => this._getBillMonthKey(b) === selMonth);
    }
    if (this.unpaidOnly) {
      list = list.filter(b => !b?.is_cancelled && this._getBillDueAmount(b) > 0.01);
    }
    if (this.searchFilter.trim().length > 0) {
      const q = this.searchFilter.trim().toLowerCase();
      list = list.filter(b =>
        String(b.bill_no).includes(q) ||
        (b.customer_name && b.customer_name.toLowerCase().includes(q)) ||
        (b.customer_mobile && b.customer_mobile.includes(q)) ||
        (b.doctor_name && b.doctor_name.toLowerCase().includes(q))
      );
    }
    list.sort((a, b) => {
      const ka = this._getBillMonthKey(a);
      const kb = this._getBillMonthKey(b);
      if (ka !== kb) {
        if (ka === "unknown") return 1;
        if (kb === "unknown") return -1;
        return kb.localeCompare(ka);
      }
      const ta = new Date(a.bill_date || a.created_at || 0).getTime() || 0;
      const tb = new Date(b.bill_date || b.created_at || 0).getTime() || 0;
      if (tb !== ta) return tb - ta;
      return (Number(b.bill_no) || 0) - (Number(a.bill_no) || 0);
    });
    return list;
  },

  renderRows() {
    const canEdit = MedHub.api.canShowEditControls("invoices");
    const list = this.getFilteredBills();
    if (!list.length) {
      const selMonth = this._resolveSelectedMonth();
      const emptyMsg = (selMonth && selMonth !== "ALL" && !this.searchFilter.trim())
        ? `${this._formatMonthLabel(selMonth, false)} me koi invoice nahi hai — pichle month ka bill dekhne ke liye upar se month select karein.`
        : "Koi invoice nahi mila.";
      return `<tr><td colspan="9" class="table-empty">${emptyMsg}</td></tr>`;
    }

    const monthBucketMap = new Map();
    this._getMonthBuckets(list).forEach(bk => monthBucketMap.set(bk.key, bk));

    let lastMonthKey = null;
    return list.map((b) => {
      const mKey = this._getBillMonthKey(b);
      let monthHeaderRow = "";
      if (mKey !== lastMonthKey) {
        lastMonthKey = mKey;
        const bk = monthBucketMap.get(mKey);
        monthHeaderRow = `
          <tr class="bill-month-divider-row" data-month="${mKey}" style="background: linear-gradient(90deg, #eff6ff 0%, #f8fafc 100%); border-top: 2px solid #cbd5e1;">
            <td colspan="9" style="padding: 8px 14px; font-weight: 800; color: #1e3a8a; font-size: 12.5px;">
              <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
                <span>📅 ${bk ? bk.label : this._formatMonthLabel(mKey, false)}</span>
                ${canEdit && bk ? `
                  <span style="font-size: 12px; color: #334155; font-weight: 700;">
                    ${bk.activeCount} Active Bills • Sales: ${MedHub.rupee(bk.totalSales)} • Paid: ${MedHub.rupee(bk.totalPaid)}${bk.totalDue > 0 ? ` • <span style="color:#dc2626;">Due: ${MedHub.rupee(bk.totalDue)}</span>` : ""}
                  </span>
                ` : `<span style="font-size: 11.5px; color: #64748b; font-weight: 600;">${bk ? bk.activeCount : 0} bills (Enter Security Password for totals)</span>`}
              </div>
            </td>
          </tr>
        `;
      }
      const grand = Number(b.grand_total) || 0;
      const paid = Number(b.paid_amount) || 0;
      const due = Math.max(0, b.due_amount !== undefined ? Number(b.due_amount) : (grand - paid));
      const isReturnedSource = Boolean(b.is_cancelled || b.sales_return_meta?.is_return_source);
      const isRevisedFromReturn = Boolean(b.sales_return_meta?.returned_from_bill_no);
      const isPaid = paid >= grand && grand > 0 ? true : (due === 0);
      const isPartial = paid > 0 && due > 0;
      const statusBadge = isReturnedSource
        ? `<span class="badge-status status-out" title="${b.cancel_reason || 'Returned'}">RETURNED${b.sales_return_meta?.replaced_by_bill_no ? ` → #${b.sales_return_meta.replaced_by_bill_no}` : ""}</span>`
        : (isPaid
          ? `<span class="badge-status status-paid">PAID</span>`
          : (isPartial ? `<span class="badge-status status-low">PARTIAL</span>` : `<span class="badge-status status-out">UNPAID</span>`));

      return monthHeaderRow + `
        <tr style="${isReturnedSource ? 'opacity: 0.72; background: #fffafa;' : ''}">
          <td>
            <strong>#${b.bill_no}</strong>
            ${isRevisedFromReturn ? `<div class="sub-text" style="color:#b91c1c;font-weight:700;">From #${b.sales_return_meta.returned_from_bill_no} (Ret -₹${Number(b.sales_return_meta.return_amount || 0).toFixed(2)})</div>` : ""}
          </td>
          <td>${new Date(b.bill_date).toLocaleDateString("en-IN", { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
          <td>
            <strong>${b.customer_name || "Walk-in Customer"}</strong>
            ${b.customer_mobile ? `<div class="sub-text">${b.customer_mobile}</div>` : ""}
          </td>
          <td>${b.doctor_name || "—"}</td>
          <td><strong>${MedHub.rupee(grand)}</strong></td>
          <td>${MedHub.rupee(paid)}</td>
          <td style="${due > 0 && !isReturnedSource ? 'color:#ef4444;font-weight:700;' : ''}">${isReturnedSource ? "₹0.00" : MedHub.rupee(due)}</td>
          <td>${statusBadge}</td>
          <td class="cell-nowrap table-actions-cell" style="justify-content: center;">
            <button type="button" class="btn-outline-sm btn-view-invoice" data-id="${b.id || b.bill_no}" title="Print / View Invoice">
              ${MedHub.icons.print} Print
            </button>
            ${!isReturnedSource ? `
              <button type="button" class="btn-action-return btn-return-invoice" data-id="${b.id || b.bill_no}" title="Return Medicines, Add Back to Stock & Generate Revised Bill">
                ↩ Return
              </button>
            ` : ""}
            ${canEdit ? `
              <button type="button" class="btn-action-edit btn-edit-invoice" data-id="${b.id || b.bill_no}" title="Edit Invoice & Items">
                ✏️ Edit
              </button>
              <button type="button" class="btn-action-delete btn-delete-invoice" data-id="${b.id || b.bill_no}" title="Delete Invoice / Bill">
                Delete
              </button>
            ` : ""}
          </td>
        </tr>
      `;
    }).join("");
  },

  updateStatsAndTable() {
    const selMonth = this._resolveSelectedMonth();
    const scopedList = selMonth === "ALL"
      ? this.billsList
      : this.billsList.filter(b => this._getBillMonthKey(b) === selMonth);
    const activeBills = scopedList.filter(b => !b?.is_cancelled);
    const unpaidCount = activeBills.filter(b => this._getBillDueAmount(b) > 0.01).length;
    const lockActive = MedHub.api.isEditSecurityEnabled();
    const canEdit = MedHub.api.canShowEditControls("invoices");

    const kpiSec = document.getElementById("bills-kpi-section");
    if (kpiSec) kpiSec.innerHTML = this._renderInvoicesKpiArea(canEdit, lockActive, selMonth);

    const uToggleBtn = document.getElementById("btn-bill-unpaid-toggle");
    const uToggleCount = document.getElementById("bill-filter-unpaid-count");
    if (uToggleCount) uToggleCount.innerText = unpaidCount;
    if (uToggleBtn) {
      uToggleBtn.classList?.toggle("active", Boolean(this.unpaidOnly));
      if (uToggleBtn.style) {
        if (unpaidCount > 0 && !this.unpaidOnly) {
          uToggleBtn.style.borderColor = "#fca5a5";
          uToggleBtn.style.color = "#b91c1c";
          uToggleBtn.style.background = "#fff5f5";
        } else {
          uToggleBtn.style.borderColor = "";
          uToggleBtn.style.color = "";
          uToggleBtn.style.background = "";
        }
      }
    }

    const monthUi = this._buildMonthControlsHtml();
    const tabsWrap = document.getElementById("bill-month-tabs-wrap");
    if (tabsWrap) tabsWrap.innerHTML = monthUi.pills;
    const monthSel = document.getElementById("bill-month-select");
    if (monthSel) monthSel.innerHTML = monthUi.selectOpts;

    const tbody = document.getElementById("bills-tbody");
    if (tbody) tbody.innerHTML = this.renderRows();
  },

  bindEvents(container) {
    const self = this;
    const bindToken = (this._bindToken = (this._bindToken || 0) + 1);

    const applyMonthSelection = (monthKey) => {
      self._userPickedMonth = true;
      self.selectedMonth = monthKey || self._getCurrentMonthKey();
      self.updateStatsAndTable();
    };

    container.querySelector("#bill-month-tabs-wrap")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".tab-pill[data-month]");
      if (btn) applyMonthSelection(btn.dataset.month);
    });

    container.querySelector("#bill-month-select")?.addEventListener("change", (e) => {
      applyMonthSelection(e.target.value);
    });

    const toggleUnpaidFilter = () => {
      self.unpaidOnly = !self.unpaidOnly;
      self.updateStatsAndTable();
    };
    container.querySelector("#btn-bill-unpaid-toggle")?.addEventListener("click", toggleUnpaidFilter);

    container.querySelector("#btn-refresh-bills")?.addEventListener("click", async () => {
      MedHub.api.invalidateCache("bills:");
      await self.render(container);
      MedHub.toast("All months' bills synced & refreshed!", "success");
    });

    const searchInput = container.querySelector("#bill-search-input");
    searchInput?.addEventListener("input", MedHub.debounce((e) => {
      self.searchFilter = e.target.value;
      const tbody = document.getElementById("bills-tbody");
      if (tbody) tbody.innerHTML = self.renderRows();
    }, 200));

    // Export Excel
    container.querySelector("#btn-export-bills-excel")?.addEventListener("click", () => {
      const suffix = self.selectedMonth === "ALL" ? "All_Months" : self.selectedMonth;
      const data = self.getFilteredBills().map(b => ({
        "Month": self._formatMonthLabel(self._getBillMonthKey(b), true),
        "Bill No": b.bill_no,
        "Date": b.bill_date,
        "Customer Name": b.customer_name || "",
        "Mobile": b.customer_mobile || "",
        "Doctor": b.doctor_name || "",
        "Grand Total (₹)": b.grand_total,
        "Paid Amount (₹)": b.paid_amount,
        "Due Amount (₹)": Math.max(0, b.due_amount !== undefined ? Number(b.due_amount) : (Number(b.grand_total || 0) - Number(b.paid_amount || 0))),
        "Payment Status": b.payment_status || (b.paid_amount >= b.grand_total ? "PAID" : "DUE")
      }));
      MedHub.exportToExcel(data, `Sales_Invoices_${suffix}`, "Invoices");
    });

    // Export PDF
    container.querySelector("#btn-export-bills-pdf")?.addEventListener("click", () => {
      const suffix = self.selectedMonth === "ALL" ? "All_Months" : self.selectedMonth;
      MedHub.exportToPdf("printable-bills-table", `Invoices_Report_${suffix}`);
    });

    // Unlock / Lock Bill Edit Options (scoped strictly to Invoices section)
    container.querySelector("#btn-unlock-invoice-edit")?.addEventListener("click", async () => {
      const ok = await MedHub.api.promptUnlockEditMode("Invoice Edit Option", "invoices");
      if (ok) self.render(container);
    });

    container.querySelector("#btn-lock-invoice-edit")?.addEventListener("click", () => {
      MedHub.api.lockEditSession("invoices");
      MedHub.toast("Invoice edit option is now hidden and locked.", "info");
      self.render(container);
    });

    // View / Print & Edit Invoice (deduplicated across re-renders)
    if (this._containerClickHandler) container.removeEventListener?.("click", this._containerClickHandler);
    this._containerClickHandler = async (e) => {
      if (self._bindToken !== bindToken) return;
      if (e.target.closest("#btn-unlock-bills-kpi")) {
        const ok = await MedHub.api.promptUnlockEditMode("Invoices & Monthly Financial Summary", "invoices");
        if (ok) self.render(container);
        return;
      }
      if (e.target.closest("#bills-kpi-unpaid-card")) {
        toggleUnpaidFilter();
        return;
      }
      const viewBtn = e.target.closest(".btn-view-invoice");
      if (viewBtn) {
        const id = viewBtn.dataset.id;
        const bill = self.billsList.find(b => String(b.id) === String(id) || String(b.bill_no) === String(id));
        if (bill) {
          MedHub.billing.showInvoiceModal(bill);
        } else {
          MedHub.toast("Invoice details nahi mili", "warning");
        }
        return;
      }

      const returnBtn = e.target.closest(".btn-return-invoice");
      if (returnBtn) {
        const id = returnBtn.dataset.id;
        const bill = self.billsList.find(b => String(b.id) === String(id) || String(b.bill_no) === String(id));
        if (bill) {
          if (!(await MedHub.api.requireEditSecurityAuth(`Sales Return for Invoice #${bill.bill_no}`, "invoices"))) return;
          self.openSalesReturnModal(bill);
        } else {
          MedHub.toast("Invoice return karne ke liye data nahi mila", "warning");
        }
        return;
      }

      const editBtn = e.target.closest(".btn-edit-invoice");
      if (editBtn) {
        const id = editBtn.dataset.id;
        const bill = self.billsList.find(b => String(b.id) === String(id) || String(b.bill_no) === String(id));
        if (bill) {
          if (!(await MedHub.api.requireEditSecurityAuth(`Edit Invoice #${bill.bill_no}`, "invoices"))) return;
          if (MedHub.billing && typeof MedHub.billing.loadBillForEdit === "function") {
            MedHub.billing.loadBillForEdit(bill);
          } else {
            self.openEditInvoiceModal(bill);
          }
        } else {
          MedHub.toast("Invoice edit karne ke liye data nahi mila", "warning");
        }
        return;
      }

      const deleteBtn = e.target.closest(".btn-delete-invoice");
      if (deleteBtn) {
        const id = deleteBtn.dataset.id;
        const bill = self.billsList.find(b => String(b.id) === String(id) || String(b.bill_no) === String(id));
        if (!bill) {
          MedHub.toast("Invoice delete karne ke liye data nahi mila", "warning");
          return;
        }
        if (!(await MedHub.api.requireEditSecurityAuth(`Delete Invoice #${bill.bill_no}`, "invoices"))) return;
        const okConfirm = await MedHub.confirm(
          `Kya aap Invoice #${bill.bill_no} (${bill.customer_name || "Walk-in Customer"}, ${MedHub.rupee(bill.grand_total)}) ko permanently delete karna chahte hain? Stock automatically restore ho jayega.`,
          { confirmText: "Yes, Delete Bill" }
        );
        if (!okConfirm) return;
        await MedHub.api.deleteBill(bill.id || bill.bill_no);
        self.billsList = await MedHub.api.getBills();
        self.updateStatsAndTable();
        MedHub.toast(`Invoice #${bill.bill_no} permanently delete ho gaya aur stock restore ho gaya.`, "success");
      }
    };
    container.addEventListener("click", this._containerClickHandler);
  },

  // ==========================================================================
  // SALES RETURN & REVISED BILL GENERATOR (Returns Stock + Generates New Bill)
  // ==========================================================================
  calculateSalesReturnBreakdown(bill, returnQtyMap = {}) {
    const rawItems = (bill?.items && bill.items.length) ? bill.items : (bill?.bill_items || []);
    const origSub = rawItems.reduce((s, it) => s + (Number(it.line_total) || ((Number(it.quantity) || 0) * (Number(it.rate) || 0) * (1 - (Number(it.discount_percent ?? it.discount ?? 0) / 100)))), 0);
    const origDisc = Math.max(0, Number(bill?.discount) || 0);
    const origGst = Math.max(0, Number(bill?.gst_amount) || 0);
    const origGrand = Math.max(0, Number(bill?.grand_total ?? (origSub - origDisc + origGst)) || 0);
    const origPaid = Math.max(0, Number(bill?.paid_amount) || 0);

    const returnedItems = [];
    const keptItems = [];
    let returnedSub = 0;
    let keptSub = 0;
    let totalReturnQty = 0;

    rawItems.forEach((it, idx) => {
      const billedQty = Math.max(0, Number(it.quantity) || 0);
      const reqRet = Math.min(billedQty, Math.max(0, Number(returnQtyMap[idx] ?? 0) || 0));
      const keptQty = Number(Math.max(0, billedQty - reqRet).toFixed(4));
      const rate = Number(it.rate) || 0;
      const discPct = Math.min(100, Math.max(0, Number(it.discount_percent ?? it.discount ?? 0)));
      const origLine = Number(it.line_total !== undefined && it.line_total !== null
        ? Number(it.line_total)
        : (billedQty * rate * (1 - discPct / 100)));
      const unitNet = billedQty > 0 ? (origLine / billedQty) : (rate * (1 - discPct / 100));
      const retAmt = Number((reqRet * unitNet).toFixed(2));
      const keptAmt = Number((keptQty * unitNet).toFixed(2));

      if (reqRet > 0) {
        totalReturnQty = Number((totalReturnQty + reqRet).toFixed(4));
        returnedSub += retAmt;
        returnedItems.push({
          ...it,
          quantity: reqRet,
          return_qty: reqRet,
          return_amount: retAmt
        });
      }
      if (keptQty > 0) {
        keptSub += keptAmt;
        keptItems.push({
          ...it,
          quantity: keptQty,
          line_total: keptAmt
        });
      }
    });

    const ratioKept = origSub > 0 ? Math.min(1, Math.max(0, keptSub / origSub)) : (keptItems.length ? 1 : 0);
    const newDisc = Number((origDisc * ratioKept).toFixed(2));
    const newGst = Number((origGst * ratioKept).toFixed(2));
    const newGrand = keptItems.length > 0 ? Math.max(0, Number((keptSub - newDisc + newGst).toFixed(2))) : 0;
    const returnAmount = Math.max(0, Number((origGrand - newGrand).toFixed(2)));
    const newPaid = keptItems.length > 0 ? Math.min(origPaid, newGrand) : 0;
    const refundAmount = Math.max(0, Number((origPaid - newPaid).toFixed(2)));
    const balanceDue = Math.max(0, Number((newGrand - newPaid).toFixed(2)));

    return {
      returnedItems,
      keptItems,
      totalReturnQty,
      returnedSub: Number(returnedSub.toFixed(2)),
      keptSub: Number(keptSub.toFixed(2)),
      newDisc,
      newGst,
      newGrand,
      returnAmount,
      origGrand,
      origPaid,
      newPaid,
      refundAmount,
      balanceDue
    };
  },

  openSalesReturnModal(bill) {
    const modalWrap = document.getElementById("edit-invoice-modal-wrap");
    if (!modalWrap || !bill) return;
    const self = this;
    const rawItems = (bill.items && bill.items.length) ? bill.items : (bill.bill_items || []);
    const returnQtyMap = {};
    rawItems.forEach((_it, idx) => { returnQtyMap[idx] = 0; });

    modalWrap.innerHTML = `
      <div class="modal-overlay" id="sr-modal-overlay">
        <div class="modal-box" style="max-width: 920px; width: 95vw; max-height: 92vh; display: flex; flex-direction: column;">
          <div class="modal-header-dialog" style="background: #fef2f2; border-bottom: 1.5px solid #fecaca;">
            <div>
              <h3 class="modal-dialog-title" style="color: #991b1b; margin: 0;">↩ Customer Sales Return — Bill #${bill.bill_no}</h3>
              <p style="margin: 3px 0 0; font-size: 12px; color: #7f1d1d;">
                Customer: <strong>${bill.customer_name || "Walk-in Customer"}</strong> • Paid: <strong>${MedHub.rupee(bill.paid_amount || 0)}</strong> • Returned qty auto-adds to Stock &amp; generates revised bill
              </p>
            </div>
            <button type="button" class="btn-dialog-close" id="btn-close-sr-modal">${MedHub.icons.close}</button>
          </div>

          <div class="modal-dialog-body" style="padding: 18px 22px; overflow-y: auto;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
              <strong style="font-size: 13px; color: var(--black-deep);">Select Medicines &amp; Quantities to Return</strong>
              <div style="display: flex; gap: 8px;">
                <button type="button" class="btn-outline-sm" id="btn-sr-return-all">↩ Return All Items</button>
                <button type="button" class="btn-outline-sm" id="btn-sr-reset">↺ Reset</button>
              </div>
            </div>

            <div style="border: 1px solid var(--cream-border); border-radius: 8px; overflow-x: auto;">
              <table class="data-table" style="font-size: 12.5px;">
                <thead>
                  <tr style="background: #f8fafc;">
                    <th>Medicine</th>
                    <th>Batch</th>
                    <th style="text-align: center;">Billed Qty</th>
                    <th style="text-align: right;">Rate</th>
                    <th style="text-align: center;">Dis%</th>
                    <th style="width: 115px; text-align: center; color: #b91c1c;">Return Qty</th>
                    <th style="text-align: center;">Kept Qty</th>
                    <th style="text-align: right;">Return Amt</th>
                    <th style="text-align: right;">New Line Amt</th>
                  </tr>
                </thead>
                <tbody id="sr-items-tbody"></tbody>
              </table>
            </div>

            <div class="form-group" style="margin-top: 12px;">
              <label class="form-label">Return Reason / Notes</label>
              <input type="text" id="sr-notes" class="input-field" placeholder="e.g. Patient returned unused strips, doctor changed medicine..." />
            </div>

            <div class="pur-summary-banner" id="sr-summary-box" style="margin-top: 14px;">
              <div class="pur-summary-stat">
                <span class="pur-stat-label">Returned to Stock</span>
                <span class="pur-stat-val" style="color: #059669;" id="sr-sum-qty">+0 tabs</span>
              </div>
              <div class="pur-summary-stat">
                <span class="pur-stat-label">Return Credit</span>
                <span class="pur-stat-val" style="color: #dc2626;" id="sr-sum-ret-amt">-₹0.00</span>
              </div>
              <div class="pur-summary-stat">
                <span class="pur-stat-label">New Bill Total</span>
                <span class="pur-stat-val" style="color: #1d4ed8;" id="sr-sum-new-total">${MedHub.rupee(bill.grand_total || 0)}</span>
              </div>
              <div class="pur-summary-stat">
                <span class="pur-stat-label" id="sr-sum-settle-lbl">Refund / Balance</span>
                <span class="pur-stat-val" id="sr-sum-settle-val">₹0.00</span>
              </div>
            </div>

            <div class="modal-dialog-footer" style="margin-top: 18px; display: flex; justify-content: flex-end; gap: 10px;">
              <button type="button" class="btn-dialog-cancel" id="btn-cancel-sr-modal">Cancel</button>
              <button type="button" class="btn-outline" id="btn-sr-save-only">Save Return &amp; Update Stock</button>
              <button type="button" class="btn-dialog-save" id="btn-sr-save-print" style="background: #2563eb !important; color: #fff !important;">
                💾 Confirm Return &amp; Generate New Bill (Print)
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    const tbody = document.getElementById("sr-items-tbody");
    const closeModal = () => { modalWrap.innerHTML = ""; };
    document.getElementById("btn-close-sr-modal")?.addEventListener("click", closeModal);
    document.getElementById("btn-cancel-sr-modal")?.addEventListener("click", closeModal);

    const renderReturnRows = () => {
      if (!tbody) return;
      tbody.innerHTML = rawItems.map((it, idx) => {
        const billed = Math.max(0, Number(it.quantity) || 0);
        const retVal = Math.min(billed, Math.max(0, Number(returnQtyMap[idx] ?? 0) || 0));
        const kept = Number(Math.max(0, billed - retVal).toFixed(4));
        const rate = Number(it.rate) || 0;
        const disc = Number(it.discount_percent ?? it.discount ?? 0);
        const origLine = Number(it.line_total ?? (billed * rate * (1 - disc / 100)));
        const unitNet = billed > 0 ? (origLine / billed) : 0;
        const pStr = it.pack_size || "1x10";
        const billedFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(billed, pStr, it).shortText : String(billed);
        const keptFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(kept, pStr, it).shortText : String(kept);
        const retFmt = retVal > 0 && MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(retVal, pStr, it).shortText : "";
        return `
          <tr>
            <td><strong>${it.medicine_name || it.name}</strong><div style="font-size:10px;color:#64748b;">${pStr}</div></td>
            <td><code>${it.batch_no || "—"}</code></td>
            <td style="text-align: center; font-weight: 700;">${billedFmt}</td>
            <td style="text-align: right;">₹${rate.toFixed(2)}</td>
            <td style="text-align: center;">${disc}%</td>
            <td style="text-align: center;">
              <input type="number" class="input-field sr-ret-qty-input" data-idx="${idx}" min="0" max="${billed}" step="1" value="${retVal}" style="width: 82px; text-align: center; font-weight: 800; color: #b91c1c; padding: 4px 6px;" />
              <div class="sr-ret-hint" style="font-size:10px;color:#b91c1c;font-weight:700;">${retFmt}</div>
            </td>
            <td style="text-align: center; font-weight: 700; color: #1d4ed8;">${keptFmt}</td>
            <td style="text-align: right; color: #dc2626; font-weight: 700;">-${MedHub.rupee(retVal * unitNet)}</td>
            <td style="text-align: right; font-weight: 700;">${MedHub.rupee(kept * unitNet)}</td>
          </tr>
        `;
      }).join("");
      updateReturnSummary();
    };

    const updateReturnSummary = () => {
      const calc = self.calculateSalesReturnBreakdown(bill, returnQtyMap);
      const qEl = document.getElementById("sr-sum-qty");
      const rEl = document.getElementById("sr-sum-ret-amt");
      const tEl = document.getElementById("sr-sum-new-total");
      const sLbl = document.getElementById("sr-sum-settle-lbl");
      const sVal = document.getElementById("sr-sum-settle-val");
      if (qEl) qEl.innerText = `+${calc.totalReturnQty} tabs/units`;
      if (rEl) rEl.innerText = `-${MedHub.rupee(calc.returnAmount)}`;
      if (tEl) tEl.innerText = MedHub.rupee(calc.newGrand);
      if (sLbl && sVal) {
        if (calc.refundAmount > 0) {
          sLbl.innerText = "Refund to Customer";
          sVal.style.color = "#059669";
          sVal.innerText = MedHub.rupee(calc.refundAmount);
        } else {
          sLbl.innerText = "Remaining Balance Due";
          sVal.style.color = calc.balanceDue > 0 ? "#dc2626" : "#0f172a";
          sVal.innerText = MedHub.rupee(calc.balanceDue);
        }
      }
      return calc;
    };

    tbody?.addEventListener("input", (ev) => {
      const inp = ev.target.closest(".sr-ret-qty-input");
      if (!inp) return;
      const idx = Number(inp.dataset.idx);
      const billed = Math.max(0, Number(rawItems[idx]?.quantity) || 0);
      let v = Math.max(0, Number(inp.value) || 0);
      if (v > billed) {
        v = billed;
        inp.value = billed;
      }
      returnQtyMap[idx] = v;
      const row = inp.closest("tr");
      const rate = Number(rawItems[idx]?.rate) || 0;
      const disc = Number(rawItems[idx]?.discount_percent ?? rawItems[idx]?.discount ?? 0);
      const origLine = Number(rawItems[idx]?.line_total ?? (billed * rate * (1 - disc / 100)));
      const unitNet = billed > 0 ? (origLine / billed) : 0;
      const kept = Math.max(0, Number((billed - v).toFixed(4)));
      const pStr = rawItems[idx]?.pack_size || "1x10";
      const keptFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(kept, pStr, rawItems[idx] || "").shortText : String(kept);
      const retHintTxt = v > 0 && MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(v, pStr, rawItems[idx] || "").shortText : "";
      if (row) {
        const hintEl = row.querySelector(".sr-ret-hint");
        if (hintEl) hintEl.textContent = retHintTxt;
        const tds = row.querySelectorAll("td");
        if (tds[6]) tds[6].innerText = keptFmt;
        if (tds[7]) tds[7].innerText = `-${MedHub.rupee(v * unitNet)}`;
        if (tds[8]) tds[8].innerText = MedHub.rupee(kept * unitNet);
      }
      updateReturnSummary();
    });

    document.getElementById("btn-sr-return-all")?.addEventListener("click", () => {
      rawItems.forEach((it, idx) => { returnQtyMap[idx] = Math.max(0, Number(it.quantity) || 0); });
      renderReturnRows();
    });

    document.getElementById("btn-sr-reset")?.addEventListener("click", () => {
      rawItems.forEach((_it, idx) => { returnQtyMap[idx] = 0; });
      renderReturnRows();
    });

    const handleConfirmReturn = async (printNewBill = true) => {
      const calc = updateReturnSummary();
      if (calc.totalReturnQty <= 0 || !calc.returnedItems.length) {
        MedHub.toast("Kripya kam se kam 1 medicine ki Return Qty darj karein.", "warning");
        return;
      }

      const btnPrint = document.getElementById("btn-sr-save-print");
      const btnOnly = document.getElementById("btn-sr-save-only");
      if (btnPrint) { btnPrint.disabled = true; if (printNewBill) btnPrint.innerText = "Processing Return..."; }
      if (btnOnly) { btnOnly.disabled = true; if (!printNewBill) btnOnly.innerText = "Processing..."; }

      const notesVal = document.getElementById("sr-notes")?.value.trim() || "";
      const res = await MedHub.api.processBillSalesReturn(bill, {
        returnedItems: calc.returnedItems,
        keptItems: calc.keptItems,
        subtotal: calc.keptSub,
        discount: calc.newDisc,
        gstAmount: calc.newGst,
        grandTotal: calc.newGrand,
        paidAmount: calc.newPaid,
        returnAmount: calc.returnAmount,
        refundAmount: calc.refundAmount,
        notes: notesVal
      });

      if (res && res.newBill) {
        closeModal();
        self.billsList = await MedHub.api.getBills();
        self.updateStatsAndTable();
        MedHub.toast(
          calc.keptItems.length > 0
            ? `Return done! +${calc.returnedQty} stock restored & New Revised Bill #${res.newBill.bill_no} generated.`
            : `Full return done! +${calc.returnedQty} stock restored (Refund ${MedHub.rupee(calc.refundAmount)}).`,
          "success"
        );
        if (printNewBill && MedHub.billing?.showInvoiceModal) {
          MedHub.billing.showInvoiceModal(res.newBill);
        }
      } else {
        MedHub.toast("Sales Return process karne me samasya aayi", "error");
        if (btnPrint) { btnPrint.disabled = false; btnPrint.innerText = "💾 Confirm Return & Generate New Bill (Print)"; }
        if (btnOnly) { btnOnly.disabled = false; btnOnly.innerText = "Save Return & Update Stock"; }
      }
    };

    document.getElementById("btn-sr-save-print")?.addEventListener("click", () => handleConfirmReturn(true));
    document.getElementById("btn-sr-save-only")?.addEventListener("click", () => handleConfirmReturn(false));

    renderReturnRows();
  },

  // ==========================================================================
  // FULL INVOICE & BILL EDITING MODAL (Customer, Doctor, Line Items, GST, Dues)
  // ==========================================================================
  openEditInvoiceModal(bill) {
    const modalWrap = document.getElementById("edit-invoice-modal-wrap");
    if (!modalWrap) return;
    const self = this;

    // Clone items so canceling doesn't mutate original bill
    const editableItems = (bill.items && bill.items.length ? bill.items : (bill.bill_items || [])).map(it => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const rate = Number(it.rate) || 0;
      const discPct = Number(it.discount_percent ?? it.discount ?? 0);
      const gstPct = Number(it.gst_percent) || 0;
      const lineTotal = Number(it.line_total) || Math.max(0, (qty * rate) * (1 - discPct / 100));
      return {
        medicine_id: it.medicine_id || null,
        batch_id: it.batch_id || null,
        medicine_name: it.medicine_name || it.name || "Medicine",
        name: it.medicine_name || it.name || "Medicine",
        batch_no: it.batch_no || "BT-01",
        expiry_date: it.expiry_date || "",
        pack_size: it.pack_size || "1x10",
        drug_schedule: it.drug_schedule || "General (OTC / Non-Rx)",
        salt_composition: it.salt_composition || "",
        quantity: qty,
        rate,
        discount_percent: discPct,
        gst_percent: gstPct,
        line_total: Number(lineTotal.toFixed(2))
      };
    });

    const billDiscountInit = Number(bill.discount) || 0;
    const billPaidInit = Number(bill.paid_amount) || 0;
    const payModeInit = (bill.payment_mode || "CASH").toUpperCase();

    modalWrap.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-box" style="max-width: 960px; width: 96%; max-height: 92vh; display: flex; flex-direction: column;">
          <div class="modal-header-dialog">
            <h3 class="modal-dialog-title">✏️ Edit Invoice / Bill #${bill.bill_no}</h3>
            <button type="button" class="btn-dialog-close" id="btn-close-edit-bill">${MedHub.icons.close}</button>
          </div>

          <form id="edit-invoice-form" class="modal-dialog-body" style="padding: 18px 22px; overflow-y: auto;">
            <!-- CUSTOMER & DOCTOR DETAILS -->
            <div class="form-row-3">
              <div class="form-group">
                <label class="form-label">Patient / Customer Name <span class="req">*</span></label>
                <input type="text" id="eb-cust-name" class="input-field" placeholder="Enter the patient name" value="${(bill.customer_name || "").replace(/"/g, "&quot;")}" required />
              </div>
              <div class="form-group">
                <label class="form-label">Mobile Number</label>
                <input type="tel" id="eb-cust-mobile" class="input-field" maxlength="10" placeholder="10-digit mobile" value="${bill.customer_mobile || ""}" />
              </div>
              <div class="form-group">
                <label class="form-label">Patient Address</label>
                <input type="text" id="eb-cust-address" class="input-field" placeholder="Address / City" value="${(bill.patient_address || "").replace(/"/g, "&quot;")}" />
              </div>
            </div>

            <div class="form-row-3" style="margin-top: 12px;">
              <div class="form-group">
                <label class="form-label">Prescribing Doctor</label>
                <input type="text" id="eb-doc-name" class="input-field" placeholder="Enter the doctor name" value="${(bill.doctor_name || "").replace(/"/g, "&quot;")}" />
              </div>
              <div class="form-group">
                <label class="form-label">Doctor Hospital / Address</label>
                <input type="text" id="eb-doc-hosp" class="input-field" placeholder="Clinic / Hospital" value="${(bill.doctor_hospital || "").replace(/"/g, "&quot;")}" />
              </div>
              <div class="form-group">
                <label class="form-label">Payment Mode</label>
                <select id="eb-pay-mode" class="input-field select-field">
                  <option value="CASH" ${payModeInit === "CASH" ? "selected" : ""}>Cash</option>
                  <option value="UPI" ${payModeInit === "UPI" ? "selected" : ""}>UPI / QR</option>
                  <option value="CARD" ${payModeInit === "CARD" ? "selected" : ""}>Card</option>
                  <option value="CREDIT" ${payModeInit === "CREDIT" ? "selected" : ""}>Udhaar / Credit</option>
                </select>
              </div>
            </div>

            <!-- ADD MEDICINE SEARCH BAR INSIDE EDIT MODAL -->
            <div style="margin-top: 16px; position: relative; background: #f8fafc; padding: 10px 12px; border-radius: 8px; border: 1.5px solid var(--cream-border);">
              <label class="form-label" style="margin-bottom: 6px; display: block;">+ Add Another Medicine to This Bill</label>
              <div class="search-input-wrap-sm" style="width: 100%; max-width: none;">
                <span class="search-icon">${MedHub.icons.search}</span>
                <input type="text" id="eb-add-med-search" placeholder="Type medicine name / salt to add..." autocomplete="off" />
              </div>
              <div id="eb-add-med-dropdown" class="medicine-dropdown-results" style="display: none; position: absolute; left: 12px; right: 12px; top: 72px; z-index: 3000;"></div>
            </div>

            <!-- EDITABLE LINE ITEMS TABLE -->
            <div class="table-wrap" style="margin-top: 14px; border: 1.5px solid var(--cream-border); border-radius: 8px;">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width: 30px;">#</th>
                    <th>Medicine</th>
                    <th>Batch</th>
                    <th>Exp</th>
                    <th style="width: 75px;">Qty</th>
                    <th style="width: 95px;">MRP (₹)</th>
                    <th style="width: 72px;">Dis %</th>
                    <th style="width: 72px;">GST %</th>
                    <th style="text-align: right;">Total (₹)</th>
                    <th style="width: 44px;"></th>
                  </tr>
                </thead>
                <tbody id="eb-items-tbody"></tbody>
              </table>
            </div>

            <!-- TOTALS & PAYMENT RECONCILIATION -->
            <div style="margin-top: 16px; display: grid; grid-template-columns: 1.2fr 1fr; gap: 16px; align-items: start;">
              <div class="form-group">
                <label class="form-label">Notes / Edit Remarks</label>
                <textarea id="eb-notes" class="textarea-field" rows="3" placeholder="Optional bill notes or correction reason...">${bill.notes || ""}</textarea>
              </div>

              <div style="background: #fdf8f0; border: 1.5px solid var(--cream-border-dark); border-radius: 10px; padding: 14px;">
                <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 8px;">
                  <span>Items Subtotal:</span>
                  <strong id="eb-subtotal-val">₹0.00</strong>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; font-size: 13px; margin-bottom: 8px;">
                  <span>Extra Discount (₹):</span>
                  <input type="number" step="0.01" min="0" id="eb-discount" class="input-inline" style="width: 95px; text-align: right;" value="${billDiscountInit}" />
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; font-size: 13px; margin-bottom: 8px;">
                  <span>GST Amount (₹):</span>
                  <input type="number" step="0.01" min="0" id="eb-gst-amt" class="input-inline" style="width: 95px; text-align: right;" value="${Number(bill.gst_amount) || 0}" />
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 16px; font-weight: 800; border-top: 1.5px solid var(--cream-border-dark); padding-top: 8px; margin-top: 6px; margin-bottom: 10px;">
                  <span>Grand Total:</span>
                  <span id="eb-grand-total-val" style="color: #1d4ed8;">₹0.00</span>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; font-size: 13px; margin-bottom: 8px;">
                  <span>Paid Amount (₹):</span>
                  <div style="display: flex; gap: 6px; align-items: center;">
                    <button type="button" class="btn-cat-mini" id="btn-eb-full-paid" title="Mark Full Paid">Full</button>
                    <input type="number" step="0.01" min="0" id="eb-paid-amt" class="input-inline" style="width: 95px; text-align: right; font-weight: 700;" value="${billPaidInit}" />
                  </div>
                </div>
                <div style="display: flex; justify-content: space-between; font-size: 13.5px; font-weight: 700;">
                  <span>Balance Due:</span>
                  <span id="eb-due-val" style="color: #dc2626;">₹0.00</span>
                </div>
              </div>
            </div>

            <div class="modal-dialog-footer" style="margin-top: 20px; display: flex; justify-content: flex-end; gap: 10px;">
              <button type="button" class="btn-dialog-cancel" id="btn-cancel-edit-bill">Cancel</button>
              <button type="submit" class="btn-dialog-save" id="btn-save-edit-bill">Save Invoice Changes 💾</button>
              <button type="button" class="btn-primary" id="btn-save-print-edit-bill" style="background: #1d4ed8 !important;">
                ${MedHub.icons.print} Save & Print
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    const closeModal = () => { modalWrap.innerHTML = ""; };
    document.getElementById("btn-close-edit-bill")?.addEventListener("click", closeModal);
    document.getElementById("btn-cancel-edit-bill")?.addEventListener("click", closeModal);

    const tbody = document.getElementById("eb-items-tbody");
    const discInput = document.getElementById("eb-discount");
    const gstInput = document.getElementById("eb-gst-amt");
    const paidInput = document.getElementById("eb-paid-amt");
    const subEl = document.getElementById("eb-subtotal-val");
    const grandEl = document.getElementById("eb-grand-total-val");
    const dueEl = document.getElementById("eb-due-val");

    const computeSummary = () => {
      const subtotal = editableItems.reduce((sum, it) => sum + (Number(it.line_total) || 0), 0);
      const disc = Number(discInput?.value) || 0;
      const gstAmt = Number(gstInput?.value) || 0;
      const grand = Math.max(0, Number((subtotal - disc + gstAmt).toFixed(2)));
      const paid = Math.max(0, Number(paidInput?.value) || 0);
      const due = Math.max(0, Number((grand - paid).toFixed(2)));

      if (subEl) subEl.innerText = MedHub.rupee(subtotal);
      if (grandEl) grandEl.innerText = MedHub.rupee(grand);
      if (dueEl) {
        dueEl.innerText = MedHub.rupee(due);
        dueEl.style.color = due > 0 ? "#dc2626" : "#16a34a";
      }
      return { subtotal: Number(subtotal.toFixed(2)), disc, gstAmt, grand, paid, due };
    };

    const renderEditableRows = () => {
      if (!tbody) return;
      if (!editableItems.length) {
        tbody.innerHTML = `<tr><td colspan="10" class="table-empty">Bill me kam se kam 1 medicine honi chahiye. Upar search karke add karein.</td></tr>`;
        computeSummary();
        return;
      }
      tbody.innerHTML = editableItems.map((it, idx) => `
        <tr data-idx="${idx}">
          <td>${idx + 1}</td>
          <td><strong>${it.medicine_name}</strong></td>
          <td><input type="text" class="input-inline eb-batch-inp" data-idx="${idx}" value="${it.batch_no || ""}" style="width: 82px;" /></td>
          <td class="cell-nowrap">${MedHub.renderMonthYearPicker("", it.expiry_date || "", { compact: true, mmClass: "eb-exp-mm", yyClass: "eb-exp-yy", dataIdx: idx })}</td>
          <td><input type="number" min="1" class="input-inline eb-qty-inp" data-idx="${idx}" value="${it.quantity}" style="width: 60px; text-align: center;" /></td>
          <td><input type="number" step="0.01" min="0" class="input-inline eb-rate-inp" data-idx="${idx}" value="${Number(it.rate).toFixed(2)}" style="width: 80px; text-align: right;" /></td>
          <td><input type="number" step="0.1" min="0" max="100" class="input-inline eb-disc-inp" data-idx="${idx}" value="${it.discount_percent || 0}" style="width: 58px; text-align: right;" /></td>
          <td><input type="number" step="0.1" min="0" max="28" class="input-inline eb-gst-inp" data-idx="${idx}" value="${it.gst_percent || 0}" style="width: 58px; text-align: right;" /></td>
          <td style="text-align: right;"><strong class="eb-row-total" data-idx="${idx}">₹${Number(it.line_total).toFixed(2)}</strong></td>
          <td style="text-align: center;">
            <button type="button" class="btn-action-delete eb-remove-row" data-idx="${idx}" title="Remove item">🗑️</button>
          </td>
        </tr>
      `).join("");
      computeSummary();
    };

    renderEditableRows();

    // Row input updates
    tbody?.addEventListener("input", (e) => {
      const idx = Number(e.target.dataset.idx);
      if (isNaN(idx) || !editableItems[idx]) return;
      const item = editableItems[idx];

      if (e.target.classList.contains("eb-batch-inp")) {
        item.batch_no = e.target.value.trim();
      } else if (e.target.classList.contains("eb-qty-inp")) {
        item.quantity = Math.max(1, parseInt(e.target.value, 10) || 1);
      } else if (e.target.classList.contains("eb-rate-inp")) {
        item.rate = Math.max(0, parseFloat(e.target.value) || 0);
      } else if (e.target.classList.contains("eb-disc-inp")) {
        item.discount_percent = Math.min(100, Math.max(0, parseFloat(e.target.value) || 0));
      } else if (e.target.classList.contains("eb-gst-inp")) {
        item.gst_percent = Math.max(0, parseFloat(e.target.value) || 0);
      }

      const gross = item.quantity * item.rate;
      item.line_total = Number(Math.max(0, gross - (gross * (item.discount_percent / 100))).toFixed(2));
      const rowTotalEl = tbody.querySelector(`.eb-row-total[data-idx="${idx}"]`);
      if (rowTotalEl) rowTotalEl.innerText = `₹${item.line_total.toFixed(2)}`;
      computeSummary();
    });

    tbody?.addEventListener("change", (e) => {
      const idx = Number(e.target.dataset.idx);
      if (isNaN(idx) || !editableItems[idx]) return;
      if (e.target.classList.contains("eb-exp-mm") || e.target.classList.contains("eb-exp-yy")) {
        const row = e.target.closest("tr");
        const mm = row?.querySelector(".eb-exp-mm")?.value?.trim() || "";
        const yy = row?.querySelector(".eb-exp-yy")?.value?.trim() || "";
        if (mm && yy) {
          editableItems[idx].expiry_date = `${yy}-${mm}`;
        }
      }
    });

    tbody?.addEventListener("click", (e) => {
      const rmBtn = e.target.closest(".eb-remove-row");
      if (rmBtn) {
        const idx = Number(rmBtn.dataset.idx);
        editableItems.splice(idx, 1);
        renderEditableRows();
      }
    });

    discInput?.addEventListener("input", computeSummary);
    gstInput?.addEventListener("input", computeSummary);
    paidInput?.addEventListener("input", computeSummary);

    document.getElementById("btn-eb-full-paid")?.addEventListener("click", () => {
      const { grand } = computeSummary();
      if (paidInput) paidInput.value = grand.toFixed(2);
      computeSummary();
    });

    // Search & add medicine inside Edit Bill Modal
    const medSearchInp = document.getElementById("eb-add-med-search");
    const medDrop = document.getElementById("eb-add-med-dropdown");
    let foundMeds = [];

    medSearchInp?.addEventListener("input", MedHub.debounce(async (e) => {
      const q = e.target.value.trim();
      if (!q) {
        if (medDrop) medDrop.style.display = "none";
        return;
      }
      foundMeds = await MedHub.api.searchMedicines(q);
      if (!foundMeds.length) {
        medDrop.innerHTML = `<div class="dropdown-empty">Koi medicine nahi mili "${q}" ke liye</div>`;
        medDrop.style.display = "block";
        return;
      }
      medDrop.innerHTML = foundMeds.slice(0, 12).map((m, i) => `
        <div class="dropdown-item eb-pick-med" data-idx="${i}">
          <div class="dd-item-main">
            <strong>${m.name}</strong>
            <span class="dd-company">${m.company || ""}</span>
          </div>
          <div class="dd-item-meta">
            <span>Stock: <strong>${m.available_qty || 0}</strong></span>
            <span>MRP: ₹${Number(m.selling_rate || m.mrp || 0).toFixed(2)}</span>
          </div>
        </div>
      `).join("");
      medDrop.style.display = "block";
    }, 200));

    medDrop?.addEventListener("click", async (e) => {
      const row = e.target.closest(".eb-pick-med");
      if (!row) return;
      const med = foundMeds[Number(row.dataset.idx)];
      if (!med) return;

      const batches = await MedHub.api.getBatches(med.id);
      const chosenBatch = (batches && batches.length) ? batches[0] : null;
      const pStr = med.pack_size || "1x10";
      const pInfo = MedHub.parsePackSize ? MedHub.parsePackSize(pStr) : { unitsPerPack: 10 };
      const upp = Math.max(1, pInfo.unitsPerPack || 1);
      const stripMrp = Number(med.selling_rate || (chosenBatch ? chosenBatch.selling_price : med.mrp) || 0);
      const rate = upp > 1 ? Number((stripMrp / upp).toFixed(2)) : stripMrp;

      editableItems.push({
        medicine_id: med.id,
        batch_id: chosenBatch ? chosenBatch.id : null,
        medicine_name: med.name,
        name: med.name,
        batch_no: chosenBatch ? chosenBatch.batch_no : "BT-01",
        expiry_date: chosenBatch ? chosenBatch.expiry_date : (med.nearest_expiry || ""),
        pack_size: pStr,
        units_per_pack: upp,
        qty_unit: "tablet",
        drug_schedule: med.drug_schedule || "General (OTC / Non-Rx)",
        salt_composition: med.salt_composition || "",
        quantity: 1,
        rate,
        discount_percent: 0,
        gst_percent: Number(med.gst_percent) || 12,
        line_total: Number(rate.toFixed(2))
      });

      if (medSearchInp) medSearchInp.value = "";
      medDrop.style.display = "none";
      renderEditableRows();
    });

    const saveInvoiceChanges = async (openPrintAfter = false) => {
      if (!editableItems.length) {
        MedHub.toast("Kam se kam 1 medicine bill me add karein", "warning");
        return;
      }

      const summary = computeSummary();
      const saveBtn = document.getElementById("btn-save-edit-bill");
      const printBtn = document.getElementById("btn-save-print-edit-bill");
      if (saveBtn) { saveBtn.disabled = true; saveBtn.innerText = "Saving..."; }
      if (printBtn) { printBtn.disabled = true; }

      const updatedPayload = {
        customer_name: document.getElementById("eb-cust-name")?.value.trim() || "Walk-in Customer",
        customer_mobile: document.getElementById("eb-cust-mobile")?.value.trim() || "",
        patient_address: document.getElementById("eb-cust-address")?.value.trim() || "",
        doctor_name: document.getElementById("eb-doc-name")?.value.trim() || "",
        doctor_hospital: document.getElementById("eb-doc-hosp")?.value.trim() || "",
        payment_mode: document.getElementById("eb-pay-mode")?.value || "CASH",
        notes: document.getElementById("eb-notes")?.value.trim() || "",
        subtotal: summary.subtotal,
        discount: summary.disc,
        gst_amount: summary.gstAmt,
        grand_total: summary.grand,
        paid_amount: summary.paid,
        items: editableItems
      };

      const saved = await MedHub.api.updateBill(bill.id || bill.bill_no, updatedPayload);
      if (saved) {
        const finalSaved = { ...saved, items: Array.isArray(saved.items) && saved.items.length ? saved.items : [...editableItems] };
        closeModal();
        self.billsList = await MedHub.api.getBills();
        self.updateStatsAndTable();
        MedHub.toast(`Invoice #${bill.bill_no} successfully update ho gaya!`, "success");
        if (openPrintAfter && MedHub.billing) {
          MedHub.billing.showInvoiceModal(finalSaved);
        }
      } else {
        MedHub.toast("Invoice update karne me samasya aayi", "error");
        if (saveBtn) { saveBtn.disabled = false; saveBtn.innerText = "Save Invoice Changes 💾"; }
        if (printBtn) { printBtn.disabled = false; }
      }
    };

    document.getElementById("edit-invoice-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      saveInvoiceChanges(false);
    });

    document.getElementById("btn-save-print-edit-bill")?.addEventListener("click", () => {
      saveInvoiceChanges(true);
    });

    if (MedHub.enableEnterNavigation) {
      MedHub.enableEnterNavigation(document.getElementById("edit-invoice-form"), {
        focusSubmitOnLast: true
      });
    }
  }
};
