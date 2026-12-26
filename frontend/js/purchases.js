// ============================================================================
// MedEduHub - Purchases & Stock Inward Screen (js/purchases.js)
// Supports full medicine details (medicine name, batch, expiry, pack, purchase rate, mrp, total)
// ============================================================================

window.MedHub = window.MedHub || {};

MedHub.purchases = {
  purchasesList: [],
  medicinesList: [],
  suppliersList: [],
  selectedMonth: "",
  _userPickedMonth: false,

  _getCurrentMonthKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  },

  _getPurchaseMonthKey(p) {
    const raw = p?.purchase_date || p?.created_at || "";
    const s = String(raw || "").trim();
    if (!s) return "unknown";
    if (/^\d{4}-\d{2}(?:-\d{2})?$/.test(s)) return s.slice(0, 7);
    const dt = new Date(s);
    if (isNaN(dt.getTime())) return "unknown";
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
  },

  _formatMonthLabel(key, short = false) {
    if (!key || key === "unknown") return "Other / Undated";
    const match = String(key).match(/^(\d{4})-(\d{2})$/);
    if (!match) return String(key);
    const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
    if (isNaN(d.getTime())) return String(key);
    return d.toLocaleDateString("en-IN", { month: short ? "short" : "long", year: "numeric" });
  },

  _getMonthBuckets(list = this.purchasesList) {
    const map = new Map();
    for (const p of (list || [])) {
      const k = this._getPurchaseMonthKey(p);
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          label: this._formatMonthLabel(k, false),
          shortLabel: this._formatMonthLabel(k, true),
          totalCount: 0,
          totalAmount: 0,
          paidAmount: 0,
          unpaidAmount: 0,
          paidCount: 0,
          unpaidCount: 0
        });
      }
      const bk = map.get(k);
      const total = Math.max(0, Number(p.total_amount) || 0);
      const rawPaid = (p.paid_amount !== undefined && p.paid_amount !== null)
        ? Number(p.paid_amount)
        : (String(p.status || "").toUpperCase().includes("DUE") ? 0 : total);
      const paid = Math.max(0, Math.min(total, Number(rawPaid) || 0));
      const dues = Math.max(0, Number((total - paid).toFixed(2)));
      bk.totalCount += 1;
      bk.totalAmount = Number((bk.totalAmount + total).toFixed(2));
      bk.paidAmount = Number((bk.paidAmount + paid).toFixed(2));
      bk.unpaidAmount = Number((bk.unpaidAmount + dues).toFixed(2));
      if (dues <= 0.01) bk.paidCount += 1;
      else bk.unpaidCount += 1;
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.key === "unknown") return 1;
      if (b.key === "unknown") return -1;
      return b.key.localeCompare(a.key);
    });
  },

  _resolveSelectedMonth(buckets = null) {
    const curKey = this._getCurrentMonthKey();
    const list = Array.isArray(buckets) ? buckets : this._getMonthBuckets(this.purchasesList);
    if (!this._userPickedMonth) {
      if (!list.length || list.some(bk => bk.key === curKey)) {
        this.selectedMonth = curKey;
      } else {
        this.selectedMonth = list[0].key;
      }
    }
    if (!this.selectedMonth) this.selectedMonth = curKey;
    return this.selectedMonth;
  },

  _computeScopedSummary(scopedList = []) {
    let totalOrders = 0;
    let totalAmount = 0;
    let totalPaid = 0;
    let totalUnpaid = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    for (const p of (scopedList || [])) {
      totalOrders += 1;
      const total = Math.max(0, Number(p.total_amount) || 0);
      const rawPaid = (p.paid_amount !== undefined && p.paid_amount !== null)
        ? Number(p.paid_amount)
        : (String(p.status || "").toUpperCase().includes("DUE") ? 0 : total);
      const paid = Math.max(0, Math.min(total, Number(rawPaid) || 0));
      const dues = Math.max(0, Number((total - paid).toFixed(2)));
      totalAmount = Number((totalAmount + total).toFixed(2));
      totalPaid = Number((totalPaid + paid).toFixed(2));
      totalUnpaid = Number((totalUnpaid + dues).toFixed(2));
      if (dues <= 0.01) paidCount += 1;
      else unpaidCount += 1;
    }
    return { totalOrders, totalAmount, totalPaid, totalUnpaid, paidCount, unpaidCount };
  },

  _buildMonthControlsHtml() {
    const curKey = this._getCurrentMonthKey();
    const buckets = this._getMonthBuckets(this.purchasesList);
    if (!buckets.some(bk => bk.key === curKey)) {
      buckets.unshift({
        key: curKey,
        label: this._formatMonthLabel(curKey, false),
        shortLabel: this._formatMonthLabel(curKey, true),
        totalCount: 0,
        totalAmount: 0,
        paidAmount: 0,
        unpaidAmount: 0,
        paidCount: 0,
        unpaidCount: 0
      });
    }
    const selMonth = this._resolveSelectedMonth(buckets);
    const allCount = (this.purchasesList || []).length;
    const pills = `
      ${buckets.map(bk => `
        <button type="button" class="tab-pill ${selMonth === bk.key ? "active" : ""}" data-month="${bk.key}">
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
          ${bk.label}${bk.key === curKey ? " (Current)" : ""} (${bk.totalCount} orders)
        </option>
      `).join("")}
      <option value="ALL" ${selMonth === "ALL" ? "selected" : ""}>All Months (${allCount})</option>
    `;
    return { pills, selectOpts, buckets, selMonth };
  },

  getFilteredPurchases() {
    const buckets = this._getMonthBuckets(this.purchasesList);
    const selMonth = this._resolveSelectedMonth(buckets);
    let list = Array.isArray(this.purchasesList) ? [...this.purchasesList] : [];
    if (selMonth && selMonth !== "ALL") {
      list = list.filter(p => this._getPurchaseMonthKey(p) === selMonth);
    }
    list.sort((a, b) => {
      const ka = this._getPurchaseMonthKey(a);
      const kb = this._getPurchaseMonthKey(b);
      if (ka !== kb) {
        if (ka === "unknown") return 1;
        if (kb === "unknown") return -1;
        return kb.localeCompare(ka);
      }
      const ta = new Date(a.purchase_date || a.created_at || 0).getTime() || 0;
      const tb = new Date(b.purchase_date || b.created_at || 0).getTime() || 0;
      return tb - ta;
    });
    return list;
  },

  _renderPurchaseKpiArea(canEdit, lockActive, selMonth) {
    if (lockActive && !canEdit) {
      return "";
    }
    const scoped = this.getFilteredPurchases();
    const sum = this._computeScopedSummary(scoped);
    const scopeLabel = selMonth === "ALL" ? "All months combined" : this._formatMonthLabel(selMonth, false);
    return `
      <div class="stats-grid" id="pur-kpi-grid" style="margin-top: 16px;">
        <div class="stat-card">
          <span class="stat-label">Total Inward Orders</span>
          <span class="stat-value" id="pur-kpi-orders">${sum.totalOrders}</span>
          <span class="stat-note">${scopeLabel}</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">Total Stock Purchased</span>
          <span class="stat-value" id="pur-kpi-total">${MedHub.rupee(sum.totalAmount)}</span>
          <span class="stat-note">${scopeLabel} procurement</span>
        </div>
        <div class="stat-card stat-income">
          <span class="stat-label">Paid (${selMonth === "ALL" ? "All" : this._formatMonthLabel(selMonth, true)})</span>
          <span class="stat-value" id="pur-kpi-paid">${MedHub.rupee(sum.totalPaid)}</span>
          <span class="stat-note">${sum.paidCount} fully paid order${sum.paidCount === 1 ? "" : "s"}</span>
        </div>
        <div class="stat-card ${sum.totalUnpaid > 0 ? "stat-out" : ""}">
          <span class="stat-label">Unpaid / Dues (${selMonth === "ALL" ? "All" : this._formatMonthLabel(selMonth, true)})</span>
          <span class="stat-value" id="pur-kpi-unpaid" style="${sum.totalUnpaid > 0 ? "color:#dc2626;" : ""}">${MedHub.rupee(sum.totalUnpaid)}</span>
          <span class="stat-note">${sum.unpaidCount} unpaid/partial order${sum.unpaidCount === 1 ? "" : "s"}</span>
        </div>
      </div>
    `;
  },

  _renderPurchaseRows(canEdit) {
    const filtered = this.getFilteredPurchases();
    if (!filtered.length) {
      return `<tr><td colspan="${canEdit ? 9 : 7}" class="table-empty">No purchase records in this month — select another month above or click "Record New Purchase".</td></tr>`;
    }
    const bucketMap = new Map();
    this._getMonthBuckets(filtered).forEach(bk => bucketMap.set(bk.key, bk));
    let lastMKey = null;

    return filtered.map(p => {
      const mKey = this._getPurchaseMonthKey(p);
      let monthHdr = "";
      if (mKey !== lastMKey) {
        lastMKey = mKey;
        const bk = bucketMap.get(mKey);
        monthHdr = `
          <tr class="pur-month-divider-row" data-month="${mKey}" style="background: linear-gradient(90deg, #eff6ff 0%, #f8fafc 100%); border-top: 2px solid #cbd5e1;">
            <td colspan="${canEdit ? 9 : 7}" style="padding: 8px 14px; font-weight: 800; color: #1e3a8a; font-size: 12.5px;">
              <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
                <span>📅 ${bk ? bk.label : this._formatMonthLabel(mKey, false)}</span>
                ${canEdit && bk ? `
                  <span style="font-size: 12px; color: #334155; font-weight: 700;">
                    ${bk.totalCount} Orders • Purchased: ${MedHub.rupee(bk.totalAmount)} • Paid: <span style="color:#16a34a;">${MedHub.rupee(bk.paidAmount)}</span> • Unpaid: <span style="color:${bk.unpaidAmount > 0 ? '#dc2626' : '#334155'};">${MedHub.rupee(bk.unpaidAmount)}</span>
                  </span>
                ` : `<span style="font-size: 11.5px; color: #64748b; font-weight: 600;">${bk ? bk.totalCount : 0} inward bills (Unlock for financials)</span>`}
              </div>
            </td>
          </tr>
        `;
      }
      const hasItems = Array.isArray(p.items) && p.items.length > 0;
      const total = Number(p.total_amount) || 0;
      const paid = Number(p.paid_amount !== undefined ? p.paid_amount : p.total_amount) || 0;
      const dues = Math.max(0, total - paid);
      const isFullyPaid = dues === 0;
      const statusClass = isFullyPaid ? "status-in" : (paid > 0 ? "status-low" : "status-out");
      const displayStatus = p.status || (isFullyPaid ? "PAID" : (paid > 0 ? "PARTIAL DUE" : "DUE"));
      return monthHdr + `
        <tr>
          <td><strong>${p.invoice_no || "INV-NEW"}</strong></td>
          <td>${MedHub.formatDate(p.purchase_date)}</td>
          <td>${p.supplier_name || "Pharma Distributor"}</td>
          ${canEdit ? `
            <td>
              ${hasItems ? `
                <div class="pur-items-cell">
                  ${p.items.map(it => `
                    <span class="pur-med-badge" title="Batch: ${it.batch_no || '—'} | Exp: ${MedHub.formatExpiry ? MedHub.formatExpiry(it.expiry_date) : it.expiry_date}">
                      💊 <strong>${it.medicine_name || it.name}</strong> (${it.quantity}${Number(it.free_qty) > 0 ? ` + ${it.free_qty} free` : ""} ${it.pack_size || "packs"} @ ₹${Number(it.purchase_rate || 0).toFixed(2)})
                    </span>
                  `).join("")}
                </div>
              ` : `
                <span style="color:#64748b;font-size:12px;">General Invoice (₹${total.toFixed(2)})</span>
              `}
            </td>
          ` : ""}
          <td><strong>${MedHub.rupee(total)}</strong></td>
          ${canEdit ? `<td><span style="color:#1d4ed8;font-weight:700;">${MedHub.rupee(paid)}</span></td>` : ""}
          <td>
            ${dues > 0 
              ? `<span style="color:#dc2626;font-weight:800;background:#fee2e2;padding:2px 8px;border-radius:4px;">${MedHub.rupee(dues)}</span>`
              : `<span style="color:#16a34a;font-weight:700;">₹0.00</span>`
            }
          </td>
          <td><span class="badge-status ${statusClass}">${displayStatus}</span></td>
          <td class="cell-nowrap table-actions-cell">
            <button type="button" class="btn-outline-sm btn-view-purchase-detail" data-id="${p.id || p.invoice_no}" title="View Details">
              👁️ Details
            </button>
            ${canEdit ? `
              <button type="button" class="btn-action-edit btn-edit-purchase" data-id="${p.id || p.invoice_no}" title="Edit Payment & Dues">
                ✏️ Edit
              </button>
              <button type="button" class="btn-action-delete btn-delete-purchase" data-id="${p.id || p.invoice_no}" title="Delete Invoice">
                🗑️
              </button>
            ` : ""}
          </td>
        </tr>
      `;
    }).join("");
  },

  _refreshPurchaseView() {
    const lockActive = MedHub.api.isEditSecurityEnabled();
    const canEdit = MedHub.api.canShowEditControls("purchases");
    const monthUi = this._buildMonthControlsHtml();

    const kpiWrap = document.getElementById("pur-kpi-section");
    if (kpiWrap) kpiWrap.innerHTML = this._renderPurchaseKpiArea(canEdit, lockActive, monthUi.selMonth);

    const tabsWrap = document.getElementById("pur-month-tabs-wrap");
    if (tabsWrap) tabsWrap.innerHTML = monthUi.pills;
    const selEl = document.getElementById("pur-month-select");
    if (selEl) selEl.innerHTML = monthUi.selectOpts;

    const tbody = document.getElementById("pur-table-tbody");
    if (tbody) tbody.innerHTML = this._renderPurchaseRows(canEdit);
  },

  async render(container) {
    const [purchases, suppliers, medicines] = await Promise.all([
      MedHub.api.getPurchases(),
      MedHub.api.getSuppliers(),
      MedHub.api.getMedicines()
    ]);
    this.purchasesList = purchases;
    this.suppliersList = suppliers;
    this.medicinesList = medicines;

    const lockActive = MedHub.api.isEditSecurityEnabled();
    const canEdit = MedHub.api.canShowEditControls("purchases");
    const monthUi = this._buildMonthControlsHtml();

    container.innerHTML = `
      <div class="purchases-page-wrap">
        <div class="page-header-flex">
          <div>
            <h2 class="page-title">Purchases & Inward Stock</h2>
            <p class="page-subtitle">Record supplier purchase bills, track monthly Paid/Unpaid dues &amp; auto-update stock batches</p>
          </div>
          <div class="header-action-btns">
            <button type="button" class="btn-outline" id="btn-export-purchases">
              ${MedHub.icons.download} Download Excel
            </button>
            ${lockActive && !canEdit ? `
              <button type="button" class="btn-unlock-edit" id="btn-unlock-purchase-edit" title="Unlock summary KPIs & details across pages">
                🔒 Unlock
              </button>
            ` : (lockActive ? `
              <button type="button" class="btn-lock-edit" id="btn-lock-purchase-edit" title="Lock summary KPIs & details across pages">
                🔓 Lock
              </button>
            ` : "")}
            <button type="button" class="btn-primary" id="btn-open-purchase-modal">
              ${MedHub.icons.plus} Record New Purchase
            </button>
          </div>
        </div>

        <div id="pur-kpi-section">
          ${this._renderPurchaseKpiArea(canEdit, lockActive, monthUi.selMonth)}
        </div>

        <div class="card filter-bar-card" style="margin-top: 16px;">
          <div class="filter-bar-flex" style="gap: 12px;">
            <div class="tab-pills" id="pur-month-tabs-wrap" style="flex-wrap: wrap;">
              ${monthUi.pills}
            </div>
            <div style="margin-left: auto;">
              <select id="pur-month-select" class="input-inline" style="min-width: 195px; font-weight: 700; padding: 6px 10px; border-radius: 8px;">
                ${monthUi.selectOpts}
              </select>
            </div>
          </div>
        </div>

        <div class="card table-card" style="margin-top: 16px;">
          <div class="table-wrap">
            <table class="data-table" id="purchases-table">
              <thead>
                <tr>
                  <th>Invoice No</th>
                  <th>Date</th>
                  <th>Supplier Name</th>
                  ${canEdit ? `<th>Purchased Medicines (Details)</th>` : ""}
                  <th>Total Amount</th>
                  ${canEdit ? `<th>Payment Done</th>` : ""}
                  <th>Payment Dues</th>
                  <th>Status</th>
                  <th style="width: 185px; text-align: center;">Actions</th>
                </tr>
              </thead>
              <tbody id="pur-table-tbody">
                ${this._renderPurchaseRows(canEdit)}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- NEW PURCHASE MODAL CONTAINER -->
      <div id="new-purchase-modal-wrap"></div>
    `;

    this.bindEvents(container);
  },

  bindEvents(container) {
    const self = this;
    const bindToken = (this._bindToken = (this._bindToken || 0) + 1);

    const applyPurchaseMonth = (monthKey) => {
      self._userPickedMonth = true;
      self.selectedMonth = monthKey || self._getCurrentMonthKey();
      self._refreshPurchaseView();
    };

    container.querySelector("#pur-month-tabs-wrap")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".tab-pill[data-month]");
      if (btn) applyPurchaseMonth(btn.dataset.month);
    });

    container.querySelector("#pur-month-select")?.addEventListener("change", (e) => {
      applyPurchaseMonth(e.target.value);
    });

    // Export Excel
    container.querySelector("#btn-export-purchases")?.addEventListener("click", () => {
      const unlocked = MedHub.api.canShowEditControls("purchases");
      const selMonth = self._resolveSelectedMonth();
      const suffix = selMonth === "ALL" ? "All_Months" : selMonth;
      const data = self.getFilteredPurchases().map(p => {
        const row = {
          "Month": self._formatMonthLabel(self._getPurchaseMonthKey(p), true),
          "Invoice No": p.invoice_no,
          "Purchase Date": p.purchase_date,
          "Supplier Name": p.supplier_name,
          "Total Amount (₹)": p.total_amount
        };
        if (unlocked) {
          row["Paid Amount (₹)"] = p.paid_amount;
        }
        row["Status"] = p.status;
        if (unlocked) {
          row["Items Count"] = Array.isArray(p.items) ? p.items.length : 0;
        }
        return row;
      });
      MedHub.exportToExcel(data, `Purchases_Record_${suffix}`, "Purchases");
    });

    // Open New Purchase Modal (allowed directly even when Edit Lock is active)
    container.querySelector("#btn-open-purchase-modal")?.addEventListener("click", () => {
      self.openNewPurchaseModal();
    });

    // Unlock / Lock Common Summary & Details
    const handleUnlockPurchases = async () => {
      const ok = await MedHub.api.promptUnlockEditMode("Summary & Edit Access", "purchases");
      if (ok) self.render(container);
    };
    container.querySelector("#btn-unlock-purchase-edit")?.addEventListener("click", handleUnlockPurchases);

    container.querySelector("#btn-lock-purchase-edit")?.addEventListener("click", () => {
      MedHub.api.lockEditSession("purchases");
      MedHub.toast("Summary & edit access locked.", "info");
      self.render(container);
    });

    // Purchase Actions: View Details, Edit, Delete (deduplicated across re-renders)
    if (this._containerClickHandler) container.removeEventListener?.("click", this._containerClickHandler);
    this._containerClickHandler = async (e) => {
      if (self._bindToken !== bindToken) return;
      const viewBtn = e.target.closest(".btn-view-purchase-detail");
      if (viewBtn) {
        const id = viewBtn.dataset.id;
        const purchase = self.purchasesList.find(p => String(p.id) === String(id) || String(p.invoice_no) === String(id));
        if (purchase) {
          self.openPurchaseDetailModal(purchase);
        }
        return;
      }

      const editBtn = e.target.closest(".btn-edit-purchase");
      if (editBtn) {
        const id = editBtn.dataset.id;
        const purchase = self.purchasesList.find(p => String(p.id) === String(id) || String(p.invoice_no) === String(id));
        if (purchase) {
          if (!(await MedHub.api.requireEditSecurityAuth(`Edit Purchase #${purchase.invoice_no}`, "purchases"))) return;
          self.openEditPurchaseModal(purchase);
        }
        return;
      }

      const deleteBtn = e.target.closest(".btn-delete-purchase");
      if (deleteBtn) {
        const id = deleteBtn.dataset.id;
        const purchase = self.purchasesList.find(p => String(p.id) === String(id) || String(p.invoice_no) === String(id));
        if (purchase) {
          if (!(await MedHub.api.requireEditSecurityAuth(`Delete Purchase #${purchase.invoice_no}`, "purchases"))) return;
          if (await MedHub.confirm(`Are you sure you want to delete Purchase Invoice '${purchase.invoice_no}'?`)) {
            const ok = await MedHub.api.deletePurchase(id);
            if (ok) {
              MedHub.toast(`Purchase Invoice #${purchase.invoice_no} deleted`, "success");
              self.purchasesList = await MedHub.api.getPurchases();
              self.render(document.getElementById("page-content"));
            } else {
              MedHub.toast("Failed to delete purchase invoice", "error");
            }
          }
        }
        return;
      }
    };
    container.addEventListener("click", this._containerClickHandler);
  },

  parseFreeScheme(freeRaw) {
    const raw = String(freeRaw ?? "").trim();
    if (!raw) {
      return { isScheme: false, paidPart: 0, freePart: 0, freeBonus: 0, display: "" };
    }
    const schemeMatch = raw.match(/^(\d+(?:\.\d+)?)\s*\+\s*(\d+(?:\.\d+)?)$/);
    if (schemeMatch) {
      const paidPart = Math.max(0, Number(schemeMatch[1]) || 0);
      const freePart = Math.max(0, Number(schemeMatch[2]) || 0);
      if (paidPart > 0 && (paidPart + freePart) > 0) {
        return { isScheme: true, paidPart, freePart, freeBonus: 0, display: `${paidPart}+${freePart}` };
      }
    }
    const freeBonus = Math.max(0, Number(raw) || 0);
    return { isScheme: false, paidPart: 0, freePart: 0, freeBonus, display: freeBonus > 0 ? String(freeBonus) : "" };
  },

  calculatePurchaseItem({ qty, free, free_qty, sellReturn, sell_return_qty, rate, discPct, gstPct, sgstPct, cgstPct }) {
    const q = Math.max(0, Number(qty) || 0);
    const ret = Math.max(0, Number(sellReturn !== undefined ? sellReturn : (sell_return_qty ?? 0)) || 0);
    const netQty = Math.max(0, q - ret);
    const r = Math.max(0, Number(rate) || 0);
    const scheme = this.parseFreeScheme(free !== undefined && free !== null && String(free).trim() !== "" ? free : free_qty);
    const schemeFactor = scheme.isScheme ? (scheme.paidPart / (scheme.paidPart + scheme.freePart)) : 1;
    const gross = netQty * r * schemeFactor;
    const dPct = Math.min(100, Math.max(0, Number(discPct) || 0));
    const discAmt = (gross * dPct) / 100;
    const taxable = Math.max(0, gross - discAmt);

    let sgst = sgstPct !== undefined && sgstPct !== null && sgstPct !== "" ? Math.max(0, Number(sgstPct) || 0) : null;
    let cgst = cgstPct !== undefined && cgstPct !== null && cgstPct !== "" ? Math.max(0, Number(cgstPct) || 0) : null;
    if (sgst === null && cgst === null) {
      const gTotal = Math.max(0, Number(gstPct) || 0);
      sgst = gTotal / 2;
      cgst = gTotal / 2;
    } else {
      sgst = sgst ?? 0;
      cgst = cgst ?? 0;
    }

    const sgstAmt = (taxable * sgst) / 100;
    const cgstAmt = (taxable * cgst) / 100;
    const gstPctTotal = Number((sgst + cgst).toFixed(2));
    const gstAmt = sgstAmt + cgstAmt;
    const lineTotal = taxable + gstAmt;
    const baseStockPacks = scheme.isScheme ? q : (q + scheme.freeBonus);
    const totalStockPacks = Math.max(0, Number((baseStockPacks - ret).toFixed(4)));
    const rateDivisor = scheme.isScheme ? netQty : (totalStockPacks > 0 ? totalStockPacks : netQty);
    const netRate = rateDivisor > 0 ? (lineTotal / rateDivisor) : 0;

    return {
      gross,
      scheme,
      schemeFactor,
      sellReturn: ret,
      netQty,
      discPct: dPct,
      discAmt,
      taxable,
      sgstPct: sgst,
      sgstAmt,
      cgstPct: cgst,
      cgstAmt,
      gstPct: gstPctTotal,
      gstAmt,
      lineTotal,
      netRate,
      totalStockPacks
    };
  },

  calculatePurchaseSummary(rowsData, billDiscountVal = 0, billDiscountType = "AMOUNT") {
    let totalQty = 0;
    let totalReturnQty = 0;
    let totalFreeQty = 0;
    let totalStockPacks = 0;
    let totalTablets = 0;
    let rawGrossAmount = 0;
    let rawTaxable = 0;
    let itemDiscTotal = 0;
    let itemCount = 0;
    const computedRows = [];

    (rowsData || []).forEach(row => {
      const freeRaw = row.free !== undefined && row.free !== null && String(row.free).trim() !== ""
        ? row.free
        : (row.free_scheme || row.free_qty || row.freeQty || 0);
      const retQty = Math.max(0, Number(row.sellReturn ?? row.sell_return_qty ?? 0) || 0);
      const parsedFree = this.parseFreeScheme(freeRaw);
      const hasContent = (row.name && String(row.name).trim()) || Number(row.qty) > 0 || retQty > 0 || parsedFree.freeBonus > 0 || parsedFree.isScheme || Number(row.rate) > 0;
      if (!hasContent) return;
      itemCount++;
      const q = Math.max(0, Number(row.qty) || 0);
      totalQty += q;
      totalReturnQty += retQty;
      totalFreeQty += parsedFree.freeBonus;
      const calc = this.calculatePurchaseItem({
        qty: q,
        free: freeRaw,
        sellReturn: retQty,
        rate: row.rate,
        discPct: row.discPct,
        gstPct: row.gstPct,
        sgstPct: row.sgstPct,
        cgstPct: row.cgstPct
      });
      totalStockPacks += calc.totalStockPacks;
      const packInfo = MedHub.parsePackSize
        ? MedHub.parsePackSize(row.pack_size || row.packSize || "1x10")
        : { unitsPerPack: 10 };
      totalTablets += Math.max(0, Number((calc.totalStockPacks * packInfo.unitsPerPack).toFixed(2)));
      rawGrossAmount += calc.gross;
      rawTaxable += calc.taxable;
      itemDiscTotal += calc.discAmt;
      computedRows.push(calc);
    });

    const rawBillVal = Math.max(0, Number(billDiscountVal) || 0);
    const extraDisc = billDiscountType === "PERCENT"
      ? (rawTaxable * Math.min(100, rawBillVal)) / 100
      : Math.min(rawTaxable, rawBillVal);

    const factor = rawTaxable > 0 ? Math.max(0, (rawTaxable - extraDisc) / rawTaxable) : 1;
    const finalTaxable = Math.max(0, rawTaxable - extraDisc);
    const totalSgst = computedRows.reduce((sum, r) => sum + ((r.taxable * factor * r.sgstPct) / 100), 0);
    const totalCgst = computedRows.reduce((sum, r) => sum + ((r.taxable * factor * r.cgstPct) / 100), 0);
    const finalGst = totalSgst + totalCgst;
    const totalDiscount = itemDiscTotal + extraDisc;
    const netTotal = finalTaxable + finalGst;

    return {
      itemCount,
      totalQty,
      totalReturnQty,
      totalFreeQty,
      totalStockPacks,
      totalTablets,
      rawGrossAmount,
      rawTaxable,
      itemDiscTotal,
      extraDisc,
      totalDiscount,
      finalTaxable,
      totalSgst,
      totalCgst,
      finalGst,
      netTotal
    };
  },

  // --------------------------------------------------------------------------
  // MODAL 1: RECORD NEW PURCHASE (WITH MEDICINE-WISE BREAKDOWN)
  // --------------------------------------------------------------------------
  openNewPurchaseModal(existingPurchase = null) {
    const self = this;
    const modalWrap = document.getElementById("new-purchase-modal-wrap");
    if (!modalWrap) return;

    const isEdit = Boolean(existingPurchase);
    const suppliers = this.suppliersList || [];
    let medicines = this.medicinesList || [];
    const todayStr = new Date().toISOString().slice(0, 10);

    const initSupplier = existingPurchase?.supplier_name || "";
    const initInvNo = existingPurchase?.invoice_no || `INV-${Date.now().toString().slice(-5)}`;
    const initDate = existingPurchase?.purchase_date ? String(existingPurchase.purchase_date).slice(0, 10) : todayStr;
    const initPayMode = (existingPurchase?.payment_mode || "BANK TRANSFER").toUpperCase();
    const initExtraDiscType = existingPurchase?.extra_discount_type === "PERCENT" ? "PERCENT" : "AMOUNT";
    const initExtraDisc = Number(existingPurchase?.extra_discount) || 0;
    const initPaidVal = isEdit && existingPurchase?.paid_amount !== undefined && existingPurchase?.paid_amount !== null
      ? Number(existingPurchase.paid_amount).toFixed(2)
      : "";

    const escAttr = (v) => String(v ?? "").replace(/"/g, "&quot;");
    const entryCode = existingPurchase?.bill_no
      ? `P${String(existingPurchase.bill_no).padStart(6, "0")}`
      : `P${String((this.purchasesList?.length || 0) + 1).padStart(6, "0")}`;
    const nowDt = new Date();
    const headerClockStr = `${nowDt.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, "-")}|${nowDt.toLocaleDateString("en-US", { weekday: "short" })}|P|${nowDt.toLocaleTimeString("en-IN", { hour12: false })}`;

    modalWrap.innerHTML = `
      <div class="modal-overlay purchase-modal-overlay">
        <div class="modal-box purchase-modal-box pur-marg-shell">
          <!-- TOP MARG PURCHASE HEADER BAR -->
          <div class="pur-marg-topbar">
            <div class="pur-marg-top-left">
              <span class="pur-marg-title">${isEdit ? `EDIT PURCHASE ENTRY — ${escAttr(initInvNo)}` : "PURCHASE ENTRY"}</span>
              <span class="pur-marg-sub-pill">⌨️ Enter ↵ Next • Empty Medicine + Enter ➔ Payment</span>
            </div>
            <div class="pur-marg-top-right">
              <span class="pur-marg-clock-pill">${headerClockStr}</span>
              <button type="button" class="pur-marg-top-btn primary" id="btn-pur-new-medicine" title="Add a brand new medicine directly to Catalog">
                + New Medicine
              </button>
              <button type="button" class="pur-marg-top-btn" id="btn-add-pur-item" title="Add another medicine row">
                + Add Item
              </button>
              <button type="button" class="pur-marg-close-btn" id="btn-close-pur-modal" title="Close">${MedHub.icons.close}</button>
            </div>
          </div>

          <form id="purchase-form" class="purchase-modal-body pur-marg-body">
            <!-- 1. MARG 2-ROW PARTY & ENTRY HEADER -->
            <div class="pur-marg-party-header">
              <div class="pur-marg-party-row">
                <div class="pur-marg-pf pur-marg-pf-name">
                  <label class="pur-marg-lbl" for="pur-supplier">Name <span class="req">*</span> :</label>
                  <input 
                    type="text" 
                    id="pur-supplier" 
                    class="pur-marg-input" 
                    list="pur-suppliers-datalist" 
                    placeholder="Select or type supplier / distributor" 
                    value="${escAttr(initSupplier)}"
                    required 
                  />
                  <datalist id="pur-suppliers-datalist">
                    ${suppliers.map(s => `<option value="${s.name}">${s.name} (${s.phone || 'Supplier'})</option>`).join("")}
                  </datalist>
                </div>
                <div class="pur-marg-pf pur-marg-pf-date">
                  <label class="pur-marg-lbl" for="pur-date">Date :</label>
                  <input type="date" id="pur-date" class="pur-marg-input" value="${escAttr(initDate)}" required />
                </div>
              </div>
              <div class="pur-marg-party-row">
                <div class="pur-marg-pf pur-marg-pf-entry">
                  <span class="pur-marg-lbl">Entry No :</span>
                  <span class="pur-marg-val-txt">${entryCode}</span>
                </div>
                <div class="pur-marg-pf pur-marg-pf-partyno">
                  <label class="pur-marg-lbl" for="pur-inv-no">Party No <span class="req">*</span> :</label>
                  <input 
                    type="text" 
                    id="pur-inv-no" 
                    class="pur-marg-input" 
                    placeholder="e.g. INV-98210" 
                    value="${escAttr(initInvNo)}" 
                    required 
                  />
                </div>
                <div class="pur-marg-pf pur-marg-pf-mode">
                  <label class="pur-marg-lbl" for="pur-payment-mode">Pay Mode :</label>
                  <select id="pur-payment-mode" class="pur-marg-input">
                    <option value="BANK TRANSFER" ${initPayMode === 'BANK TRANSFER' ? 'selected' : ''}>Bank Transfer</option>
                    <option value="CASH" ${initPayMode === 'CASH' ? 'selected' : ''}>Cash</option>
                    <option value="UPI" ${initPayMode === 'UPI' ? 'selected' : ''}>UPI</option>
                    <option value="CREDIT / DUE" ${initPayMode.includes('CREDIT') || initPayMode.includes('DUE') ? 'selected' : ''}>Credit / Due</option>
                  </select>
                </div>
                <div class="pur-marg-pf pur-marg-pf-type">
                  <span class="pur-marg-lbl">Type :</span>
                  <span class="pur-marg-val-txt">LOCAL</span>
                </div>
              </div>
            </div>

            <!-- 2. MARG SPREADSHEET MEDICINES GRID -->
            <div class="pur-marg-grid-area">
              <!-- Floating High-Contrast Medicine Selector Dropdown -->
              <div id="pur-floating-med-dropdown" class="pur-med-dropdown" style="display: none;"></div>

              <div class="pur-marg-table-scroll">
                <table class="pur-items-table pur-marg-items-table" id="pur-items-table">
                  <thead>
                    <tr>
                      <th style="width: 28px; text-align: center;">#</th>
                      <th style="min-width: 170px; text-align: left;">PRODUCT</th>
                      <th style="width: 78px;">PACK</th>
                      <th style="width: 82px;">BATCH</th>
                      <th style="width: 92px;">EXPIRY</th>
                      <th style="width: 56px;">HSN</th>
                      <th style="width: 64px;">M.R.P.</th>
                      <th style="width: 56px;">QTY</th>
                      <th style="width: 60px;">FREE</th>
                      <th style="width: 58px;" title="Sell Return Quantity deducted from bill & inward stock">RET</th>
                      <th style="width: 68px;">P.RATE/S</th>
                      <th style="width: 52px;">DIS1%</th>
                      <th style="width: 76px;">AMOUNT</th>
                      <th style="width: 72px;">N.RATE</th>
                      <th style="width: 32px; text-align: center;">✕</th>
                    </tr>
                  </thead>
                  <tbody id="pur-items-tbody">
                    <!-- Dynamic Item Rows -->
                  </tbody>
                </table>
              </div>
            </div>

            <!-- 3. MARG 3-COLUMN BOTTOM INSPECTOR, TAX & SUMMARY LEDGER -->
            <div class="pur-marg-footer">
              <!-- LEFT: ACTIVE ITEM INSPECTOR (EXACT SCREENSHOT LEFT PANE) -->
              <div class="pur-marg-foot-col pur-marg-insp-col">
                <div class="pur-marg-insp-line">
                  <span class="pur-marg-lbl">Item :</span>
                  <strong id="pur-insp-name" class="pur-marg-insp-blue">Select or type medicine</strong>
                </div>
                <div class="pur-marg-insp-grid2">
                  <div><span class="pur-marg-lbl">Batch :</span> <strong id="pur-insp-batch">—</strong></div>
                  <div><span class="pur-marg-lbl">Stock :</span> <strong id="pur-insp-stock">—</strong></div>
                  <div><span class="pur-marg-lbl">Expiry :</span> <span id="pur-insp-exp">—</span></div>
                  <div><span class="pur-marg-lbl">Tax :</span> <span id="pur-insp-tax">SGST + CGST</span></div>
                  <div><span class="pur-marg-lbl">M.R.P. :</span> <strong id="pur-insp-mrp">₹0.00</strong></div>
                  <div><span class="pur-marg-lbl">N.Rate :</span> <strong id="pur-insp-nrate">₹0.00</strong></div>
                  <div><span class="pur-marg-lbl">Free/Ret :</span> <span id="pur-insp-freeret">0 / 0</span></div>
                  <div><span class="pur-marg-lbl">HSN :</span> <span id="pur-insp-hsn">3004</span></div>
                </div>
                <div class="pur-marg-cal-bar" id="pur-insp-cal">
                  Cal: Qty=0, Free=0, P:1x10, T:0%+0%, H:3004, [0.00]
                </div>
              </div>

              <!-- CENTER: BILL VALUE, ITEMS, TAX BREAKUP, PAID & BALANCE -->
              <div class="pur-marg-foot-col pur-marg-mid-col">
                <div class="pur-marg-kv-row">
                  <span class="pur-marg-kv-k pur-marg-k-blue">Bill Value :</span>
                  <strong class="pur-marg-kv-v pur-marg-k-blue" id="pur-total-amount-display">₹0.00</strong>
                </div>
                <div class="pur-marg-kv-row">
                  <span class="pur-marg-kv-k pur-marg-k-green">Items / Qty :</span>
                  <span class="pur-marg-kv-v pur-marg-k-green">
                    <span id="pur-total-items-count">0 Items</span> • <span id="pur-total-qty-count">0 Packs</span>
                  </span>
                </div>
                <div class="pur-marg-kv-row">
                  <span class="pur-marg-kv-k">SGST + CGST :</span>
                  <span class="pur-marg-kv-v" id="pur-gst-amount-display">₹0.00</span>
                </div>
                <div class="pur-marg-kv-sub" id="pur-sgst-cgst-sub">SGST ₹0.00 + CGST ₹0.00</div>
                <div class="pur-marg-kv-row" style="margin-top: 4px;">
                  <label class="pur-marg-kv-k" for="pur-paid-amount">Paid (₹) :</label>
                  <input type="number" step="0.01" min="0" id="pur-paid-amount" class="pur-marg-input pur-marg-num-sm" placeholder="Paid ₹" value="${initPaidVal}" />
                </div>
                <div class="pur-marg-kv-row">
                  <span class="pur-marg-kv-k">Balance :</span>
                  <strong class="pur-marg-kv-v" id="pur-balance-display">₹0.00</strong>
                </div>
              </div>

              <!-- RIGHT: VALUE OF GOODS, DISCOUNT, EXTRA DISCOUNT & ACTION BUTTONS -->
              <div class="pur-marg-foot-col pur-marg-right-col">
                <div class="pur-marg-kv-row">
                  <span class="pur-marg-kv-k pur-marg-k-blue">VALUE OF GOODS :</span>
                  <strong class="pur-marg-kv-v" id="pur-taxable-amount-display">₹0.00</strong>
                </div>
                <div class="pur-marg-kv-row">
                  <span class="pur-marg-kv-k pur-marg-k-blue">DISCOUNT :</span>
                  <strong class="pur-marg-kv-v" style="color: #15803d;" id="pur-total-discount-display">-₹0.00</strong>
                </div>
                <div class="pur-marg-kv-row">
                  <span class="pur-marg-kv-k pur-marg-k-blue">EXTRA DISC :</span>
                  <div style="display:flex;align-items:center;gap:4px;">
                    <div class="disc-type-toggle" id="pur-discount-type-toggle">
                      <button type="button" class="disc-type-btn pur-disc-type-btn ${initExtraDiscType === 'AMOUNT' ? 'active' : ''}" data-type="AMOUNT" title="Discount in Rupees (₹)">₹</button>
                      <button type="button" class="disc-type-btn pur-disc-type-btn ${initExtraDiscType === 'PERCENT' ? 'active' : ''}" data-type="PERCENT" title="Discount in Percentage (%)">%</button>
                    </div>
                    <input type="number" step="0.01" min="0" id="pur-bill-discount" class="pur-marg-input pur-marg-num-sm" value="${initExtraDisc}" />
                  </div>
                </div>
                <div class="pur-marg-action-btns">
                  <button type="button" class="btn-dialog-cancel pur-marg-btn-cancel" id="btn-cancel-pur-modal">Cancel</button>
                  <button type="submit" id="btn-save-pur-modal" class="pur-marg-btn-save">
                    ${isEdit ? "💾 Update Purchase" : "💾 Save Purchase"}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>
      <div id="pur-sub-add-medicine-wrap"></div>
    `;

    const tbody = document.getElementById("pur-items-tbody");

    // Helper: Add Item Row
    let rowCount = 0;
    const addItemRow = (prefill = null) => {
      rowCount++;
      const tr = document.createElement("tr");
      tr.className = "pur-item-row";
      if (prefill) {
        tr.dataset.prefilled = "1";
        tr.dataset.origName = String(prefill.name || prefill.medicine_name || "").trim().toLowerCase();
      }
      const randomBatch = "BT-" + Date.now().toString().slice(-4);
      const defaultExp = new Date(Date.now() + 365 * 24 * 3600 * 1000 * 2).toISOString().slice(0, 10);

      let packA = "1";
      let packB = "10";
      if (prefill?.pack_size) {
        const parts = String(prefill.pack_size).split(/[xX×]/);
        if (parts.length >= 2) {
          packA = parts[0].trim() || "1";
          packB = parts[1].trim() || "10";
        } else if (parts.length === 1 && parts[0].trim()) {
          packB = parts[0].trim();
        }
      }

      let monthVal = "2028-11";
      if (prefill?.expiry_date) {
        monthVal = String(prefill.expiry_date).slice(0, 7);
      }

      const initHsn = prefill?.hsn_code ?? "3004";
      const initFreeVal = (prefill?.free_scheme !== undefined && prefill?.free_scheme !== null && String(prefill.free_scheme).trim() !== "")
        ? String(prefill.free_scheme).trim()
        : ((prefill?.free !== undefined && prefill?.free !== null && String(prefill.free).trim() !== "" && Number(prefill.free) !== 0)
          ? String(prefill.free).trim()
          : (Number(prefill?.free_qty) > 0 ? String(prefill.free_qty) : ""));
      const initReturnVal = prefill?.sell_return_qty ?? prefill?.sellReturn ?? 0;
      const initDiscVal = prefill?.discount_percent ?? prefill?.discPct ?? prefill?.discount ?? 0;
      const initGstTotal = prefill?.gst_percent !== undefined ? Number(prefill.gst_percent) : 5;
      const initSgst = prefill?.sgst_percent !== undefined ? Number(prefill.sgst_percent) : (initGstTotal / 2);
      const initCgst = prefill?.cgst_percent !== undefined ? Number(prefill.cgst_percent) : (initGstTotal / 2);

      tr.innerHTML = `
        <td style="text-align: center; font-weight: 600; color: #64748b;">${rowCount}</td>
        <td>
          <div class="pur-med-input-wrap">
            <input 
              type="text" 
              class="pur-item-name" 
              autocomplete="off"
              placeholder="Type or pick medicine" 
              value="${escAttr(prefill?.name || "")}" 
              required 
            />
            <button type="button" class="pur-med-caret-btn" tabindex="-1" title="Show medicines list">▼</button>
          </div>
        </td>
        <td>
          <div class="pur-pack-duo-wrap">
            <input 
              type="text" 
              class="pur-item-pack-a" 
              placeholder="1" 
              value="${escAttr(packA)}" 
              title="Strips / Outer Pack"
            />
            <span class="pur-pack-x">×</span>
            <input 
              type="text" 
              class="pur-item-pack-b" 
              placeholder="10" 
              value="${escAttr(packB)}" 
              title="Units / Size (e.g. 10, 4TAB, 30ML)"
            />
          </div>
          <div class="pur-pack-units-hint" style="font-size: 10px; color: #1d4ed8; font-weight: 700; text-align: center; margin-top: 2px;">
            1 pk = ${MedHub.parsePackSize ? MedHub.parsePackSize(`${packA}x${packB}`).unitsPerPack : (Number(packA) * Number(packB) || 10)} tabs
          </div>
        </td>
        <td>
          <input 
            type="text" 
            class="pur-item-batch" 
            placeholder="e.g. BT-01" 
            value="${escAttr(prefill?.batch_no || randomBatch)}" 
            required 
          />
        </td>
        <td>
          ${MedHub.renderMonthYearPicker("", monthVal, { compact: true, required: true, mmClass: "pur-item-exp-mm", yyClass: "pur-item-exp-yy" })}
        </td>
        <td>
          <input 
            type="text" 
            class="pur-item-hsn" 
            placeholder="3004" 
            value="${escAttr(initHsn)}" 
            style="text-align: center; font-weight: 600;"
          />
        </td>
        <td>
          <input 
            type="number" 
            class="pur-item-mrp" 
            min="0" 
            step="0.01" 
            placeholder="0.00" 
            value="${prefill?.mrp || ""}" 
          />
        </td>
        <td>
          <input 
            type="number" 
            class="pur-item-qty" 
            min="0" 
            step="1" 
            value="${prefill?.quantity ?? 1}" 
            required 
            style="font-weight: 700; text-align: center;" 
          />
          <div class="pur-qty-tablets-hint" style="font-size: 10px; color: #475569; font-weight: 600; text-align: center; margin-top: 2px;">
            = ${(Number(prefill?.quantity ?? 1)) * (MedHub.parsePackSize ? MedHub.parsePackSize(`${packA}x${packB}`).unitsPerPack : 10)} tabs
          </div>
        </td>
        <td>
          <input 
            type="text" 
            class="pur-item-free" 
            placeholder="0 / 10+1"
            value="${escAttr(initFreeVal)}" 
            title="Free scheme (e.g. 10+1, 5+1, 1+7) or bonus count (e.g. 2)"
            style="font-weight: 700; text-align: center; color: #059669;" 
          />
          <div class="pur-free-hint" style="font-size: 10px; color: #059669; font-weight: 600; text-align: center; margin-top: 2px;">
            0 free
          </div>
        </td>
        <td>
          <input 
            type="number" 
            class="pur-item-return" 
            min="0" 
            step="1" 
            placeholder="0"
            value="${escAttr(initReturnVal)}" 
            title="Sell Return quantity deducted from billed qty & inward stock"
            style="font-weight: 700; text-align: center; color: #b91c1c;" 
          />
          <div class="pur-return-hint" style="font-size: 10px; color: #b91c1c; font-weight: 600; text-align: center; margin-top: 2px;">
            0 ret
          </div>
        </td>
        <td>
          <input 
            type="number" 
            class="pur-item-rate" 
            min="0" 
            step="0.01" 
            placeholder="0.00" 
            value="${prefill?.purchase_rate || ""}" 
            required 
            style="font-weight: 700;" 
          />
        </td>
        <td>
          <input 
            type="number" 
            class="pur-item-disc" 
            min="0" 
            max="100" 
            step="0.01" 
            placeholder="0.00" 
            value="${escAttr(initDiscVal)}" 
            style="text-align: center; font-weight: 700;" 
          />
          <input type="hidden" class="pur-item-sgst" value="${initSgst.toFixed(2)}" />
          <input type="hidden" class="pur-item-cgst" value="${initCgst.toFixed(2)}" />
        </td>
        <td>
          <input 
            type="text" 
            class="pur-item-amount" 
            readonly 
            tabindex="-1"
            value="0.00" 
            style="background: #f8fafc; font-weight: 700; color: #0f172a; text-align: right;" 
          />
        </td>
        <td>
          <input 
            type="text" 
            class="pur-item-nrate pur-item-total" 
            readonly 
            tabindex="-1"
            value="0.00" 
            style="background: #eff6ff; font-weight: 700; color: #1d4ed8; text-align: right;" 
          />
        </td>
        <td style="text-align: center;">
          <button type="button" class="pur-del-btn" title="Remove row">✕</button>
        </td>
      `;

      tbody.appendChild(tr);

      // Event Listeners for Row Inputs
      const nameInput = tr.querySelector(".pur-item-name");
      const batchInput = tr.querySelector(".pur-item-batch");
      const hsnInput = tr.querySelector(".pur-item-hsn");
      const packAInput = tr.querySelector(".pur-item-pack-a");
      const packBInput = tr.querySelector(".pur-item-pack-b");
      const qtyInput = tr.querySelector(".pur-item-qty");
      const freeInput = tr.querySelector(".pur-item-free");
      const returnInput = tr.querySelector(".pur-item-return");
      const rateInput = tr.querySelector(".pur-item-rate");
      const mrpInput = tr.querySelector(".pur-item-mrp");
      const discInput = tr.querySelector(".pur-item-disc");
      const sgstInput = tr.querySelector(".pur-item-sgst");
      const cgstInput = tr.querySelector(".pur-item-cgst");
      const amountInput = tr.querySelector(".pur-item-amount");
      const nRateInput = tr.querySelector(".pur-item-nrate");
      const delBtn = tr.querySelector(".pur-del-btn");

      const nameCaretBtn = tr.querySelector(".pur-med-caret-btn");
      const escHtml = (v) => MedHub.escapeHtml ? MedHub.escapeHtml(v) : String(v ?? "");

      const applyMatchedMedicine = (matched, forceOverwrite = false) => {
        if (!matched) return;
        nameInput.value = matched.name;
        if (forceOverwrite || !mrpInput.value || Number(mrpInput.value) === 0) mrpInput.value = matched.mrp || matched.selling_rate || "";
        if (forceOverwrite || !rateInput.value || Number(rateInput.value) === 0) rateInput.value = matched.purchase_price || "";
        if (hsnInput && (forceOverwrite || !hsnInput.value) && matched.hsn_code) hsnInput.value = matched.hsn_code;
        const hasTaxInfo = matched.sgst_percent !== undefined || matched.cgst_percent !== undefined || matched.gst_percent !== undefined;
        if (hasTaxInfo) {
          const fallbackHalf = (Number(matched.gst_percent ?? 12) || 0) / 2;
          const sgstVal = matched.sgst_percent !== undefined ? Number(matched.sgst_percent) : fallbackHalf;
          const cgstVal = matched.cgst_percent !== undefined ? Number(matched.cgst_percent) : fallbackHalf;
          if (sgstInput) sgstInput.value = Number(sgstVal).toFixed(2);
          if (cgstInput) cgstInput.value = Number(cgstVal).toFixed(2);
        }
        if (matched.pack_size && (forceOverwrite || (!packAInput?.value && !packBInput?.value))) {
          const parts = String(matched.pack_size).split(/[xX×*]/);
          if (parts.length >= 2) {
            if (packAInput) packAInput.value = parts[0].trim() || "1";
            if (packBInput) packBInput.value = parts[1].trim() || "10";
          } else if (packBInput) {
            packBInput.value = matched.pack_size.trim();
          }
        }
        calcRow();
      };

      // Auto-populate MRP, Rate, HSN, SGST/CGST & Pack if selected from catalog (preserve existing saved row fields in Edit mode)
      const applyCatalogMatch = () => {
        const val = nameInput.value.trim().toLowerCase();
        if (!val) return;
        if (tr.dataset.prefilled === "1" && tr.dataset.origName === val) return;
        const matched = medicines.find(m => m.name.toLowerCase() === val || (m.name.toLowerCase().startsWith(val) && val.length > 2));
        if (matched) applyMatchedMedicine(matched, false);
      };
      tr._applyCatalogMatch = applyCatalogMatch;
      nameInput.addEventListener("change", applyCatalogMatch);

      // High-Contrast Floating Medicine Autocomplete Dropdown for this row
      const medDd = document.getElementById("pur-floating-med-dropdown");
      let ddMatches = [];
      let ddHighlightIdx = 0;

      const positionMedDropdown = () => {
        if (!medDd) return;
        const rect = nameInput.getBoundingClientRect();
        const dropW = Math.max(320, rect.width + 110);
        const left = Math.min(window.innerWidth - dropW - 12, Math.max(8, rect.left));
        const spaceBelow = window.innerHeight - rect.bottom - 12;
        const openAbove = spaceBelow < 180 && rect.top > 220;
        medDd.style.width = `${dropW}px`;
        medDd.style.left = `${left}px`;
        if (openAbove) {
          medDd.style.top = "auto";
          medDd.style.bottom = `${window.innerHeight - rect.top + 4}px`;
        } else {
          medDd.style.bottom = "auto";
          medDd.style.top = `${rect.bottom + 4}px`;
        }
      };

      const hideMedDropdown = () => {
        if (medDd && medDd._ownerInput === nameInput) {
          medDd.style.display = "none";
          medDd._ownerInput = null;
        }
      };

      const renderMedDropdown = (showAll = false) => {
        if (!medDd) return;
        const q = (showAll ? "" : nameInput.value).trim().toLowerCase();
        const filtered = !q
          ? [...medicines].sort((a, b) => (a.name || "").localeCompare(b.name || ""))
          : medicines.filter(m => {
              const hay = `${m.name || ""} ${m.company || ""} ${m.salt_composition || ""}`.toLowerCase();
              return hay.includes(q);
            }).sort((a, b) => {
              const as = (a.name || "").toLowerCase().startsWith(q);
              const bs = (b.name || "").toLowerCase().startsWith(q);
              if (as && !bs) return -1;
              if (!as && bs) return 1;
              return (a.name || "").localeCompare(b.name || "");
            });

        ddMatches = filtered.slice(0, 60);
        if (!ddMatches.length) {
          medDd._ownerInput = nameInput;
          positionMedDropdown();
          medDd.innerHTML = `<div class="pur-med-empty">No matching medicine — press Enter to add as typed or click "+ New Medicine"</div>`;
          medDd.style.display = "block";
          return;
        }

        const curValLower = nameInput.value.trim().toLowerCase();
        const exactIdx = curValLower ? ddMatches.findIndex(m => (m.name || "").toLowerCase() === curValLower) : -1;
        if (exactIdx >= 0) ddHighlightIdx = exactIdx;
        else if (ddHighlightIdx >= ddMatches.length || ddHighlightIdx < 0) ddHighlightIdx = 0;

        medDd._ownerInput = nameInput;
        positionMedDropdown();
        medDd.innerHTML = ddMatches.map((m, idx) => `
          <div class="pur-med-option ${idx === ddHighlightIdx ? "active" : ""}" data-idx="${idx}">
            <div class="pur-med-opt-main">
              <div class="pur-med-opt-name">${escHtml(m.name)}</div>
              ${m.company ? `<div class="pur-med-opt-sub">${escHtml(m.company)}${m.pack_size ? ` • ${escHtml(m.pack_size)}` : ""}</div>` : ""}
            </div>
            <div class="pur-med-opt-right">
              <span class="pur-med-opt-mrp">MRP ₹${Number(m.mrp || m.selling_rate || 0).toFixed(2)}</span>
              <span class="pur-med-opt-qty ${Number(m.available_qty || 0) <= 0 ? "out" : ""}">${Number(m.available_qty || 0)} pk</span>
            </div>
          </div>
        `).join("");
        medDd.style.display = "block";

        const activeEl = medDd.querySelector(`.pur-med-option[data-idx="${ddHighlightIdx}"]`);
        if (activeEl && activeEl.scrollIntoView) {
          activeEl.scrollIntoView({ block: "nearest" });
        }

        medDd.querySelectorAll(".pur-med-option").forEach(opt => {
          opt.addEventListener("mouseenter", () => {
            ddHighlightIdx = Number(opt.dataset.idx);
            medDd.querySelectorAll(".pur-med-option").forEach(el => {
              el.classList.toggle("active", Number(el.dataset.idx) === ddHighlightIdx);
            });
          });
          opt.addEventListener("mousedown", (ev) => {
            ev.preventDefault();
            const chosen = ddMatches[Number(opt.dataset.idx)];
            if (chosen) {
              applyMatchedMedicine(chosen, true);
              hideMedDropdown();
              batchInput?.focus();
            }
          });
        });
      };

      nameInput.addEventListener("focus", () => {
        ddHighlightIdx = 0;
        renderMedDropdown(false);
      });
      nameInput.addEventListener("input", () => {
        ddHighlightIdx = 0;
        renderMedDropdown(false);
      });
      nameInput.addEventListener("blur", () => {
        setTimeout(() => hideMedDropdown(), 120);
      });
      nameCaretBtn?.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        if (medDd && medDd.style.display !== "none" && medDd._ownerInput === nameInput) {
          hideMedDropdown();
        } else {
          nameInput.focus();
          renderMedDropdown(true);
        }
      });
      nameInput.addEventListener("keydown", (ev) => {
        const isOpen = medDd && medDd.style.display !== "none" && medDd._ownerInput === nameInput;
        if (ev.key === "ArrowDown") {
          ev.preventDefault();
          if (!isOpen) {
            renderMedDropdown(false);
            return;
          }
          if (ddMatches.length) {
            ddHighlightIdx = (ddHighlightIdx + 1) % ddMatches.length;
            medDd.querySelectorAll(".pur-med-option").forEach(el => {
              el.classList.toggle("active", Number(el.dataset.idx) === ddHighlightIdx);
            });
            medDd.querySelector(`.pur-med-option[data-idx="${ddHighlightIdx}"]`)?.scrollIntoView({ block: "nearest" });
          }
        } else if (ev.key === "ArrowUp") {
          ev.preventDefault();
          if (isOpen && ddMatches.length) {
            ddHighlightIdx = (ddHighlightIdx - 1 + ddMatches.length) % ddMatches.length;
            medDd.querySelectorAll(".pur-med-option").forEach(el => {
              el.classList.toggle("active", Number(el.dataset.idx) === ddHighlightIdx);
            });
            medDd.querySelector(`.pur-med-option[data-idx="${ddHighlightIdx}"]`)?.scrollIntoView({ block: "nearest" });
          }
        } else if (ev.key === "Enter" && isOpen && ddMatches[ddHighlightIdx] && nameInput.value.trim()) {
          applyMatchedMedicine(ddMatches[ddHighlightIdx], true);
          hideMedDropdown();
        } else if (ev.key === "Escape" && isOpen) {
          ev.stopPropagation();
          hideMedDropdown();
        }
      });

      const calcRow = () => {
        let dPct = Number(discInput?.value) || 0;
        if (dPct < 0) dPct = 0;
        if (dPct > 100) {
          dPct = 100;
          if (discInput) discInput.value = "100";
        }
        const pA = packAInput?.value.trim() || "1";
        const pB = packBInput?.value.trim() || "10";
        const packInfo = MedHub.parsePackSize ? MedHub.parsePackSize(`${pA}x${pB}`) : { unitsPerPack: 10 };
        const calc = self.calculatePurchaseItem({
          qty: qtyInput.value,
          free: freeInput?.value,
          sellReturn: returnInput?.value,
          rate: rateInput.value,
          discPct: dPct,
          sgstPct: sgstInput?.value,
          cgstPct: cgstInput?.value
        });
        const packHintEl = tr.querySelector(".pur-pack-units-hint");
        const qtyTabsHintEl = tr.querySelector(".pur-qty-tablets-hint");
        const freeHintEl = tr.querySelector(".pur-free-hint");
        const retHintEl = tr.querySelector(".pur-return-hint");
        if (packHintEl) packHintEl.innerText = `1 pk = ${packInfo.unitsPerPack} tabs`;
        if (qtyTabsHintEl) {
          qtyTabsHintEl.innerText = `= ${Number((calc.totalStockPacks * packInfo.unitsPerPack).toFixed(2))} tabs${calc.scheme.freeBonus > 0 ? ` (${calc.totalStockPacks} pks)` : ""}`;
        }
        if (freeHintEl) {
          freeHintEl.innerText = calc.scheme.isScheme
            ? `Scheme ${calc.scheme.display}`
            : (calc.scheme.freeBonus > 0 ? `+${calc.scheme.freeBonus} free` : "0 free");
        }
        if (retHintEl) {
          retHintEl.innerText = calc.sellReturn > 0 ? `-${calc.sellReturn} ret` : "0 ret";
        }

        if (amountInput) amountInput.value = calc.gross.toFixed(2);
        if (nRateInput) nRateInput.value = calc.netRate.toFixed(2);
        updateInspectorForRow(tr, calc, packInfo);
        recalcSummary();
      };

      const updateInspectorForRow = (rowEl, calcData = null, pInfo = null) => {
        const nm = rowEl.querySelector(".pur-item-name")?.value.trim() || "—";
        const bNo = rowEl.querySelector(".pur-item-batch")?.value.trim() || "—";
        const hsnV = rowEl.querySelector(".pur-item-hsn")?.value.trim() || "—";
        const mrpV = Number(rowEl.querySelector(".pur-item-mrp")?.value) || 0;
        const pA = rowEl.querySelector(".pur-item-pack-a")?.value.trim() || "1";
        const pB = rowEl.querySelector(".pur-item-pack-b")?.value.trim() || "10";
        const expEl = rowEl.querySelector("select.expiry-my-select") ? rowEl : null;
        const expM = expEl ? (rowEl.querySelector(".expiry-month-select")?.value || "") : "";
        const expY = expEl ? (rowEl.querySelector(".expiry-year-select")?.value || "") : "";
        const expTxt = (expM && expY) ? `${expM}/${String(expY).slice(-2)}` : "—";
        const sgstV = Number(rowEl.querySelector(".pur-item-sgst")?.value) || 0;
        const cgstV = Number(rowEl.querySelector(".pur-item-cgst")?.value) || 0;
        const qV = Number(rowEl.querySelector(".pur-item-qty")?.value) || 0;
        const fRaw = rowEl.querySelector(".pur-item-free")?.value.trim() || "0";
        const rV = Number(rowEl.querySelector(".pur-item-return")?.value) || 0;
        const nrV = calcData ? calcData.netRate : (Number(rowEl.querySelector(".pur-item-nrate")?.value) || 0);
        const catMed = medicines.find(m => m.name && m.name.trim().toLowerCase() === nm.toLowerCase());
        const stockText = catMed ? `${catMed.available_qty || 0} pks` : "New / 0";

        const elName = document.getElementById("pur-insp-name");
        const elBatch = document.getElementById("pur-insp-batch");
        const elExp = document.getElementById("pur-insp-exp");
        const elStock = document.getElementById("pur-insp-stock");
        const elMrp = document.getElementById("pur-insp-mrp");
        const elNrate = document.getElementById("pur-insp-nrate");
        const elTax = document.getElementById("pur-insp-tax");
        const elFreeret = document.getElementById("pur-insp-freeret");
        const elHsn = document.getElementById("pur-insp-hsn");
        const elCal = document.getElementById("pur-insp-cal");
        if (elName) elName.textContent = `${nm} (${pA}x${pB})`;
        if (elBatch) elBatch.textContent = bNo;
        if (elExp) elExp.textContent = expTxt;
        if (elStock) elStock.textContent = stockText;
        if (elMrp) elMrp.textContent = `₹${mrpV.toFixed(2)}`;
        if (elNrate) elNrate.textContent = `₹${Number(nrV).toFixed(2)}`;
        if (elTax) elTax.textContent = `SGST ${sgstV}% + CGST ${cgstV}%`;
        if (elFreeret) elFreeret.textContent = `${fRaw} / -${rV}`;
        if (elHsn) elHsn.textContent = hsnV;
        if (elCal) elCal.textContent = `Qty:${qV}, Free:${fRaw}, P:${pA}x${pB}, T:${cgstV}+${sgstV}T, H:${hsnV}, [${Number(nrV).toFixed(2)}]`;
      };

      tr.addEventListener("focusin", () => updateInspectorForRow(tr));
      tr.addEventListener("click", () => updateInspectorForRow(tr));

      packAInput?.addEventListener("input", calcRow);
      packBInput?.addEventListener("input", calcRow);
      qtyInput.addEventListener("input", calcRow);
      freeInput?.addEventListener("input", calcRow);
      returnInput?.addEventListener("input", calcRow);
      rateInput.addEventListener("input", calcRow);
      discInput?.addEventListener("input", calcRow);
      sgstInput?.addEventListener("input", calcRow);
      cgstInput?.addEventListener("input", calcRow);

      delBtn.addEventListener("click", () => {
        if (tbody.querySelectorAll("tr").length > 1) {
          tr.remove();
          recalcSummary();
        } else {
          MedHub.toast("At least 1 medicine item is required.", "warning");
        }
      });

      calcRow();
      if (!prefill) {
        const scrollTask = () => {
          tr.scrollIntoView?.({ block: "center", behavior: "smooth" });
          if (typeof document !== "undefined" && document.activeElement === nameInput) {
            positionMedDropdown();
          }
        };
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(scrollTask);
        else scrollTask();
      }
    };

    const modalBodyScroll = modalWrap.querySelector?.(".modal-dialog-body");
    modalBodyScroll?.addEventListener("scroll", () => {
      const dd = document.getElementById("pur-floating-med-dropdown");
      if (dd && dd.style.display === "block" && dd._ownerInput) {
        const rect = dd._ownerInput.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom - 12;
        const openAbove = spaceBelow < 180 && rect.top > 220;
        dd.style.top = openAbove ? "auto" : `${rect.bottom + 4}px`;
        dd.style.bottom = openAbove ? `${window.innerHeight - rect.top + 4}px` : "auto";
      }
    }, { passive: true });

    let billDiscountType = initExtraDiscType;
    const billDiscInput = document.getElementById("pur-bill-discount");
    const billDiscTypeBtns = document.querySelectorAll(".pur-disc-type-btn");

    // Calculate Summary Totals (Taxable, Discount, GST, Net Total)
    const recalcSummary = () => {
      const rowsData = Array.from(tbody.querySelectorAll("tr")).map(tr => {
        const pA = tr.querySelector(".pur-item-pack-a")?.value.trim() || "1";
        const pB = tr.querySelector(".pur-item-pack-b")?.value.trim() || "10";
        return {
          name: tr.querySelector(".pur-item-name")?.value.trim() || "",
          pack_size: `${pA}x${pB}`,
          qty: Number(tr.querySelector(".pur-item-qty")?.value) || 0,
          free: tr.querySelector(".pur-item-free")?.value.trim() || "0",
          sellReturn: Math.max(0, Number(tr.querySelector(".pur-item-return")?.value) || 0),
          rate: Number(tr.querySelector(".pur-item-rate")?.value) || 0,
          discPct: Number(tr.querySelector(".pur-item-disc")?.value) || 0,
          sgstPct: Number(tr.querySelector(".pur-item-sgst")?.value) || 0,
          cgstPct: Number(tr.querySelector(".pur-item-cgst")?.value) || 0
        };
      });

      let billDiscVal = Number(billDiscInput?.value) || 0;
      if (billDiscVal < 0) {
        billDiscVal = 0;
        if (billDiscInput) billDiscInput.value = "0";
      }
      if (billDiscountType === "PERCENT" && billDiscVal > 100) {
        billDiscVal = 100;
        if (billDiscInput) billDiscInput.value = "100";
      }

      const summary = self.calculatePurchaseSummary(rowsData, billDiscVal, billDiscountType);

      const elItems = document.getElementById("pur-total-items-count");
      if (elItems) elItems.innerText = `${summary.itemCount} Medicines`;

      const elQty = document.getElementById("pur-total-qty-count");
      if (elQty) {
        const retSuffix = summary.totalReturnQty > 0 ? ` - ${summary.totalReturnQty} Ret` : "";
        elQty.innerText = (summary.totalFreeQty > 0 || summary.totalReturnQty > 0)
          ? `${summary.totalQty}${summary.totalFreeQty > 0 ? ` + ${summary.totalFreeQty} Free` : ""}${retSuffix} = ${summary.totalStockPacks} Packs (${summary.totalTablets} Tabs)`
          : `${summary.totalStockPacks} Packs (${summary.totalTablets} Tabs)`;
      }

      const elTaxable = document.getElementById("pur-taxable-amount-display");
      if (elTaxable) elTaxable.innerText = `₹${summary.finalTaxable.toFixed(2)}`;

      const elDisc = document.getElementById("pur-total-discount-display");
      if (elDisc) elDisc.innerText = `-₹${summary.totalDiscount.toFixed(2)}`;

      const elGst = document.getElementById("pur-gst-amount-display");
      if (elGst) elGst.innerText = `₹${summary.finalGst.toFixed(2)}`;

      const elSgstCgst = document.getElementById("pur-sgst-cgst-sub");
      if (elSgstCgst) elSgstCgst.innerText = `SGST ₹${summary.totalSgst.toFixed(2)} + CGST ₹${summary.totalCgst.toFixed(2)}`;

      const elTotal = document.getElementById("pur-total-amount-display");
      const displayTotal = (isEdit && summary.itemCount === 0 && Number(existingPurchase?.total_amount) > 0)
        ? Number(existingPurchase.total_amount)
        : summary.netTotal;
      if (elTotal) elTotal.innerText = `₹${displayTotal.toFixed(2)}`;

      const paidInp = document.getElementById("pur-paid-amount");
      const paidVal = paidInp && paidInp.value !== "" ? (Number(paidInp.value) || 0) : 0;
      const balanceAmt = Number((displayTotal - paidVal).toFixed(2));
      const elBal = document.getElementById("pur-balance-display");
      if (elBal) {
        elBal.innerText = `₹${balanceAmt.toFixed(2)}`;
        elBal.style.color = balanceAmt > 0.01 ? "#dc2626" : "#15803d";
      }

      return summary;
    };

    billDiscTypeBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        billDiscTypeBtns.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        billDiscountType = btn.dataset.type === "PERCENT" ? "PERCENT" : "AMOUNT";
        if (billDiscInput) {
          if (billDiscountType === "PERCENT") {
            billDiscInput.setAttribute("max", "100");
            if (Number(billDiscInput.value) > 100) billDiscInput.value = "100";
          } else {
            billDiscInput.removeAttribute("max");
          }
        }
        recalcSummary();
      });
    });

    billDiscInput?.addEventListener("input", recalcSummary);

    document.getElementById("pur-paid-amount")?.addEventListener("input", (e) => {
      e.target.dataset.touched = "true";
      recalcSummary();
    });

    // Populate pre-filled items in Edit mode, or 1 initial empty row in New mode
    const existingItems = Array.isArray(existingPurchase?.items) ? existingPurchase.items : [];
    if (isEdit && existingItems.length > 0) {
      existingItems.forEach(it => {
        addItemRow({
          ...it,
          name: it.medicine_name || it.name || ""
        });
      });
      recalcSummary();
    } else {
      addItemRow();
      if (isEdit) recalcSummary();
    }

    // Inline "+ New Medicine" directly from Purchase Screen (same modal as Medicines & Stock)
    document.getElementById("btn-pur-new-medicine")?.addEventListener("click", () => {
      const subWrap = document.getElementById("pur-sub-add-medicine-wrap");
      if (!subWrap || !MedHub.inventory?.openAddMedicineModal) {
        MedHub.toast("Add Medicine modal is not available", "error");
        return;
      }

      MedHub.inventory.openAddMedicineModal({
        wrapEl: subWrap,
        overlayZIndex: 2500,
        onSaved: async (savedMed) => {
          // Refresh live medicines catalog inside Purchase modal
          medicines = await MedHub.api.getMedicines();
          self.medicinesList = medicines;

          if (savedMed && savedMed.name) {
            // Find first empty row or append a new row
            let targetRow = Array.from(tbody.querySelectorAll("tr.pur-item-row"))
              .find(r => !r.querySelector(".pur-item-name")?.value.trim());
            if (!targetRow) {
              addItemRow();
              targetRow = tbody.lastElementChild;
            }
            if (targetRow) {
              const nameInp = targetRow.querySelector(".pur-item-name");
              const hsnInp = targetRow.querySelector(".pur-item-hsn");
              const mrpInp = targetRow.querySelector(".pur-item-mrp");
              const rateInp = targetRow.querySelector(".pur-item-rate");
              const sgstInp = targetRow.querySelector(".pur-item-sgst");
              const cgstInp = targetRow.querySelector(".pur-item-cgst");
              const packA = targetRow.querySelector(".pur-item-pack-a");
              const packB = targetRow.querySelector(".pur-item-pack-b");

              if (nameInp) nameInp.value = savedMed.name;
              targetRow.scrollIntoView?.({ block: "center", behavior: "smooth" });
              if (hsnInp && savedMed.hsn_code) hsnInp.value = savedMed.hsn_code;
              if (mrpInp && savedMed.mrp) mrpInp.value = savedMed.mrp;
              if (rateInp && savedMed.purchase_price) rateInp.value = savedMed.purchase_price;
              if (savedMed.cgst_percent !== undefined || savedMed.sgst_percent !== undefined || savedMed.gst_percent !== undefined) {
                const halfGst = (Number(savedMed.gst_percent) || 0) / 2;
                const sVal = savedMed.sgst_percent !== undefined ? Number(savedMed.sgst_percent) : halfGst;
                const cVal = savedMed.cgst_percent !== undefined ? Number(savedMed.cgst_percent) : halfGst;
                if (sgstInp) sgstInp.value = Number(sVal).toFixed(2);
                if (cgstInp) cgstInp.value = Number(cVal).toFixed(2);
              }
              if (savedMed.pack_size) {
                const parts = String(savedMed.pack_size).split(/[xX×*]/);
                if (parts.length >= 2) {
                  if (packA) packA.value = parts[0].trim() || "1";
                  if (packB) packB.value = parts[1].trim() || "10";
                } else if (packB) {
                  packB.value = savedMed.pack_size.trim();
                }
              }
              rateInp?.dispatchEvent(new Event("input"));
              targetRow.querySelector(".pur-item-batch")?.focus();
              targetRow.querySelector(".pur-item-batch")?.select();
            }
          }
        }
      });
    });

    // Auto-switch across ALL Purchase inputs & selects on Enter key
    const purchaseFormEl = document.getElementById("purchase-form");
    if (purchaseFormEl && MedHub.enableEnterNavigation) {
      MedHub.enableEnterNavigation(purchaseFormEl, {
        focusSubmitOnLast: true,
        autoFocusFirst: true,
        onEnter: (target, e, { focusField }) => {
          if (e.shiftKey) return false;

          const row = target.closest("tr.pur-item-row");
          if (target.classList.contains("pur-item-name") && row) {
            row._applyCatalogMatch?.();
            const hasOtherFilledRow = Array.from(tbody.querySelectorAll("tr.pur-item-row"))
              .some(r => r !== row && r.querySelector(".pur-item-name")?.value.trim());
            if (!target.value.trim() && hasOtherFilledRow) {
              e.preventDefault();
              e.stopPropagation();
              focusField(document.getElementById("pur-bill-discount") || document.getElementById("pur-payment-mode"));
              return true;
            }
            return false;
          }

          if ((target.classList.contains("pur-item-disc") || target.classList.contains("pur-item-cgst")) && row) {
            e.preventDefault();
            e.stopPropagation();
            const nextTr = row.nextElementSibling;
            if (nextTr) {
              focusField(nextTr.querySelector(".pur-item-name"));
            } else {
              addItemRow();
              const newTr = tbody.lastElementChild;
              focusField(newTr?.querySelector(".pur-item-name"));
            }
            return true;
          }

          return false;
        }
      });
    }

    // Add row button
    document.getElementById("btn-add-pur-item")?.addEventListener("click", () => {
      addItemRow();
      const newRow = tbody.lastElementChild;
      const newInp = newRow?.querySelector(".pur-item-name");
      newRow?.scrollIntoView?.({ block: "center", behavior: "smooth" });
      newInp?.focus();
    });

    // Close Modal helper
    const closeModal = () => { modalWrap.innerHTML = ""; };
    document.getElementById("btn-close-pur-modal")?.addEventListener("click", closeModal);
    document.getElementById("btn-cancel-pur-modal")?.addEventListener("click", closeModal);

    // Form Submission (Create or Full Edit)
    document.getElementById("purchase-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();

      const supplierName = document.getElementById("pur-supplier").value.trim();
      const invoiceNo = document.getElementById("pur-inv-no").value.trim();
      const purchaseDate = document.getElementById("pur-date").value;
      const paymentMode = document.getElementById("pur-payment-mode").value;
      const paidAmount = Number(document.getElementById("pur-paid-amount").value) || 0;

      // Extract all medicine rows
      const rows = tbody.querySelectorAll("tr");
      const items = [];
      const rowsForSummary = [];

      rows.forEach(tr => {
        const name = tr.querySelector(".pur-item-name")?.value.trim();
        const batchNo = tr.querySelector(".pur-item-batch")?.value.trim();
        const expMm = tr.querySelector(".pur-item-exp-mm")?.value?.trim();
        const expYy = tr.querySelector(".pur-item-exp-yy")?.value?.trim();
        const expDate = (expMm && expYy) ? `${expYy}-${expMm}` : "";
        const hsnCode = tr.querySelector(".pur-item-hsn")?.value.trim() || "";
        const packA = tr.querySelector(".pur-item-pack-a")?.value.trim() || "1";
        const packB = tr.querySelector(".pur-item-pack-b")?.value.trim() || "10";
        const packSize = `${packA}x${packB}`;
        const packInfo = MedHub.parsePackSize ? MedHub.parsePackSize(packSize) : { unitsPerPack: 10 };
        const qty = Math.max(0, Number(tr.querySelector(".pur-item-qty")?.value) || 0);
        const freeRaw = tr.querySelector(".pur-item-free")?.value.trim() || "";
        const parsedFree = self.parseFreeScheme(freeRaw);
        const freeQty = parsedFree.freeBonus;
        const sellReturnQty = Math.max(0, Number(tr.querySelector(".pur-item-return")?.value) || 0);
        const purchaseRate = Number(tr.querySelector(".pur-item-rate")?.value) || 0;
        const mrp = Number(tr.querySelector(".pur-item-mrp")?.value) || purchaseRate;
        const discPercent = Math.min(100, Math.max(0, Number(tr.querySelector(".pur-item-disc")?.value) || 0));
        const sgstPercent = Math.max(0, Number(tr.querySelector(".pur-item-sgst")?.value) || 0);
        const cgstPercent = Math.max(0, Number(tr.querySelector(".pur-item-cgst")?.value) || 0);

        const calc = self.calculatePurchaseItem({
          qty,
          free: freeRaw,
          sellReturn: sellReturnQty,
          rate: purchaseRate,
          discPct: discPercent,
          sgstPct: sgstPercent,
          cgstPct: cgstPercent
        });

        if (name && (calc.totalStockPacks > 0 || qty > 0 || sellReturnQty > 0)) {
          rowsForSummary.push({
            name,
            pack_size: packSize,
            qty,
            free: freeRaw,
            free_qty: freeQty,
            sellReturn: sellReturnQty,
            sell_return_qty: sellReturnQty,
            rate: purchaseRate,
            discPct: discPercent,
            sgstPct: sgstPercent,
            cgstPct: cgstPercent
          });
          items.push({
            medicine_name: name,
            name: name,
            batch_no: batchNo || ("BT-" + Date.now().toString().slice(-4)),
            expiry_date: expDate || "2028-12-31",
            hsn_code: hsnCode,
            pack_size: packSize,
            units_per_pack: packInfo.unitsPerPack,
            total_tablets: Number((calc.totalStockPacks * packInfo.unitsPerPack).toFixed(2)),
            quantity: qty,
            free_qty: freeQty,
            free_scheme: parsedFree.isScheme ? parsedFree.display : "",
            sell_return_qty: sellReturnQty,
            total_stock_packs: calc.totalStockPacks,
            purchase_rate: purchaseRate,
            mrp: mrp,
            discount_percent: discPercent,
            discount_amount: Number(calc.discAmt.toFixed(2)),
            sgst_percent: Number(sgstPercent.toFixed(2)),
            cgst_percent: Number(cgstPercent.toFixed(2)),
            gst_percent: calc.gstPct,
            gross_amount: Number(calc.gross.toFixed(2)),
            taxable_amount: Number(calc.taxable.toFixed(2)),
            gst_amount: Number(calc.gstAmt.toFixed(2)),
            net_rate: Number(calc.netRate.toFixed(2)),
            line_total: Number(calc.lineTotal.toFixed(2))
          });
        }
      });

      const isLegacyGeneralEdit = isEdit && existingItems.length === 0 && Number(existingPurchase?.total_amount) > 0;
      if (items.length === 0 && !isLegacyGeneralEdit) {
        MedHub.toast("Please add at least one valid medicine and quantity.", "warning");
        return;
      }

      const finalSummary = self.calculatePurchaseSummary(
        rowsForSummary,
        Number(billDiscInput?.value) || 0,
        billDiscountType
      );
      const totalAmount = (items.length === 0 && isLegacyGeneralEdit)
        ? Number(existingPurchase.total_amount)
        : Number(finalSummary.netTotal.toFixed(2));
      const status = paidAmount >= totalAmount ? "PAID" : (paidAmount > 0 ? "PARTIAL" : "DUE");

      const purchasePayload = {
        supplier_name: supplierName,
        invoice_no: invoiceNo,
        purchase_date: purchaseDate,
        taxable_amount: Number(finalSummary.finalTaxable.toFixed(2)),
        discount_amount: Number(finalSummary.totalDiscount.toFixed(2)),
        extra_discount: Number(billDiscInput?.value) || 0,
        extra_discount_type: billDiscountType,
        sgst_amount: Number(finalSummary.totalSgst.toFixed(2)),
        cgst_amount: Number(finalSummary.totalCgst.toFixed(2)),
        gst_amount: Number(finalSummary.finalGst.toFixed(2)),
        total_amount: totalAmount,
        paid_amount: paidAmount,
        status: status,
        payment_mode: paymentMode,
        items: items
      };

      const savePurBtn = document.getElementById("btn-save-pur-modal");
      const origPurBtnText = savePurBtn ? savePurBtn.textContent : "";
      if (savePurBtn) {
        savePurBtn.disabled = true;
        savePurBtn.textContent = "Saving...";
      }

      try {
        const saved = isEdit
          ? await MedHub.api.updatePurchase(existingPurchase.id || existingPurchase.invoice_no, purchasePayload, existingItems)
          : await MedHub.api.createPurchase(purchasePayload);

        if (saved) {
          MedHub.toast(
            isEdit
              ? `Purchase Invoice "${invoiceNo}" updated successfully!`
              : `Purchase Invoice "${invoiceNo}" with ${items.length} medicines saved & stock updated!`,
            "success"
          );
          closeModal();
          self.purchasesList = await MedHub.api.getPurchases();
          self.render(document.getElementById("page-content"));
        } else {
          MedHub.toast(isEdit ? "Failed to update purchase" : "Failed to save purchase", "error");
        }
      } finally {
        if (savePurBtn) {
          savePurBtn.disabled = false;
          if (origPurBtnText) savePurBtn.textContent = origPurBtnText;
        }
      }
    });
  },

  // --------------------------------------------------------------------------
  // MODAL 2: VIEW PURCHASE DETAILS & INVOICE BREAKDOWN
  // --------------------------------------------------------------------------
  openPurchaseDetailModal(purchase) {
    const modalWrap = document.getElementById("new-purchase-modal-wrap");
    if (!modalWrap) return;

    const items = Array.isArray(purchase.items) ? purchase.items : [];
    const totalQty = items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
    const totalFree = items.reduce((sum, it) => sum + Math.max(0, Number(it.free_qty) || 0), 0);
    const totalReturn = items.reduce((sum, it) => sum + Math.max(0, Number(it.sell_return_qty) || 0), 0);
    const totalStockUnits = Math.max(0, totalQty + totalFree - totalReturn);
    const isPaid = (purchase.status || "").toUpperCase().includes("PAID");
    const store = MedHub.state.store || {};

    modalWrap.innerHTML = `
      <div class="modal-overlay purchase-detail-overlay">
        <div class="modal-box purchase-detail-modal-box" style="max-width: 1120px; width: 96vw;">
          <div class="modal-header-dialog purchase-detail-screen-head" style="padding: 16px 24px; border-bottom: 1.5px solid var(--cream-border); display: flex; justify-content: space-between; align-items: center;">
            <div>
              <h3 class="modal-dialog-title" style="margin: 0; font-size: 18px; color: var(--black-deep);">
                Purchase Invoice Details — ${purchase.invoice_no || "INV-DETAILS"}
              </h3>
              <p style="margin: 3px 0 0; font-size: 12px; color: var(--black-soft);">
                Supplier: <strong>${purchase.supplier_name || "Pharma Distributor"}</strong> • Date: ${MedHub.formatDate(purchase.purchase_date)}
              </p>
            </div>
            <button type="button" class="btn-dialog-close" id="btn-close-pur-view">${MedHub.icons.close}</button>
          </div>

          <div class="modal-dialog-body purchase-detail-body" style="padding: 20px 24px; max-height: 75vh; overflow-y: auto;">
            <div id="printable-purchase-detail" class="printable-purchase-sheet">
              <div class="purchase-print-store-head">
                <div style="font-size: 17px; font-weight: 900; text-transform: uppercase;">${store.store_name || "MEDICAL STORE"}</div>
                ${store.address ? `<div style="font-size: 11px;">${store.address}${store.city ? `, ${store.city}` : ""}</div>` : ""}
                <div style="font-size: 10.5px; margin-top: 2px;">
                  ${store.phone ? `Ph: ${store.phone} ` : ""}${store.gstin ? `| GSTIN: ${store.gstin} ` : ""}${store.dl_no_20b ? `| D.L.: ${store.dl_no_20b}` : ""}
                </div>
                <div style="margin-top: 6px; padding-top: 6px; border-top: 1px dashed #94a3b8; font-size: 13px; font-weight: 800;">
                  PURCHASE INVOICE RECORD — ${purchase.invoice_no || "INV-DETAILS"} (${purchase.supplier_name || "Pharma Distributor"})
                </div>
              </div>

              <!-- Meta Details Card -->
              <div style="background: #f8fafc; border: 1px solid var(--cream-border); border-radius: 8px; padding: 14px 18px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 18px;">
                <div>
                  <span style="font-size: 11px; color: var(--black-soft); font-weight: 600; text-transform: uppercase;">Invoice No</span>
                  <div style="font-size: 14px; font-weight: 800; color: var(--black-deep); margin-top: 2px;">${purchase.invoice_no || "—"}</div>
                </div>
                <div>
                  <span style="font-size: 11px; color: var(--black-soft); font-weight: 600; text-transform: uppercase;">Purchase Date</span>
                  <div style="font-size: 14px; font-weight: 800; color: var(--black-deep); margin-top: 2px;">${MedHub.formatDate(purchase.purchase_date)}</div>
                </div>
                <div>
                  <span style="font-size: 11px; color: var(--black-soft); font-weight: 600; text-transform: uppercase;">Payment Status</span>
                  <div style="margin-top: 2px;"><span class="badge-status ${isPaid ? 'status-in' : 'status-low'}">${purchase.status || "RECEIVED"}</span></div>
                </div>
                <div>
                  <span style="font-size: 11px; color: var(--black-soft); font-weight: 600; text-transform: uppercase;">Payment Mode</span>
                  <div style="font-size: 14px; font-weight: 800; color: var(--black-deep); margin-top: 2px;">${purchase.payment_mode || "BANK TRANSFER"}</div>
                </div>
              </div>

              <!-- Medicines Breakdown Table -->
              <h4 style="font-size: 14px; font-weight: 700; color: var(--black-deep); margin: 0 0 8px;">
                Medicine Breakdown (${items.length} items, ${totalQty}${totalFree > 0 ? ` + ${totalFree} Free = ${totalStockUnits}` : ""} units)
              </h4>

            <div style="overflow-x: auto; border: 1px solid var(--cream-border); border-radius: 8px;">
              <table class="data-table" style="width: 100%; font-size: 12.5px;">
                <thead>
                  <tr style="background: #f8fafc;">
                    <th style="width: 30px;">Sr.</th>
                    <th>Description</th>
                    <th>Pack</th>
                    <th>Batch</th>
                    <th>Exp.</th>
                    <th>HSN</th>
                    <th style="text-align: right;">MRP</th>
                    <th style="text-align: center;">Qty</th>
                    <th style="text-align: center;">Free</th>
                    <th style="text-align: center;">Sell Ret.</th>
                    <th style="text-align: right;">Rate</th>
                    <th style="text-align: center;">Dis%</th>
                    <th style="text-align: center;">SGST</th>
                    <th style="text-align: center;">CGST</th>
                    <th style="text-align: right;">Amount</th>
                    <th style="text-align: right;">N.Rate</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.length ? items.map((it, idx) => {
                    const gstVal = it.gst_percent !== undefined ? Number(it.gst_percent) : 12;
                    const sgstShow = it.sgst_percent !== undefined ? Number(it.sgst_percent) : (gstVal / 2);
                    const cgstShow = it.cgst_percent !== undefined ? Number(it.cgst_percent) : (gstVal / 2);
                    const freeShow = it.free_scheme ? it.free_scheme : (Number(it.free_qty) > 0 ? String(it.free_qty) : "—");
                    const retQtyVal = Math.max(0, Number(it.sell_return_qty) || 0);
                    const retShow = retQtyVal > 0 ? `-${retQtyVal}` : "—";
                    const calcFallback = this.calculatePurchaseItem({
                      qty: it.quantity,
                      free: it.free_scheme || it.free_qty,
                      sellReturn: retQtyVal,
                      rate: it.purchase_rate,
                      discPct: it.discount_percent,
                      gstPct: gstVal,
                      sgstPct: it.sgst_percent,
                      cgstPct: it.cgst_percent
                    });
                    const grossShow = it.gross_amount !== undefined ? Number(it.gross_amount) : calcFallback.gross;
                    const nRateShow = it.net_rate !== undefined ? Number(it.net_rate) : calcFallback.netRate;
                    return `
                      <tr>
                        <td style="color: #64748b; font-weight: 600;">${idx + 1}</td>
                        <td><strong>${it.medicine_name || it.name}</strong></td>
                        <td>${it.pack_size || "1x10"}</td>
                        <td><code>${it.batch_no || "—"}</code></td>
                        <td>${MedHub.formatExpiry ? MedHub.formatExpiry(it.expiry_date) : MedHub.formatDate(it.expiry_date)}</td>
                        <td>${it.hsn_code || "3004"}</td>
                        <td style="text-align: right;">${Number(it.mrp || 0).toFixed(2)}</td>
                        <td style="text-align: center; font-weight: 700;">
                          ${it.quantity}
                          <div style="font-size:10px;color:#64748b;font-weight:500;">${MedHub.formatPackStockSmart ? MedHub.formatPackStockSmart(calcFallback.totalStockPacks, it.pack_size || "1x10", it).primaryText : ""}</div>
                        </td>
                        <td style="text-align: center; font-weight: 700; color: #059669;">${freeShow}</td>
                        <td style="text-align: center; font-weight: 700; color: #b91c1c;">${retShow}</td>
                        <td style="text-align: right;">${Number(it.purchase_rate || 0).toFixed(2)}</td>
                        <td style="text-align: center;">${Number(it.discount_percent || 0).toFixed(2)}</td>
                        <td style="text-align: center;">${sgstShow.toFixed(2)}</td>
                        <td style="text-align: center;">${cgstShow.toFixed(2)}</td>
                        <td style="text-align: right; font-weight: 700;">${grossShow.toFixed(2)}</td>
                        <td style="text-align: right; font-weight: 700; color: #1d4ed8;">${nRateShow.toFixed(2)}</td>
                      </tr>
                    `;
                  }).join("") : `
                    <tr>
                      <td colspan="16" style="text-align: center; color: #64748b; padding: 18px;">
                        Specific medicine items were not logged for this invoice. Total Invoice Amount: ₹${Number(purchase.total_amount).toFixed(2)}
                      </td>
                    </tr>
                  `}
                </tbody>
                <tfoot>
                  ${(Number(purchase.discount_amount) > 0 || Number(purchase.gst_amount) > 0) ? `
                    <tr style="background: #ffffff; font-size: 12.5px; color: var(--black-soft);">
                      <td colspan="15" style="text-align: right;">
                        ${Number(purchase.taxable_amount) > 0 ? `Taxable: <strong>₹${Number(purchase.taxable_amount).toFixed(2)}</strong> &nbsp;|&nbsp; ` : ""}
                        ${Number(purchase.discount_amount) > 0 ? `Discount: <strong style="color:#16a34a;">-₹${Number(purchase.discount_amount).toFixed(2)}</strong> &nbsp;|&nbsp; ` : ""}
                        ${Number(purchase.gst_amount) > 0 ? `SGST + CGST: <strong>₹${Number(purchase.gst_amount).toFixed(2)}</strong>` : ""}
                      </td>
                      <td></td>
                    </tr>
                  ` : ""}
                  <tr style="background: #f8fafc; font-weight: 800; font-size: 14px;">
                    <td colspan="7">Grand Total:</td>
                    <td style="text-align: center;">${totalQty}</td>
                    <td style="text-align: center; color: #059669;">${totalFree > 0 ? `+${totalFree}` : "—"}</td>
                    <td style="text-align: center; color: #b91c1c;">${totalReturn > 0 ? `-${totalReturn}` : "—"}</td>
                    <td colspan="4"></td>
                    <td colspan="2" style="text-align: right; color: #1d4ed8;">₹${Number(purchase.total_amount).toFixed(2)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            </div>

            <div class="purchase-detail-actions" style="margin-top: 20px; display: flex; justify-content: flex-end; gap: 10px;">
              <button type="button" class="btn-outline" id="btn-print-pur-invoice">
                ${MedHub.icons.print} Print Purchase Record
              </button>
              <button type="button" class="btn-primary" id="btn-close-pur-view-ok">
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    const closeDetail = () => {
      document.body.classList.remove("printing-purchase-detail");
      modalWrap.innerHTML = "";
    };
    document.getElementById("btn-close-pur-view")?.addEventListener("click", closeDetail);
    document.getElementById("btn-close-pur-view-ok")?.addEventListener("click", closeDetail);

    document.getElementById("btn-print-pur-invoice")?.addEventListener("click", () => {
      document.body.classList.add("printing-purchase-detail");
      const cleanupPrint = () => {
        document.body.classList.remove("printing-purchase-detail");
        window.removeEventListener("afterprint", cleanupPrint);
      };
      window.addEventListener("afterprint", cleanupPrint);
      window.print();
      setTimeout(cleanupPrint, 1200);
    });
  },

  // --------------------------------------------------------------------------
  // MODAL 3: EDIT PURCHASE INVOICE (FULL-SCREEN PRE-FILLED EDITOR)
  // --------------------------------------------------------------------------
  openEditPurchaseModal(p) {
    this.openNewPurchaseModal(p);
  }
};
