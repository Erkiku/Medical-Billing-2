// ============================================================================
// MedEduHub - Dashboard Overview Screen (js/dashboard.js)
// ============================================================================

window.MedHub = window.MedHub || {};

MedHub.dashboard = {
  _posterPoolCache: null,
  _activePoster: null,
  _posterInterval: null,
  _POSTER_INTERVAL_MS: 60000,

  _posterTopics: [
    {
      query: "pharmacy medicine healthcare",
      tag: "PHARMACY CARE • CC0",
      headline: "Genuine Medicines, Safe Dispensing",
      subtext: "Verified batches, expiry-tracked inventory & fast patient billing for trusted care."
    },
    {
      query: "vitamins nutrition wellness",
      tag: "DAILY WELLNESS • CC0",
      headline: "Preventive Health & Immunity First",
      subtext: "Daily hydration, balanced nutrition & authentic supplements keep families healthy."
    },
    {
      query: "doctor stethoscope medical care",
      tag: "HEALTH AWARENESS • CC0",
      headline: "Right Dose, Right Time, Every Visit",
      subtext: "Clear dosage guidance & Schedule H compliance ensure safe patient recovery."
    },
    {
      query: "medical laboratory science",
      tag: "QUALITY STANDARD • CC0",
      headline: "Clean Storage & Batch Integrity",
      subtext: "Proper temperature, FIFO batch rotation & strict quality checks on every strip."
    },
    {
      query: "herbal natural health",
      tag: "SEASONAL CARE • CC0",
      headline: "Year-Round Care for Every Age",
      subtext: "From pediatric syrups to senior wellness — dependable pharmacy support every day."
    }
  ],

  _fallbackLocalPosters: [
    { id: "loc-1", url: "images/pharmacist_hero.jpg", title: "Trusted Community Pharmacy Care", license: "Royalty-Free Store Visual", source: "MedEduHub Studio", topicIdx: 0 },
    { id: "loc-2", url: "images/pharmacy_shelves.jpg", title: "Organized Stock & Batch Hygiene", license: "Royalty-Free Store Visual", source: "MedEduHub Studio", topicIdx: 3 },
    { id: "loc-3", url: "images/pharmacy_store1.jpg", title: "Modern Retail Healthcare Counter", license: "Royalty-Free Store Visual", source: "MedEduHub Studio", topicIdx: 2 },
    { id: "loc-4", url: "images/pharmacy_store2.jpg", title: "Patient-First Medicine Guidance", license: "Royalty-Free Store Visual", source: "MedEduHub Studio", topicIdx: 1 },
    { id: "loc-5", url: "images/pharmacy_store3.jpg", title: "Clean & Reliable Dispensary", license: "Royalty-Free Store Visual", source: "MedEduHub Studio", topicIdx: 4 },
    { id: "loc-6", url: "images/pharmacy_store4.jpg", title: "Authentic Formulations Always", license: "Royalty-Free Store Visual", source: "MedEduHub Studio", topicIdx: 0 },
    { id: "loc-7", url: "images/pharmacist_drugstore.jpg", title: "Expert Pharmacist Support", license: "Royalty-Free Store Visual", source: "MedEduHub Studio", topicIdx: 2 }
  ],

  _getPosterHistory() {
    try {
      const raw = localStorage.getItem("medhub_dash_poster_seen") || "[]";
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  },

  _markPosterSeen(id) {
    if (!id) return;
    try {
      const prev = this._getPosterHistory().filter(x => x !== id);
      prev.push(String(id));
      localStorage.setItem("medhub_dash_poster_seen", JSON.stringify(prev.slice(-24)));
      localStorage.setItem("medhub_dash_last_poster_id", String(id));
    } catch (e) {}
  },

  _pickNextFromList(list) {
    if (!Array.isArray(list) || !list.length) return null;
    let lastId = String(this._activePoster?.id || "");
    try { lastId = localStorage.getItem("medhub_dash_last_poster_id") || lastId; } catch (e) {}
    const currentId = String(this._activePoster?.id || "");
    const seen = new Set(this._getPosterHistory());
    const unseen = list.filter(item => item && item.id !== lastId && item.id !== currentId && !seen.has(item.id));
    const pool = unseen.length ? unseen : list.filter(item => item && item.id !== lastId && item.id !== currentId);
    const source = pool.length ? pool : list.filter(item => item && item.id !== currentId);
    const finalSource = source.length ? source : list;
    return finalSource[Math.floor(Math.random() * finalSource.length)];
  },

  _loadCachedLivePool() {
    try {
      const raw = sessionStorage.getItem("medhub_openverse_cc0_pool");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items) && parsed.items.length && (Date.now() - (parsed.ts || 0)) < 15 * 60 * 1000) {
        return parsed.items;
      }
    } catch (e) {}
    return null;
  },

  _saveCachedLivePool(items) {
    try {
      if (Array.isArray(items) && items.length) {
        sessionStorage.setItem("medhub_openverse_cc0_pool", JSON.stringify({ ts: Date.now(), items: items.slice(0, 40) }));
      }
    } catch (e) {}
  },

  async _fetchLiveFreePoster(forceFreshTopic = false) {
    if (typeof fetch !== "function") return null;
    let pool = !forceFreshTopic ? this._loadCachedLivePool() : null;
    let lastId = "";
    try { lastId = localStorage.getItem("medhub_dash_last_poster_id") || ""; } catch (e) {}
    const seen = new Set(this._getPosterHistory());

    const unseenInCache = Array.isArray(pool) ? pool.filter(x => x.id !== lastId && !seen.has(x.id)) : [];
    if (unseenInCache.length >= 1 && !forceFreshTopic) {
      return this._pickNextFromList(unseenInCache);
    }

    let topicIdx = 0;
    try {
      const prevIdx = Number(localStorage.getItem("medhub_dash_topic_idx") || -1);
      topicIdx = (prevIdx + 1) % this._posterTopics.length;
      localStorage.setItem("medhub_dash_topic_idx", String(topicIdx));
    } catch (e) {
      topicIdx = Math.floor(Math.random() * this._posterTopics.length);
    }
    const topic = this._posterTopics[topicIdx] || this._posterTopics[0];
    const randPage = 1 + Math.floor(Math.random() * 3);

    // Keyless Openverse API v1 strictly filtered to CC0 / Public Domain (non-copyright)
    const apiUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(topic.query)}&license=cc0,pdm&mature=false&aspect_ratio=wide&page_size=20&page=${randPage}`;
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
      const resp = await fetch(apiUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: ctrl ? ctrl.signal : undefined
      });
      if (timer) clearTimeout(timer);
      if (!resp.ok) return Array.isArray(pool) && pool.length ? this._pickNextFromList(pool) : null;
      const data = await resp.json();
      const rawResults = Array.isArray(data?.results) ? data.results : [];
      const mapped = rawResults
        .filter(r => r && (r.url || r.thumbnail))
        .map(r => ({
          id: `ov-${r.id || r.url}`,
          url: r.thumbnail || r.url,
          fullUrl: r.url || r.thumbnail,
          title: String(r.title || topic.headline).trim().slice(0, 72),
          license: String(r.license || "cc0").toUpperCase() === "PDM" ? "Public Domain Mark (Free)" : "CC0 Free Public Domain",
          source: r.creator ? `Openverse CC0 • ${String(r.creator).slice(0, 32)}` : "Openverse CC0 Live",
          topicIdx
        }));
      if (mapped.length) {
        const merged = [...mapped, ...(Array.isArray(pool) ? pool : [])].slice(0, 40);
        this._saveCachedLivePool(merged);
        return this._pickNextFromList(mapped);
      }
    } catch (e) {}
    return Array.isArray(pool) && pool.length ? this._pickNextFromList(pool) : null;
  },

  _applyPosterToDom(container, poster) {
    if (!container || !poster) return;
    const topic = this._posterTopics[poster.topicIdx] || this._posterTopics[0];
    const imgEl = container.querySelector("#dash-poster-img");
    const badgeEl = container.querySelector("#dash-poster-badge");
    const headlineEl = container.querySelector("#dash-poster-headline");
    const subEl = container.querySelector("#dash-poster-sub");
    const creditEl = container.querySelector("#dash-poster-credit");

    const setBannerCopy = (p) => {
      const t = this._posterTopics[p.topicIdx] || topic;
      if (badgeEl) badgeEl.textContent = `${t.tag} • ${p.license || "CC0 Free"}`;
      if (headlineEl) headlineEl.textContent = t.headline;
      if (subEl) subEl.textContent = t.subtext;
      if (creditEl) creditEl.textContent = `${p.source || "Openverse CC0"} • Auto-changes every 1 min & on refresh`;
    };

    if (imgEl && poster.url) {
      const fallbackUrl = this._pickNextFromList(this._fallbackLocalPosters)?.url || "images/pharmacist_hero.jpg";
      if (typeof Image === "function") {
        const loader = new Image();
        loader.onload = () => {
          imgEl.style.opacity = "0.25";
          imgEl.src = poster.url;
          setBannerCopy(poster);
          setTimeout(() => { imgEl.style.opacity = "1"; }, 40);
          this._markPosterSeen(poster.id);
        };
        loader.onerror = () => {
          if (poster.fullUrl && poster.fullUrl !== poster.url) {
            imgEl.src = poster.fullUrl;
          } else {
            imgEl.src = fallbackUrl;
          }
        };
        loader.src = poster.url;
      } else {
        imgEl.src = poster.url;
        setBannerCopy(poster);
        this._markPosterSeen(poster.id);
      }
    }
  },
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

    const lowOnlyCount = normalizedMeds.filter(m => m.status === "low").length;
    const outStockCount = normalizedMeds.filter(m => m.status === "out").length;
    const lowStockCount = lowOnlyCount + outStockCount;
    const totalPacks = Number(normalizedMeds.reduce((sum, m) => sum + (Number(m.available_qty) || 0), 0).toFixed(2));
    const totalUnits = Number(normalizedMeds.reduce((sum, m) => sum + (MedHub.convertPacksToUnits ? MedHub.convertPacksToUnits(m.available_qty, m.pack_size || "1x10") : (Number(m.available_qty) || 0)), 0).toFixed(0));
    const expiringSoonCount = normalizedMeds.filter(m =>
      Number(m.available_qty || 0) > 0 &&
      MedHub.isExpiringWithinMonths &&
      MedHub.isExpiringWithinMonths(m.nearest_expiry, 2, refDate)
    ).length;
    const categoriesCount = (MedHub.state?.categories && MedHub.state.categories.length) || 0;

    const sortedBills = [...activeBills].sort((a, b) => {
      const bnDiff = (Number(b.bill_no) || 0) - (Number(a.bill_no) || 0);
      if (bnDiff !== 0) return bnDiff;
      return new Date(b.bill_date || b.created_at || 0).getTime() - new Date(a.bill_date || a.created_at || 0).getTime();
    });

    const monthLabel = refDate.toLocaleDateString("en-IN", { month: "short", year: "numeric" }).toUpperCase();
    const sellReturnStats = (MedHub.api && typeof MedHub.api.getSellReturnStats === "function")
      ? MedHub.api.getSellReturnStats(medicines, purchases, bills)
      : { totalReturnPacks: 0, totalReturnUnits: 0, totalReturnValue: 0, returnSkuCount: 0 };
    const nrxStats = (MedHub.api && typeof MedHub.api.getNrxDispenseStats === "function")
      ? MedHub.api.getNrxDispenseStats(bills)
      : { peopleCount: 0, billCount: 0, totalUnits: 0 };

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
      lowOnlyCount,
      outStockCount,
      categoriesCount,
      totalPacks,
      totalUnits,
      expiringSoonCount,
      sellReturnQty: sellReturnStats.totalReturnPacks || 0,
      sellReturnUnits: sellReturnStats.totalReturnUnits ?? sellReturnStats.totalReturnPacks ?? 0,
      sellReturnValue: sellReturnStats.totalReturnValue || 0,
      sellReturnSkus: sellReturnStats.returnSkuCount || 0,
      nrxPeopleCount: nrxStats.peopleCount || 0,
      nrxBillCount: nrxStats.billCount || 0,
      nrxUnits: nrxStats.totalUnits || 0,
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
    const store = MedHub.state?.store || {};
    const storeTitle = String(store.store_name || "MEDI STORE").trim();

    // Pick initial poster (cached real-time Openverse CC0 if available, otherwise local non-copyright fallback)
    const cachedLivePool = this._loadCachedLivePool();
    const initialPoster = this._pickNextFromList(cachedLivePool) || this._pickNextFromList(this._fallbackLocalPosters) || this._fallbackLocalPosters[0];
    this._activePoster = initialPoster;
    this._markPosterSeen(initialPoster?.id);
    const initTopic = this._posterTopics[initialPoster?.topicIdx || 0] || this._posterTopics[0];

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
              <button type="button" class="btn-unlock-edit" id="btn-dash-unlock" title="Unlock summary KPIs across pages">
                🔒 Unlock
              </button>
            ` : (lockActive ? `
              <button type="button" class="btn-lock-edit" id="btn-dash-lock" title="Lock summary KPIs across pages">
                🔓 Lock
              </button>
            ` : "")}
            <button type="button" class="btn-outline btn-dash-security-icon ${lockActive ? "is-active" : ""}" id="btn-dash-security" title="Security Lock Properties" aria-label="Security Lock Properties">
              ${MedHub.icons.shield}
            </button>
            <button type="button" class="btn-primary" id="btn-dash-pos">
              ${MedHub.icons.pos} Open POS Billing
            </button>
          </div>
        </div>

        <div class="stats-grid" style="margin-top: 20px;">
          ${(!lockActive || canEdit) ? `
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
          ` : ""}
          <div class="stat-card stat-card-clickable" id="dash-kpi-card-meds" data-nav="inventory" data-inv-tab="all" title="Show All Medicines in Stock">
            <span class="stat-label">Total Medicines (SKUs)</span>
            <span class="stat-value" id="dash-kpi-meds">${stats.normalizedMeds.length}</span>
            <span class="stat-note">${stats.totalUnits} tabs/units (${stats.totalPacks} pks)</span>
          </div>
          <div class="stat-card ${stats.lowOnlyCount > 0 ? 'stat-low' : ''} stat-card-clickable" id="dash-kpi-card-low" data-nav="inventory" data-inv-tab="low" title="Filter Low Stock">
            <span class="stat-label">Low Stock Alert</span>
            <span class="stat-value" id="dash-kpi-low">${stats.lowOnlyCount}</span>
            <span class="stat-note">Reorder required soon</span>
          </div>
          <div class="stat-card ${stats.outStockCount > 0 ? 'stat-out' : ''} stat-card-clickable" id="dash-kpi-card-out" data-nav="inventory" data-inv-tab="out" title="Filter Out of Stock">
            <span class="stat-label">Out of Stock</span>
            <span class="stat-value" id="dash-kpi-out">${stats.outStockCount}</span>
            <span class="stat-note">Zero units available</span>
          </div>
          <div class="stat-card stat-expiring stat-card-clickable" id="dash-kpi-card-expiring" data-nav="inventory" data-inv-tab="expiring" title="Click to view medicines expiring in ≤ 2 months">
            <span class="stat-label">Expiry Alert (≤ 2 Months)</span>
            <span class="stat-value" id="dash-kpi-expiring">${stats.expiringSoonCount}</span>
            <span class="stat-note">In-stock expiring ≤ 2 months</span>
          </div>
          <div class="stat-card stat-return stat-card-clickable" id="dash-kpi-card-sell-return" data-nav="inventory" data-inv-tab="returns" title="View Live Sell Returns in Medicines & Stock">
            <span class="stat-label">Sell Return (Live)</span>
            <span class="stat-value" id="dash-kpi-sell-return">${stats.sellReturnQty}</span>
            <span class="stat-note">${stats.sellReturnSkus} med${stats.sellReturnSkus === 1 ? "" : "s"} • ${stats.sellReturnUnits} tabs/units • Value ${MedHub.rupee(stats.sellReturnValue)}</span>
          </div>
          <div class="stat-card stat-card-clickable" id="dash-kpi-card-cats" data-nav="inventory" data-inv-tab="all" title="Configured Medicine Categories">
            <span class="stat-label">Categories Configured</span>
            <span class="stat-value" id="dash-kpi-cats">${stats.categoriesCount}</span>
            <span class="stat-note">Tablets, Syrups, etc.</span>
          </div>
          ${(!lockActive || canEdit) ? `
          <div class="stat-card ${stats.totalDue > 0 ? 'stat-out' : ''} stat-card-clickable" id="dash-kpi-card-dues" data-nav="ledger" title="View Customer Credit Ledger">
            <span class="stat-label">Customer Dues (Credit)</span>
            <span class="stat-value" id="dash-kpi-dues">${MedHub.rupee(stats.totalDue)}</span>
            <span class="stat-note">Credit pending collection</span>
          </div>
          ` : ""}
          <div class="stat-card stat-card-clickable" id="dash-kpi-card-nrx" data-nav="reports" title="View NRx Dispensed Register & People Count">
            <span class="stat-label">NRx Dispensed (People)</span>
            <span class="stat-value" id="dash-kpi-nrx-people" style="color:#7c3aed;">${stats.nrxPeopleCount}</span>
            <span class="stat-note">${stats.nrxBillCount} NRx bill${stats.nrxBillCount === 1 ? "" : "s"} • ${stats.nrxUnits} units</span>
          </div>
        </div>

        <!-- LIVE FREE CC0 PHARMACY & HEALTH POSTER (ABOVE RECENT ACTIVITY, CHANGES ON EVERY REFRESH) -->
        <div class="dash-poster-card" id="dash-poster-section">
          <img id="dash-poster-img" class="dash-poster-bg" src="${initialPoster?.url || 'images/pharmacist_hero.jpg'}" onerror="this.onerror=null;this.src='images/pharmacist_hero.jpg';" alt="Live Healthcare Poster" loading="lazy" />
          <div class="dash-poster-overlay"></div>
          <div class="dash-poster-content">
            <div class="dash-poster-meta-row">
              <span class="dash-poster-pill" id="dash-poster-badge">${initTopic.tag} • ${initialPoster?.license || "CC0 Free"}</span>
              <span class="dash-poster-store-tag">${storeTitle}</span>
            </div>
            <h3 class="dash-poster-headline" id="dash-poster-headline">${initTopic.headline}</h3>
            <p class="dash-poster-sub" id="dash-poster-sub">${initTopic.subtext}</p>
            <div class="dash-poster-footer">
              <span class="dash-poster-credit" id="dash-poster-credit">${initialPoster?.source || "Openverse CC0 Live"} • Auto-changes every 1 min &amp; on refresh</span>
            </div>
          </div>
        </div>

        <!-- RECENT ACTIVITY GRID -->
        <div class="dashboard-bottom-grid" style="margin-top: 20px;">
          <!-- Recent Invoices -->
          <div class="card">
            <div class="card-header-flex" style="margin-bottom: 12px;">
              <h3 class="card-title">Recent Invoices</h3>
              <button type="button" class="btn-link-sm" id="link-all-invoices">View all</button>
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>Bill No</th>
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
                    <td><strong>${b.bill_no}</strong></td>
                    <td>${b.customer_name || "Walk-in Customer"}</td>
                    <td><strong>${MedHub.rupee(gt)}</strong></td>
                    <td><span class="badge-status ${statusCls}">${statusTxt}</span></td>
                  </tr>
                `;
                }).join("") || `<tr><td colspan="4" class="table-empty">No invoices found.</td></tr>`}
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
                }).join("") || `<tr><td colspan="4" class="table-empty">All medicines are in stock!</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    container.querySelector("#btn-dash-refresh")?.addEventListener("click", async () => {
      MedHub.api.invalidateCache("bills:", "medicines:", "batches:", "purchases:", "dashboard:");
      await this.render(container);
      MedHub.toast("Dashboard stats updated!", "success");
    });
    const handleUnlockDashboard = async () => {
      if (await MedHub.api.promptUnlockEditMode("Summary & Edit Access", "dashboard")) {
        this.render(container);
      }
    };
    container.querySelector("#btn-dash-unlock")?.addEventListener("click", handleUnlockDashboard);
    container.querySelector("#btn-dash-lock")?.addEventListener("click", () => {
      MedHub.api.lockEditSession("dashboard");
      MedHub.toast("Summary & edit access locked.", "info");
      this.render(container);
    });
    container.querySelector("#btn-dash-security")?.addEventListener("click", () => {
      if (MedHub.security && typeof MedHub.security.openModal === "function") {
        MedHub.security.openModal({
          onClose: () => this.render(container)
        });
      }
    });
    container.querySelector("#btn-dash-pos")?.addEventListener("click", () => {
      MedHub.router.navigate("billing");
    });
    const loadNextLivePoster = async (forceFresh = false, isInterval = false) => {
      const livePoster = await this._fetchLiveFreePoster(forceFresh);
      const chosen = livePoster || ((isInterval || !this._activePoster) ? this._pickNextFromList(this._fallbackLocalPosters) : null);
      if (chosen) {
        this._activePoster = chosen;
        this._markPosterSeen(chosen.id);
        this._applyPosterToDom(container, chosen);
      }
    };
    // Fetch fresh real-time Openverse CC0 non-copyright image on every Dashboard render/refresh
    loadNextLivePoster(false, false);
    // Auto-rotate poster every 1 minute while Dashboard is active
    if (this._posterInterval && typeof clearInterval === "function") {
      try { clearInterval(this._posterInterval); } catch (e) {}
      this._posterInterval = null;
    }
    if (typeof setInterval === "function") {
      this._posterInterval = setInterval(() => {
        if (typeof document !== "undefined" && !document.getElementById("dash-poster-section")) {
          if (typeof clearInterval === "function") clearInterval(this._posterInterval);
          this._posterInterval = null;
          return;
        }
        loadNextLivePoster(false, true);
      }, this._POSTER_INTERVAL_MS);
      if (this._posterInterval && typeof this._posterInterval.unref === "function") {
        this._posterInterval.unref();
      }
    }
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
