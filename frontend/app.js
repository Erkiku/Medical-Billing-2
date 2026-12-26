// ============================================================================
// MedEduHub Medical Billing & Inventory System - Main Application Orchestrator
// Modular Architecture: Loads js/config.js, js/api.js, js/login.js, js/*.js
// Sidebar Navigation redesigned strictly matching Screenshot 3
// Real-time Store Header updates across all pages
// Dedicated Pharmacist Login Portal
// ============================================================================

window.MedHub = window.MedHub || {};

MedHub.menuItems = [
  { id: "dashboard", label: "Dashboard", icon: "dashboard" },
  { id: "billing", label: "POS Billing", icon: "pos" },
  { id: "invoices", label: "Invoices & Bills", icon: "bills" },
  { id: "inventory", label: "Medicines & Stock", icon: "medicines" },
  { id: "purchases", label: "Purchases", icon: "purchases" },
  { id: "ledger", label: "Customers & Ledger", icon: "ledger" },
  { id: "suppliers", label: "Suppliers", icon: "suppliers" },
  { id: "reports", label: "Reports & GST", icon: "reports" },
  { id: "security", label: "Security Lock", icon: "lock" },
  { id: "settings", label: "Store Settings", icon: "settings" }
];

MedHub.getMenuItems = function() {
  const isSuper = (MedHub.state.user && MedHub.state.user.role === "superadmin") || 
                  (localStorage.getItem("medhub_user_role") === "superadmin");
  if (isSuper) {
    // DEVELOPER / ADMIN MENU ONLY: Retail store billing tabs removed as requested!
    return [
      { id: "admin-logins", label: "Stores & Login Monitor", icon: "shield" },
      { id: "admin-stock", label: "Real-time Stock Monitor", icon: "medicines" }
    ];
  }
  return MedHub.menuItems;
};

