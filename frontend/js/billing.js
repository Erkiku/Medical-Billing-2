// ============================================================================
// MedEduHub - POS Billing Screen (js/billing.js)
// Redesigned to exact UI of Screenshot 1 (Customer & Doctor 2-card layout)
// ============================================================================

window.MedHub = window.MedHub || {};

MedHub.billing = {
  inspectedItem: null,
  _isSubmittingBill: false,
  _f9Handler: null,
  _printKeyHandler: null,
  _lastBillSig: "",
  _lastBillAt: 0,
  _doctorEditedByUser: false,
  _nrxEditedByUser: false,

  getEffectiveStockForMed(med, excludeCartIdx = -1) {
    if (!med) return { tracked: false, totalStock: Infinity, inCartQty: 0, remaining: Infinity, unitsPerPack: 1 };
    const norm = (s) => String(s || "").trim().toLowerCase();
    const medId = med.medicine_id || med.id;
    const medName = norm(med.name || med.medicine_name);
    const catalogPool = (MedHub.state?.medicines && MedHub.state.medicines.length)
      ? MedHub.state.medicines
      : (MedHub.api?._getLocalMedicines ? MedHub.api._getLocalMedicines() : []);
    const catMed = catalogPool.find(m =>
      (medId && String(m.id) === String(medId)) || (medName && norm(m.name) === medName)
    );
    const packSizeStr = catMed?.pack_size || med.pack_size || "1x10";
    const parsedPack = MedHub.parsePackSize ? MedHub.parsePackSize(packSizeStr) : { unitsPerPack: 10 };
    const unitsPerPack = Math.max(1, Number(med.units_per_pack || parsedPack.unitsPerPack || 10));

    let rawAvailUnits;
    if (catMed && catMed.available_qty !== undefined) {
      rawAvailUnits = MedHub.convertPacksToUnits
        ? MedHub.convertPacksToUnits(catMed.available_qty, packSizeStr)
        : Number((Number(catMed.available_qty) * unitsPerPack).toFixed(2));
    } else if (med.available_qty !== undefined) {
      rawAvailUnits = MedHub.convertPacksToUnits
        ? MedHub.convertPacksToUnits(med.available_qty, packSizeStr)
        : Number((Number(med.available_qty) * unitsPerPack).toFixed(2));
    } else if (med.chosenBatch && med.chosenBatch.quantity !== undefined) {
      rawAvailUnits = MedHub.convertPacksToUnits
        ? MedHub.convertPacksToUnits(med.chosenBatch.quantity, packSizeStr)
        : Number((Number(med.chosenBatch.quantity) * unitsPerPack).toFixed(2));
    } else if (med.max_stock !== undefined && Number(med.max_stock) < 9999) {
      const mVal = Number(med.max_stock);
      rawAvailUnits = med.max_stock_is_units
        ? mVal
        : Number((mVal * unitsPerPack).toFixed(2));
    }
    if (rawAvailUnits === undefined || Number.isNaN(rawAvailUnits)) {
      return { tracked: false, totalStock: Infinity, inCartQty: 0, remaining: Infinity, unitsPerPack };
    }

    let editAllow = 0;
    const editItems = Array.isArray(MedHub.state?.editingBill?.items)
      ? MedHub.state.editingBill.items
      : (Array.isArray(MedHub.state?.editingBill?.original?.items)
        ? MedHub.state.editingBill.original.items
        : (Array.isArray(MedHub.state?.editingBill?.original?.bill_items) ? MedHub.state.editingBill.original.bill_items : []));
    for (const oi of editItems) {
      const matchId = medId && oi.medicine_id && String(oi.medicine_id) === String(medId);
      const matchName = medName && norm(oi.medicine_name || oi.name) === medName;
      if (matchId || matchName) {
        const rawEditQty = (Number(oi.quantity) || 0) + Math.max(0, Number(oi.free_qty) || 0);
        editAllow += oi.qty_unit === "pack" ? Number((rawEditQty * unitsPerPack).toFixed(2)) : rawEditQty;
      }
    }

    let inCartQty = 0;
    const cartList = Array.isArray(MedHub.state?.cart) ? MedHub.state.cart : [];
    cartList.forEach((ci, idx) => {
      if (idx === excludeCartIdx) return;
      const matchId = medId && ci.medicine_id && String(ci.medicine_id) === String(medId);
      const matchName = medName && norm(ci.name || ci.medicine_name) === medName;
      if (matchId || matchName) {
        const rawCartQty = (Number(ci.quantity) || 0) + Math.max(0, Number(ci.free_qty) || 0);
        inCartQty += ci.qty_unit === "pack" ? Number((rawCartQty * unitsPerPack).toFixed(2)) : rawCartQty;
      }
    });

    const totalStock = Math.max(0, Number((rawAvailUnits + editAllow).toFixed(2)));
    const remaining = Math.max(0, Number((totalStock - inCartQty).toFixed(2)));
    return {
      tracked: true,
      unitsPerPack,
      packSize: packSizeStr,
      totalStock,
      inCartQty,
      remaining,
      totalStockPacks: Number((totalStock / unitsPerPack).toFixed(4)),
      remainingPacks: Number((remaining / unitsPerPack).toFixed(4))
    };
  },

  getDefaultStoreDoctor() {
    const liveStore = (MedHub.state && MedHub.state.store) ? MedHub.state.store : {};
    const hasLoggedInStore = Boolean(
      MedHub.state?.isAuthenticated ||
      liveStore.id ||
      liveStore.user_email ||
      liveStore.pharmacist_name
    );
    if (!hasLoggedInStore) return { name: "", phone: "", hospital: "" };
    const rawName = String(
      (liveStore.pharmacist_name && String(liveStore.pharmacist_name).trim()) ||
      (MedHub.state?.user?.name && String(MedHub.state.user.name).trim()) ||
      ""
    ).trim();
    const rawDigits = String(liveStore.phone || "").replace(/\D/g, "");
    const phone10 = rawDigits.length >= 10 ? rawDigits.slice(-10) : rawDigits;
    return {
      name: rawName,
      phone: phone10,
      hospital: String(liveStore.store_name || "").trim()
    };
  },

  render(container) {
    if ((!MedHub.state.medicines || MedHub.state.medicines.length === 0) && MedHub.api?.getMedicines) {
      MedHub.api.getMedicines().catch(() => {});
    }
    const store = { ...MedHub.defaultStore, ...MedHub.state.store };
    const editingBill = MedHub.state.editingBill || null;
    if (!editingBill && !this._doctorEditedByUser) {
      const defDoc = this.getDefaultStoreDoctor();
      if (!MedHub.state.doctor.name && defDoc.name) {
        MedHub.state.doctor.name = defDoc.name;
      }
      if (!MedHub.state.doctor.phone && defDoc.phone) {
        MedHub.state.doctor.phone = defDoc.phone;
      }
      if (!MedHub.state.doctor.hospital && defDoc.hospital) {
        MedHub.state.doctor.hospital = defDoc.hospital;
      }
    }
    const escAttr = (val) => String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    const todayStr = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).replace(/\//g, "-");
    const activeInspect = this.inspectedItem || MedHub.state.cart[MedHub.state.cart.length - 1] || null;
    const fillerCount = Math.max(0, 3 - MedHub.state.cart.length);
    const nrxStats = MedHub.api?.getNrxDispenseStats ? MedHub.api.getNrxDispenseStats() : { peopleCount: 0, totalUnits: 0 };
    const activeNrxItems = this.getNrxItems ? this.getNrxItems(MedHub.state.cart) : [];
    const showNrxRow = activeNrxItems.length > 0;

    container.innerHTML = `
      <div class="billing-page-wrap marg-full-blueprint">
        <!-- TOP MARG ERP 9+ TITLE BAR -->
        <div class="marg-erp-shell">
          <div class="marg-blue-header marg-erp-topbar">
            <div class="marg-header-left">
              <span class="marg-logo-text">${editingBill ? `✏️ EDIT INVOICE #${editingBill.bill_no}` : "SALE / BILLING ENTRY"}</span>
              <span class="marg-mode-badge" style="${editingBill ? "background:#fef3c7;color:#92400e;border-color:#fcd34d;" : ""}">${editingBill ? `EDIT MODE • BILL #${editingBill.bill_no}` : "TYPE: LOCAL / RETAIL"}</span>
              ${editingBill ? `
                <button type="button" id="btn-cancel-bill-edit" style="margin-left:8px;padding:3px 10px;border-radius:6px;background:rgba(255,255,255,0.18);color:#ffffff;border:1px solid rgba(255,255,255,0.4);font-size:11px;font-weight:700;cursor:pointer;">
                  ✕ Cancel Edit
                </button>
              ` : ""}
            </div>
            <div class="marg-header-right" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <span class="marg-shortcut-hint"><strong>${store.store_name || "SAGAR MEDICAL STORE"}</strong> • Date: <strong>${todayStr}</strong> • Enter ↵ shifts box</span>
              <button type="button" id="btn-pos-fullscreen-toggle" class="marg-pos-nav-btn" title="Toggle Browser Fullscreen">
                ⛶ Fullscreen
              </button>
              <button type="button" id="btn-pos-exit-full" class="marg-pos-nav-btn exit" title="Exit POS Full Mode & Return to Dashboard">
                ← Menu / Dashboard
              </button>
            </div>
          </div>

          <!-- PARTY / CUSTOMER & DOCTOR LEDGER HEADER (MARG BLUEPRINT) -->
          <div class="marg-party-header">
            <div class="marg-party-row">
              <div class="marg-party-field marg-pf-name">
                <label class="marg-pf-lbl" for="cust-name">Name / Patient <span class="req">*</span></label>
                <input type="text" id="cust-name" class="marg-erp-input" name="patient_full_no_af" autocomplete="new-password" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other"
                  placeholder="Enter the patient name"
                  value="${escAttr(MedHub.state.customer.name || "")}" />
              </div>
              <div class="marg-party-field marg-pf-mobile">
                <label class="marg-pf-lbl" for="cust-mobile">Mobile</label>
                <input type="tel" id="cust-mobile" class="marg-erp-input" name="patient_tel_no_af" autocomplete="new-password" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other"
                  placeholder="10-digit mobile" maxlength="10"
                  value="${escAttr(MedHub.state.customer.mobile || "")}" />
              </div>
              <div class="marg-party-field marg-pf-date">
                <label class="marg-pf-lbl">Date</label>
                <div class="marg-pf-static">${todayStr}</div>
              </div>
            </div>
            <div class="marg-party-row">
              <div class="marg-party-field marg-pf-addr">
                <label class="marg-pf-lbl" for="cust-address">Address</label>
                <input type="text" id="cust-address" class="marg-erp-input" name="patient_addr_no_af" autocomplete="new-password" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other"
                  placeholder="Address / Town / Village"
                  value="${escAttr(MedHub.state.customer.address || "")}" />
              </div>
              <div class="marg-party-field marg-pf-doc" style="position: relative;">
                <label class="marg-pf-lbl" for="doc-name">Doctor <span class="req" id="doc-name-req" style="display:none;">*</span></label>
                <div class="marg-doc-input-wrap">
                  <input type="text" id="doc-name" class="marg-erp-input" name="doctor_ref_no_af" autocomplete="new-password" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other"
                    placeholder="Enter or pick saved doctor"
                    value="${escAttr(MedHub.state.doctor.name || "")}" />
                  <button type="button" id="btn-doc-dropdown-toggle" class="marg-doc-caret-btn" title="Switch between saved doctors">▾</button>
                </div>
                <div id="marg-doc-dropdown" class="marg-doc-dropdown" style="display:none;"></div>
              </div>
              <div class="marg-party-field marg-pf-doc-phone">
                <label class="marg-pf-lbl" for="doc-mobile">Dr. Phone <span class="req" id="doc-mobile-req" style="display:none;">*</span></label>
                <div class="marg-doc-phone-wrap">
                  <input type="tel" id="doc-mobile" class="marg-erp-input" name="doctor_tel_no_af" autocomplete="new-password" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other"
                    placeholder="10-digit Dr. mobile" maxlength="10"
                    value="${escAttr(MedHub.state.doctor.phone || "")}" />
                  <button type="button" id="btn-manage-doctors" class="marg-doc-add-btn" title="Add multiple doctors & phone numbers">+ Add Dr.</button>
                </div>
              </div>
              <div class="marg-party-field marg-pf-meta">
                <label class="marg-pf-lbl">Items</label>
                <div class="marg-pf-static"><span id="cart-count">${MedHub.state.cart.length}</span> Added</div>
              </div>
            </div>
            <div id="doc-mandatory-banner" class="marg-doc-compliance-banner" style="display:none;"></div>
            <div id="nrx-compliance-row" class="marg-nrx-compliance-row" style="display:${showNrxRow ? "flex" : "none"};">
              <div class="marg-nrx-input-group">
                <label class="marg-pf-lbl" for="nrx-reg-no">Patient Aadhaar Card No. <span class="req">*</span></label>
                <input type="tel" id="nrx-reg-no" class="marg-erp-input" name="nrx_id_no_af" autocomplete="new-password" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other"
                  maxlength="14"
                  placeholder="Enter 12-digit Aadhaar Card No. (Mandatory for NRx)"
                  value="${escAttr(MedHub.api?.formatAadhaarNumber ? (MedHub.api.formatAadhaarNumber(MedHub.state.nrxRef) || MedHub.state.nrxRef || "") : (MedHub.state.nrxRef || ""))}" />
                <span id="nrx-saved-hint" class="marg-nrx-hint"></span>
              </div>
              <button type="button" id="btn-nrx-people-summary" class="marg-nrx-badge-btn" title="View patients who received NRx medicine">
                NRx Dispensed: <strong id="nrx-people-count-val">${nrxStats.peopleCount}</strong> People ▾
              </button>
            </div>
            <div id="nrx-returning-history" class="marg-nrx-returning-box" style="display:none;"></div>
          </div>

          <!-- UNIFIED MARG ERP SPREADSHEET ENTRY + LEDGER TABLE -->
          <div class="marg-spreadsheet-wrap">
            <table class="marg-spreadsheet-table" id="cart-table">
              <thead>
                <tr>
                  <th style="width: 34px;">#</th>
                  <th class="col-prod">PRODUCT</th>
                  <th class="col-pack">PACK</th>
                  <th class="col-batch">BATCH</th>
                  <th class="col-exp">EXPIRY</th>
                  <th class="col-strip">STRIP</th>
                  <th class="col-tab">TAB</th>
                  <th class="col-mrp">MRP (₹)</th>
                  <th class="col-amt">AMOUNT (₹)</th>
                  <th style="width: 56px;">ACT</th>
                </tr>
              </thead>
              <!-- ADDED BILL ITEMS ROWS AT TOP (ALWAYS VISIBLE ABOVE SEARCH BAR) -->
              <tbody id="cart-items-body">
                ${this.renderCartRows()}
              </tbody>
              <tbody id="marg-entry-tbody">
                <!-- LIVE ACTIVE ENTRY ROW BELOW ADDED MEDICINES -->
                <tr class="marg-active-entry-row" id="marg-sale-entry-container">
                  <td class="marg-sn-cell">↵</td>
                  <td class="marg-cell-td" style="position: relative;">
                    <input type="text" id="marg-prod-name" name="med_item_no_af" class="marg-grid-input" placeholder="Type medicine / brand..." autocomplete="new-password" autocorrect="off" autocapitalize="off" spellcheck="false" aria-autocomplete="none" data-lpignore="true" data-1p-ignore="true" data-form-type="other" />
                    <div id="marg-prod-dropdown" class="medicine-dropdown-results" style="display: none;"></div>
                  </td>
                  <td class="marg-cell-td">
                    <input type="text" id="marg-prod-pack" name="med_pack_no_af" class="marg-grid-input text-center" placeholder="1x10" autocomplete="new-password" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other" />
                  </td>
                  <td class="marg-cell-td">
                    <input type="text" id="marg-prod-batch" name="med_batch_no_af" class="marg-grid-input text-center" placeholder="Batch" autocomplete="new-password" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other" />
                  </td>
                  <td class="marg-cell-td">
                    <input type="text" id="marg-prod-exp" name="med_shelf_life_no_af" class="marg-grid-input text-center" placeholder="MM-YY" maxlength="7" aria-label="Medicine expiry month and year" autocomplete="new-password" autocorrect="off" autocapitalize="off" spellcheck="false" aria-autocomplete="none" data-lpignore="true" data-1p-ignore="true" data-form-type="other" />
                  </td>
                  <td class="marg-cell-td">
                    <input type="number" id="marg-prod-strip" name="med_strip_no_af" class="marg-grid-input text-right" value="0" min="0" placeholder="0" title="Full Strips / Packs" autocomplete="off" data-lpignore="true" data-form-type="other" />
                  </td>
                  <td class="marg-cell-td" style="position: relative;">
                    <input type="number" id="marg-prod-tab" name="med_tab_no_af" class="marg-grid-input text-right" value="0" min="0" placeholder="0" title="Loose Tablets / Units (auto-converts to Strip when >= Pack size)" autocomplete="off" data-lpignore="true" data-form-type="other" />
                    <div id="marg-qty-smart-hint" style="font-size:8.5px;color:#1d4ed8;text-align:right;white-space:nowrap;line-height:1;margin-top:1px;"></div>
                  </td>
                  <td class="marg-cell-td">
                    <input type="number" step="0.01" id="marg-prod-rate" name="med_mrp_no_af" class="marg-grid-input text-right" placeholder="0.00" autocomplete="off" data-lpignore="true" data-form-type="other" />
                  </td>
                  <td class="marg-cell-td">
                    <input type="text" id="marg-prod-amount" class="marg-grid-input marg-readonly text-right" readonly placeholder="0.00" tabindex="-1" />
                  </td>
                  <td class="marg-cell-td text-center">
                    <button type="button" id="btn-marg-add" class="marg-add-btn" title="Add Item (Enter)">+ Add</button>
                  </td>
                </tr>
              </tbody>
              <!-- EMPTY SPREADSHEET FILLER ROWS BELOW ENTRY ROW -->
              <tbody id="marg-filler-rows">
                ${Array.from({ length: fillerCount }).map(() => `
                  <tr class="marg-filler-tr">
                    <td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>

          <!-- BOTTOM 3-PANEL MARG ERP FOOTER: ITEM INSPECTOR | PAYMENT & QR | TOTALS & PRINT -->
          <div class="marg-footer-panels">
            <!-- PANEL 1: ACTIVE ITEM DETAILS (BOTTOM LEFT OF MARG BLUEPRINT) -->
            <div class="marg-foot-panel marg-panel-inspector" id="marg-item-inspector">
              ${this.renderItemInspector(activeInspect)}
            </div>

            <!-- PANEL 2: PAYMENT MODE, QR & AMOUNT RECEIVED -->
            <div class="marg-foot-panel marg-panel-payment">
              <div class="marg-panel-title-row">
                <span class="marg-panel-title">Payment & Settlement</span>
                ${MedHub.state.cart.length > 0 ? `
                  <button type="button" class="btn-text-danger" id="btn-clear-cart" style="font-size: 11px; padding: 2px 6px;">
                    ${MedHub.icons.trash} Clear
                  </button>
                ` : ""}
              </div>
              <div class="pay-mode-chips" style="margin-top: 6px;">
                <button type="button" class="pay-chip ${MedHub.state.paymentMode === 'CASH' ? 'active' : ''}" data-mode="CASH">Cash</button>
                <button type="button" class="pay-chip ${MedHub.state.paymentMode === 'UPI' ? 'active' : ''}" data-mode="UPI">UPI / QR</button>
                <button type="button" class="pay-chip ${MedHub.state.paymentMode === 'CARD' ? 'active' : ''}" data-mode="CARD">Card</button>
                <button type="button" class="pay-chip ${MedHub.state.paymentMode === 'CREDIT' ? 'active' : ''}" data-mode="CREDIT">Credit</button>
              </div>
              <div class="marg-received-row">
                <label class="marg-pf-lbl" for="amt-received">Amount Received (₹):</label>
                <input type="number" step="1" min="0" id="amt-received" class="marg-erp-input text-right"
                  placeholder="Enter amount received"
                  value="${MedHub.state.amountReceived !== undefined && MedHub.state.amountReceived !== null ? MedHub.state.amountReceived : ''}" />
              </div>
              <div id="pos-due-preview-row" style="margin-top: 6px; padding: 5px 10px; border-radius: 6px; background: var(--cream-hover); border: 1px solid var(--cream-border); display: flex; justify-content: space-between; align-items: center; font-size: 12px;">
                <span style="font-weight: 700; color: var(--black-soft);">Balance Due (Credit):</span>
                <strong id="pos-due-amount" style="color: ${this.calculatePaymentBreakdown().dueAmount > 0 ? '#dc2626' : '#16a34a'};">${MedHub.rupee(this.calculatePaymentBreakdown().dueAmount)}</strong>
              </div>
              <div id="pos-counter-qr" style="margin-top: 8px; padding: 8px 10px; background: var(--cream-hover); border-radius: 6px; border: 1px dashed var(--cream-border-dark); display: ${MedHub.state.paymentMode === 'UPI' ? 'flex' : 'none'}; align-items: center; gap: 10px;">
                <img id="pos-counter-qr-img" src="${MedHub.getUpiQrSrc ? MedHub.getUpiQrSrc(store, this.calculateGrandTotal(), null, 120) : ""}" alt="Shop QR" style="width: 48px; height: 48px; object-fit: contain; background: #ffffff; padding: 2px; border-radius: 4px; border: 1px solid var(--cream-border); flex-shrink: 0;" />
                <div style="font-size: 11px;">
                  <div style="font-weight: 800; color: var(--black-deep);">STORE COUNTER QR</div>
                  <div style="color: var(--black-soft);">${store.upi_id || "sagarstore@upi"}</div>
                  <div style="font-weight: 700; color: var(--pink-primary);">Pay: ${MedHub.rupee(this.calculateGrandTotal())}</div>
                </div>
              </div>
            </div>

            <!-- PANEL 3: VALUE OF GOODS, DISCOUNT & GRAND TOTAL (BOTTOM RIGHT OF MARG BLUEPRINT) -->
            <div class="marg-foot-panel marg-panel-totals checkout-card">
              <div class="summary-rows">
                <div class="summary-row">
                  <span>Value of Goods (Subtotal):</span>
                  <span id="summary-subtotal" class="summary-val">${MedHub.rupee(this.calculateSubtotal())}</span>
                </div>
                <div class="summary-row">
                  <div class="discount-label-wrap">
                    <span>Discount:</span>
                    <div class="disc-type-toggle" id="bill-discount-type-toggle">
                      <button type="button" class="disc-type-btn ${(MedHub.state.discountType || 'AMOUNT') === 'AMOUNT' ? 'active' : ''}" data-type="AMOUNT" title="Discount in Rupees (₹)">₹</button>
                      <button type="button" class="disc-type-btn ${MedHub.state.discountType === 'PERCENT' ? 'active' : ''}" data-type="PERCENT" title="Discount in Percentage (%)">%</button>
                    </div>
                  </div>
                  <input type="number" id="bill-discount" class="marg-erp-input text-right" min="0" step="0.01"
                    ${MedHub.state.discountType === 'PERCENT' ? 'max="100"' : ''}
                    value="${MedHub.state.discount || 0}" style="width: 88px;" />
                </div>
                <div class="summary-row discount-preview-row" id="summary-discount-preview-row" style="${this.calculateDiscountAmount() > 0 ? '' : 'display:none;'}">
                  <span id="summary-discount-label" style="font-size: 11.5px; color: #16a34a; font-weight: 600;">
                    Discount Applied${MedHub.state.discountType === 'PERCENT' ? ` (${Math.min(100, Number(MedHub.state.discount || 0))}%)` : ''}:
                  </span>
                  <span id="summary-discount-applied" style="font-size: 12px; font-weight: 700; color: #16a34a;">
                    -${MedHub.rupee(this.calculateDiscountAmount())}
                  </span>
                </div>
                <div class="summary-row divider-row">
                  <span class="total-label">NET GRAND TOTAL:</span>
                  <span id="summary-grand-total" class="grand-total-val">${MedHub.rupee(this.calculateGrandTotal())}</span>
                </div>
              </div>
              <div class="marg-bill-action-row">
                <button type="button" id="btn-save-only" class="btn-secondary-large" ${MedHub.state.cart.length === 0 ? 'disabled' : ''} title="Save directly to Invoices without printing">
                  ${editingBill ? "Save Changes" : "Save"}
                </button>
                <button type="button" id="btn-save-print" class="btn-primary-large" ${MedHub.state.cart.length === 0 ? 'disabled' : ''}>
                  ${MedHub.icons.print} ${editingBill ? `Update & Print Bill #${editingBill.bill_no} (F9)` : "Complete & Print Bill (F9)"}
                </button>
              </div>
            </div>
          </div>

          <!-- BOTTOM ERP KEYBOARD SHORTCUT BAR -->
          <div class="marg-shortcut-bar">
            <span><strong>ENTER ↵</strong> Next Input Box</span>
            <span><strong>SHIFT + ENTER</strong> Previous Box</span>
            <span><strong>↑ ↓</strong> Select Medicine</span>
            <span><strong>Empty Product + ENTER</strong> Jump to Discount</span>
            <span><strong>F9</strong> Complete & Print Bill</span>
          </div>
        </div>
      </div>
    `;

    this.bindEvents(container);
  },

  getPurchaseRatePerUnit(item, packSizeFallback = "1x10") {
    if (!item) return { perPack: 0, perUnit: 0, unitsPerPack: 1 };
    const packStr = item.pack_size || packSizeFallback || "1x10";
    const parsedP = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
    const upp = Math.max(1, Number(item.units_per_pack || parsedP.unitsPerPack || 10));
    let rawPackPurchase = Number(item.chosenBatch?.purchase_price) || Number(item.purchase_price) || 0;
    if (!(rawPackPurchase > 0)) {
      const pool = (MedHub.state?.medicines && MedHub.state.medicines.length)
        ? MedHub.state.medicines
        : (MedHub.api?._getLocalMedicines ? MedHub.api._getLocalMedicines() : []);
      const matched = pool.find(m =>
        (item.medicine_id && String(m.id) === String(item.medicine_id)) ||
        (item.name && m.name && String(m.name).trim().toLowerCase() === String(item.name).trim().toLowerCase())
      );
      if (matched) rawPackPurchase = Number(matched.purchase_price) || 0;
    }
    const perUnit = rawPackPurchase > 0 ? Number((rawPackPurchase / upp).toFixed(4)) : 0;
    return { perPack: rawPackPurchase, perUnit, unitsPerPack: upp };
  },

  checkBelowPurchaseRate(item, unitSellingRate) {
    const rate = Number(unitSellingRate);
    if (!Number.isFinite(rate) || rate <= 0) return { isBelow: false, perPack: 0, perUnit: 0, unitsPerPack: 1 };
    const info = this.getPurchaseRatePerUnit(item, item?.pack_size);
    if (!(info.perUnit > 0)) return { isBelow: false, ...info };
    const isBelow = (rate + 0.0001) < info.perUnit;
    return {
      isBelow,
      ...info,
      sellingUnit: rate,
      lossPerUnit: isBelow ? Math.max(0, Number((info.perUnit - rate).toFixed(2))) : 0,
      lossPerPack: isBelow ? Math.max(0, Number(((info.perUnit - rate) * info.unitsPerPack).toFixed(2))) : 0
    };
  },

  renderItemInspector(item) {
    if (!item) {
      return `
        <div class="marg-inspector-grid">
          <div class="marg-insp-row"><span>Item :</span><strong>—</strong></div>
          <div class="marg-insp-row"><span>Batch :</span><strong>—</strong><span>Stock :</span><strong>—</strong></div>
          <div class="marg-insp-row"><span>Expiry :</span><strong>—</strong><span>MRP/Tab :</span><strong>₹0.00</strong></div>
          <div class="marg-insp-row"><span>Company :</span><strong>—</strong><span>Schedule :</span><strong>General</strong></div>
        </div>
      `;
    }
    const stockRaw = item.chosenBatch?.quantity ?? item.available_qty ?? item.max_stock;
    const batch = item.batch_no || item.chosenBatch?.batch_no || "BT-DEFAULT";
    const exp = MedHub.formatExpiry(item.expiry_date || item.chosenBatch?.expiry_date || item.nearest_expiry || "");
    const sch = item.drug_schedule || "General";
    const packInfo = MedHub.parsePackSize ? MedHub.parsePackSize(item.pack_size || "1x10") : { unitsPerPack: 10 };
    const unitsPerPack = Math.max(1, Number(item.units_per_pack || packInfo.unitsPerPack || 10));

    const hasExplicitPerTab = item.per_tab_mrp !== undefined;
    const rawFallbackMrp = Number(item.mrp) > 0
      ? Number(item.mrp)
      : (Number(item.selling_rate) > 0 ? Number(item.selling_rate) : (Number(item.rate) || Number(item.chosenBatch?.selling_price) || 0));
    const stripMrp = Number(item.strip_mrp) > 0
      ? Number(item.strip_mrp)
      : (hasExplicitPerTab ? (Number(item.per_tab_mrp) * unitsPerPack) : rawFallbackMrp);
    const perTabPrice = hasExplicitPerTab
      ? Number(item.per_tab_mrp)
      : (unitsPerPack > 0 ? stripMrp / unitsPerPack : stripMrp);

    const unitLbl = MedHub.getUnitLabels ? MedHub.getUnitLabels(item) : { singular: "tab", plural: "tabs", packUnit: "tabs/pk" };
    const hasStock = stockRaw !== undefined && stockRaw !== null && stockRaw !== "" && !isNaN(Number(stockRaw));
    const stockFmt = (hasStock && MedHub.formatPackStockSmart)
      ? MedHub.formatPackStockSmart(Number(stockRaw), item.pack_size || "1x10", item)
      : null;
    const stockDisplay = stockFmt
      ? (stockFmt.unitsPerPack <= 1 && Number(stockRaw) > 0
        ? `${Number(stockRaw)} pk (${stockFmt.primaryText})`
        : stockFmt.shortText)
      : (hasStock
        ? `${Number(stockRaw)} pk (${Number((Number(stockRaw) * unitsPerPack).toFixed(0))} ${unitLbl.plural})`
        : "—");

    const belowCheck = this.checkBelowPurchaseRate(item, perTabPrice);
    const belowAlertHtml = belowCheck.isBelow ? `
      <div class="marg-below-cost-banner" role="alert">
        ⛔ <strong>SELLING BELOW PURCHASE RATE!</strong>
        <span>Selling ₹${perTabPrice.toFixed(2)}/${unitLbl.singular} &lt; P.Rate ₹${belowCheck.perUnit.toFixed(2)}/${unitLbl.singular} (Pack: ₹${belowCheck.perPack.toFixed(2)})</span>
      </div>
    ` : "";

    return `
      <div class="marg-inspector-grid${belowCheck.isBelow ? " is-below-cost" : ""}">
        ${belowAlertHtml}
        <div class="marg-insp-row"><span>Item :</span><strong>${item.name || "—"} (${item.pack_size || "1x10"} • ${unitsPerPack} ${unitLbl.packUnit})</strong></div>
        <div class="marg-insp-row"><span>Batch :</span><strong>${batch}</strong><span>Stock :</span><strong style="color:#1d4ed8;">${stockDisplay}</strong></div>
        <div class="marg-insp-row"><span>Expiry :</span><strong>${exp || "—"}</strong><span>MRP/${unitLbl.singular} :</span><strong style="${belowCheck.isBelow ? "color:#dc2626;" : ""}">₹${perTabPrice.toFixed(2)}${unitsPerPack > 1 ? ` (Pack: ₹${stripMrp.toFixed(2)})` : ""}</strong></div>
        <div class="marg-insp-row"><span>Company :</span><strong>${item.company || "—"}</strong><span>Schedule :</span><strong>${sch}</strong></div>
      </div>
    `;
  },

  calculateSubtotal() {
    return MedHub.state.cart.reduce((sum, item) => sum + (item.line_total || 0), 0);
  },

  calculateDiscountAmount() {
    const sub = this.calculateSubtotal();
    const rawVal = Math.max(0, Number(MedHub.state.discount || 0));
    if (MedHub.state.discountType === "PERCENT") {
      const pct = Math.min(100, rawVal);
      return Math.min(sub, Number(((sub * pct) / 100).toFixed(2)));
    }
    return Math.min(sub, Number(rawVal.toFixed(2)));
  },

  calculateGrandTotal() {
    const sub = this.calculateSubtotal();
    const disc = this.calculateDiscountAmount();
    return Math.max(0, Number((sub - disc).toFixed(2)));
  },

  normalizeStripAndTab(strips, tabs, unitsPerPack = 10) {
    const upp = Math.max(1, Number(unitsPerPack) || 1);
    let s = Math.max(0, Math.floor(Number(strips) || 0));
    let t = Math.max(0, Number(tabs) || 0);
    if (t >= upp) {
      const carry = Math.floor(t / upp);
      s += carry;
      t = Number((t - carry * upp).toFixed(2));
    }
    const totalUnits = Number((s * upp + t).toFixed(2));
    return { strips: s, tabs: t, totalUnits, unitsPerPack: upp };
  },

  renderCartRows() {
    if (!MedHub.state.cart.length) return "";
    return MedHub.state.cart.map((it, idx) => {
      const packStr = it.pack_size || "1x10";
      const parsedP = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
      const unitsPerPack = Math.max(1, Number(it.units_per_pack || parsedP.unitsPerPack || 10));
      const norm = this.normalizeStripAndTab(0, Number(it.quantity) || 0, unitsPerPack);
      const qtyFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(it.quantity, packStr, it) : null;
      const qtyHint = qtyFmt
        ? (qtyFmt.packs >= 1 ? qtyFmt.packBreakdown : qtyFmt.primaryText)
        : "";
      const effUnitRate = Number(it.rate ?? it.mrp) * (1 - (Number(it.discount_percent) || 0) / 100);
      const belowCost = this.checkBelowPurchaseRate(it, effUnitRate);
      return `
        <tr data-index="${idx}" class="marg-cart-row${belowCost.isBelow ? " marg-row-below-cost" : ""}">
          <td class="text-center">${idx + 1}</td>
          <td>
            <strong>${it.name}</strong>
            ${belowCost.isBelow ? `<div class="marg-below-cost-pill">⛔ Below Purchase Rate (P.Rate: ₹${belowCost.perUnit.toFixed(2)})</div>` : ""}
          </td>
          <td class="text-center">
            ${packStr}
            <div style="font-size:8.5px;color:#64748b;white-space:nowrap;line-height:1;">${unitsPerPack} ${(MedHub.getUnitLabels ? MedHub.getUnitLabels(it).packUnit : "tabs/pk")}</div>
          </td>
          <td class="text-center"><span class="badge-code">${it.batch_no || "BT-DEFAULT"}</span></td>
          <td class="text-center"><span class="badge-exp-month">${MedHub.formatExpiry(it.expiry_date)}</span></td>
          <td class="text-right">
            <input type="number" class="marg-grid-input cart-strip-input text-right" min="0"
              value="${norm.strips}" data-index="${idx}" />
          </td>
          <td class="text-right">
            <input type="number" class="marg-grid-input cart-tab-input text-right" min="0"
              value="${norm.tabs}" data-index="${idx}" />
            <div class="cart-qty-smart-hint" style="font-size:8.5px;color:#1d4ed8;white-space:nowrap;line-height:1;margin-top:1px;">${qtyHint}</div>
          </td>
          <td class="text-right"${belowCost.isBelow ? ' style="color:#dc2626;font-weight:800;"' : ""}>₹${Number(it.mrp ?? it.rate).toFixed(2)}</td>
          <td class="text-right"${belowCost.isBelow ? ' style="color:#dc2626;"' : ""}><strong>₹${Number(it.line_total).toFixed(2)}</strong></td>
          <td class="text-center">
            <button type="button" class="btn-icon-danger btn-remove-item" data-index="${idx}" title="Remove">
              ${MedHub.icons.trash}
            </button>
          </td>
        </tr>
      `;
    }).join("");
  },

  bindEvents(container) {
    const self = this;
    const bindToken = (this._bindToken = (this._bindToken || 0) + 1);

    // Customer / Doctor input state bindings
    const custName = container.querySelector("#cust-name");
    const custMobile = container.querySelector("#cust-mobile");
    const custAddress = container.querySelector("#cust-address");
    const docName = container.querySelector("#doc-name");
    const docMobile = container.querySelector("#doc-mobile");
    const docDropdown = container.querySelector("#marg-doc-dropdown");
    const docDropToggleBtn = container.querySelector("#btn-doc-dropdown-toggle");
    const docManageBtn = container.querySelector("#btn-manage-doctors");
    const nrxRegInput = container.querySelector("#nrx-reg-no");
    const nrxSavedHint = container.querySelector("#nrx-saved-hint");
    const nrxSummaryBtn = container.querySelector("#btn-nrx-people-summary");

    if (custName) custName.value = MedHub.state.customer.name || "";
    if (custMobile) custMobile.value = MedHub.state.customer.mobile || "";
    if (custAddress) custAddress.value = MedHub.state.customer.address || "";
    if (docName) docName.value = MedHub.state.doctor.name || "";
    if (docMobile) docMobile.value = MedHub.state.doctor.phone || "";
    if (nrxRegInput) nrxRegInput.value = MedHub.state.nrxRef || "";

    const tryPrefillNrxForCustomer = (fromAadhaarInput = false) => {
      const custNameVal = MedHub.state.customer.name;
      const custMobVal = MedHub.state.customer.mobile;
      const curAadhaarVal = MedHub.state.nrxRef;
      const histInfo = MedHub.api?.getNrxCustomerHistory
        ? MedHub.api.getNrxCustomerHistory(custNameVal, custMobVal, curAadhaarVal)
        : null;

      if (histInfo && histInfo.matched) {
        // Fill empty customer/doctor details when Aadhaar or Mobile identifies a returning NRx patient
        if (fromAadhaarInput && !String(custNameVal || "").trim() && histInfo.patientName && custName) {
          custName.value = histInfo.patientName;
          MedHub.state.customer.name = histInfo.patientName;
        }
        if (!String(custMobVal || "").trim() && histInfo.patientMobile && custMobile) {
          custMobile.value = histInfo.patientMobile;
          MedHub.state.customer.mobile = histInfo.patientMobile;
        }
        if (!String(MedHub.state.customer.address || "").trim() && histInfo.patientAddress && custAddress) {
          custAddress.value = histInfo.patientAddress;
          MedHub.state.customer.address = histInfo.patientAddress;
        }
        if (!fromAadhaarInput && nrxRegInput && self.getNrxItems().length > 0 && (!self._nrxEditedByUser || !String(nrxRegInput.value || "").trim())) {
          const formatted = histInfo.nrxRef || (MedHub.api?.formatAadhaarNumber ? MedHub.api.formatAadhaarNumber(histInfo.aadhaarNo) : histInfo.aadhaarNo);
          if (formatted) {
            nrxRegInput.value = formatted;
            MedHub.state.nrxRef = formatted;
            nrxRegInput.classList?.remove("marg-input-error");
            if (nrxSavedHint) nrxSavedHint.textContent = "Saved patient Aadhaar & NRx history loaded";
          }
        }
      } else if (nrxSavedHint && !String(nrxRegInput?.value || "").trim()) {
        nrxSavedHint.textContent = "";
      }
      self.renderReturningNrxHistory(histInfo);
    };

    const renderDocDropdown = (queryText = "", showAll = false) => {
      if (!docDropdown) return;
      const savedDocs = MedHub.api?.getSavedDoctors ? MedHub.api.getSavedDoctors() : [];
      const q = showAll ? "" : String(queryText || "").trim().toLowerCase();
      const matches = savedDocs.filter(d =>
        !q ||
        String(d.name || "").toLowerCase().includes(q) ||
        String(d.phone || "").includes(q)
      ).slice(0, 15);
      const listHtml = matches.length
        ? matches.map((d, idx) => `
            <div class="marg-doc-option" data-doc-idx="${idx}">
              <span class="marg-doc-opt-name">${d.name}</span>
              <span class="marg-doc-opt-phone">${d.phone || "No phone"}</span>
            </div>
          `).join("")
        : `<div class="marg-doc-empty">No saved doctors yet. Click below to add doctors.</div>`;
      docDropdown.innerHTML = `${listHtml}
        <button type="button" class="marg-doc-dd-add-row" id="btn-dd-open-manage-doctors">
          + Add / Manage Multiple Doctors
        </button>`;
      docDropdown.style.display = "block";
      docDropdown.querySelectorAll(".marg-doc-option").forEach(optEl => {
        const pickDoc = (ev) => {
          ev.preventDefault?.();
          const picked = matches[Number(optEl.dataset.docIdx)];
          if (!picked) return;
          self._doctorEditedByUser = true;
          MedHub.state.doctor.name = picked.name || "";
          MedHub.state.doctor.phone = picked.phone || "";
          if (docName) docName.value = picked.name || "";
          if (docMobile) docMobile.value = picked.phone || "";
          docName?.classList?.remove("marg-input-error");
          docMobile?.classList?.remove("marg-input-error");
          docDropdown.style.display = "none";
          self.updateDoctorComplianceUI();
        };
        optEl.addEventListener("mousedown", pickDoc);
        optEl.addEventListener("click", pickDoc);
      });
      const ddAddBtn = docDropdown.querySelector("#btn-dd-open-manage-doctors");
      if (ddAddBtn) {
        const openMgr = (ev) => {
          ev.preventDefault?.();
          docDropdown.style.display = "none";
          self.showManageDoctorsModal();
        };
        ddAddBtn.addEventListener("mousedown", openMgr);
        ddAddBtn.addEventListener("click", openMgr);
      }
    };

    const syncCustName = (e) => {
      MedHub.state.customer.name = e.target.value;
      tryPrefillNrxForCustomer();
    };
    const syncCustMobile = (e) => {
      MedHub.state.customer.mobile = e.target.value;
      tryPrefillNrxForCustomer();
    };
    const syncCustAddress = (e) => { MedHub.state.customer.address = e.target.value; };
    const syncDocName = (e) => {
      this._doctorEditedByUser = true;
      MedHub.state.doctor.name = e.target.value;
      docName?.classList?.remove("marg-input-error");
      const savedDocs = MedHub.api?.getSavedDoctors ? MedHub.api.getSavedDoctors() : [];
      const exactDoc = savedDocs.find(d => String(d.name || "").trim().toLowerCase() === String(e.target.value || "").trim().toLowerCase());
      if (exactDoc && exactDoc.phone && (!docMobile || !String(docMobile.value || "").trim())) {
        MedHub.state.doctor.phone = exactDoc.phone;
        if (docMobile) docMobile.value = exactDoc.phone;
        docMobile?.classList?.remove("marg-input-error");
      }
      renderDocDropdown(e.target.value);
      self.updateDoctorComplianceUI();
    };
    const syncDocMobile = (e) => {
      this._doctorEditedByUser = true;
      MedHub.state.doctor.phone = e.target.value;
      docMobile?.classList?.remove("marg-input-error");
      const digits = String(e.target.value || "").replace(/\D/g, "");
      if (digits.length === 10 && (!docName || !String(docName.value || "").trim())) {
        const savedDocs = MedHub.api?.getSavedDoctors ? MedHub.api.getSavedDoctors() : [];
        const matched = savedDocs.find(d => String(d.phone || "").replace(/\D/g, "") === digits);
        if (matched && matched.name) {
          MedHub.state.doctor.name = matched.name;
          if (docName) docName.value = matched.name;
          docName?.classList?.remove("marg-input-error");
        }
      }
      self.updateDoctorComplianceUI();
    };

    docName?.addEventListener("focus", () => renderDocDropdown("", true));
    docName?.addEventListener("blur", () => {
      setTimeout(() => {
        if (self._bindToken !== bindToken || !docDropdown) return;
        const activeEl = typeof document !== "undefined" ? document.activeElement : null;
        if (activeEl !== docName && activeEl !== docDropToggleBtn && !docDropdown.contains?.(activeEl)) {
          docDropdown.style.display = "none";
        }
      }, 140);
    });
    docName?.addEventListener("keydown", (e) => {
      if ((e.key === "Escape" || e.key === "Tab" || e.key === "Enter") && docDropdown) {
        docDropdown.style.display = "none";
      }
    });
    docDropToggleBtn?.addEventListener("click", (e) => {
      e.preventDefault?.();
      e.stopPropagation?.();
      if (!docDropdown) return;
      if (docDropdown.style.display === "block") {
        docDropdown.style.display = "none";
      } else {
        renderDocDropdown("", true);
      }
    });
    docManageBtn?.addEventListener("click", (e) => {
      e.preventDefault?.();
      if (docDropdown) docDropdown.style.display = "none";
      self.showManageDoctorsModal();
    });

    if (nrxRegInput) {
      const syncNrxRef = (e) => {
        self._nrxEditedByUser = true;
        const rawDigits = String(e.target.value || "").replace(/\D/g, "").slice(0, 12);
        const formatted = MedHub.api?.formatAadhaarNumber ? MedHub.api.formatAadhaarNumber(rawDigits) : rawDigits;
        if (rawDigits.length > 0) {
          nrxRegInput.value = formatted;
          MedHub.state.nrxRef = formatted;
        } else {
          MedHub.state.nrxRef = e.target.value;
        }
        nrxRegInput.classList?.remove("marg-input-error");
        if (nrxSavedHint) {
          nrxSavedHint.textContent = rawDigits.length === 12
            ? "12-digit Aadhaar verified — will save for future billing"
            : (rawDigits.length > 0 ? `Enter ${12 - rawDigits.length} more digits for 12-digit Aadhaar` : "");
        }
        if (rawDigits.length === 12) tryPrefillNrxForCustomer(true);
      };
      nrxRegInput.addEventListener("input", syncNrxRef);
      nrxRegInput.addEventListener("change", syncNrxRef);
    }
    nrxSummaryBtn?.addEventListener("click", () => self.showNrxPeopleSummaryModal());

    custName?.addEventListener("input", syncCustName);
    custName?.addEventListener("change", syncCustName);
    custMobile?.addEventListener("input", syncCustMobile);
    custMobile?.addEventListener("change", syncCustMobile);
    custAddress?.addEventListener("input", syncCustAddress);
    custAddress?.addEventListener("change", syncCustAddress);
    docName?.addEventListener("input", syncDocName);
    docName?.addEventListener("change", syncDocName);
    docMobile?.addEventListener("input", syncDocMobile);
    docMobile?.addEventListener("change", syncDocMobile);

    // MARG ERP 9+ ENTRY INPUTS
    const prodInput = container.querySelector("#marg-prod-name");
    const packInput = container.querySelector("#marg-prod-pack");
    const batchInput = container.querySelector("#marg-prod-batch");
    const expInput = container.querySelector("#marg-prod-exp");
    const stripInput = container.querySelector("#marg-prod-strip");
    const tabInput = container.querySelector("#marg-prod-tab");
    const rateInput = container.querySelector("#marg-prod-rate");
    const amountInput = container.querySelector("#marg-prod-amount");
    const addBtn = container.querySelector("#btn-marg-add");
    const prodDropdown = container.querySelector("#marg-prod-dropdown");
    const inspectorEl = container.querySelector("#marg-item-inspector");

    // Discount & Received bindings
    const discInput = container.querySelector("#bill-discount");
    const amtReceivedInput = container.querySelector("#amt-received");

    const focusAndSelect = (el) => {
      if (!el) return;
      el.focus();
      if (typeof el.select === "function") {
        try { el.select(); } catch (e) {}
      }
    };

    const orderedEntryInputs = [
      custName,
      custMobile,
      custAddress,
      docName,
      docMobile,
      prodInput,
      packInput,
      batchInput,
      expInput,
      stripInput,
      tabInput,
      rateInput,
      discInput,
      amtReceivedInput
    ].filter(Boolean);

    // Universal Shift+Enter backward shift across ALL input boxes
    orderedEntryInputs.forEach((inp, idx) => {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.shiftKey) {
          e.preventDefault();
          if (idx > 0) focusAndSelect(orderedEntryInputs[idx - 1]);
        }
      });
    });

    // Forward Enter Key Navigation Chain: Party/Doctor Header -> Product
    custName?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); focusAndSelect(custMobile); }
    });
    custMobile?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); focusAndSelect(custAddress); }
    });
    custAddress?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); focusAndSelect(docName); }
    });
    docName?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); focusAndSelect(docMobile || prodInput); }
    });
    docMobile?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); focusAndSelect(prodInput); }
    });

    // Discount type toggle & value
    const discTypeBtns = container.querySelectorAll(".disc-type-btn");
    discTypeBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        discTypeBtns.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        const nextType = btn.dataset.type === "PERCENT" ? "PERCENT" : "AMOUNT";
        MedHub.state.discountType = nextType;
        if (discInput) {
          if (nextType === "PERCENT") {
            discInput.setAttribute("max", "100");
            if (Number(discInput.value) > 100) {
              discInput.value = "100";
              MedHub.state.discount = 100;
            }
          } else {
            discInput.removeAttribute("max");
          }
        }
        self.updateTotals();
      });
    });

    discInput?.addEventListener("input", (e) => {
      let val = Math.max(0, Number(e.target.value) || 0);
      if (MedHub.state.discountType === "PERCENT" && val > 100) {
        val = 100;
        e.target.value = "100";
      }
      MedHub.state.discount = val;
      self.updateTotals();
    });

    amtReceivedInput?.addEventListener("input", (e) => {
      MedHub.state.amountReceived = e.target.value;
      self.updateTotals();
    });

    // Enter Key Navigation: Discount -> Received -> Complete & Print
    discInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        focusAndSelect(amtReceivedInput);
      }
    });
    amtReceivedInput?.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const cur = Number(amtReceivedInput.value) || 0;
        const delta = e.key === "ArrowUp" ? 1 : -1;
        const nextVal = Math.max(0, Number((cur + delta).toFixed(2)));
        amtReceivedInput.value = String(nextVal);
        MedHub.state.amountReceived = String(nextVal);
        self.updateTotals();
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        self.submitBill();
      }
    });

    // Payment mode chips
    container.querySelectorAll(".pay-chip").forEach(btn => {
      btn.addEventListener("click", () => {
        container.querySelectorAll(".pay-chip").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        MedHub.state.paymentMode = btn.dataset.mode;
        const upiCard = document.getElementById("pos-counter-qr");
        if (upiCard) {
          upiCard.style.display = btn.dataset.mode === "UPI" ? "flex" : "none";
        }
        self.updateTotals();
      });
    });

    let currentSelectedMed = null;
    let basePackUnits = 0;
    let baseCatalogMrp = 0;
    let manualRateOverride = false;
    let currentSearchResults = [];
    let highlightedIndex = 0;
    let inspectorLookupToken = 0;

    // Helper: Sync bottom inspector box cleanly for active entry row or matched medicine
    const syncEntryInspector = (medObj) => {
      if (!inspectorEl) return;
      if (!medObj) {
        inspectorEl.innerHTML = self.renderItemInspector(MedHub.state.cart[MedHub.state.cart.length - 1] || null);
        return;
      }
      const packStr = packInput?.value?.trim() || medObj.pack_size || "1x10";
      const parsedPack = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
      const catalogStripMrp = Number(medObj.strip_mrp) > 0
        ? Number(medObj.strip_mrp)
        : (Number(medObj.mrp) > 0 ? Number(medObj.mrp) : (Number(medObj.selling_rate) > 0 ? Number(medObj.selling_rate) : (Number(medObj.chosenBatch?.selling_price) || Number(baseCatalogMrp) || 0)));
      const livePerTab = rateInput && rateInput.value !== "" && !isNaN(parseFloat(rateInput.value))
        ? parseFloat(rateInput.value)
        : (parsedPack.unitsPerPack > 0 ? catalogStripMrp / parsedPack.unitsPerPack : catalogStripMrp);

      const getEntryUnitsPerPack = () => {
        const packStr = packInput?.value?.trim() || currentSelectedMed?.pack_size || "1x10";
        const parsedPack = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
        return Math.max(1, parsedPack.unitsPerPack || 1);
      };

      const getEntryTotalUnits = (autoNormalizeInputs = false) => {
        const upp = getEntryUnitsPerPack();
        const sRaw = Math.max(0, parseFloat(stripInput?.value) || 0);
        const tRaw = Math.max(0, parseFloat(tabInput?.value) || 0);
        const norm = self.normalizeStripAndTab(sRaw, tRaw, upp);
        if (autoNormalizeInputs && stripInput && tabInput) {
          stripInput.value = norm.strips;
          tabInput.value = norm.tabs;
        }
        return norm;
      };

      const curUnits = getEntryTotalUnits(false);
      inspectorEl.innerHTML = self.renderItemInspector({
        ...medObj,
        pack_size: packStr,
        units_per_pack: parsedPack.unitsPerPack,
        strip_mrp: catalogStripMrp,
        per_tab_mrp: livePerTab,
        batch_no: (batchInput?.value?.trim()) || medObj.batch_no || medObj.chosenBatch?.batch_no,
        expiry_date: (expInput?.value?.trim()) || medObj.expiry_date || medObj.chosenBatch?.expiry_date || medObj.nearest_expiry,
        quantity: curUnits.totalUnits || 1
      });
    };

    const getCurrentPackUnits = () => {
      const packStr = packInput?.value?.trim() || currentSelectedMed?.pack_size || "1x10";
      const parsedPack = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
      return Math.max(1, parsedPack.unitsPerPack || 1);
    };

    const normalizeEntryTabToStrip = () => {
      if (!stripInput || !tabInput) return;
      const upp = getCurrentPackUnits();
      const sRaw = Math.max(0, parseFloat(stripInput.value) || 0);
      const tRaw = Math.max(0, parseFloat(tabInput.value) || 0);
      if (tRaw >= upp) {
        const norm = self.normalizeStripAndTab(sRaw, tRaw, upp);
        stripInput.value = norm.strips;
        tabInput.value = norm.tabs;
      }
    };

    // Helper: Recalculate Marg Item Amount (Total Units from Strip+Tab * Per-Tablet MRP) & live smart hint
    const updateQtySmartHint = () => {
      const hintEl = container.querySelector("#marg-qty-smart-hint");
      if (!hintEl) return;
      const upp = getCurrentPackUnits();
      const norm = self.normalizeStripAndTab(stripInput?.value, tabInput?.value, upp);
      const qVal = norm.totalUnits;
      const packStr = packInput?.value?.trim() || currentSelectedMed?.pack_size || "";
      if (qVal <= 0 || (!packStr && !currentSelectedMed)) {
        hintEl.textContent = "";
        return;
      }
      const fmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(qVal, packStr || "1x10", currentSelectedMed || "") : null;
      if (!fmt) {
        hintEl.textContent = "";
        return;
      }
      hintEl.textContent = fmt.packs >= 1 ? fmt.packBreakdown : fmt.primaryText;
    };

    const recalcMargAmount = () => {
      const upp = getCurrentPackUnits();
      const norm = self.normalizeStripAndTab(stripInput?.value, tabInput?.value, upp);
      const q = norm.totalUnits;
      const r = parseFloat(rateInput?.value) || 0;
      const net = Math.max(0, q * r);
      if (amountInput) amountInput.value = net.toFixed(2);
      const liveBelow = currentSelectedMed
        ? self.checkBelowPurchaseRate({ ...currentSelectedMed, pack_size: packInput?.value?.trim() || currentSelectedMed.pack_size, units_per_pack: upp }, r)
        : { isBelow: false };
      if (rateInput?.classList) {
        if (liveBelow.isBelow) rateInput.classList.add?.("marg-below-cost-input");
        else rateInput.classList.remove?.("marg-below-cost-input");
      }
      if (amountInput?.classList) {
        if (liveBelow.isBelow) amountInput.classList.add?.("marg-below-cost-input");
        else amountInput.classList.remove?.("marg-below-cost-input");
      }
      updateQtySmartHint();
    };

    // Recompute 1-Tablet MRP dynamically when pack size changes
    const recalcPackMrp = () => {
      const packStr = packInput?.value?.trim() || "1x10";
      const parsedPack = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
      if (!manualRateOverride && currentSelectedMed && baseCatalogMrp > 0) {
        const perTabMrp = parsedPack.unitsPerPack > 0 ? (baseCatalogMrp / parsedPack.unitsPerPack) : baseCatalogMrp;
        if (rateInput) rateInput.value = perTabMrp.toFixed(2);
      }
      if (currentSelectedMed) syncEntryInspector(currentSelectedMed);
      recalcMargAmount();
    };

    packInput?.addEventListener("input", recalcPackMrp);
    batchInput?.addEventListener("input", () => { if (currentSelectedMed) syncEntryInspector(currentSelectedMed); });
    expInput?.addEventListener("input", () => { if (currentSelectedMed) syncEntryInspector(currentSelectedMed); });
    stripInput?.addEventListener("input", recalcMargAmount);
    tabInput?.addEventListener("input", recalcMargAmount);
    tabInput?.addEventListener("change", () => {
      normalizeEntryTabToStrip();
      recalcMargAmount();
    });
    tabInput?.addEventListener("blur", () => {
      normalizeEntryTabToStrip();
      recalcMargAmount();
    });
    rateInput?.addEventListener("input", () => {
      manualRateOverride = true;
      recalcMargAmount();
      if (currentSelectedMed) syncEntryInspector(currentSelectedMed);
    });

    let inspectorBatchTimer = null;
    const previewMatchedMedicine = (val) => {
      const q = String(val || "").trim().toLowerCase();
      if (!q) {
        currentSelectedMed = null;
        basePackUnits = 0;
        baseCatalogMrp = 0;
        syncEntryInspector(null);
        return;
      }
      const pool = (currentSearchResults && currentSearchResults.length)
        ? currentSearchResults
        : (MedHub.state.medicines || []);
      const exact = pool.find(m => m.name && m.name.toLowerCase() === q);
      const prefix = exact || pool.find(m => m.name && m.name.toLowerCase().startsWith(q)) || pool.find(m => m.name && m.name.toLowerCase().includes(q));
      if (!prefix) return;

      const token = ++inspectorLookupToken;
      self.inspectedItem = prefix;
      if (inspectorEl) inspectorEl.innerHTML = self.renderItemInspector(prefix);
      if (prefix.chosenBatch || !MedHub.api?.getBatches) return;

      clearTimeout(inspectorBatchTimer);
      inspectorBatchTimer = setTimeout(() => {
        Promise.resolve(MedHub.api.getBatches(prefix.id)).then((batches) => {
          if (token !== inspectorLookupToken) return;
          const chosenBatch = (batches && batches.length) ? batches[0] : null;
          prefix.chosenBatch = chosenBatch;
          if (inspectorEl) inspectorEl.innerHTML = self.renderItemInspector(prefix);
        }).catch(() => {});
      }, 90);
    };

    const positionProdDropdown = () => {
      if (!prodDropdown || !prodInput || typeof prodInput.getBoundingClientRect !== "function") return;
      const rect = prodInput.getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) return;
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      const width = Math.min(vw - 24, Math.max(460, rect.width + 140));
      const left = Math.max(12, Math.min(rect.left, vw - width - 12));
      const spaceBelow = vh - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      prodDropdown.style.position = "fixed";
      prodDropdown.style.left = `${left}px`;
      prodDropdown.style.width = `${width}px`;
      prodDropdown.style.zIndex = "999999";
      if (spaceBelow < 145 && spaceAbove > spaceBelow) {
        prodDropdown.style.top = "auto";
        prodDropdown.style.bottom = `${Math.max(12, vh - rect.top + 4)}px`;
        prodDropdown.style.maxHeight = `${Math.max(140, Math.min(320, spaceAbove - 8))}px`;
      } else {
        prodDropdown.style.bottom = "auto";
        prodDropdown.style.top = `${Math.max(8, rect.bottom + 4)}px`;
        prodDropdown.style.maxHeight = `${Math.max(140, Math.min(320, spaceBelow - 8))}px`;
      }
    };

    if (this._prodScrollHandler) {
      window.removeEventListener?.("scroll", this._prodScrollHandler, true);
      window.removeEventListener?.("resize", this._prodScrollHandler);
    }
    this._prodScrollHandler = () => {
      if (self._bindToken !== bindToken) return;
      if (prodDropdown && prodDropdown.style.display === "block") positionProdDropdown();
    };
    window.addEventListener?.("scroll", this._prodScrollHandler, true);
    window.addEventListener?.("resize", this._prodScrollHandler);

    // Live Search for Marg Product
    const searchMargProducts = MedHub.debounce(async (val) => {
      if (!val || val.trim().length === 0) {
        if (prodDropdown) prodDropdown.style.display = "none";
        currentSearchResults = [];
        syncEntryInspector(null);
        return;
      }
      prodInput?.scrollIntoView?.({ block: "center", behavior: "smooth" });
      const results = await MedHub.api.searchMedicines(val);
      currentSearchResults = (results || []).slice().sort((a, b) => {
        const aIn = self.getEffectiveStockForMed(a).remaining > 0 ? 1 : 0;
        const bIn = self.getEffectiveStockForMed(b).remaining > 0 ? 1 : 0;
        return bIn - aIn;
      });
      highlightedIndex = currentSearchResults.findIndex(m => self.getEffectiveStockForMed(m).remaining > 0);

      if (!results || results.length === 0) {
        if (prodDropdown) {
          prodDropdown.innerHTML = `<div class="search-no-res">No medicines found for "${val}"</div>`;
          prodDropdown.style.display = "block";
          positionProdDropdown();
        }
        return;
      }

      renderMargDropdown();
    }, 80);

    const renderMargDropdown = () => {
      if (!prodDropdown) return;
      prodDropdown.innerHTML = currentSearchResults.map((m, idx) => {
        const pInfo = MedHub.parsePackSize ? MedHub.parsePackSize(m.pack_size || "1x10") : { unitsPerPack: 10 };
        const stripM = Number(m.mrp) > 0 ? Number(m.mrp) : (Number(m.selling_rate) || 0);
        const tabM = pInfo.unitsPerPack > 0 ? (stripM / pInfo.unitsPerPack) : stripM;
        const uLbl = MedHub.getUnitLabels ? MedHub.getUnitLabels(m) : { singular: "tab" };
        const effRemain = self.getEffectiveStockForMed(m).remaining;
        const isOut = Number(m.available_qty || 0) <= 0 || effRemain <= 0;
        const stStatus = isOut ? "out" : (MedHub.computeStockStatus ? MedHub.computeStockStatus(m.available_qty) : (m.available_qty <= 1 ? "low" : "in"));
        const stockFmt = (!isOut && MedHub.formatUnitBreakdown)
          ? MedHub.formatUnitBreakdown(effRemain, m.pack_size || "1x10", m)
          : null;
        return `
        <div class="search-item ${idx === highlightedIndex ? 'highlighted' : ''} ${isOut ? 'search-item-out' : ''}" data-id="${m.id}" data-idx="${idx}" data-out="${isOut ? '1' : '0'}" aria-disabled="${isOut ? 'true' : 'false'}">
          <div class="search-item-left">
            <span class="search-item-name">${m.name}</span>
            <span class="search-item-comp">${m.salt_composition || m.generic_name || m.company || ""}</span>
          </div>
          <div class="search-item-right">
            <span class="badge-schedule ${m.drug_schedule && m.drug_schedule.includes('H') ? 'schedule-h' : 'schedule-gen'}">
              ${m.drug_schedule || 'General'}
            </span>
            <span class="search-item-stock ${stStatus === 'out' ? 'stock-out' : (stStatus === 'low' ? 'stock-low' : 'stock-in')}">
              ${isOut ? 'Out of Stock (0)' : `Stock: ${stockFmt ? stockFmt.shortText : effRemain}`}
            </span>
            <span class="search-item-mrp">₹${tabM.toFixed(2)}/${uLbl.singular}</span>
          </div>
        </div>
      `;
      }).join("");
      prodDropdown.style.display = "block";
      positionProdDropdown();

      const highlightedEl = highlightedIndex >= 0 ? prodDropdown.querySelector(`.search-item[data-idx="${highlightedIndex}"]`) : null;
      if (highlightedEl && highlightedIndex > 0 && prodDropdown.scrollHeight > prodDropdown.clientHeight) {
        const scrollTask = () => highlightedEl.scrollIntoView({ block: "nearest" });
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(scrollTask);
        else scrollTask();
      }
      if (highlightedIndex >= 0 && currentSearchResults[highlightedIndex]) {
        previewMatchedMedicine(currentSearchResults[highlightedIndex].name);
      } else if (currentSearchResults[0]) {
        previewMatchedMedicine(currentSearchResults[0].name);
      }

      prodDropdown.querySelectorAll(".search-item").forEach(itemEl => {
        itemEl.addEventListener("click", () => {
          const idx = Number(itemEl.dataset.idx);
          const picked = currentSearchResults[idx];
          if (itemEl.dataset.out === "1" || (picked && self.getEffectiveStockForMed(picked).remaining <= 0)) {
            MedHub.toast(`⛔ ${picked?.name || "Medicine"} is Out of Stock (Stock: 0) and cannot be added to billing!`, "error");
            focusAndSelect(prodInput);
            return;
          }
          selectMargProduct(picked);
        });
      });
    };

    const pickCachedBatchForMed = (med, preferredBatchNo = "") => {
      if (!med) return null;
      if (med.chosenBatch?.id) return med.chosenBatch;
      const cacheEntry = MedHub.api?._memCache?.get?.(`batches:${med.id}`);
      const list = Array.isArray(cacheEntry?.data) && cacheEntry.data.length
        ? cacheEntry.data
        : (MedHub.api?._getLocalBatches ? MedHub.api._getLocalBatches().filter(b => String(b.medicine_id) === String(med.id) && Number(b.quantity) > 0) : []);
      if (!list.length) return null;
      const normBt = String(preferredBatchNo || "").trim().toLowerCase();
      return list.find(b => normBt && String(b.batch_no || "").trim().toLowerCase() === normBt && Number(b.quantity) > 0)
        || list.find(b => Number(b.quantity) > 0)
        || list[0];
    };

    // Populate Marg Item Row from selected medicine (with per-tablet MRP & live inspector)
    const selectMargProduct = async (med) => {
      if (!med) return;
      const stockCheck = self.getEffectiveStockForMed(med);
      if (stockCheck.tracked && stockCheck.remaining <= 0) {
        MedHub.toast(`⛔ ${med.name} is Out of Stock (Stock: 0) and cannot be added to billing!`, "error");
        currentSelectedMed = null;
        focusAndSelect(prodInput);
        return;
      }
      if (!med.chosenBatch) {
        const cachedB = pickCachedBatchForMed(med);
        if (cachedB) med.chosenBatch = cachedB;
      }
      currentSelectedMed = med;
      self.inspectedItem = med;
      if (prodInput) prodInput.value = med.name;
      if (packInput) packInput.value = med.pack_size || "1x10";

      const initMrp = Number(med.mrp || med.selling_rate || med.chosenBatch?.selling_price || 0);
      const basePackInfo = MedHub.parsePackSize ? MedHub.parsePackSize(med.pack_size || "1x10") : { unitsPerPack: 10 };
      basePackUnits = Math.max(1, basePackInfo.unitsPerPack || 1);
      baseCatalogMrp = initMrp;
      const initPerTabMrp = basePackUnits > 0 ? (initMrp / basePackUnits) : initMrp;
      manualRateOverride = false;
      if (rateInput) rateInput.value = initPerTabMrp.toFixed(2);
      if (stripInput) stripInput.value = 0;
      if (tabInput) tabInput.value = 0;
      if (batchInput) batchInput.value = med.chosenBatch ? med.chosenBatch.batch_no : ("BT-" + (med.barcode || "01"));
      if (expInput) expInput.value = MedHub.formatExpiry(med.chosenBatch ? med.chosenBatch.expiry_date : (med.nearest_expiry || "2028-11"));

      recalcMargAmount();
      syncEntryInspector(currentSelectedMed);
      if (prodDropdown) prodDropdown.style.display = "none";

      // Shift to STRIP immediately for crisp zero-lag keyboard flow
      focusAndSelect(stripInput);

      // Hydrate latest batch/expiry asynchronously if not already attached
      if (MedHub.api?.getBatches) {
        const batches = await MedHub.api.getBatches(med.id);
        const chosenBatch = (batches && batches.length) ? batches[0] : (med.chosenBatch || null);
        if (currentSelectedMed && currentSelectedMed.id === med.id && chosenBatch) {
          currentSelectedMed.chosenBatch = chosenBatch;
          if (batchInput) batchInput.value = chosenBatch.batch_no;
          if (expInput) expInput.value = MedHub.formatExpiry(chosenBatch.expiry_date);
          syncEntryInspector(currentSelectedMed);
        }
      }
    };

    prodInput?.addEventListener("input", (e) => {
      previewMatchedMedicine(e.target.value);
      searchMargProducts(e.target.value);
    });
    prodInput?.addEventListener("change", async (e) => {
      const val = String(e.target.value || "").trim().toLowerCase();
      if (!val) return;
      if (currentSelectedMed && currentSelectedMed.name?.toLowerCase() === val) return;
      const list = (currentSearchResults && currentSearchResults.length)
        ? currentSearchResults
        : (MedHub.state.medicines && MedHub.state.medicines.length
          ? MedHub.state.medicines
          : (MedHub.api?.searchMedicines ? await MedHub.api.searchMedicines(val) : []));
      const exact = (list || []).find(m => m.name && m.name.toLowerCase() === val);
      if (exact) {
        await selectMargProduct(exact);
      } else {
        previewMatchedMedicine(e.target.value);
      }
    });
    prodInput?.addEventListener("focus", (e) => {
      if (e.target.value && e.target.value.trim().length > 0) {
        previewMatchedMedicine(e.target.value);
        searchMargProducts(e.target.value);
      }
    });

    // Keyboard navigation in Product Search: ArrowUp, ArrowDown, Enter
    prodInput?.addEventListener("keydown", (e) => {
      if (e.shiftKey) return;
      if (prodDropdown && prodDropdown.style.display !== "none" && currentSearchResults.length > 0) {
        const findNextStockIdx = (start, step) => {
          const n = currentSearchResults.length;
          for (let i = 1; i <= n; i++) {
            const candidate = (start + i * step + n) % n;
            if (self.getEffectiveStockForMed(currentSearchResults[candidate]).remaining > 0) return candidate;
          }
          return -1;
        };
        if (e.key === "ArrowDown") {
          e.preventDefault();
          const nextIdx = findNextStockIdx(highlightedIndex < 0 ? -1 : highlightedIndex, 1);
          highlightedIndex = nextIdx >= 0 ? nextIdx : (highlightedIndex + 1) % currentSearchResults.length;
          renderMargDropdown();
          return;
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          const prevIdx = findNextStockIdx(highlightedIndex < 0 ? 0 : highlightedIndex, -1);
          highlightedIndex = prevIdx >= 0 ? prevIdx : (highlightedIndex - 1 + currentSearchResults.length) % currentSearchResults.length;
          renderMargDropdown();
          return;
        } else if (e.key === "Enter") {
          e.preventDefault();
          const chosen = highlightedIndex >= 0 ? currentSearchResults[highlightedIndex] : currentSearchResults[0];
          if (chosen && self.getEffectiveStockForMed(chosen).remaining <= 0) {
            MedHub.toast(`⛔ ${chosen.name} is Out of Stock (Stock: 0) and cannot be added to billing!`, "error");
            focusAndSelect(prodInput);
            return;
          }
          if (chosen) selectMargProduct(chosen);
          return;
        } else if (e.key === "Escape") {
          prodDropdown.style.display = "none";
          return;
        }
      }

      if (e.key === "Enter") {
        e.preventDefault();
        const typedName = (prodInput.value || "").trim();
        if (!typedName) {
          focusAndSelect(discInput);
          return;
        }
        if (currentSelectedMed && currentSelectedMed.name?.toLowerCase() === typedName.toLowerCase()) {
          syncEntryInspector(currentSelectedMed);
          focusAndSelect(stripInput);
          return;
        }
        const pool = (currentSearchResults && currentSearchResults.length)
          ? currentSearchResults
          : (MedHub.state.medicines || []);
        const exact = pool.find(m => m.name && m.name.toLowerCase() === typedName.toLowerCase());
        if (exact) {
          selectMargProduct(exact);
        } else {
          focusAndSelect(packInput);
        }
      }
    });

    // Complete Enter Key Chain in Marg Entry Row:
    // Pack -> Batch -> Expiry -> Strip -> Tab (auto-normalizes >= Pack) -> MRP -> Commit Item & Return to Product
    packInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); focusAndSelect(batchInput); }
    });
    batchInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); focusAndSelect(expInput); }
    });
    expInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); focusAndSelect(stripInput); }
    });
    stripInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); focusAndSelect(tabInput); }
    });
    tabInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        normalizeEntryTabToStrip();
        recalcMargAmount();
        focusAndSelect(rateInput);
      }
    });
    rateInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        commitMargItem();
      }
    });

    // Commit Marg Item to Cart
    const commitMargItem = () => {
      const prodName = prodInput?.value?.trim();
      if (!prodName) {
        MedHub.toast("Please select a medicine name", "warning");
        focusAndSelect(prodInput);
        return;
      }

      if (currentSelectedMed && String(currentSelectedMed.name || "").trim().toLowerCase() !== prodName.toLowerCase()) {
        currentSelectedMed = null;
      }
      const catalogPool = (MedHub.state.medicines && MedHub.state.medicines.length)
        ? MedHub.state.medicines
        : (MedHub.api?._getLocalMedicines ? MedHub.api._getLocalMedicines() : []);
      const medMatch = !currentSelectedMed
        ? (catalogPool.find(m => m.name && m.name.toLowerCase() === prodName.toLowerCase())
          || (currentSearchResults || []).find(m => m.name && m.name.toLowerCase() === prodName.toLowerCase()))
        : null;
      const resolvedMed = currentSelectedMed || medMatch;
      if (resolvedMed && !currentSelectedMed) currentSelectedMed = resolvedMed;

      const pack = packInput?.value?.trim() || resolvedMed?.pack_size || "1x10";
      const packInfo = MedHub.parsePackSize ? MedHub.parsePackSize(pack) : { unitsPerPack: 10 };
      const unitsPerPack = Math.max(1, packInfo.unitsPerPack || 1);
      normalizeEntryTabToStrip();
      const stripVal = Math.max(0, Math.floor(parseFloat(stripInput?.value) || 0));
      const tabVal = Math.max(0, parseFloat(tabInput?.value) || 0);
      const norm = self.normalizeStripAndTab(stripVal, tabVal, unitsPerPack);
      const q = norm.totalUnits > 0 ? norm.totalUnits : 1;
      const freeQty = 0;
      const disPct = 0;
      const r = parseFloat(rateInput?.value) || 0;
      const totalTablets = q;
      const batch = batchInput?.value?.trim() || "BT-DEFAULT";
      const exp = expInput?.value?.trim() || "11/28";
      const net = Math.max(0, Number((q * r).toFixed(2)));
      const stockInfo = resolvedMed ? self.getEffectiveStockForMed(resolvedMed) : { tracked: false, totalStock: Infinity, remaining: Infinity };
      if (resolvedMed && stockInfo.tracked) {
        if (stockInfo.totalStock <= 0 || stockInfo.remaining <= 0) {
          MedHub.toast(`⛔ ${resolvedMed.name || prodName} is Out of Stock (Stock: 0) and cannot be added to billing!`, "error");
          currentSelectedMed = null;
          if (prodDropdown) prodDropdown.style.display = "none";
          focusAndSelect(prodInput);
          return;
        }
        if (q > stockInfo.remaining) {
          const remFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(stockInfo.remaining, resolvedMed.pack_size || pack, resolvedMed).shortText : stockInfo.remaining;
          MedHub.toast(`⚠️ Only ${remFmt} stock available for ${resolvedMed.name || prodName}!`, "warning");
          const maxNorm = self.normalizeStripAndTab(0, Math.floor(stockInfo.remaining) || stockInfo.remaining, unitsPerPack);
          if (stripInput) stripInput.value = maxNorm.strips;
          if (tabInput) tabInput.value = maxNorm.tabs;
          updateQtySmartHint();
          focusAndSelect(stripInput);
          return;
        }
      }

      const medId = resolvedMed ? resolvedMed.id : ("m-" + Date.now());
      const resolvedBatch = resolvedMed?.chosenBatch?.id
        ? resolvedMed.chosenBatch
        : pickCachedBatchForMed(resolvedMed, batchInput?.value?.trim());
      if (resolvedMed && resolvedBatch && !resolvedMed.chosenBatch) resolvedMed.chosenBatch = resolvedBatch;
      const batchId = resolvedBatch?.id || null;
      const maxStock = (resolvedMed && stockInfo.tracked)
        ? stockInfo.totalStock
        : (resolvedBatch && resolvedBatch.quantity !== undefined
          ? Number(((Number(resolvedBatch.quantity) || 0) * unitsPerPack).toFixed(2))
          : 9999);
      const sch = resolvedMed?.drug_schedule || "General";
      const comp = resolvedMed?.salt_composition || "";

      const purchaseCheckItem = {
        ...(resolvedMed || {}),
        medicine_id: medId,
        name: prodName,
        pack_size: pack,
        units_per_pack: unitsPerPack,
        chosenBatch: resolvedBatch
      };
      const belowCostAdd = self.checkBelowPurchaseRate(purchaseCheckItem, r);
      const storedPurchasePrice = belowCostAdd.perPack || Number(resolvedBatch?.purchase_price || resolvedMed?.purchase_price || 0);

      const existing = MedHub.state.cart.find(it => it.medicine_id === medId && it.batch_no === batch);
      if (existing) {
        existing.quantity += q;
        existing.free_qty = (Number(existing.free_qty) || 0) + freeQty;
        existing.qty_unit = "tablet";
        existing.units_per_pack = unitsPerPack;
        existing.total_tablets = Number(((Number(existing.quantity) || 0) + (Number(existing.free_qty) || 0)).toFixed(2));
        existing.purchase_price = storedPurchasePrice || existing.purchase_price || 0;
        existing.mrp = r;
        existing.rate = r;
        existing.discount_percent = disPct;
        existing.line_total = Math.max(0, Number((existing.quantity * existing.rate * (1 - disPct / 100)).toFixed(2)));
        self.inspectedItem = existing;
      } else {
        const added = {
          medicine_id: medId,
          name: prodName,
          company: currentSelectedMed?.company || "",
          salt_composition: comp,
          pack_size: pack,
          units_per_pack: unitsPerPack,
          qty_unit: "tablet",
          total_tablets: totalTablets,
          drug_schedule: sch,
          batch_id: batchId,
          batch_no: batch,
          expiry_date: exp,
          purchase_price: storedPurchasePrice,
          strip_mrp: currentSelectedMed && baseCatalogMrp > 0 ? baseCatalogMrp : (r * unitsPerPack),
          per_tab_mrp: r,
          mrp: r,
          rate: r,
          quantity: q,
          free_qty: freeQty,
          discount_percent: disPct,
          line_total: net,
          max_stock: maxStock,
          max_stock_is_units: Boolean(resolvedMed && stockInfo.tracked) || Boolean(resolvedBatch && resolvedBatch.quantity !== undefined)
        };
        MedHub.state.cart.push(added);
        self.inspectedItem = added;
      }

      if (belowCostAdd.isBelow) {
        const uLbl = MedHub.getUnitLabels ? MedHub.getUnitLabels(purchaseCheckItem).singular : "tab";
        MedHub.toast(`⛔ ALERT: ${prodName} is being sold below Purchase Rate! Selling ₹${r.toFixed(2)}/${uLbl} vs Purchase ₹${belowCostAdd.perUnit.toFixed(2)}/${uLbl} (Pack: ₹${belowCostAdd.perPack.toFixed(2)})`, "error");
      }

      const isMandatoryDocSch = MedHub.requiresDoctorForSchedule
        ? MedHub.requiresDoctorForSchedule(sch)
        : (/\bH1\b|\bNRX\b|SCHEDULE[\s\-]*G\b/i.test(String(sch || "")));
      if (isMandatoryDocSch) {
        MedHub.toast(`⚠️ Doctor Name and 10-digit Doctor Phone are required for ${prodName} (${sch})!`, "warning");
      } else if (sch && sch.includes("H")) {
        MedHub.toast(`Notice: ${prodName} is ${sch}. Prescribing doctor recorded.`, "info");
      }

      self.updateCartUI();
      if (inspectorEl) inspectorEl.innerHTML = self.renderItemInspector(self.inspectedItem);

      const hintElReset = container.querySelector("#marg-qty-smart-hint");
      if (hintElReset) hintElReset.textContent = "";
      // Reset Marg Row inputs
      if (prodInput) prodInput.value = "";
      if (packInput) packInput.value = "";
      if (batchInput) batchInput.value = "";
      if (expInput) expInput.value = "";
      if (stripInput) stripInput.value = 0;
      if (tabInput) tabInput.value = 0;
      if (rateInput) rateInput.value = "";
      if (amountInput) amountInput.value = "";
      currentSelectedMed = null;
      basePackUnits = 0;
      baseCatalogMrp = 0;
      manualRateOverride = false;
      currentSearchResults = [];
      if (prodDropdown) prodDropdown.style.display = "none";

      // Refocus and smoothly scroll product search bar down below added items for the next entry
      prodInput?.scrollIntoView?.({ block: "center", behavior: "smooth" });
      focusAndSelect(prodInput);
    };

    addBtn?.addEventListener("click", commitMargItem);

    // Close dropdowns on outside click or keyboard focus shift (deduplicated across re-renders)
    if (this._docClickHandler) document.removeEventListener?.("click", this._docClickHandler);
    this._docClickHandler = (e) => {
      if (self._bindToken !== bindToken) return;
      if (docDropdown && docName && e.target !== docName && e.target !== docDropToggleBtn && !docDropdown.contains?.(e.target)) {
        docDropdown.style.display = "none";
      }
      if (prodDropdown && prodInput && e.target !== prodInput && !prodDropdown.contains?.(e.target)) {
        prodDropdown.style.display = "none";
      }
    };
    document.addEventListener("click", this._docClickHandler);

    if (this._docFocusInHandler) document.removeEventListener?.("focusin", this._docFocusInHandler);
    this._docFocusInHandler = (e) => {
      if (self._bindToken !== bindToken) return;
      if (docDropdown && docName && e.target !== docName && e.target !== docDropToggleBtn && !docDropdown.contains?.(e.target)) {
        docDropdown.style.display = "none";
      }
      if (prodDropdown && prodInput && e.target !== prodInput && !prodDropdown.contains?.(e.target)) {
        prodDropdown.style.display = "none";
      }
    };
    document.addEventListener?.("focusin", this._docFocusInHandler);

    // Cart inline edits (Strip / Tab with auto strip carry-over) (deduplicated across re-renders)
    if (this._containerInputHandler) container.removeEventListener?.("input", this._containerInputHandler);
    this._containerInputHandler = (e) => {
      if (self._bindToken !== bindToken) return;
      const target = e.target;
      if (
        target.classList.contains("cart-strip-input") ||
        target.classList.contains("cart-tab-input")
      ) {
        const idx = Number(target.dataset.index);
        const it = MedHub.state.cart[idx];
        if (!it) return;
        const rowEl = target.closest("tr");
        const parsedP = MedHub.parsePackSize ? MedHub.parsePackSize(it.pack_size || "1x10") : { unitsPerPack: 10 };
        const upp = Math.max(1, Number(it.units_per_pack || parsedP.unitsPerPack || 10));
        const stripEl = rowEl?.querySelector(".cart-strip-input");
        const tabEl = rowEl?.querySelector(".cart-tab-input");
        const sRaw = Math.max(0, Math.floor(parseFloat(stripEl?.value) || 0));
        const tRaw = Math.max(0, parseFloat(tabEl?.value) || 0);
        let norm = self.normalizeStripAndTab(sRaw, tRaw, upp);
        if (norm.totalUnits <= 0) {
          norm = { strips: 0, tabs: 1, totalUnits: 1, unitsPerPack: upp };
        }
        const stockInfo = self.getEffectiveStockForMed(it, idx);
        if (stockInfo.tracked && norm.totalUnits > stockInfo.remaining) {
          const maxFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(stockInfo.remaining, it.pack_size || "1x10", it).shortText : stockInfo.remaining;
          MedHub.toast(`⚠️ Maximum ${maxFmt} stock available for ${it.name}!`, "warning");
          norm = self.normalizeStripAndTab(0, Math.max(1, stockInfo.remaining), upp);
          if (stripEl) stripEl.value = norm.strips;
          if (tabEl) tabEl.value = norm.tabs;
        }
        it.quantity = norm.totalUnits;
        it.free_qty = 0;
        it.qty_unit = "tablet";
        it.total_tablets = norm.totalUnits;
        it.discount_percent = 0;
        it.line_total = Math.max(0, Number((norm.totalUnits * (Number(it.rate) || 0)).toFixed(2)));
        const qHintEl = rowEl?.querySelector(".cart-qty-smart-hint");
        if (qHintEl && MedHub.formatUnitBreakdown) {
          const qFmt = MedHub.formatUnitBreakdown(norm.totalUnits, it.pack_size || "1x10", it);
          qHintEl.textContent = qFmt.packs >= 1 ? qFmt.packBreakdown : qFmt.primaryText;
        }
        const amtCell = rowEl?.querySelector("td:nth-child(9) strong");
        if (amtCell) amtCell.innerText = `₹${it.line_total.toFixed(2)}`;
        self.inspectedItem = it;
        if (inspectorEl) inspectorEl.innerHTML = self.renderItemInspector(it);
        self.updateTotals();
      }
    };
    container.addEventListener("input", this._containerInputHandler);

    if (this._containerChangeHandler) container.removeEventListener?.("change", this._containerChangeHandler);
    this._containerChangeHandler = (e) => {
      if (self._bindToken !== bindToken) return;
      const target = e.target;
      if (target.classList.contains("cart-tab-input") || target.classList.contains("cart-strip-input")) {
        const idx = Number(target.dataset.index);
        const it = MedHub.state.cart[idx];
        if (!it) return;
        const rowEl = target.closest("tr");
        const parsedP = MedHub.parsePackSize ? MedHub.parsePackSize(it.pack_size || "1x10") : { unitsPerPack: 10 };
        const upp = Math.max(1, Number(it.units_per_pack || parsedP.unitsPerPack || 10));
        const stripEl = rowEl?.querySelector(".cart-strip-input");
        const tabEl = rowEl?.querySelector(".cart-tab-input");
        const norm = self.normalizeStripAndTab(stripEl?.value, tabEl?.value, upp);
        if (stripEl) stripEl.value = norm.strips;
        if (tabEl) tabEl.value = norm.tabs;
      }
    };
    container.addEventListener("change", this._containerChangeHandler);

    // Enter shifting inside Cart table inputs -> next cell or back to Product (deduplicated across re-renders)
    if (this._containerKeydownHandler) container.removeEventListener?.("keydown", this._containerKeydownHandler);
    this._containerKeydownHandler = (e) => {
      if (self._bindToken !== bindToken) return;
      if (e.key !== "Enter") return;
      const target = e.target;
      if (
        target.classList.contains("cart-strip-input") ||
        target.classList.contains("cart-tab-input")
      ) {
        e.preventDefault();
        const rowEl = target.closest("tr");
        const cells = Array.from(rowEl?.querySelectorAll(".cart-strip-input, .cart-tab-input") || []);
        const pos = cells.indexOf(target);
        if (e.shiftKey) {
          if (pos > 0) focusAndSelect(cells[pos - 1]);
          return;
        }
        if (pos >= 0 && pos + 1 < cells.length) {
          focusAndSelect(cells[pos + 1]);
        } else {
          focusAndSelect(prodInput);
        }
      }
    };
    container.addEventListener("keydown", this._containerKeydownHandler);

    // Row click updates inspector & single-item delete (deduplicated across re-renders)
    if (this._containerClickHandler) container.removeEventListener?.("click", this._containerClickHandler);
    this._containerClickHandler = (e) => {
      if (self._bindToken !== bindToken) return;
      const btn = e.target.closest(".btn-remove-item");
      if (btn) {
        e.preventDefault?.();
        e.stopPropagation?.();
        const idx = Number(btn.dataset.index);
        if (!Number.isInteger(idx) || idx < 0 || idx >= MedHub.state.cart.length) return;
        MedHub.state.cart.splice(idx, 1);
        self.updateCartUI();
        if (inspectorEl) {
          inspectorEl.innerHTML = self.renderItemInspector(MedHub.state.cart[MedHub.state.cart.length - 1] || null);
        }
        return;
      }
      const row = e.target.closest(".marg-cart-row");
      if (row) {
        const idx = Number(row.dataset.index);
        if (MedHub.state.cart[idx] && inspectorEl) {
          self.inspectedItem = MedHub.state.cart[idx];
          inspectorEl.innerHTML = self.renderItemInspector(self.inspectedItem);
        }
      }
    };
    container.addEventListener("click", this._containerClickHandler);

    // Clear Cart
    container.querySelector("#btn-clear-cart")?.addEventListener("click", async () => {
      if (await MedHub.confirm("Are you sure you want to clear the entire cart?")) {
        MedHub.state.cart = [];
        self.inspectedItem = null;
        self.updateCartUI();
        if (inspectorEl) inspectorEl.innerHTML = self.renderItemInspector(null);
      }
    });

    // Cancel Invoice Edit Mode and return to Invoices & Bills
    container.querySelector("#btn-cancel-bill-edit")?.addEventListener("click", () => {
      self.cancelEditMode();
    });

    // Exit POS Full Mode -> return to Dashboard (restores sidebar & topbar)
    container.querySelector("#btn-pos-exit-full")?.addEventListener("click", () => {
      try {
        if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
          document.exitFullscreen().catch(() => {});
        }
      } catch (e) {}
      if (MedHub.router?.navigate) MedHub.router.navigate("dashboard");
    });

    // Optional Browser Fullscreen toggle button inside POS top bar
    container.querySelector("#btn-pos-fullscreen-toggle")?.addEventListener("click", async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement?.requestFullscreen?.();
        } else {
          await document.exitFullscreen?.();
        }
      } catch (e) {}
    });

    // Save Bill Only (no print popup) & Complete + Print Bill
    container.querySelector("#btn-save-only")?.addEventListener("click", () => self.submitBill({ print: false }));
    container.querySelector("#btn-save-print")?.addEventListener("click", () => self.submitBill({ print: true }));

    // Global Shortcut F9 to Print Bill (deduplicated across re-renders)
    if (this._f9Handler) {
      window.removeEventListener?.("keydown", this._f9Handler);
    }
    this._f9Handler = (e) => {
      if (e.key === "F9" && !e.repeat) {
        const modalOpen = document.querySelector("#invoice-modal-container .modal-overlay");
        const saveBtn = document.getElementById("btn-save-print");
        if (modalOpen || !saveBtn) return;
        e.preventDefault();
        self.submitBill();
      }
    };
    window.addEventListener("keydown", this._f9Handler);

    self.updateDoctorComplianceUI();

    // In Edit Mode focus medicine entry so the pre-loaded Patient/Customer Name is not selected & overwritten
    setTimeout(() => {
      const isEditActive = Boolean(MedHub.state.editingBill);
      if (isEditActive && prodInput) {
        prodInput.focus();
      } else if (custName && !String(custName.value || "").trim()) {
        focusAndSelect(custName);
      } else if (prodInput) {
        prodInput.focus();
      }
    }, 40);
  },

  async addMedicineToCart(med) {
    const stockCheck = this.getEffectiveStockForMed(med);
    if (stockCheck.tracked && (stockCheck.totalStock <= 0 || stockCheck.remaining < 1)) {
      MedHub.toast(
        stockCheck.totalStock <= 0
          ? `⛔ ${med.name} is Out of Stock (Stock: 0) and cannot be added to billing!`
          : `⚠️ No more stock available for ${med.name} (Remaining: ${stockCheck.remaining})!`,
        "error"
      );
      return;
    }

    const batches = await MedHub.api.getBatches(med.id);
    const chosenBatch = (batches && batches.length) ? batches[0] : null;

    const packStr = med.pack_size || "1x10";
    const packInfo = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
    const unitsPerPack = Math.max(1, packInfo.unitsPerPack || 1);
    const stripMrp = Number(med.mrp || med.selling_rate || (chosenBatch ? chosenBatch.selling_price : 0) || 0);
    const rate = unitsPerPack > 1 ? Number((stripMrp / unitsPerPack).toFixed(2)) : stripMrp;
    const batchNo = chosenBatch ? chosenBatch.batch_no : "BT-" + (med.barcode || "001");
    const expiry = chosenBatch ? chosenBatch.expiry_date : (med.nearest_expiry || "2028-11");
    const batchId = chosenBatch ? chosenBatch.id : null;

    const existing = MedHub.state.cart.find(it => it.medicine_id === med.id && it.batch_no === batchNo);
    if (existing) {
      existing.quantity += 1;
      existing.qty_unit = "tablet";
      existing.units_per_pack = unitsPerPack;
      existing.total_tablets = Number(((Number(existing.quantity) || 0) + (Number(existing.free_qty) || 0)).toFixed(2));
      existing.line_total = Number((existing.quantity * existing.rate).toFixed(2));
    } else {
      MedHub.state.cart.push({
        medicine_id: med.id,
        name: med.name,
        company: med.company,
        salt_composition: med.salt_composition,
        pack_size: packStr,
        units_per_pack: unitsPerPack,
        qty_unit: "tablet",
        total_tablets: 1,
        drug_schedule: med.drug_schedule || "General",
        batch_id: batchId,
        batch_no: batchNo,
        expiry_date: expiry,
        strip_mrp: stripMrp,
        per_tab_mrp: rate,
        mrp: rate,
        rate: rate,
        quantity: 1,
        free_qty: 0,
        discount_percent: 0,
        line_total: rate,
        max_stock: stockCheck.tracked ? stockCheck.totalStock : 9999,
        max_stock_is_units: Boolean(stockCheck.tracked)
      });
    }

    const isMandatoryDocSch = MedHub.requiresDoctorForSchedule
      ? MedHub.requiresDoctorForSchedule(med.drug_schedule)
      : (/\bH1\b|\bNRX\b|SCHEDULE[\s\-]*G\b/i.test(String(med.drug_schedule || "")));
    if (isMandatoryDocSch) {
      MedHub.toast(`⚠️ Doctor Name and 10-digit Doctor Phone are required for ${med.name} (${med.drug_schedule})!`, "warning");
    } else if (med.drug_schedule && med.drug_schedule.includes("H")) {
      MedHub.toast(`Notice: ${med.name} is a ${med.drug_schedule} medicine. Prescribing doctor recorded.`, "info");
    }

    this.updateCartUI();
  },

  getControlledDoctorRequiredItems(cartItems = MedHub.state.cart) {
    const checker = MedHub.requiresDoctorForSchedule
      ? (s) => MedHub.requiresDoctorForSchedule(s)
      : (s) => /\bH1\b|\bSCHEDULE[\s\-]*H1\b|\bSCHEDULE[\s\-]*G\b|^G$|\bNRX\b|NARCOTIC/i.test(String(s || "").trim());
    return (cartItems || []).filter(it => {
      let sch = it.drug_schedule || "";
      if (!sch || sch === "General" || sch === "General (OTC / Non-Rx)") {
        const medCatalog = (MedHub.state.medicines || []).find(
          m => (it.medicine_id && String(m.id) === String(it.medicine_id)) ||
               (m.name && it.name && m.name.toLowerCase() === it.name.toLowerCase())
        );
        if (medCatalog && medCatalog.drug_schedule) sch = medCatalog.drug_schedule;
      }
      return checker(sch);
    });
  },

  getNrxItems(cartItems = MedHub.state.cart) {
    const isNrx = MedHub.api?.isNrxSchedule
      ? (s) => MedHub.api.isNrxSchedule(s)
      : (s) => /\bNRX\b|NARCOTIC/i.test(String(s || "").trim());
    return (cartItems || []).filter(it => {
      let sch = it.drug_schedule || "";
      if (!sch || sch === "General" || sch === "General (OTC / Non-Rx)") {
        const medCatalog = (MedHub.state.medicines || []).find(
          m => (it.medicine_id && String(m.id) === String(it.medicine_id)) ||
               (m.name && it.name && m.name.toLowerCase() === it.name.toLowerCase())
        );
        if (medCatalog && medCatalog.drug_schedule) sch = medCatalog.drug_schedule;
      }
      return isNrx(sch);
    });
  },

  renderReturningNrxHistory(histInfo = null) {
    const box = document.getElementById("nrx-returning-history");
    if (!box) return;
    const info = histInfo || (MedHub.api?.getNrxCustomerHistory
      ? MedHub.api.getNrxCustomerHistory(MedHub.state.customer?.name, MedHub.state.customer?.mobile, MedHub.state.nrxRef)
      : null);
    if (!info || !info.matched || !Array.isArray(info.history) || !info.history.length) {
      box.style.display = "none";
      box.innerHTML = "";
      return;
    }
    const aadhaarDisplay = info.nrxRef || (MedHub.api?.formatAadhaarNumber ? MedHub.api.formatAadhaarNumber(info.aadhaarNo) : info.aadhaarNo) || "Recorded";
    const rowsHtml = info.history.slice(0, 5).map(h => {
      const dStr = MedHub.formatDate ? MedHub.formatDate(h.billDate || h.date) : (h.billDate || h.date || "—");
      const medsSummary = Array.isArray(h.medicines) && h.medicines.length
        ? h.medicines.map(m => `${m.name || "NRx Medicine"} (${m.qty || h.units || 0})`).join(", ")
        : `${h.units || 0} units`;
      return `
        <div class="marg-nrx-ret-item">
          <span class="marg-nrx-ret-date">${dStr}</span>
          <span class="marg-nrx-ret-bill">Bill ${h.billNo || "—"}</span>
          <span class="marg-nrx-ret-meds">${medsSummary}</span>
          <span class="marg-nrx-ret-doc">${h.doctorName || "Self"}${h.doctorPhone ? ` (${h.doctorPhone})` : ""}</span>
        </div>
      `;
    }).join("");
    box.innerHTML = `
      <div class="marg-nrx-ret-head">
        <span>🪪 <strong>Returning NRx Patient Record Found:</strong> ${info.patientName || "Customer"}${info.patientMobile ? ` (${info.patientMobile})` : ""} &nbsp;|&nbsp; Aadhaar: <strong>${aadhaarDisplay}</strong></span>
        <span class="marg-nrx-ret-count">${info.visitCount} Previous ${info.visitCount === 1 ? "Visit" : "Visits"} • ${info.totalUnits} Total Units</span>
      </div>
      <div class="marg-nrx-ret-list">${rowsHtml}</div>
    `;
    box.style.display = "block";
  },

  updateDoctorComplianceUI() {
    const controlledItems = this.getControlledDoctorRequiredItems();
    const nrxItems = this.getNrxItems();
    const isRequired = controlledItems.length > 0;
    const reqName = document.getElementById("doc-name-req");
    const reqPhone = document.getElementById("doc-mobile-req");
    const banner = document.getElementById("doc-mandatory-banner");
    const nrxRow = document.getElementById("nrx-compliance-row");
    const nrxRegInput = document.getElementById("nrx-reg-no");
    const nrxSavedHint = document.getElementById("nrx-saved-hint");
    const nrxCountEl = document.getElementById("nrx-people-count-val");
    const docNameEl = document.getElementById("doc-name");
    const docMobileEl = document.getElementById("doc-mobile");

    if (reqName) reqName.style.display = isRequired ? "inline" : "none";
    if (reqPhone) reqPhone.style.display = isRequired ? "inline" : "none";
    if (!isRequired) {
      docNameEl?.classList?.remove("marg-input-error");
      docMobileEl?.classList?.remove("marg-input-error");
    }
    if (banner) {
      if (isRequired) {
        const schedules = Array.from(new Set(controlledItems.map(it => it.drug_schedule).filter(Boolean))).join(", ");
        banner.style.display = "flex";
        banner.innerHTML = nrxItems.length > 0
          ? `<span>⚠️ <strong>Mandatory Compliance (${schedules}):</strong> <strong>Doctor Name</strong>, <strong>10-digit Doctor Phone Number</strong>, and <strong>12-digit Patient Aadhaar Card No.</strong> are required for billing.</span>`
          : `<span>⚠️ <strong>Mandatory Compliance (${schedules}):</strong> <strong>Doctor Name</strong> and <strong>10-digit Doctor Phone Number</strong> are required for billing.</span>`;
      } else {
        banner.style.display = "none";
        banner.innerHTML = "";
      }
    }
    if (nrxCountEl && MedHub.api?.getNrxDispenseStats) {
      nrxCountEl.textContent = String(MedHub.api.getNrxDispenseStats().peopleCount || 0);
    }
    if (nrxRow) {
      const hasNrx = nrxItems.length > 0;
      nrxRow.style.display = hasNrx ? "flex" : "none";
      if (hasNrx && nrxRegInput && !String(nrxRegInput.value || "").trim()) {
        const saved = MedHub.api?.lookupSavedNrxRef?.(MedHub.state.customer?.name, MedHub.state.customer?.mobile, MedHub.state.nrxRef);
        if (saved && saved.nrx_ref) {
          nrxRegInput.value = saved.nrx_ref;
          MedHub.state.nrxRef = saved.nrx_ref;
          if (nrxSavedHint) nrxSavedHint.textContent = "Saved patient Aadhaar & NRx history loaded";
        }
      }
    }
    this.renderReturningNrxHistory();
  },

  showNrxPeopleSummaryModal() {
    const stats = MedHub.api?.getNrxDispenseStats ? MedHub.api.getNrxDispenseStats() : { peopleCount: 0, billCount: 0, totalUnits: 0, entries: [] };
    let modalWrap = document.getElementById("invoice-modal-container");
    if (!modalWrap) {
      modalWrap = document.createElement("div");
      modalWrap.id = "invoice-modal-container";
      document.body.appendChild(modalWrap);
    }
    document.body.classList.add("modal-open");
    const close = () => {
      modalWrap.innerHTML = "";
      document.body.classList.remove("modal-open");
    };
    const rowsHtml = stats.entries.length
      ? stats.entries.map((ent, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${MedHub.formatDate ? MedHub.formatDate(ent.date) : (ent.date || "—")}</td>
            <td><strong>${ent.billNo || "—"}</strong></td>
            <td>
              <div style="font-weight:700;color:#0f172a;">${ent.patientName || "Walk-in Customer"}</div>
              ${ent.patientMobile ? `<div style="font-size:11px;color:#64748b;">${ent.patientMobile}</div>` : ""}
            </td>
            <td><span class="badge-schedule schedule-h">${ent.nrxRef || "Recorded"}</span></td>
            <td>
              <div>${ent.doctorName || "—"}</div>
              ${ent.doctorPhone ? `<div style="font-size:11px;color:#64748b;">${ent.doctorPhone}</div>` : ""}
            </td>
            <td>${(ent.medicines || []).join(", ")}</td>
            <td style="text-align:right;font-weight:700;">${ent.units || 0}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="8" style="text-align:center;padding:24px;color:#64748b;">No NRx medicine dispenses recorded yet.</td></tr>`;

    modalWrap.innerHTML = `
      <div class="modal-overlay" id="nrx-summary-overlay">
        <div class="modal-content" style="max-width:860px;width:94vw;padding:22px;max-height:85vh;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;">
            <div>
              <h3 style="margin:0;font-size:18px;color:#0f172a;">NRx Medicine Dispense Summary</h3>
              <p style="margin:4px 0 0;font-size:12px;color:#64748b;">
                Dispensed to <strong>${stats.peopleCount}</strong> unique people across <strong>${stats.billCount}</strong> bills (${stats.totalUnits} total units)
              </p>
            </div>
            <button type="button" id="btn-close-nrx-summary" class="btn btn-secondary btn-sm">Close</button>
          </div>
          <div style="overflow:auto;flex:1;border:1px solid #e2e8f0;border-radius:10px;">
            <table class="data-table" style="width:100%;">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Date</th>
                  <th>Bill No</th>
                  <th>Patient</th>
                  <th>Aadhaar Card No.</th>
                  <th>Doctor</th>
                  <th>NRx Medicines</th>
                  <th style="text-align:right;">Units</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    modalWrap.querySelector("#btn-close-nrx-summary")?.addEventListener("click", close);
    modalWrap.querySelector("#nrx-summary-overlay")?.addEventListener("click", (ev) => {
      if (ev.target && ev.target.id === "nrx-summary-overlay") close();
    });
  },

  showManageDoctorsModal() {
    const self = this;
    let modalWrap = document.getElementById("invoice-modal-container");
    if (!modalWrap) {
      modalWrap = document.createElement("div");
      modalWrap.id = "invoice-modal-container";
      document.body.appendChild(modalWrap);
    }
    document.body.classList.add("modal-open");

    const close = () => {
      modalWrap.innerHTML = "";
      document.body.classList.remove("modal-open");
    };

    const renderList = () => {
      const docs = MedHub.api?.getSavedDoctors ? MedHub.api.getSavedDoctors() : [];
      const tbody = modalWrap.querySelector("#mgr-doctors-tbody");
      if (!tbody) return;
      tbody.innerHTML = docs.length
        ? docs.map((d, idx) => `
            <tr>
              <td>${idx + 1}</td>
              <td><strong>${d.name}</strong></td>
              <td>${d.phone || "—"}</td>
              <td style="text-align:right;white-space:nowrap;">
                <button type="button" class="btn-outline-sm btn-mgr-select-doc" data-idx="${idx}" style="margin-right:6px;">Select</button>
                <button type="button" class="btn-action-delete btn-mgr-del-doc" data-name="${String(d.name || "").replace(/"/g, "&quot;")}" title="Remove">✕</button>
              </td>
            </tr>
          `).join("")
        : `<tr><td colspan="4" style="text-align:center;padding:18px;color:#64748b;">No saved doctors yet. Add doctors above.</td></tr>`;

      tbody.querySelectorAll(".btn-mgr-select-doc").forEach(btn => {
        btn.addEventListener("click", () => {
          const picked = docs[Number(btn.dataset.idx)];
          if (!picked) return;
          self._doctorEditedByUser = true;
          MedHub.state.doctor.name = picked.name || "";
          MedHub.state.doctor.phone = picked.phone || "";
          const dnEl = document.getElementById("doc-name");
          const dpEl = document.getElementById("doc-mobile");
          if (dnEl) dnEl.value = picked.name || "";
          if (dpEl) dpEl.value = picked.phone || "";
          dnEl?.classList?.remove("marg-input-error");
          dpEl?.classList?.remove("marg-input-error");
          self.updateDoctorComplianceUI();
          close();
          MedHub.toast(`Selected ${picked.name}`, "success");
        });
      });

      tbody.querySelectorAll(".btn-mgr-del-doc").forEach(btn => {
        btn.addEventListener("click", () => {
          const nm = btn.dataset.name || "";
          MedHub.api?.deleteDoctorProfile?.(nm);
          renderList();
        });
      });
    };

    modalWrap.innerHTML = `
      <div class="modal-overlay" id="mgr-doctors-overlay">
        <div class="modal-content" style="max-width:640px;width:94vw;padding:20px;max-height:86vh;display:flex;flex-direction:column;gap:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:10px;">
            <div>
              <h3 style="margin:0;font-size:17px;color:#0f172a;">Add &amp; Manage Multiple Doctors</h3>
              <p style="margin:3px 0 0;font-size:12px;color:#64748b;">Save multiple doctors and phone numbers for instant 1-click selection during POS billing</p>
            </div>
            <button type="button" id="btn-close-mgr-doctors" class="btn btn-secondary btn-sm">Close</button>
          </div>
          <form id="mgr-add-doctor-form" style="display:grid;grid-template-columns:1.3fr 1fr auto;gap:10px;align-items:end;background:#f8fafc;padding:12px;border:1px solid #e2e8f0;border-radius:10px;">
            <div>
              <label style="display:block;font-size:11.5px;font-weight:700;color:#1e3a8a;margin-bottom:4px;" for="mgr-doc-name">Doctor Name *</label>
              <input type="text" id="mgr-doc-name" class="input-field" placeholder="e.g. Dr. R.K. Sharma" required />
            </div>
            <div>
              <label style="display:block;font-size:11.5px;font-weight:700;color:#1e3a8a;margin-bottom:4px;" for="mgr-doc-phone">Dr. Phone (10 digits) *</label>
              <input type="tel" id="mgr-doc-phone" class="input-field" maxlength="10" placeholder="10-digit phone" required />
            </div>
            <button type="submit" id="btn-mgr-save-doc" class="btn-primary" style="height:38px;padding:0 14px;white-space:nowrap;">+ Add Doctor</button>
          </form>
          <div style="overflow:auto;flex:1;border:1px solid #e2e8f0;border-radius:10px;">
            <table class="data-table" style="width:100%;">
              <thead>
                <tr>
                  <th style="width:36px;">#</th>
                  <th>Doctor Name</th>
                  <th>Phone Number</th>
                  <th style="text-align:right;">Action</th>
                </tr>
              </thead>
              <tbody id="mgr-doctors-tbody"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    renderList();
    modalWrap.querySelector("#mgr-doc-name")?.focus();
    modalWrap.querySelector("#btn-close-mgr-doctors")?.addEventListener("click", close);
    modalWrap.querySelector("#mgr-doctors-overlay")?.addEventListener("click", (ev) => {
      if (ev.target && ev.target.id === "mgr-doctors-overlay") close();
    });
    modalWrap.querySelector("#mgr-add-doctor-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const nameEl = modalWrap.querySelector("#mgr-doc-name");
      const phoneEl = modalWrap.querySelector("#mgr-doc-phone");
      const dName = String(nameEl?.value || "").trim();
      const dPhone = String(phoneEl?.value || "").replace(/\D/g, "");
      if (!dName || dName.length < 2) {
        MedHub.toast("Enter a valid Doctor Name", "warning");
        nameEl?.focus();
        return;
      }
      if (!/^[0-9]{10}$/.test(dPhone)) {
        MedHub.toast("Enter a valid 10-digit Doctor Phone Number", "warning");
        phoneEl?.focus();
        return;
      }
      MedHub.api?.saveDoctorProfile?.(dName, dPhone);
      self._doctorEditedByUser = true;
      MedHub.state.doctor.name = dName;
      MedHub.state.doctor.phone = dPhone;
      const dnEl = document.getElementById("doc-name");
      const dpEl = document.getElementById("doc-mobile");
      if (dnEl) dnEl.value = dName;
      if (dpEl) dpEl.value = dPhone;
      self.updateDoctorComplianceUI();
      if (nameEl) nameEl.value = "";
      if (phoneEl) phoneEl.value = "";
      nameEl?.focus();
      renderList();
      MedHub.toast(`Saved & selected ${dName} (${dPhone})`, "success");
    });
  },

  updateCartUI() {
    const tableBody = document.getElementById("cart-items-body");
    const fillerBody = document.getElementById("marg-filler-rows");
    const countEl = document.getElementById("cart-count");
    const printBtn = document.getElementById("btn-save-print");
    const saveOnlyBtn = document.getElementById("btn-save-only");

    if (tableBody) tableBody.innerHTML = this.renderCartRows();
    if (fillerBody) {
      const fillerCount = Math.max(0, 3 - MedHub.state.cart.length);
      fillerBody.innerHTML = Array.from({ length: fillerCount }).map(() => `
        <tr class="marg-filler-tr">
          <td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>
        </tr>
      `).join("");
    }
    if (countEl) countEl.innerText = MedHub.state.cart.length;
    if (printBtn) printBtn.disabled = MedHub.state.cart.length === 0;
    if (saveOnlyBtn) saveOnlyBtn.disabled = MedHub.state.cart.length === 0;

    this.updateDoctorComplianceUI();
    this.updateTotals();
  },

  calculatePaymentBreakdown(grandTotalVal = this.calculateGrandTotal()) {
    const grandTotal = Math.max(0, Number(grandTotalVal) || 0);
    const amtStr = String(MedHub.state.amountReceived ?? "").trim();
    const paidAmount = amtStr !== ""
      ? Math.max(0, Number(amtStr) || 0)
      : (MedHub.state.paymentMode === "CREDIT" ? 0 : grandTotal);
    const dueAmount = Math.max(0, Number((grandTotal - paidAmount).toFixed(2)));
    return {
      grandTotal: Number(grandTotal.toFixed(2)),
      paidAmount: Number(paidAmount.toFixed(2)),
      dueAmount
    };
  },

  updateTotals() {
    const subtotalEl = document.getElementById("summary-subtotal");
    const discRowEl = document.getElementById("summary-discount-preview-row");
    const discLabelEl = document.getElementById("summary-discount-label");
    const discAppliedEl = document.getElementById("summary-discount-applied");
    const grandTotalEl = document.getElementById("summary-grand-total");
    const dueAmountEl = document.getElementById("pos-due-amount");

    const sub = this.calculateSubtotal();
    const discAmt = this.calculateDiscountAmount();
    const grand = this.calculateGrandTotal();
    const payBreak = this.calculatePaymentBreakdown(grand);

    if (subtotalEl) subtotalEl.innerText = MedHub.rupee(sub);
    if (discRowEl) discRowEl.style.display = discAmt > 0 ? "flex" : "none";
    if (discLabelEl) {
      discLabelEl.innerText = MedHub.state.discountType === "PERCENT"
        ? `Discount Applied (${Math.min(100, Number(MedHub.state.discount || 0))}%):`
        : "Discount Applied:";
    }
    if (discAppliedEl) discAppliedEl.innerText = `-${MedHub.rupee(discAmt)}`;
    if (grandTotalEl) grandTotalEl.innerText = MedHub.rupee(grand);
    if (dueAmountEl) {
      dueAmountEl.innerText = MedHub.rupee(payBreak.dueAmount);
      dueAmountEl.style.color = payBreak.dueAmount > 0 ? "#dc2626" : "#16a34a";
    }
    const counterQrImg = document.getElementById("pos-counter-qr-img");
    if (counterQrImg && MedHub.getUpiQrSrc) {
      const activeStore = { ...MedHub.defaultStore, ...MedHub.state.store };
      counterQrImg.src = MedHub.getUpiQrSrc(activeStore, grand, null, 120);
    }
  },

  loadBillForEdit(bill) {
    if (!bill) return;
    const rawItems = (bill.items && bill.items.length) ? bill.items : (bill.bill_items || []);
    const normMode = String(bill.payment_mode || "CASH").toUpperCase();
    const mappedMode = normMode.includes("UDHAAR") || normMode === "CREDIT"
      ? "CREDIT"
      : (["CASH", "UPI", "CARD"].includes(normMode) ? normMode : "CASH");

    const resolvedCustName = String(bill.customer_name || bill.customers?.name || "").trim();
    MedHub.state.editingBill = {
      id: bill.id || bill.bill_no,
      bill_no: bill.bill_no,
      items: rawItems.map(it => ({ ...it })),
      original: bill
    };
    this._doctorEditedByUser = true;
    this._nrxEditedByUser = Boolean(bill.nrx_meta?.nrx_ref);
    MedHub.state.nrxRef = bill.nrx_meta?.nrx_ref || "";
    MedHub.state.customer = {
      name: resolvedCustName && resolvedCustName.toLowerCase() !== "walk-in customer" ? resolvedCustName : "",
      mobile: String(bill.customer_mobile || bill.customers?.mobile || "").trim(),
      address: String(bill.patient_address || bill.customers?.address || "").trim()
    };
    MedHub.state.doctor = {
      name: bill.doctor_name || "",
      phone: String(bill.doctor_phone || bill.doctor_mobile || "").trim(),
      hospital: bill.doctor_hospital || ""
    };
    MedHub.state.paymentMode = mappedMode;
    MedHub.state.discountType = "AMOUNT";
    MedHub.state.discount = Number(bill.discount) || 0;
    const origGrandNum = Number(bill.grand_total);
    const origPaidNum = Number(bill.paid_amount);
    const wasFullyPaid = !isNaN(origGrandNum) && origGrandNum > 0 && !isNaN(origPaidNum) && origPaidNum >= (origGrandNum - 0.01) && mappedMode !== "CREDIT";
    MedHub.state.amountReceived = (wasFullyPaid || bill.paid_amount === undefined || bill.paid_amount === null)
      ? ""
      : String(origPaidNum);
    MedHub.state.notes = bill.notes || "";
    const catalogPool = (MedHub.state?.medicines && MedHub.state.medicines.length)
      ? MedHub.state.medicines
      : (MedHub.api?._getLocalMedicines ? MedHub.api._getLocalMedicines() : []);
    MedHub.state.cart = rawItems.map(it => {
      const q = Math.max(1, Number(it.quantity) || 1);
      const disPct = Number(it.discount_percent ?? it.discount ?? 0);
      let r = Number(it.rate ?? it.mrp ?? it.selling_price ?? 0);
      if (r <= 0 && Number(it.line_total) > 0 && q > 0) {
        r = Number((Number(it.line_total) / (q * Math.max(0.01, 1 - disPct / 100))).toFixed(2));
      }
      const catMed = catalogPool.find(m =>
        (it.medicine_id && String(m.id) === String(it.medicine_id)) ||
        (m.name && (it.medicine_name || it.name) && m.name.trim().toLowerCase() === String(it.medicine_name || it.name).trim().toLowerCase())
      );
      const packStr = it.pack_size || catMed?.pack_size || "1x10";
      const packInfo = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
      const unitsPerPack = Math.max(1, Number(it.units_per_pack || packInfo.unitsPerPack || 10));
      const net = Number(it.line_total !== undefined && it.line_total !== null && Number(it.line_total) > 0
        ? Number(it.line_total)
        : Math.max(0, (q * r) * (1 - disPct / 100))).toFixed(2);
      const medStockObj = (catMed && catMed.available_qty !== undefined)
        ? Number((Number(catMed.available_qty) * unitsPerPack).toFixed(2)) + q + Number(it.free_qty || 0)
        : (it.max_stock || 9999);
      return {
        medicine_id: it.medicine_id || catMed?.id || null,
        batch_id: it.batch_id || null,
        name: it.medicine_name || it.name || catMed?.name || "Medicine",
        medicine_name: it.medicine_name || it.name || catMed?.name || "Medicine",
        pack_size: packStr,
        units_per_pack: unitsPerPack,
        qty_unit: it.qty_unit || "tablet",
        total_tablets: Number((q + (Number(it.free_qty) || 0)).toFixed(2)),
        batch_no: it.batch_no || "BT-01",
        expiry_date: it.expiry_date || catMed?.nearest_expiry || "",
        drug_schedule: it.drug_schedule || catMed?.drug_schedule || "General (OTC / Non-Rx)",
        salt_composition: it.salt_composition || catMed?.salt_composition || "",
        gst_percent: Number(it.gst_percent || 0),
        mrp: Number(it.mrp ?? r) || r,
        rate: r,
        quantity: q,
        free_qty: Number(it.free_qty || 0),
        discount_percent: disPct,
        line_total: Number(net),
        max_stock: medStockObj,
        max_stock_is_units: Boolean(catMed && catMed.available_qty !== undefined) || Boolean(it.max_stock_is_units)
      };
    });
    this.inspectedItem = MedHub.state.cart[MedHub.state.cart.length - 1] || null;
    MedHub.toast(`Loaded Invoice #${bill.bill_no} into POS Billing for editing`, "info");

    if (MedHub.router && typeof MedHub.router.navigate === "function") {
      MedHub.router.navigate("billing");
    } else {
      const target = document.getElementById("page-content");
      if (target) this.render(target);
    }
  },

  cancelEditMode() {
    this._doctorEditedByUser = false;
    this._nrxEditedByUser = false;
    MedHub.state.editingBill = null;
    MedHub.state.nrxRef = "";
    MedHub.state.cart = [];
    MedHub.state.customer = { name: "", mobile: "", address: "" };
    MedHub.state.doctor = { name: "", phone: "", hospital: "" };
    MedHub.state.discount = 0;
    MedHub.state.discountType = "AMOUNT";
    MedHub.state.amountReceived = "";
    MedHub.state.paymentMode = "CASH";
    MedHub.state.notes = "";
    this.inspectedItem = null;
    MedHub.toast("Invoice editing cancelled", "info");
    if (MedHub.router && typeof MedHub.router.navigate === "function") {
      MedHub.router.navigate("invoices");
    } else {
      const target = document.getElementById("page-content");
      if (target) this.render(target);
    }
  },

  async submitBill(options = {}) {
    if (this._isSubmittingBill) return;
    if (!MedHub.state.cart.length) {
      MedHub.toast("Cart has no medicines", "warning");
      return;
    }
    for (let ci = 0; ci < MedHub.state.cart.length; ci++) {
      const cit = MedHub.state.cart[ci];
      const st = this.getEffectiveStockForMed(cit, ci);
      const reqQty = (Number(cit.quantity) || 0) + Math.max(0, Number(cit.free_qty) || 0);
      if (st.tracked && (st.totalStock <= 0 || reqQty > st.remaining)) {
        const reqFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(reqQty, cit.pack_size || "1x10", cit).shortText : reqQty;
        const remFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(st.remaining, cit.pack_size || "1x10", cit).shortText : st.remaining;
        MedHub.toast(
          st.totalStock <= 0
            ? `⛔ ${cit.name} is Out of Stock (Stock: 0) — please remove it from the cart!`
            : `⚠️ Billed quantity (${reqFmt}) for ${cit.name} exceeds available stock (${remFmt})!`,
          "error"
        );
        return;
      }
    }
    const shouldPrint = options.print !== false;

    const domCustName = document.getElementById("cust-name");
    const domCustMobile = document.getElementById("cust-mobile");
    const domCustAddress = document.getElementById("cust-address");
    const domDocName = document.getElementById("doc-name");
    const domDocMobile = document.getElementById("doc-mobile");
    const domNrxRegNo = document.getElementById("nrx-reg-no");
    if (domCustName) MedHub.state.customer.name = domCustName.value;
    if (domCustMobile) MedHub.state.customer.mobile = domCustMobile.value;
    if (domCustAddress) MedHub.state.customer.address = domCustAddress.value;
    if (domDocName) MedHub.state.doctor.name = domDocName.value;
    if (domDocMobile) MedHub.state.doctor.phone = domDocMobile.value;
    if (domNrxRegNo) MedHub.state.nrxRef = domNrxRegNo.value;

    const cleanDocName = String(MedHub.state.doctor.name || "").trim();
    const rawDocPhone = String(MedHub.state.doctor.phone || "").trim();
    const cleanDocPhone = rawDocPhone.replace(/\D/g, "");
    const nrxItems = this.getNrxItems(MedHub.state.cart);
    const cleanNrxRef = String(MedHub.state.nrxRef || "").trim();
    const cleanAadhaar = cleanNrxRef.replace(/\D/g, "");

    const controlledItems = this.getControlledDoctorRequiredItems(MedHub.state.cart);
    if (controlledItems.length > 0) {
      const schNames = Array.from(new Set(controlledItems.map(it => it.drug_schedule).filter(Boolean))).join(", ");
      if (!cleanDocName) {
        if (domDocName) {
          domDocName.classList?.add("marg-input-error");
          domDocName.focus?.();
        }
        MedHub.toast(`Doctor Name is required for ${schNames} medicine!`, "error");
        return;
      }
      if (!/^[0-9]{10}$/.test(cleanDocPhone)) {
        if (domDocMobile) {
          domDocMobile.classList?.add("marg-input-error");
          domDocMobile.focus?.();
        }
        MedHub.toast(`Valid 10-digit Doctor Phone Number is required for ${schNames} medicine!`, "error");
        return;
      }
    }

    if (nrxItems.length > 0 && !/^[0-9]{12}$/.test(cleanAadhaar)) {
      if (domNrxRegNo) {
        domNrxRegNo.classList?.add("marg-input-error");
        domNrxRegNo.focus?.();
      }
      MedHub.toast("Valid 12-digit Patient Aadhaar Card Number is mandatory for NRx medicine billing!", "error");
      return;
    }

    const editingBill = MedHub.state.editingBill || null;
    const subtotal = this.calculateSubtotal();
    const discountAmt = this.calculateDiscountAmount();
    const discountPctApplied = MedHub.state.discountType === "PERCENT"
      ? Math.min(100, Math.max(0, Number(MedHub.state.discount || 0)))
      : 0;
    const billDiscRatio = subtotal > 0 ? Math.max(0, 1 - (discountAmt / subtotal)) : 1;
    const belowCostItems = MedHub.state.cart
      .map(it => {
        const baseUnitRate = Number(it.rate ?? it.mrp) * (1 - (Number(it.discount_percent) || 0) / 100);
        const effUnitRate = baseUnitRate * billDiscRatio;
        return { it, check: this.checkBelowPurchaseRate(it, effUnitRate) };
      })
      .filter(x => x.check.isBelow);
    if (belowCostItems.length > 0 && typeof MedHub.confirm === "function") {
      const lines = belowCostItems.map(x => {
        const uLbl = MedHub.getUnitLabels ? MedHub.getUnitLabels(x.it).singular : "tab";
        return `• ${x.it.name}: Selling ₹${x.check.sellingUnit.toFixed(2)}/${uLbl} vs Purchase ₹${x.check.perUnit.toFixed(2)}/${uLbl} (Pack ₹${x.check.perPack.toFixed(2)})`;
      }).join("\n");
      const okProceed = await MedHub.confirm(
        `The following medicine(s) are priced BELOW Purchase Rate:\n\n${lines}\n\nDo you still want to generate this bill at a loss?`,
        {
          title: "Selling Below Purchase Rate Alert",
          confirmText: "Proceed Anyway",
          cancelText: "Cancel & Fix Rate",
          danger: true,
          icon: "⛔"
        }
      );
      if (!okProceed) return;
    }
    const grandTotal = this.calculateGrandTotal();
    const { paidAmount } = this.calculatePaymentBreakdown(grandTotal);

    const resolvedCustomerName = String(MedHub.state.customer.name || "").trim() || "Walk-in Customer";
    const itemsSnapshot = MedHub.state.cart.map(it => ({ ...it }));
    const nrxUnits = nrxItems.reduce((sum, it) => sum + (Number(it.quantity) || 0) + Math.max(0, Number(it.free_qty) || 0), 0);
    const formattedAadhaar = cleanAadhaar ? cleanAadhaar.replace(/(\d{4})(\d{4})(\d{4})/, "$1 $2 $3") : cleanNrxRef;
    const nrxMeta = nrxItems.length > 0 ? {
      is_nrx: true,
      aadhaar_no: cleanAadhaar,
      nrx_ref: formattedAadhaar,
      medicine_names: nrxItems.map(it => it.medicine_name || it.name || "NRx Medicine"),
      medicines: nrxItems.map(it => ({
        name: it.medicine_name || it.name || "NRx Medicine",
        qty: Number(((Number(it.quantity) || 0) + Math.max(0, Number(it.free_qty) || 0)).toFixed(2)),
        pack_size: it.pack_size || "1x10"
      })),
      units: Number(nrxUnits.toFixed(2))
    } : null;
    const billPayload = {
      customer_name: resolvedCustomerName,
      customer_mobile: String(MedHub.state.customer.mobile || "").trim(),
      patient_address: String(MedHub.state.customer.address || "").trim(),
      doctor_name: cleanDocName,
      doctor_phone: cleanDocPhone || rawDocPhone,
      doctor_hospital: String(MedHub.state.doctor.hospital || "").trim(),
      notes: MedHub.state.notes || "",
      nrx_meta: nrxMeta,
      subtotal: subtotal,
      discount: discountAmt,
      grand_total: grandTotal,
      paid_amount: paidAmount,
      payment_mode: MedHub.state.paymentMode,
      items: itemsSnapshot
    };

    const billSig = JSON.stringify({
      e: editingBill ? (editingBill.id || editingBill.bill_no) : "",
      c: billPayload.customer_name,
      m: billPayload.customer_mobile,
      d: billPayload.doctor_name,
      dp: billPayload.doctor_phone,
      t: Number(billPayload.grand_total).toFixed(2),
      p: Number(billPayload.paid_amount).toFixed(2),
      i: itemsSnapshot.map(it => [it.medicine_id, it.batch_no, it.quantity, it.free_qty || 0, it.line_total])
    });
    const nowMs = Date.now();
    if (this._lastBillSig === billSig && (nowMs - this._lastBillAt) < 2500) {
      return;
    }

    this._isSubmittingBill = true;
    const saveBtn = document.getElementById("btn-save-print");
    const saveOnlyBtn = document.getElementById("btn-save-only");
    const origSaveHtml = saveBtn ? saveBtn.innerHTML : "";
    const origOnlyHtml = saveOnlyBtn ? saveOnlyBtn.innerHTML : "";
    if (saveBtn) {
      saveBtn.disabled = true;
      if (shouldPrint) saveBtn.textContent = "Saving...";
    }
    if (saveOnlyBtn) {
      saveOnlyBtn.disabled = true;
      if (!shouldPrint) saveOnlyBtn.textContent = "Saving...";
    }

    try {
      const savedBill = editingBill
        ? await MedHub.api.updateBill(editingBill.id || editingBill.bill_no, billPayload)
        : await MedHub.api.createBill(billPayload);
      if (savedBill) {
        this._lastBillSig = billSig;
        this._lastBillAt = Date.now();
        if (discountPctApplied > 0) {
          savedBill.discount_percent_applied = discountPctApplied;
        }
        MedHub.toast(
          editingBill
            ? `Invoice #${editingBill.bill_no || savedBill.bill_no} successfully updated!`
            : (shouldPrint ? `Bill #${savedBill.bill_no} successfully generated!` : `Bill #${savedBill.bill_no} saved in Invoices!`),
          "success"
        );

        // Show Invoice Preview / Print Modal only when print option is selected
        if (shouldPrint) {
          this.showInvoiceModal(savedBill);
        }

        // Reset cart, edit mode & fields (fresh bill re-fills default logged-in store Doctor Name & Phone)
        this._doctorEditedByUser = false;
        this._nrxEditedByUser = false;
        MedHub.state.editingBill = null;
        MedHub.state.nrxRef = "";
        MedHub.state.cart = [];
        MedHub.state.customer = { name: "", mobile: "", address: "" };
        MedHub.state.doctor = { name: "", phone: "", hospital: "" };
        MedHub.state.discount = 0;
        MedHub.state.discountType = "AMOUNT";
        MedHub.state.amountReceived = "";
        MedHub.state.paymentMode = "CASH";
        MedHub.state.notes = "";
        this.inspectedItem = null;
        this.render(document.getElementById("page-content"));
      } else {
        MedHub.toast(editingBill ? "Failed to update invoice" : "Failed to save bill", "error");
      }
    } finally {
      this._isSubmittingBill = false;
      const btnNow = document.getElementById("btn-save-print");
      const btnOnlyNow = document.getElementById("btn-save-only");
      if (btnNow) {
        if (origSaveHtml) btnNow.innerHTML = origSaveHtml;
        btnNow.disabled = MedHub.state.cart.length === 0;
      }
      if (btnOnlyNow) {
        if (origOnlyHtml) btnOnlyNow.innerHTML = origOnlyHtml;
        btnOnlyNow.disabled = MedHub.state.cart.length === 0;
      }
    }
  },

  async showInvoiceModal(bill) {
    const apiStore = await MedHub.api.getStoreSettings();
    const store = MedHub.resolveActiveStore
      ? MedHub.resolveActiveStore(apiStore)
      : { ...MedHub.defaultStore, ...MedHub.state.store, ...apiStore };
    const lic = MedHub.formatStoreLicenses
      ? MedHub.formatStoreLicenses(store)
      : {
          gstin: (store.gstin || "").trim().toUpperCase(),
          dl20: (store.dl_no_20b || store.drug_license_no || "").trim(),
          dl21: (store.dl_no_21b || "").trim(),
          dlDisplay: [store.dl_no_20b || store.drug_license_no, store.dl_no_21b].filter(Boolean).join(", ")
        };

    let modalWrap = document.getElementById("invoice-modal-container");
    if (!modalWrap) {
      modalWrap = document.createElement("div");
      modalWrap.id = "invoice-modal-container";
      document.body.appendChild(modalWrap);
    } else if (modalWrap.parentElement && modalWrap.parentElement !== document.body) {
      document.body.appendChild(modalWrap);
    }

    document.body.classList.add("modal-open");

    const isPaid = Number(bill.paid_amount) >= Number(bill.grand_total);
    const dueAmt = Math.max(0, Number(bill.grand_total || 0) - Number(bill.paid_amount || 0));
    const amountInWords = MedHub.numberToWords(bill.grand_total);
    const invoiceDateStr = new Date(bill.bill_date || Date.now()).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).replace(/\//g, "-");

    let items = (Array.isArray(bill.items) && bill.items.length)
      ? bill.items
      : (Array.isArray(bill.bill_items) ? bill.bill_items : []);
    if (!items.length && typeof bill.items === "string" && bill.items.trim()) {
      try {
        const parsedItems = JSON.parse(bill.items);
        if (Array.isArray(parsedItems)) items = parsedItems;
      } catch (e) {}
    }
    const retMeta = bill.sales_return_meta || null;
    const retItemsList = Array.isArray(retMeta?.returned_items) ? retMeta.returned_items : [];
    const salesReturnReceiptHtml = retMeta && retItemsList.length ? `
      <div class="classic-return-box" style="border: 1px dashed #b91c1c; background: #fff5f5; padding: 6px 8px; margin: 6px 0; border-radius: 4px; font-size: 11px;">
        <div style="font-weight: 800; color: #991b1b; margin-bottom: 3px;">
          ↩ SALES RETURN ADJUSTMENT ${retMeta.returned_from_bill_no ? `(Original Bill #${retMeta.returned_from_bill_no})` : ""}
        </div>
        <div style="color: #7f1d1d;">
          ${retItemsList.map(r => {
            const rq = r.return_qty ?? r.quantity ?? 0;
            const rFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(rq, r.pack_size || "1x10", r).shortText : rq;
            return `${r.medicine_name || r.name} (Ret: ${rFmt} = -₹${Number(r.return_amount || 0).toFixed(2)})`;
          }).join(" • ")}
        </div>
        <div style="margin-top: 3px; font-weight: 700; color: #0f172a;">
          Return Credit: -₹${Number(retMeta.return_amount || 0).toFixed(2)}
          ${Number(retMeta.refund_amount) > 0 ? ` &nbsp;|&nbsp; Refund to Customer: ₹${Number(retMeta.refund_amount).toFixed(2)}` : ""}
        </div>
      </div>
    ` : "";
    const fullAddressLine = [store.address, store.city, store.state].filter(Boolean).join(", ") + (store.pincode ? ` - ${store.pincode}` : "");
    const stripSec = MedHub.api && typeof MedHub.api._stripSecurityMarker === "function"
      ? (v) => MedHub.api._stripSecurityMarker(v)
      : (v) => String(v || "").replace(/__sec_meta__[\s\S]*$/i, "").trim();
    const rawTermsText = stripSec(store.bill_terms !== undefined && store.bill_terms !== "" ? store.bill_terms : (store.bill_footer || "")).trim();
    const billTermsHtml = rawTermsText
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\r?\n/g, "<br/>");

    // Store Payment QR Resolution: Use store's custom uploaded QR or local offline UPI QR (zero external request)
    const upiId = store.upi_id || "sagarstore@upi";
    const payeeName = store.payee_name || store.store_name || "Pharmacy";
    const upiLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${Number(bill.grand_total).toFixed(2)}&cu=INR&tn=Bill-${bill.bill_no}`;
    const qrImgUrl = MedHub.getUpiQrSrc
      ? MedHub.getUpiQrSrc(store, bill.grand_total, bill.bill_no, 140)
      : "";
    const printLogoUrl = MedHub.getStorePrintLogo ? MedHub.getStorePrintLogo(store) : "";

    // WhatsApp Message Text
    const waText = encodeURIComponent(
      `🧾 *TAX INVOICE - ${store.store_name}*\n` +
      (lic.gstin ? `GSTIN: ${lic.gstin}\n` : "") +
      (lic.dlDisplay ? `D.L. No: ${lic.dlDisplay}\n` : "") +
      `Bill No: ${bill.bill_no} | Date: ${invoiceDateStr}\n` +
      `Patient: ${bill.customer_name || "Walk-in Customer"}\n` +
      `Doctor: ${bill.doctor_name || "Self"}\n\n` +
      `*Items:*\n` +
      items.map(it => {
        const qFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(Number(it.quantity || 1), it.pack_size || "1x10", it).shortText : `${it.quantity} qty`;
        return `• ${it.medicine_name || it.name || "Item"} (${qFmt} @ MRP ₹${Number(it.mrp ?? it.rate ?? 0).toFixed(2)}) - ₹${Number(it.line_total || (it.quantity * it.rate) || 0).toFixed(2)}`;
      }).join("\n") +
      (Number(bill.discount) > 0 ? `\n\nSubtotal: ₹${Number(bill.subtotal || 0).toFixed(2)}\nDiscount${bill.discount_percent_applied ? ` (${bill.discount_percent_applied}%)` : ""}: -₹${Number(bill.discount).toFixed(2)}` : "\n") +
      `\n*Total Amount:* ₹${Number(bill.grand_total).toFixed(2)}\n` +
      `*Status:* ${isPaid ? "PAID" : `DUE (₹${dueAmt.toFixed(2)} Pending)`}\n\n` +
      `Thank you for choosing ${store.store_name}! Get well soon.`
    );

    modalWrap.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-box invoice-modal-box">
          <!-- TOP MODAL HEADER WITH DUAL FORMAT TOGGLE -->
          <div class="modal-header-print">
            <div class="bill-view-toggle-wrap">
              <button type="button" class="bill-toggle-tab active" id="tab-normal-bill">
                📄 Normal Print Bill (Exact Format)
              </button>
              <button type="button" class="bill-toggle-tab" id="tab-digital-bill">
                📱 Digital E-Bill (WhatsApp / Online)
              </button>
            </div>
            <div class="modal-header-actions">
              <button type="button" class="btn-primary btn-direct-print-enter" id="btn-do-print" autofocus title="1-Click Print (Shortcut: Enter ↵)">
                ${MedHub.icons.print} Direct Print (Enter ↵)
              </button>
              <button type="button" class="btn-enter-print-now" id="btn-enter-print-now" title="Instant Print">
                ↵ Print Now
              </button>
              <button type="button" class="btn-outline" id="btn-do-pdf">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:4px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download PDF
              </button>
              <button type="button" class="btn-icon" id="btn-close-modal">
                ${MedHub.icons.close}
              </button>
            </div>
          </div>

          <!-- DIRECT PRINT 1-CLICK BAR (VISIBLE WHEN NORMAL BILL ACTIVE) -->
          <div class="instant-print-banner" id="instant-print-banner">
            <span>⚡ <strong>Direct Print Active:</strong> Press <strong>Enter ↵</strong> on keyboard or click for instant 1-click print.</span>
            <button type="button" class="btn-enter-print-pill" id="btn-banner-print-now">
              ↵ Click to Print
            </button>
          </div>

          <div class="modal-body-scroll">
            <!-- 1. NORMAL BILL VIEW (EXACT REPLICA OF USER PHOTO) -->
            <div id="normal-bill-container" class="printable-bill-view">
              <div id="printable-invoice" class="classic-receipt-paper">
                <!-- STORE HEADER: LEFT = STORE PRINT LOGO + STORE NAME & ADDRESS, RIGHT = QR CODE & UPI ID -->
                <div class="classic-receipt-header classic-receipt-header-with-qr">
                  ${printLogoUrl ? `
                    <div class="classic-header-logo-wrap">
                      <img src="${printLogoUrl}" alt="${store.store_name || "Store"} Logo" class="classic-header-logo-img" />
                    </div>
                  ` : ""}
                  <div class="classic-header-info">
                    <h2 class="classic-store-title">${store.store_name || "MEDICAL STORE"}</h2>
                    ${fullAddressLine ? `<p class="classic-store-address">${fullAddressLine}</p>` : ""}
                    <div class="classic-store-reg-row">
                      ${store.phone ? `<span class="classic-store-reg">Ph: ${store.phone}</span>` : ""}
                      ${lic.gstin ? `<span class="classic-store-reg">GSTIN: ${lic.gstin}</span>` : ""}
                      ${lic.dlDisplay ? `<span class="classic-store-reg">D.L.: ${lic.dlDisplay}</span>` : ""}
                    </div>
                  </div>
                  <div class="classic-top-qr-card">
                    <div class="classic-qr-box">
                      <img src="${qrImgUrl}" alt="Store Payment QR" crossorigin="anonymous" />
                    </div>
                    <div class="classic-top-qr-meta">
                      <strong>SCAN & PAY</strong>
                      <span class="classic-upi-label">UPI ID:</span>
                      <span class="classic-upi-val">${upiId}</span>
                    </div>
                  </div>
                </div>

                <!-- PATIENT & DOCTOR TWO-COLUMN METADATA -->
                <div class="classic-meta-grid">
                  <div>
                    <p><strong>Patient Name :</strong> ${(bill.customer_name || "Walk-in Customer").toUpperCase()}</p>
                    <p><strong>Doctor Name :</strong> ${(bill.doctor_name || "Self").toUpperCase()}${bill.doctor_phone ? ` (Ph: ${bill.doctor_phone})` : ""}</p>
                    ${(bill.nrx_meta?.aadhaar_no || bill.nrx_meta?.nrx_ref) ? `<p><strong>NRx Aadhaar No :</strong> ${bill.nrx_meta.nrx_ref || bill.nrx_meta.aadhaar_no}</p>` : ""}
                  </div>
                  <div class="classic-meta-right">
                    <p><strong>Invoice No :</strong> A01${String(bill.bill_no).padStart(4, "0")}</p>
                    <p><strong>Date :</strong> ${invoiceDateStr}</p>
                  </div>
                </div>

                <!-- MAXIMIZED MEDICINE ENTRY SECTION (Sn., Product, OLD MRP, Batch, QTY, PACK, EXP, MRP, Amount) -->
                <div class="classic-medicine-area">
                  <table class="classic-receipt-table">
                  <thead>
                    <tr>
                      <th style="width: 28px; text-align: center;">Sn.</th>
                      <th style="text-align: left;">Product</th>
                      <th style="text-align: center;">OLD MRP</th>
                      <th style="text-align: center;">Batch</th>
                      <th style="text-align: center;">QTY</th>
                      <th style="text-align: center;">PACK</th>
                      <th style="text-align: center;">EXP</th>
                      <th style="text-align: right;">MRP</th>
                      <th style="text-align: right;">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${items.map((it, i) => {
                      const expFormatted = MedHub.formatExpiry(it.expiry_date);
                      const oldMrpVal = Number(it.old_mrp || 0).toFixed(2);
                      const rateVal = Number(it.mrp ?? it.rate ?? 0).toFixed(2);
                      const qNum = Number(it.quantity || 1);
                      const qFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(qNum, it.pack_size || "1x10", it) : null;
                      const qtyDisplay = qFmt
                        ? (qFmt.packs >= 1 ? `<div>${qFmt.primaryText}</div><div style="font-size:9px;color:#555;font-weight:500;">(${qFmt.packBreakdown})</div>` : qFmt.primaryText)
                        : Number(qNum).toFixed(2);
                      const totalVal = Number(it.line_total || (it.quantity * it.rate) || 0).toFixed(2);
                      return `
                        <tr>
                          <td style="text-align: center;">${i + 1}.</td>
                          <td style="text-align: left;">
                            <strong>${(it.medicine_name || it.name || "Medicine").toUpperCase()}</strong>
                            ${it.salt_composition ? `<div style="font-size:9.5px;color:#555;">${it.salt_composition}</div>` : ""}
                          </td>
                          <td style="text-align: center;">${oldMrpVal}</td>
                          <td style="text-align: center;">${it.batch_no || "BT-" + String(i + 1).padStart(2, "0")}</td>
                          <td style="text-align: center; font-weight: 700;">${qtyDisplay}</td>
                          <td style="text-align: center;">${it.pack_size || "1X10"}</td>
                          <td style="text-align: center;">${expFormatted}</td>
                          <td style="text-align: right;">${rateVal}</td>
                          <td style="text-align: right; font-weight: 700;">${totalVal}</td>
                        </tr>
                      `;
                    }).join("")}
                  </tbody>
                  </table>
                </div>

                <!-- TOTAL & AMOUNT IN WORDS -->
                ${salesReturnReceiptHtml}
                ${(Number(bill.discount) > 0 || Number(bill.gst_amount) > 0 || !isPaid) ? `
                  <div class="classic-summary-breakdown">
                    <div class="classic-summary-line">
                      <span>Items Subtotal</span>
                      <strong>₹${Number(bill.subtotal || 0).toFixed(2)}</strong>
                    </div>
                    ${Number(bill.discount) > 0 ? `
                      <div class="classic-summary-line classic-discount-line">
                        <span>Discount${bill.discount_percent_applied ? ` (${bill.discount_percent_applied}%)` : ""}</span>
                        <strong>- ₹${Number(bill.discount).toFixed(2)}</strong>
                      </div>
                    ` : ""}
                    ${Number(bill.gst_amount) > 0 ? `
                      <div class="classic-summary-line">
                        <span>GST Amount</span>
                        <strong>+ ₹${Number(bill.gst_amount).toFixed(2)}</strong>
                      </div>
                    ` : ""}
                    ${!isPaid ? `
                      <div class="classic-summary-line">
                        <span>Paid / Balance Due</span>
                        <strong>₹${Number(bill.paid_amount || 0).toFixed(2)} / Due: ₹${dueAmt.toFixed(2)}</strong>
                      </div>
                    ` : ""}
                  </div>
                ` : ""}
                <div class="classic-total-row">
                  <span>Total -</span>
                  <span>${Number(bill.grand_total).toFixed(2)}</span>
                </div>
                <div class="classic-words-line">
                  ${amountInWords}
                </div>

                ${billTermsHtml ? `
                  <div class="classic-terms-box">
                    <div class="classic-terms-title">Terms &amp; Conditions:</div>
                    <div class="classic-terms-text">${billTermsHtml}</div>
                  </div>
                ` : ""}

                <!-- FOOTER -->
                <div class="classic-footer-brand">
                  ${store.store_name || "MEDICAL STORE"}
                </div>
              </div>
            </div>

            <!-- 2. DIGITAL E-BILL VIEW (MODERN MOBILE & WHATSAPP) -->
            <div id="digital-bill-container" class="printable-bill-view" style="display: none;">
              <div id="printable-digital-invoice" class="digital-bill-card">
                <div class="digital-bill-header">
                  <div>
                    <h3 class="digital-store-name">${store.store_name}</h3>
                    <p style="font-size:12px;color:var(--black-soft);">${store.tagline || "Retail & Wholesale Chemists"}</p>
                    ${fullAddressLine ? `<p style="font-size:11px;color:#475569;margin-top:2px;">${fullAddressLine}</p>` : ""}
                    ${(lic.gstin || lic.dlDisplay) ? `
                      <p style="font-size:11px;font-weight:700;color:#0f172a;margin-top:3px;">
                        ${lic.gstin ? `GSTIN: ${lic.gstin}` : ""}${(lic.gstin && lic.dlDisplay) ? " &nbsp;|&nbsp; " : ""}${lic.dlDisplay ? `D.L. No: ${lic.dlDisplay}` : ""}
                      </p>
                    ` : ""}
                  </div>
                  <span class="digital-verified-pill">✓ Verified E-Receipt</span>
                </div>

                <div class="digital-customer-box">
                  <div style="display:flex;justify-content:space-between;">
                    <span><strong>Bill No:</strong> ${bill.bill_no}</span>
                    <span><strong>Date:</strong> ${invoiceDateStr}</span>
                  </div>
                  <div style="margin-top:4px;">
                    <strong>Patient:</strong> ${bill.customer_name || "Walk-in Customer"} ${bill.customer_mobile ? `(${bill.customer_mobile})` : ""}
                  </div>
                  <div><strong>Doctor:</strong> ${bill.doctor_name || "Self / Registered Practitioner"}${bill.doctor_phone ? ` (${bill.doctor_phone})` : ""}</div>
                  ${(bill.nrx_meta?.aadhaar_no || bill.nrx_meta?.nrx_ref) ? `<div><strong>NRx Aadhaar No:</strong> ${bill.nrx_meta.nrx_ref || bill.nrx_meta.aadhaar_no}</div>` : ""}
                  <div><strong>Payment Mode:</strong> ${bill.payment_mode || "CASH"} (<span class="badge-status ${isPaid ? 'status-paid' : 'status-low'}">${isPaid ? 'PAID' : 'DUE'}</span>)</div>
                </div>

                <!-- Digital Items Breakdown -->
                <div class="digital-items-list">
                  ${items.map(it => {
                    const dqFmt = MedHub.formatUnitBreakdown ? MedHub.formatUnitBreakdown(Number(it.quantity || 1), it.pack_size || "1x10", it).shortText : it.quantity;
                    return `
                    <div class="digital-item-row">
                      <div>
                        <div class="digital-item-name">${it.medicine_name || it.name || "Medicine"}</div>
                        <div class="digital-item-meta">Qty: ${dqFmt} | MRP: ₹${Number(it.mrp ?? it.rate ?? 0).toFixed(2)} | Batch: ${it.batch_no || "BT-01"} | Exp: ${MedHub.formatExpiry(it.expiry_date)}</div>
                      </div>
                      <div class="digital-item-price">₹${Number(it.line_total || (it.quantity * it.rate) || 0).toFixed(2)}</div>
                    </div>
                  `;
                  }).join("")}
                </div>

                ${(Number(bill.discount) > 0 || Number(bill.gst_amount) > 0) ? `
                  <div class="digital-summary-box">
                    <div class="digital-summary-row">
                      <span>Items Subtotal:</span>
                      <strong>₹${Number(bill.subtotal || 0).toFixed(2)}</strong>
                    </div>
                    ${Number(bill.discount) > 0 ? `
                      <div class="digital-summary-row digital-discount-row">
                        <span>Discount${bill.discount_percent_applied ? ` (${bill.discount_percent_applied}%)` : ""}:</span>
                        <span>-₹${Number(bill.discount).toFixed(2)}</span>
                      </div>
                    ` : ""}
                    ${Number(bill.gst_amount) > 0 ? `
                      <div class="digital-summary-row">
                        <span>GST Amount:</span>
                        <span>+₹${Number(bill.gst_amount).toFixed(2)}</span>
                      </div>
                    ` : ""}
                  </div>
                ` : ""}

                ${salesReturnReceiptHtml}
                <div class="digital-total-banner">
                  <div class="total-txt">Grand Total:</div>
                  <div class="total-num">₹${Number(bill.grand_total).toFixed(2)}</div>
                </div>
                ${!isPaid ? `
                  <div class="digital-summary-box" style="margin-top: 8px; border-color: #fecaca; background: #fef2f2;">
                    <div class="digital-summary-row">
                      <span>Amount Received:</span>
                      <strong>₹${Number(bill.paid_amount || 0).toFixed(2)}</strong>
                    </div>
                    <div class="digital-summary-row" style="color: #dc2626; font-weight: 800;">
                      <span>Balance Due (Credit):</span>
                      <span>₹${dueAmt.toFixed(2)}</span>
                    </div>
                  </div>
                ` : ""}

                <!-- Digital UPI Payment QR -->
                <div class="digital-qr-banner" style="margin-top: 14px; padding: 12px 14px; background: var(--cream-hover); border: 1.5px dashed var(--cream-border-dark); border-radius: 8px; display: flex; align-items: center; gap: 14px;">
                  <img src="${qrImgUrl}" alt="UPI QR" style="width: 72px; height: 72px; object-fit: contain; background: #ffffff; padding: 2px; border-radius: 6px; border: 1px solid var(--cream-border); flex-shrink: 0;" />
                  <div>
                    <div style="font-size: 12px; font-weight: 800; color: var(--black-deep);">SCAN & PAY DIGITALLY</div>
                    <div style="font-size: 11px; color: var(--black-soft); margin-top: 1px;">UPI ID: <strong>${upiId}</strong></div>
                    <div style="font-size: 11px; color: var(--black-soft);">Payee: ${payeeName}</div>
                    <a href="${upiLink}" class="btn-primary-sm" style="margin-top: 6px; display: inline-flex; text-decoration: none;">
                      ⚡ Pay ₹${Number(bill.grand_total).toFixed(2)} via UPI App
                    </a>
                  </div>
                </div>

                ${billTermsHtml ? `
                  <div class="digital-terms-box">
                    <strong>Terms &amp; Conditions:</strong>
                    <div>${billTermsHtml}</div>
                  </div>
                ` : ""}

                <!-- Digital Actions -->
                <div class="digital-actions-grid">
                  <a href="https://api.whatsapp.com/send?phone=${bill.customer_mobile ? (bill.customer_mobile.startsWith('91') ? bill.customer_mobile : '91' + bill.customer_mobile) : ''}&text=${waText}" 
                    target="_blank" class="btn-whatsapp-share">
                    ${MedHub.icons.whatsapp} Send on WhatsApp
                  </a>
                  <button type="button" class="btn-primary" id="btn-copy-digital-bill">
                    ${MedHub.icons.check} Copy Bill Summary
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // View Switching Tab Listeners
    const tabNormal = document.getElementById("tab-normal-bill");
    const tabDigital = document.getElementById("tab-digital-bill");
    const normalView = document.getElementById("normal-bill-container");
    const digitalView = document.getElementById("digital-bill-container");

    const banner = document.getElementById("instant-print-banner");

    tabNormal?.addEventListener("click", () => {
      tabNormal.classList.add("active");
      tabDigital.classList.remove("active");
      normalView.style.display = "block";
      digitalView.style.display = "none";
      if (banner) banner.style.display = "flex";
      document.getElementById("btn-do-print")?.focus();
    });

    tabDigital?.addEventListener("click", () => {
      tabDigital.classList.add("active");
      tabNormal.classList.remove("active");
      digitalView.style.display = "block";
      normalView.style.display = "none";
      if (banner) banner.style.display = "none";
    });

    // 1-Click Direct Print trigger function (Strictly isolates ONLY the single invoice)
    const clearSinglePrintClass = () => {
      document.body.classList?.remove?.("printing-single-invoice");
    };
    const triggerDirectPrint = () => {
      document.body.classList?.add?.("modal-open");
      document.body.classList?.add?.("printing-single-invoice");
      if (normalView && digitalView) {
        tabNormal?.classList.add("active");
        tabDigital?.classList.remove("active");
        normalView.style.display = "block";
        digitalView.style.display = "none";
      }
      if (window.addEventListener) {
        const onAfterPrint = () => {
          clearSinglePrintClass();
          window.removeEventListener?.("afterprint", onAfterPrint);
        };
        window.addEventListener("afterprint", onAfterPrint);
      }
      setTimeout(clearSinglePrintClass, 1500);
      window.print();
    };

    document.getElementById("btn-do-print")?.addEventListener("click", triggerDirectPrint);
    document.getElementById("btn-enter-print-now")?.addEventListener("click", triggerDirectPrint);
    document.getElementById("btn-banner-print-now")?.addEventListener("click", triggerDirectPrint);

    // Close Modal helper
    const cleanupModal = () => {
      if (this._printKeyHandler) {
        window.removeEventListener?.("keydown", this._printKeyHandler);
        this._printKeyHandler = null;
      }
      modalWrap.innerHTML = "";
      document.body.classList?.remove?.("modal-open");
      clearSinglePrintClass();
    };

    // Keyboard shortcut: Pressing Enter triggers Direct Print immediately
    if (this._printKeyHandler) {
      window.removeEventListener?.("keydown", this._printKeyHandler);
    }
    this._printKeyHandler = (e) => {
      if (e.key === "Enter" && !e.repeat && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        e.stopPropagation();
        triggerDirectPrint();
      } else if (e.key === "Escape") {
        cleanupModal();
      }
    };
    window.addEventListener("keydown", this._printKeyHandler);

    document.getElementById("btn-close-modal")?.addEventListener("click", cleanupModal);
    modalWrap.querySelector(".modal-overlay")?.addEventListener("click", (e) => {
      if (e.target.classList.contains("modal-overlay")) {
        cleanupModal();
      }
    });

    // Auto-focus direct print button for instant Enter key press
    setTimeout(() => {
      document.getElementById("btn-do-print")?.focus();
    }, 60);

    // PDF Download via html2pdf (ONLY NORMAL BILLING PRINT)
    document.getElementById("btn-do-pdf")?.addEventListener("click", () => {
      MedHub.exportToPdf("printable-invoice", `Bill_${bill.bill_no}`);
    });

    // Copy Summary
    document.getElementById("btn-copy-digital-bill")?.addEventListener("click", () => {
      const summaryText = decodeURIComponent(waText);
      navigator.clipboard.writeText(summaryText).then(() => {
        MedHub.toast("Bill summary copied to clipboard!", "success");
      });
    });
  }
};