MedHub.router = {
  currentPage: "billing",

  init() {
    const appEl = document.getElementById("app");
    if (!appEl) return;

    // Check Authentication: If not logged in, show Login Screen
    if (!MedHub.state.isAuthenticated) {
      if (MedHub.login) {
        MedHub.login.render(appEl);
      }
      return;
    }

    const isSuper = (MedHub.state.user && MedHub.state.user.role === "superadmin") || 
                    (localStorage.getItem("medhub_user_role") === "superadmin");
    if (isSuper) {
      if (!this.currentPage || this.currentPage === "billing" || !["admin", "admin-logins", "admin-stock"].includes(this.currentPage)) {
        this.currentPage = "admin-logins";
      }
    }

    const currentMenu = MedHub.getMenuItems();

    appEl.innerHTML = `
      <div class="app-layout ${this.currentPage === "billing" ? "pos-full-mode" : ""}">
        <!-- SIDEBAR NAVIGATION (SCREENSHOT 3 EXACT LAYOUT) -->
        <aside class="sidebar" id="app-sidebar">
          <div class="sidebar-brand">
            ${MedHub.renderLogo ? MedHub.renderLogo(42) : `
              <img src="images/medicare-logo.png?v=20261129d" alt="MediCare Medical Emblem" width="42" height="42" class="brand-caduceus-img" />
              <div class="brand-text-wrap">
                <span class="brand-title">Medi<span class="brand-title-hub">Care</span></span>
                <span class="brand-sub">${isSuper ? 'Developer Console' : 'Pharma OS v2.0'}</span>
              </div>
            `}
          </div>

          <nav class="sidebar-nav" id="sidebar-menu">
            ${currentMenu.map(item => `
              <button type="button" class="nav-item ${item.id === this.currentPage ? 'active' : ''}" data-page="${item.id}">
                <span class="nav-icon">${MedHub.icons[item.icon] || ""}</span>
                <span class="nav-label">${item.label}</span>
              </button>
            `).join("")}
          </nav>

          <div class="sidebar-footer">
            <div class="user-profile-badge">
              <div class="user-avatar">${isSuper ? "DEV" : (MedHub.getInitials ? MedHub.getInitials((MedHub.state.store?.pharmacist_name || MedHub.state.user?.name)) : "DA")}</div>
              <div class="user-meta">
                <span class="user-name">${isSuper ? (MedHub.state.user?.name || "Developer Admin") : ((MedHub.state.user?.name && MedHub.state.user.name !== "Dr. Anil Kumar") ? MedHub.state.user.name : (MedHub.state.store?.pharmacist_name || MedHub.state.user?.name || "Dr. Anil Kumar"))}</span>
                <span class="user-role">${isSuper ? 'Platform Developer' : (MedHub.state.user?.role === 'admin' ? 'Pharmacist Admin' : (MedHub.state.user?.role || 'Pharmacist Admin'))}</span>
              </div>
            </div>
            <button type="button" class="btn-sidebar-logout" id="btn-logout" title="Sign Out">
              ${MedHub.icons.logout || '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>'}
            </button>
          </div>
        </aside>

        <!-- MAIN VIEW AREA -->
        <div class="main-viewport">
          <!-- TOPBAR WITH REAL-TIME STORE BADGE (SCREENSHOT 3) -->
          <header class="topbar">
            <div class="topbar-left">
              <h1 class="topbar-title" id="page-heading">POS Billing</h1>
              <!-- Real-time store header pill (Screenshot 3) -->
              <div class="topbar-store-badge" id="topbar-store-badge"></div>
            </div>
            <div class="topbar-right">
              <div class="topbar-clock" id="topbar-clock"></div>
            </div>
          </header>

          <!-- PAGE CONTENT CONTAINER -->
          <main class="page-container" id="page-content"></main>

          <!-- GLOBAL WORKSPACE COPYRIGHT FOOTER -->
          <footer class="app-copyright-footer" id="app-copyright-footer">
            <span>${MedHub.COPYRIGHT_TEXT || "© 2026 MediCare Pharma OS. All Rights Reserved."}</span>
            <span class="app-copyright-sub">Authorized Pharmacy Management Software • Unauthorized duplication or redistribution prohibited</span>
          </footer>
        </div>
      </div>
    `;

    this.bindSidebarEvents();
    this.startClock();
    
    // RENDER REAL-TIME STORE & USER BADGES ON LOAD
    MedHub.updateStoreHeader();
    MedHub.updateUserBadge();

    this.navigate(this.currentPage);
  },

  bindSidebarEvents() {
    const navButtons = document.querySelectorAll(".nav-item");
    navButtons.forEach(btn => {
      btn.addEventListener("click", () => {
        const page = btn.dataset.page;
        this.navigate(page);
      });
    });

    // Logout button
    document.getElementById("btn-logout")?.addEventListener("click", () => {
      this.logout();
    });

    // Global keyboard shortcuts (F1 = Billing, F2 = Inventory, Ctrl+P single-bill print guard)
    if (this._globalKeyHandler) {
      window.removeEventListener?.("keydown", this._globalKeyHandler);
    }
    this._globalKeyHandler = (e) => {
      if (!MedHub.state.isAuthenticated) return;
      if ((e.ctrlKey || e.metaKey) && String(e.key || "").toLowerCase() === "p") {
        const singleInvoiceEl = document.querySelector("#invoice-modal-container #printable-invoice");
        if (singleInvoiceEl) {
          e.preventDefault();
          document.getElementById("btn-do-print")?.click();
          return;
        }
        const purchasePrintEl = document.getElementById("printable-purchase-detail");
        if (purchasePrintEl) {
          e.preventDefault();
          document.getElementById("btn-print-purchase-detail")?.click();
          return;
        }
        if (this.currentPage === "invoices") {
          e.preventDefault();
          MedHub.toast("Click the Print button next to the bill row you want to print.", "info");
          return;
        }
        if (this.currentPage === "billing") {
          e.preventDefault();
          if (MedHub.state.cart?.length > 0) {
            document.getElementById("btn-save-print")?.click();
          } else {
            MedHub.toast("Add medicines to cart before printing a bill.", "warning");
          }
          return;
        }
      }
      if (e.key === "F1") {
        e.preventDefault();
        this.navigate("billing");
      } else if (e.key === "F2") {
        e.preventDefault();
        this.navigate("inventory");
      } else if (e.key === "F3") {
        e.preventDefault();
        this.navigate("invoices");
      }
    };
    window.addEventListener("keydown", this._globalKeyHandler);
  },

  navigate(pageId) {
    this.currentPage = pageId;
    MedHub.state.page = pageId;
    const isPosFull = (pageId === "billing");
    const appLayoutEl = document.querySelector(".app-layout");
    if (appLayoutEl) appLayoutEl.classList.toggle("pos-full-mode", isPosFull);
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.toggle("pos-full-mode", isPosFull);
      if (document.body.dataset) document.body.dataset.page = pageId || "";
    }
    if (MedHub.middleware && typeof MedHub.middleware.onRouteEnter === "function") {
      MedHub.middleware.onRouteEnter(pageId);
    }
    if (MedHub.api && typeof MedHub.api.onEditSecurityPageChange === "function") {
      MedHub.api.onEditSecurityPageChange(pageId);
    }

    // Update active nav class
    document.querySelectorAll(".nav-item").forEach(btn => {
      if (btn.dataset.page === pageId) {
        btn.classList.add("active");
      } else {
        btn.classList.remove("active");
      }
    });

    // Update topbar heading
    const menu = MedHub.getMenuItems ? MedHub.getMenuItems() : MedHub.menuItems;
    const currentItem = menu.find(m => m.id === pageId) || MedHub.menuItems.find(m => m.id === pageId);
    const headingEl = document.getElementById("page-heading");
    if (headingEl) {
      if (pageId === "admin" || pageId === "admin-logins") {
        headingEl.innerText = "Stores & Real-time Login Monitor";
      } else if (pageId === "admin-stock") {
        headingEl.innerText = "Real-time Stock Details Monitor";
      } else if (currentItem) {
        headingEl.innerText = currentItem.label;
      }
    }

    // Always maintain real-time store header in topbar
    MedHub.updateStoreHeader();

    // Render corresponding page module
    const contentContainer = document.getElementById("page-content");
    if (!contentContainer) return;

    window.scrollTo(0, 0);

    switch (pageId) {
      case "admin":
      case "admin-logins":
        if (MedHub.admin) {
          MedHub.admin.activeView = "logins";
          MedHub.admin.render(contentContainer);
        }
        break;
      case "admin-stock":
        if (MedHub.admin) {
          MedHub.admin.activeView = "stock";
          MedHub.admin.render(contentContainer);
        }
        break;
      case "dashboard":
        if (MedHub.dashboard) MedHub.dashboard.render(contentContainer);
        break;
      case "billing":
        if (MedHub.billing) MedHub.billing.render(contentContainer);
        break;
      case "invoices":
        if (MedHub.invoices) MedHub.invoices.render(contentContainer);
        break;
      case "inventory":
        if (MedHub.inventory) MedHub.inventory.render(contentContainer);
        break;
      case "purchases":
        if (MedHub.purchases) MedHub.purchases.render(contentContainer);
        break;
      case "ledger":
        if (MedHub.ledger) MedHub.ledger.render(contentContainer);
        break;
      case "suppliers":
        if (MedHub.suppliers) MedHub.suppliers.render(contentContainer);
        break;
      case "reports":
        if (MedHub.reports) MedHub.reports.render(contentContainer);
        break;
      case "security":
        if (MedHub.security) MedHub.security.render(contentContainer);
        break;
      case "settings":
        if (MedHub.settings) MedHub.settings.render(contentContainer);
        break;
      default:
        if (MedHub.billing) MedHub.billing.render(contentContainer);
    }
  },

  logout() {
    MedHub.state.isAuthenticated = false;
    MedHub.state.impersonatedStore = null;
    MedHub.state.doctor = { name: "", phone: "", hospital: "" };
    if (MedHub.billing) MedHub.billing._doctorEditedByUser = false;
    if (MedHub.api && typeof MedHub.api.lockEditSession === "function") {
      MedHub.api.lockEditSession();
    }
    const banner = document.getElementById("superadmin-return-banner");
    if (banner) banner.style.display = "none";
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.remove("pos-full-mode", "modal-open", "printing-single-invoice");
      if (document.body.dataset) delete document.body.dataset.page;
    }

    if (MedHub.login) {
      MedHub.login.currentStep = 1;
      MedHub.login.tempAuth = { email: "", name: "", password: "" };
      MedHub.login.storeData = null;
      MedHub.login.isNewStore = false;
    }
    try {
      localStorage.setItem("medhub_authenticated", "false");
      localStorage.removeItem("medhub_current_user");
      localStorage.removeItem("medhub_username");
      localStorage.removeItem("medhub_store_id");
      localStorage.removeItem("medhub_user_role");
      localStorage.removeItem("medhub_impersonated_store");
    } catch (e) {}
    MedHub.toast("Successfully signed out.", "info");
    this.init();
  },

  startClock() {
    const clockEl = document.getElementById("topbar-clock");
    const update = () => {
      if (clockEl) {
        const now = new Date();
        clockEl.innerText = now.toLocaleDateString("en-IN", {
          weekday: "short",
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit"
        });
      }
    };
    update();
    setInterval(update, 30000);
  },

  getLoadedBuildVersion() {
    try {
      const scripts = Array.from(document.querySelectorAll("script[src]"));
      const appScript = scripts.find(s => String(s.src || "").includes("app.js"));
      const m = appScript && String(appScript.src || "").match(/[?&]v=([^&#]+)/);
      return m ? decodeURIComponent(m[1]) : "";
    } catch (e) {
      return "";
    }
  },

  _isSafeToAutoReload() {
    try {
      if (document.querySelector(".modal-overlay")) return false;
      if (Array.isArray(MedHub.state?.cart) && MedHub.state.cart.length > 0) return false;
    } catch (e) {}
    return true;
  },

  _lastUpdateCheckAt: 0,

  async checkForUpdates() {
    const now = Date.now();
    if (this._lastUpdateCheckAt && (now - this._lastUpdateCheckAt) < 20000) return false;
    this._lastUpdateCheckAt = now;
    const currentVer = this.getLoadedBuildVersion();
    if (!currentVer || typeof fetch !== "function") return false;
    try {
      let latestVer = "";
      try {
        const vRes = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
        if (vRes && vRes.ok) {
          const data = await vRes.json();
          if (data && data.version) latestVer = String(data.version).trim();
        }
      } catch (e) {}

      if (!latestVer) {
        const hRes = await fetch(`index.html?t=${Date.now()}`, { cache: "no-store" });
        if (hRes && hRes.ok) {
          const html = await hRes.text();
          const m = html.match(/app\.js\?v=([^"'>&\s]+)/i);
          if (m && m[1]) latestVer = m[1].trim();
        }
      }

      if (latestVer && latestVer !== currentVer) {
        this._pendingAppVersion = latestVer;
        if (this._isSafeToAutoReload()) {
          this.applyPendingUpdate(latestVer);
        }
        return true;
      }
    } catch (e) {}
    return false;
  },

  applyPendingUpdate(targetVersion) {
    if (this._reloadingForUpdate) return;
    this._reloadingForUpdate = true;
    try {
      if (typeof MedHub.toast === "function") {
        MedHub.toast("New update available. Updating automatically...", "info");
      }
    } catch (e) {}
    setTimeout(() => {
      try {
        const basePath = window.location.pathname || "/frontend/index.html";
        const hash = window.location.hash || "";
        window.location.replace(`${basePath}?upd=${encodeURIComponent(targetVersion || Date.now())}${hash}`);
      } catch (e) {
        window.location.reload();
      }
    }, 350);
  },

  initAutoUpdater() {
    if (this._autoUpdaterStarted) return;
    this._autoUpdaterStarted = true;

    // Clean any ?upd= query parameter left after auto-reload
    try {
      if (window.location.search && window.location.search.includes("upd=") && window.history?.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname + (window.location.hash || ""));
      }
    } catch (e) {}

    setInterval(() => {
      if (this._pendingAppVersion) {
        if (this._isSafeToAutoReload()) {
          this.applyPendingUpdate(this._pendingAppVersion);
        }
      } else {
        this.checkForUpdates();
      }
    }, 25000);

    window.addEventListener("focus", () => this.checkForUpdates());
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) this.checkForUpdates();
      });
    }
  }
};

// Application entrypoint on DOM load (render immediately, hydrate cloud in background)
document.addEventListener("DOMContentLoaded", async () => {
  if (MedHub.router && typeof MedHub.router.initAutoUpdater === "function") {
    MedHub.router.initAutoUpdater();
  }
  if (typeof MedHub.ensureSupabaseClient === "function") {
    await MedHub.ensureSupabaseClient();
  } else if (typeof MedHub.loadConfig === "function") {
    await MedHub.loadConfig();
  } else {
    MedHub.initSupabaseClient();
  }

  MedHub.router.init();

  if (MedHub.state.isAuthenticated && !MedHub.state.isSuperAdmin && MedHub.state.user?.role !== "superadmin") {
    Promise.resolve().then(async () => {
      try {
        if (MedHub.middleware?.flushPendingOps) {
          await MedHub.middleware.flushPendingOps();
        }
        if (MedHub.api?.syncUnsyncedLocalDataToCloud) {
          await MedHub.api.syncUnsyncedLocalDataToCloud();
        }
        // Pre-warm core section caches in background so tab switching across every section is instantaneous
        if (MedHub.api) {
          Promise.allSettled([
            MedHub.api.getMedicines?.(),
            MedHub.api.getBills?.(),
            MedHub.api.getPurchases?.(),
            MedHub.api.getSuppliers?.(),
            MedHub.api.getCategories?.(),
            MedHub.api.getCompanies?.(),
            MedHub.api.getDrugSchedules?.()
          ]).catch(() => {});
        }
        if (MedHub.api?.getStoreSettings) {
          const freshStore = await MedHub.api.getStoreSettings(MedHub.state.user);
          if (freshStore) {
            MedHub.state.store = freshStore;
            if (MedHub.state.user) {
              if (freshStore.id) MedHub.state.user.store_id = freshStore.id;
              if (freshStore.pharmacist_name) {
                MedHub.state.user.name = freshStore.pharmacist_name;
                try { localStorage.setItem("medhub_user_name", freshStore.pharmacist_name); } catch (e) {}
              }
              if (freshStore.user_email && (!MedHub.state.user.email || MedHub.state.user.email === "admin@mededuhub.com")) {
                MedHub.state.user.email = freshStore.user_email;
                try { localStorage.setItem("medhub_current_user", freshStore.user_email); } catch (e) {}
              }
            }
            if (typeof MedHub.updateStoreHeader === "function") MedHub.updateStoreHeader();
            if (typeof MedHub.updateUserBadge === "function") MedHub.updateUserBadge();
          }
        }
      } catch (e) {}
    });
  }
});
