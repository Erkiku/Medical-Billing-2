// ============================================================================
// MedEduHub - 2-Step Login & Authorized Store Access (js/login.js)
// Theme: Luxury Pink, Obsidian Black & Cream
// SECURITY: ONLY USERNAME & PASSWORD ASSIGNED IN authorized_users CAN LOGIN!
// Step 1: Pharmacist Username / Email & Password (Strictly Authenticated)
// Step 2: Store Profile & Regulatory Compliance Setup
// ============================================================================

window.MedHub = window.MedHub || {};

MedHub.login = {
  currentStep: 1, // 1 = Auth credentials, 2 = Store details
  portalMode: "store", // "store" (Pharmacist) or "superadmin" (Master Admin)
  isNewStore: false,
  showCloudConfig: false,
  acceptedTerms: true,
  planCycle: "yearly",
  selectedPlanPrototype: null,
  planStep: "select",
  planCustomerDraft: null,
  planOrder: null,
  planProvisioned: null,
  planError: null,
  planBusy: false,
  planPendingSummary: null,
  storeData: null,
  authError: null,
  tempAuth: {
    username: "",
    email: "",
    name: "",
    password: "",
    role: "admin"
  },

  async render(container) {
    container.innerHTML = `
      <div class="login-screen-wrap template-style">
        <!-- LEFT PANEL: HIGH-RESOLUTION PHARMACY STORE INTERIOR (NO PEOPLE) -->
        <div class="login-doctor-panel login-image-panel">
          <img src="images/pharmacy_shelves.jpg" alt="Modern Pharmacy & Medical Store" class="login-doctor-img" />
        </div>

        <!-- RIGHT PANEL: SEA-FOAM TEAL MEDICAL HERO & LOGIN FORM (EXACT TEMPLATE) -->
        <div class="login-brand-panel template-panel">
          <div class="login-teal-top">
            <div class="login-top-left-brand">
              <!-- CADUCEUS MEDICAL LOGO (UPLOADED USER EMBLEM) -->
              <div class="template-cross-icon">
                <img src="images/login-caduceus-logo.png?v=20261206g" alt="MediCare Medical Logo" class="template-login-logo-img" />
              </div>
              ${this.currentStep === 2 ? `<span class="template-top-brand-text">MediCare Medical</span>` : ''}
            </div>
            ${this.currentStep === 1 ? `
              <button type="button" id="btn-open-plans-prototype" class="login-plans-trigger-btn" title="View Monthly & Yearly Store Plans">
                <span class="plans-btn-badge">SAVE 17%</span>
                <span class="plans-btn-text">Monthly &amp; Yearly Plans</span>
                <span class="plans-btn-price">₹167/mo</span>
              </button>
            ` : ''}
          </div>

          <!-- MAIN HERO TYPOGRAPHY & LOGIN SECTION -->
          <div class="login-teal-content ${this.currentStep === 2 ? 'step2-active' : ''}">
            ${this.currentStep === 1 ? `
              <h1 class="template-hero-title">
                MediCare<br>Medical
              </h1>
              <p class="template-hero-subtitle">
                Where precision pharmacy care comes first
              </p>
              <div class="template-form-container">
                ${this.renderStep1()}
              </div>
            ` : `
              <div class="template-form-container step2-view">
                ${this.renderStep2()}
              </div>
            `}
          </div>

          <!-- BOTTOM CAROUSEL DOT INDICATOR & COPYRIGHT CLAIM -->
          <div class="login-template-footer">
            <div class="template-carousel-pill">
              <span class="carousel-pill-thumb"></span>
            </div>
            <span class="login-copyright-text">${MedHub.COPYRIGHT_TEXT || "© 2026 MediCare Pharma OS. All Rights Reserved."}</span>
          </div>
        </div>
      </div>
    `;

    this.bindEvents(container);
  },

  // --------------------------------------------------------------------------
  // STEP 1: USERNAME & PASSWORD FORM (WITH MASTER ADMIN PORTAL SWITCHER)
  // --------------------------------------------------------------------------
  renderStep1() {
    const isSuper = (this.portalMode === "superadmin");

    return `
      <form id="step1-auth-form" class="template-auth-form">
        <!-- PORTAL SELECTOR: STORE PHARMACIST vs MASTER ADMIN -->
        <div class="login-portal-switcher" style="display: flex; background: rgba(0, 0, 0, 0.22); border: 1px solid rgba(255, 255, 255, 0.2); border-radius: 30px; padding: 4px; margin-bottom: 20px;">
          <button type="button" class="portal-switch-btn ${!isSuper ? 'active' : ''}" data-mode="store" style="flex: 1; padding: 8px 10px; border-radius: 25px; border: none; font-size: 12px; font-weight: 700; cursor: pointer; transition: all 0.2s; ${!isSuper ? 'background: #ffffff; color: #1d4ed8; box-shadow: 0 2px 8px rgba(0,0,0,0.15);' : 'background: transparent; color: #e2e8f0;'}">
            🏪 Store Login
          </button>
          <button type="button" class="portal-switch-btn ${isSuper ? 'active' : ''}" data-mode="superadmin" style="flex: 1; padding: 8px 10px; border-radius: 25px; border: none; font-size: 12px; font-weight: 700; cursor: pointer; transition: all 0.2s; ${isSuper ? 'background: #fbbf24; color: #78350f; box-shadow: 0 2px 8px rgba(0,0,0,0.15);' : 'background: transparent; color: #e2e8f0;'}">
            🛡️ Master Admin
          </button>
        </div>

        <!-- ERROR BANNER IF UNAUTHORIZED / WRONG CREDENTIALS -->
        ${this.authError ? `
          <div class="template-auth-error">
            <span>🚫 <strong>Access Denied:</strong> ${this.authError}</span>
          </div>
        ` : ""}

        <div class="template-field-wrap">
          <label class="template-field-label">${isSuper ? 'Master Admin Username / ID' : 'Username'}</label>
          <input 
            type="text" 
            id="login-email" 
            class="template-field-input" 
            value="${this.tempAuth.username || this.tempAuth.email || ""}" 
            placeholder="${isSuper ? 'Enter master admin username (e.g. masteradmin)' : 'Enter the username'}" 
            required 
            autofocus 
          />
        </div>

        <div class="template-field-wrap">
          <label class="template-field-label">${isSuper ? 'Master Security Key / Password' : 'Password'}</label>
          <div class="template-password-wrap">
            <input 
              type="password" 
              id="login-password" 
              class="template-field-input" 
              value="${this.tempAuth.password || ""}" 
              placeholder="${isSuper ? 'Enter master admin security key' : 'Enter the password'}" 
              required 
            />
            <button type="button" id="btn-toggle-password" class="template-eye-btn" title="View or Hide Password" tabindex="-1">
              <svg id="eye-show-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
              <svg id="eye-hide-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display: none;">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                <line x1="1" y1="1" x2="23" y2="23"></line>
              </svg>
            </button>
          </div>
        </div>

        <!-- GLASSMORPHISM SIGN-IN PILL BUTTON -->
        <button type="submit" class="template-pill-btn glass-signin-btn" id="btn-submit-step1" style="${isSuper ? 'background: linear-gradient(135deg, rgba(217, 119, 6, 0.78) 0%, rgba(180, 83, 9, 0.68) 100%) !important; border-color: rgba(253, 224, 71, 0.55) !important; color: #ffffff !important;' : ''}">
          <span>${isSuper ? 'Unlock Master Admin Panel 🛡️' : 'Sign-In'}</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
        </button>

        <!-- TERMS, DATA COLLECTION & SYSTEM WORKING CONSENT (STORE LOGIN ONLY) -->
        ${!isSuper ? `
          <div class="login-terms-consent-row" id="login-terms-consent-row">
            <label class="login-terms-check-label" for="login-accept-terms">
              <input type="checkbox" id="login-accept-terms" ${this.acceptedTerms !== false ? 'checked' : ''} />
              <span>I agree to the</span>
            </label>
            <button type="button" id="btn-open-login-terms" class="login-terms-link-btn">
              Terms &amp; Conditions, Data Policy &amp; How It Works
            </button>
          </div>
        ` : ""}

        ${(!MedHub.supabaseClient && !isSuper) ? `
          <div style="margin-top: 14px; background: rgba(15, 23, 42, 0.38); border: 1px solid rgba(255,255,255,0.22); border-radius: 10px; padding: 10px 12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <span style="font-size: 11px; color: #fde68a; font-weight: 700;">⚠️ Cloud Database Offline (Local Mode)</span>
              <button type="button" id="btn-toggle-cloud-config" style="background: rgba(255,255,255,0.16); color: #ffffff; border: 1px solid rgba(255,255,255,0.3); border-radius: 6px; padding: 3px 8px; font-size: 11px; font-weight: 700; cursor: pointer;">Connect Cloud DB</button>
            </div>
            <div id="cloud-config-drawer" style="display: ${this.showCloudConfig ? 'block' : 'none'}; margin-top: 10px;">
              <input type="text" id="cloud-sb-url" class="template-field-input" style="height: 36px; font-size: 12px; margin-bottom: 6px;" placeholder="Supabase URL (https://xxx.supabase.co)" value="${MedHub.supabaseUrl || localStorage.getItem('supabase_url') || ''}" />
              <input type="text" id="cloud-sb-key" class="template-field-input" style="height: 36px; font-size: 12px; margin-bottom: 8px;" placeholder="Supabase Publishable / Anon Key" value="${MedHub.supabaseAnonKey || localStorage.getItem('supabase_anon_key') || ''}" />
              <button type="button" id="btn-save-cloud-config" style="width: 100%; background: #2563eb; color: #ffffff; border: none; border-radius: 8px; padding: 7px; font-size: 12px; font-weight: 700; cursor: pointer;">Save & Connect Supabase</button>
            </div>
          </div>
        ` : ""}
      </form>
    `;
  },

  // --------------------------------------------------------------------------
  // STEP 2: STORE PROFILE & REGULATORY COMPLIANCE
  // --------------------------------------------------------------------------
  renderStep2() {
    const s = this.storeData || {};
    const isNew = this.isNewStore;
    const userLabel = this.tempAuth.username || this.tempAuth.email;

    return `
      <div class="template-step2-card">
        <div class="template-step2-header">
          <span class="template-step2-badge">${isNew ? "✨ New Store Setup" : "🏪 Store Profile"}</span>
          <h2 class="template-step2-title">${isNew ? "Register Your Medical Store" : "Store Profile & Compliance"}</h2>
          <p class="template-step2-sub">${isNew ? "Fill in the store details for this account. They will auto-fill next time." : "Logged in as " + userLabel + ". Review or edit details below."}</p>
        </div>

        <form id="step2-store-form" class="template-step2-form">
          <div class="form-row-2">
            <div class="template-field-wrap">
              <label class="template-field-label">Pharmacist In-Charge Name *</label>
              <input 
                type="text" 
                id="login-pharmacist-name" 
                class="template-field-input" 
                value="${s.pharmacist_name || this.tempAuth.name || ""}" 
                placeholder="Dr. Anil Kumar / Pharmacist Name" 
                required 
              />
            </div>
            <div class="template-field-wrap">
              <label class="template-field-label">Medical Store Name *</label>
              <input 
                type="text" 
                id="login-store-name" 
                class="template-field-input" 
                value="${s.store_name || ""}" 
                placeholder="e.g. MedEdu Pharmacy" 
                required 
              />
            </div>
          </div>

          <div class="form-row-2">
            <div class="template-field-wrap">
              <label class="template-field-label">Store Phone / Mobile *</label>
              <input 
                type="tel" 
                id="login-store-phone" 
                class="template-field-input" 
                value="${s.phone || ""}" 
                placeholder="10-digit mobile number" 
                required 
              />
            </div>
            <div class="template-field-wrap">
              <label class="template-field-label">Store Address & City</label>
              <input 
                type="text" 
                id="login-store-address" 
                class="template-field-input" 
                value="${s.address || ""}" 
                placeholder="Shop No., Market Road, City - Pincode" 
              />
            </div>
          </div>

          <div class="form-row-3">
            <div class="template-field-wrap">
              <label class="template-field-label">GSTIN (15 Digits)</label>
              <input 
                type="text" 
                id="login-gstin" 
                class="template-field-input" 
                value="${s.gstin || ""}" 
                placeholder="27ABCDE1234F1Z5 (Optional)" 
                maxlength="15" 
              />
            </div>
            <div class="template-field-wrap">
              <label class="template-field-label">Drug License (20B) *</label>
              <input 
                type="text" 
                id="login-dl20" 
                class="template-field-input" 
                value="${s.dl_no_20b || s.drug_license_no || ""}" 
                placeholder="MH-20-DL-12345" 
                required 
              />
            </div>
            <div class="template-field-wrap">
              <label class="template-field-label">Drug License (21B)</label>
              <input 
                type="text" 
                id="login-dl21" 
                class="template-field-input" 
                value="${s.dl_no_21b || ""}" 
                placeholder="DL-21B-654321" 
              />
            </div>
          </div>

          <div class="form-row-2">
            <div class="template-field-wrap">
              <label class="template-field-label">FSSAI Registration No.</label>
              <input 
                type="text" 
                id="login-fssai" 
                class="template-field-input" 
                value="${s.fssai_no || ""}" 
                placeholder="10012345678901" 
              />
            </div>
            <div class="template-field-wrap">
              <label class="template-field-label">Store UPI ID for Payments</label>
              <input 
                type="text" 
                id="login-upi" 
                class="template-field-input" 
                value="${s.upi_id || ""}" 
                placeholder="store@okaxis or 9876543210@paytm" 
              />
            </div>
          </div>

          <button type="submit" class="template-pill-btn step2-submit-btn">
            ${isNew ? "Create Store & Launch Dashboard 🚀" : "Confirm & Launch Dashboard 🚀"}
          </button>

          <button type="button" class="template-back-btn" id="btn-back-to-step1">
            ← Back to Username & Password
          </button>
        </form>
      </div>
    `;
  },

  // --------------------------------------------------------------------------
  // EVENT BINDINGS
  // --------------------------------------------------------------------------
  bindEvents(container) {
    const self = this;

    // STEP 1 EVENTS
    if (this.currentStep === 1) {
      // Portal Switcher buttons
      container.querySelectorAll(".portal-switch-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          self.portalMode = btn.dataset.mode;
          self.authError = null;
          self.render(container);
        });
      });

      container.querySelector("#btn-open-plans-prototype")?.addEventListener("click", () => {
        self.openPlansModal();
      });

      const termsChk = container.querySelector("#login-accept-terms");
      termsChk?.addEventListener("change", () => {
        self.acceptedTerms = Boolean(termsChk.checked);
        container.querySelector("#login-terms-consent-row")?.classList?.remove("terms-error-highlight");
      });

      container.querySelector("#btn-open-login-terms")?.addEventListener("click", () => {
        self.openTermsModal(container);
      });

      const step1Form = container.querySelector("#step1-auth-form");
      step1Form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const userInput = document.getElementById("login-email")?.value.trim();
        const passwordInput = document.getElementById("login-password")?.value || "";
        const isSuperPortal = self.portalMode === "superadmin";

        if (!isSuperPortal) {
          const accepted = document.getElementById("login-accept-terms")?.checked !== false;
          if (!accepted) {
            self.acceptedTerms = false;
            container.querySelector("#login-terms-consent-row")?.classList?.add("terms-error-highlight");
            MedHub.toast("Please accept Terms & Conditions, Data Policy & System Working before signing in.", "warning");
            return;
          }
          self.acceptedTerms = true;
          try { localStorage.setItem("medhub_terms_accepted_at", new Date().toISOString()); } catch (err) {}
        }

        if (!userInput || !passwordInput) {
          MedHub.toast("Please enter both username/email and password.", "warning");
          return;
        }

        self.tempAuth.username = userInput;

        const submitBtn = container.querySelector("#btn-submit-step1");
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerText = "Verifying Credentials...";
        }

        try {
          // STRICT AUTHENTICATION (STORE ACCOUNT vs MASTER ADMIN PORTAL)
          const authResult = await MedHub.api.authenticateUser(userInput, passwordInput, self.portalMode);

          if (!authResult || !authResult.success) {
            self.authError = (authResult && authResult.message) || "Invalid credentials! Please check your username and password.";
            if (authResult && authResult.offlineUnconfigured) {
              self.showCloudConfig = true;
            }
            self.tempAuth.password = "";
            MedHub.toast(self.authError, "danger");
            self.render(container);
            return;
          }

          // 1. MASTER ADMIN PORTAL DIRECT LOGIN
          if (authResult.isSuperAdmin || authResult.user?.role === "superadmin") {
            self.authError = null;
            MedHub.state.isAuthenticated = true;
            MedHub.state.isSuperAdmin = true;
            MedHub.state.user = {
              id: authResult.user.id || "superadmin",
              username: authResult.user.username,
              email: authResult.user.email,
              role: "superadmin",
              name: authResult.user.name || "Platform Master Administrator"
            };

            try {
              localStorage.setItem("medhub_authenticated", "true");
              localStorage.setItem("medhub_current_user", authResult.user.email);
              localStorage.setItem("medhub_user_name", MedHub.state.user.name);
              localStorage.setItem("medhub_user_role", "superadmin");
            } catch (e) {}

            MedHub.toast("Master Administrator authenticated! Welcome to Control Center.", "success");
            MedHub.router.currentPage = "admin";
            MedHub.router.init();
            return;
          }

          // 2. STORE PHARMACIST LOGIN
          self.authError = null;
          const verifiedUser = authResult.user;
          self.tempAuth.username = verifiedUser.username;
          self.tempAuth.email = verifiedUser.email || verifiedUser.username;
          self.tempAuth.name = verifiedUser.name || verifiedUser.full_name || verifiedUser.username;
          self.tempAuth.role = verifiedUser.role || "admin";
          self.tempAuth.password = passwordInput;
          self.tempAuth.store_id = verifiedUser.store_id;
          self.tempAuth.store_name = verifiedUser.store_name;

          // Fetch store settings for THIS specific user / store
          let existingStore = authResult.store;
          if (!existingStore) {
            existingStore = await MedHub.api.getStoreSettings(verifiedUser, { allowFallback: false });
          }

          // CHECK IF STORE PROFILE HAS ALREADY BEEN SET UP OR USER IS REGISTERED:
          // Once a store is registered in Supabase or local, NEVER ask for Step 2 again! DIRECT LOGIN!
          if (existingStore || !authResult.isNew) {
            const finalStore = existingStore || {
              id: verifiedUser.store_id || undefined,
              store_name: verifiedUser.store_name || "Pharmacy Store",
              pharmacist_name: verifiedUser.name || "Dr. Anil Kumar",
              user_email: verifiedUser.email || `${verifiedUser.username}@mededuhub.com`,
              phone: "",
              address: "",
              gstin: "",
              dl_no_20b: ""
            };
            self.completeLogin(verifiedUser, finalStore);
            return;
          }

          // NEW USER / UNREGISTERED:
          // Ask for store profile ONLY on the very first fresh signup
          self.isNewStore = true;
          self.storeData = {
            pharmacist_name: verifiedUser.username === "admin" ? "Dr. Anil Kumar" : (verifiedUser.name || ""),
            store_name: "",
            phone: "",
            address: "",
            gstin: "",
            dl_no_20b: "",
            dl_no_21b: "",
            fssai_no: "",
            upi_id: ""
          };

          self.currentStep = 2; // Transition to Step 2 for 1st time setup only
          self.render(container);
        } catch (err) {
          MedHub.safeWarn && MedHub.safeWarn("Login error");
          self.authError = err?.message || "Login failed unexpectedly. Please try again.";
          MedHub.toast(self.authError, "danger");
          self.render(container);
        }
      });

      // Cloud DB Manual Connection Drawer (when running offline/local without /api/config)
      container.querySelector("#btn-toggle-cloud-config")?.addEventListener("click", () => {
        const drawer = container.querySelector("#cloud-config-drawer");
        self.showCloudConfig = !self.showCloudConfig;
        if (drawer) drawer.style.display = self.showCloudConfig ? "block" : "none";
      });

      container.querySelector("#btn-save-cloud-config")?.addEventListener("click", () => {
        const sbUrl = container.querySelector("#cloud-sb-url")?.value.trim();
        const sbKey = container.querySelector("#cloud-sb-key")?.value.trim();
        if (!sbUrl || !sbKey) {
          MedHub.toast("Please enter both Supabase URL and Key.", "warning");
          return;
        }
        try {
          localStorage.setItem("supabase_url", sbUrl);
          localStorage.setItem("supabase_anon_key", sbKey);
        } catch (e) {}
        MedHub.initSupabaseClient(sbUrl, sbKey);
        if (MedHub.supabaseClient) {
          self.showCloudConfig = false;
          self.authError = null;
          MedHub.toast("Supabase Cloud DB connected! Please Sign In with your username and password.", "success");
          self.render(container);
        } else {
          MedHub.toast("Invalid Supabase URL or Key, or Supabase JS SDK not loaded.", "danger");
        }
      });

      // Toggle Password Visibility (Eye Button)
      const toggleBtn = container.querySelector("#btn-toggle-password");
      const passInput = container.querySelector("#login-password");
      const eyeShow = container.querySelector("#eye-show-icon");
      const eyeHide = container.querySelector("#eye-hide-icon");

      toggleBtn?.addEventListener("click", () => {
        if (!passInput) return;
        const isPass = (passInput.type === "password");
        passInput.type = isPass ? "text" : "password";
        if (eyeShow) eyeShow.style.display = isPass ? "none" : "inline-block";
        if (eyeHide) eyeHide.style.display = isPass ? "inline-block" : "none";
        passInput.focus();
      });
    }

    // STEP 2 EVENTS
    if (this.currentStep === 2) {
      // Back button
      container.querySelector("#btn-back-to-step1")?.addEventListener("click", () => {
        self.currentStep = 1;
        self.render(container);
      });

      const step2Form = container.querySelector("#step2-store-form");
      step2Form?.addEventListener("submit", async (e) => {
        e.preventDefault();

        const submitBtn = step2Form.querySelector("button[type='submit']");
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerText = "Saving Store Details & Launching...";
        }

        const email = self.tempAuth.email;
        const pharmacistName = document.getElementById("login-pharmacist-name")?.value.trim() || self.tempAuth.name || "Dr. Anil Kumar";

        // Gather all store profile & compliance inputs
        const storePayload = {
          user_email: email,
          pharmacist_name: pharmacistName,
          store_name: document.getElementById("login-store-name")?.value.trim() || "My Pharmacy",
          phone: document.getElementById("login-store-phone")?.value.trim() || "",
          address: document.getElementById("login-store-address")?.value.trim() || "",
          gstin: document.getElementById("login-gstin")?.value.trim().toUpperCase() || "",
          dl_no_20b: document.getElementById("login-dl20")?.value.trim() || "",
          dl_no_21b: document.getElementById("login-dl21")?.value.trim() || "",
          drug_license_no: document.getElementById("login-dl20")?.value.trim() || "",
          fssai_no: document.getElementById("login-fssai")?.value.trim() || "",
          upi_id: document.getElementById("login-upi")?.value.trim() || "",
          payee_name: document.getElementById("login-store-name")?.value.trim() || "Pharmacy"
        };

        // 1. Persist store settings to Supabase Database & LocalStorage under this user's email
        const savedStore = await MedHub.api.saveStoreSettings(storePayload, email);
        const resolvedStore = (savedStore && typeof savedStore === "object") ? savedStore : storePayload;

        // 2. Persist authorized user record with name, password, and linked store_id
        if (self.tempAuth && self.tempAuth.password) {
          const authUserSaved = await MedHub.api.createAuthorizedUser({
            username: self.tempAuth.username,
            email: email,
            password: self.tempAuth.password,
            full_name: pharmacistName,
            role: self.tempAuth.role || "admin",
            store_id: resolvedStore.id || null,
            store_name: resolvedStore.store_name || storePayload.store_name
          });
          if (authUserSaved && authUserSaved.store_id) {
            self.tempAuth.store_id = authUserSaved.store_id;
          } else if (resolvedStore.id) {
            self.tempAuth.store_id = resolvedStore.id;
          }
        }

        // 3. Complete login and launch Dashboard immediately!
        self.completeLogin(self.tempAuth, resolvedStore);
      });
    }
  },

  // --------------------------------------------------------------------------
  // COMPLETE LOGIN & LAUNCH DASHBOARD
  // Directly launches dashboard without repeating Step 2 for configured stores
  // --------------------------------------------------------------------------
  completeLogin(user, storePayload) {
    const email = (user.email || user.username || "").toLowerCase().trim();
    const username = (user.username || (email.includes("@") ? email.split("@")[0] : email)).toLowerCase().trim();
    const storeId = storePayload?.id || user.store_id || null;
    const pharmacistName =
      storePayload.pharmacist_name ||
      user.name ||
      user.full_name ||
      "Pharmacist Admin";

    // Clear stale local data caches if switching to a different store or user
    try {
      const prevStoreId = localStorage.getItem("medhub_store_id");
      const prevUser = localStorage.getItem("medhub_current_user");
      const switchedStore = (storeId && prevStoreId && String(prevStoreId) !== String(storeId)) ||
        (prevUser && email && prevUser.toLowerCase().trim() !== email);
      if (switchedStore) {
        [
          "medhub_medicines",
          "medhub_batches",
          "medhub_bills",
          "medhub_purchases",
          "medhub_suppliers"
        ].forEach(k => localStorage.removeItem(k));
      }
    } catch (e) {}

    // 1. Update in-memory store state
    MedHub.state.store = { ...storePayload, id: storeId || storePayload?.id };

    // 2. Update topbar store header in real time
    if (typeof MedHub.updateStoreHeader === "function") {
      MedHub.updateStoreHeader(MedHub.state.store);
    }

    // 3. Authenticate user & update application state
    MedHub.state.isAuthenticated = true;
    MedHub.state.isSuperAdmin = false;
    MedHub.state.user = {
      username,
      email,
      role: user.role || "admin",
      name: pharmacistName,
      store_id: storeId
    };
    MedHub.state.doctor = { name: "", phone: "", hospital: "" };
    if (MedHub.billing) MedHub.billing._doctorEditedByUser = false;

    try {
      localStorage.setItem("medhub_authenticated", "true");
      localStorage.setItem("medhub_current_user", email);
      localStorage.setItem("medhub_username", username);
      if (storeId) localStorage.setItem("medhub_store_id", String(storeId));
      else localStorage.removeItem("medhub_store_id");
      localStorage.setItem("medhub_user_name", pharmacistName);
      localStorage.setItem("medhub_user_role", user.role || "admin");
      localStorage.setItem("medhub_store_settings", JSON.stringify(MedHub.state.store));
      localStorage.setItem("mededuhub_store_settings", JSON.stringify(MedHub.state.store));
    } catch (err) {}

    // Persist only activity timestamps in Supabase if existing store already has an id (never overwrite existing profile fields)
    if (MedHub.supabaseClient && storeId && typeof storeId === "number") {
      Promise.resolve(
        MedHub.supabaseClient
          .from("store_settings")
          .update({
            last_login_user: username,
            last_login_at: new Date().toISOString()
          })
          .eq("id", storeId)
      ).catch(() => MedHub.safeWarn && MedHub.safeWarn("Background store sync notice"));
    } else if (MedHub.supabaseClient && storePayload) {
      MedHub.api.saveStoreSettings({
        ...MedHub.state.store,
        last_login_user: username,
        last_login_at: new Date().toISOString()
      }, email).catch(() => MedHub.safeWarn && MedHub.safeWarn("Background store sync notice"));
    }

    // 4. Update sidebar avatar & name
    if (typeof MedHub.updateUserBadge === "function") {
      MedHub.updateUserBadge(pharmacistName, "Pharmacist Admin");
    }

    // Reset step for future logout
    this.currentStep = 1;
    this.authError = null;

    MedHub.toast(
      `Welcome, ${pharmacistName}! "${storePayload.store_name}" launched successfully.`,
      "success"
    );
    MedHub.router.init();
  },

  // --------------------------------------------------------------------------
  // IN-APP MODAL: STORE LOGIN TERMS & CONDITIONS, DATA COLLECTION & WORKFLOW
  // --------------------------------------------------------------------------
  openTermsModal(loginContainer) {
    let wrap = document.getElementById("login-terms-modal-wrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "login-terms-modal-wrap";
      document.body.appendChild(wrap);
    }

    const closeModal = () => {
      wrap.innerHTML = "";
    };

    wrap.innerHTML = `
      <div class="login-terms-overlay" id="login-terms-overlay" role="dialog" aria-modal="true" aria-labelledby="login-terms-title">
        <div class="login-terms-dialog">
          <div class="login-terms-head">
            <div>
              <span class="login-terms-pill">STORE LOGIN POLICY • v2.0</span>
              <h2 id="login-terms-title" class="login-terms-title">Terms &amp; Conditions, Data Collection &amp; How It Works</h2>
              <p class="login-terms-sub">MediCare Pharma OS — Authorized Medical Store &amp; Pharmacist Operating Agreement</p>
            </div>
            <button type="button" class="login-terms-close-x" id="btn-close-terms-x" aria-label="Close">&times;</button>
          </div>

          <div class="login-terms-body">
            <div class="login-terms-section">
              <h3>1. What Data Is Collected Upon Store Login</h3>
              <ul>
                <li><strong>Store &amp; Regulatory Profile:</strong> Store Name, Address, City/State/Pincode, Pharmacist In-Charge Name, Contact Number, Email, GSTIN, Drug License Nos. (20B / 21B), FSSAI No., Optional Store Print Logo, and UPI ID (used strictly for official invoices, GST billing &amp; regulatory compliance).</li>
                <li><strong>Sales, Patient &amp; Doctor Compliance Logs:</strong> Customer/Patient name, mobile &amp; address for digital/printed receipts and Credit tracking, plus Doctor Name &amp; 10-digit Doctor Phone where required by law for <strong>Schedule H1, G &amp; NRx</strong> medicines.</li>
                <li><strong>Stock, Batches &amp; Supplier Ledgers:</strong> Medicine catalog, batch numbers, expiry dates, MRP/purchase rates, distributor invoices, and payment balances.</li>
                <li><strong>Access &amp; Security Metadata:</strong> Assigned login username, role scope (<code>store</code> / <code>superadmin</code>), edit-lock security hash, and last login timestamp for audit traceability.</li>
              </ul>
            </div>

            <div class="login-terms-section">
              <h3>2. Data Privacy, Store Isolation &amp; Local Security</h3>
              <ul>
                <li><strong>Per-Store Data Isolation:</strong> Every store signs into its own isolated workspace scoped by <code>store_id</code> so inventory, bills, customer dues, and purchase records remain private to that store.</li>
                <li><strong>Zero External QR / Console Leaks:</strong> UPI payment QR codes are generated 100% offline inside your browser (no UPI IDs or bill totals are sent to external QR APIs), and sensitive store/customer fields are redacted from browser console logs.</li>
                <li><strong>Scoped Auto-Locking Edit Protection:</strong> Creating/editing medicines, purchases, or invoices behind Unlock Edit Mode locks only that active section and automatically re-locks after 2 minutes if you navigate elsewhere.</li>
              </ul>
            </div>

            <div class="login-terms-section">
              <h3>3. How MediCare Pharma OS Works Properly</h3>
              <ol>
                <li><strong>Sign-In &amp; Store Setup:</strong> Log in with your assigned Store Username &amp; Password. On first setup, verify your Store Name, D.L. (20B/21B), GSTIN, Invoice Terms, and Store Print Logo in <em>Store Settings</em>.</li>
                <li><strong>Add Purchases &amp; Manage Stock (FEFO):</strong> Record distributor bills or add catalog items using Strip/Pack + Loose Tablet quantities. Expired/near-expiry stock (&le; 2 months), Low Stock (&le; 1 pack), and Out of Stock tabs auto-update and export cleanly to PDF &amp; Excel by selected filter.</li>
                <li><strong>Fast POS Billing &amp; Print/Save:</strong> Search by name, salt, or company; earliest-expiry batches (FEFO) auto-select first. Choose <em>Save Bill</em> or <em>Save &amp; Print</em> (A5 landscape tax invoice with store logo &amp; offline UPI QR).</li>
                <li><strong>Live Revenue &amp; Credit Tracking:</strong> Dashboard calculates Daily Income (Today), Monthly Income, Total Revenue, and Customer Credit Dues automatically in real time.</li>
              </ol>
            </div>

            <div class="login-terms-section">
              <h3>4. Store Responsibilities &amp; Acceptable Use</h3>
              <ul>
                <li><strong>Credential Security:</strong> Do not share your store login password or Edit Lock PIN with unauthorized persons; all billing &amp; stock modifications under a signed-in session are attributed to that store account.</li>
                <li><strong>Pharmacy Law Compliance:</strong> The licensed pharmacist/store owner is solely responsible for verifying Drug License details, batch expiry accuracy, GST slabs, and valid medical prescriptions before dispensing Schedule H, H1, G, or NRx drugs.</li>
                <li><strong>Cloud &amp; Offline Continuity:</strong> Local browser caching keeps POS billing fast during temporary network drops and syncs with the configured Supabase cloud backend; keep cloud credentials valid and avoid clearing site data before pending entries sync.</li>
              </ul>
            <div class="login-terms-section">
              <h3>5. Intellectual Property &amp; Copyright Claim</h3>
              <ul>
                <li><strong>Proprietary Software Rights:</strong> <strong>${MedHub.COPYRIGHT_TEXT || "© 2026 MediCare Pharma OS. All Rights Reserved."}</strong></li>
                <li><strong>Usage Restriction:</strong> Authorized medical stores are granted a non-transferable license solely to operate their pharmacy billing &amp; inventory records. Unauthorized copying, reverse-engineering, redistribution, or resale of this software or UI assets is strictly prohibited.</li>
              </ul>
            </div>
          </div>

          <div class="login-terms-foot" style="justify-content: space-between; align-items: center;">
            <span class="modal-copyright-note">${MedHub.COPYRIGHT_TEXT || "© 2026 MediCare Pharma OS. All Rights Reserved."}</span>
            <div style="display:flex; gap:10px;">
              <button type="button" class="login-terms-btn-secondary" id="btn-close-terms-footer">Close</button>
              <button type="button" class="login-terms-btn-primary" id="btn-accept-login-terms">I Agree &amp; Continue</button>
            </div>
          </div>
        </div>
      </div>
    `;

    wrap.querySelector("#btn-close-terms-x")?.addEventListener("click", closeModal);
    wrap.querySelector("#btn-close-terms-footer")?.addEventListener("click", closeModal);
    wrap.querySelector("#login-terms-overlay")?.addEventListener("click", (ev) => {
      if (ev.target && ev.target.id === "login-terms-overlay") closeModal();
    });
    wrap.querySelector("#btn-accept-login-terms")?.addEventListener("click", () => {
      this.acceptedTerms = true;
      const chk = loginContainer?.querySelector("#login-accept-terms");
      if (chk) chk.checked = true;
      loginContainer?.querySelector("#login-terms-consent-row")?.classList?.remove("terms-error-highlight");
      try { localStorage.setItem("medhub_terms_accepted_at", new Date().toISOString()); } catch (e) {}
      closeModal();
    });
  },

  // --------------------------------------------------------------------------
  // STORE SUBSCRIPTION CHECKOUT -> PAYMENT CONFIRMATION -> AUTO CREDENTIALS
  // --------------------------------------------------------------------------
  _ensureRazorpayScript() {
    if (window.Razorpay) return Promise.resolve(true);
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.async = true;
      s.onload = () => resolve(Boolean(window.Razorpay));
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  },

  openPlansModal() {
    let wrap = document.getElementById("login-plans-modal-wrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "login-plans-modal-wrap";
      document.body.appendChild(wrap);
    }

    if ((this.planStep === "credentials" && (this.planProvisioned || this.planPendingSummary))) {
      this.planStep = "select";
      this.planOrder = null;
      this.planProvisioned = null;
      this.planPendingSummary = null;
    }
    this.planError = null;
    this.planBusy = false;

    const plans = [
      {
        id: "retail",
        name: "Retail Chemist",
        tag: "COST-EFFECTIVE",
        monthly: 199,
        yearly: 1999,
        yearlyMonthlyEq: 167,
        desc: "Best for single retail medical stores",
        features: [
          "Dedicated Store Cloud Workspace (store_id isolated)",
          "Fast POS Billing + A5 Print & Offline UPI QR",
          "FEFO Expiry Alerts (≤ 2 Months) & Low Stock Alerts",
          "Filter-Specific Stock PDF & Excel Reports",
          "Offline Queue + Auto Cloud Sync (Zero Data Loss)"
        ]
      },
      {
        id: "clinic_store",
        name: "Clinic + Store Pro",
        tag: "MOST POPULAR",
        featured: true,
        monthly: 299,
        yearly: 2999,
        yearlyMonthlyEq: 250,
        desc: "Ideal for clinics, doctors & high-growth pharmacies",
        features: [
          "Everything in Retail Chemist Plan",
          "Schedule H1 / G / NRx Doctor Validation & Logs",
          "Custom Store Print Logo on Printed Receipts",
          "Purchases GST Ledger & Customer Credit Tracking",
          "2-Min Auto-Lock Security Shield & Multi-Device Sync"
        ]
      }
    ];

    const self = this;
    const closePlansModal = () => {
      wrap.innerHTML = "";
    };

    const renderStepBar = (stepKey) => {
      const steps = [
        { k: "select", n: 1, lbl: "Select Plan" },
        { k: "details", n: 2, lbl: "Store Details" },
        { k: "payment", n: 3, lbl: "Confirm Payment" },
        { k: "credentials", n: 4, lbl: "Get Username & Password" }
      ];
      const curIdx = Math.max(0, steps.findIndex(s => s.k === stepKey));
      return `
        <div class="sub-steps-bar">
          ${steps.map((s, idx) => {
            const done = idx < curIdx || stepKey === "credentials";
            const active = idx === curIdx && stepKey !== "credentials";
            return `
              <div class="sub-step-item ${done ? "done" : ""} ${active ? "active" : ""}">
                <span class="sub-step-num">${done ? "✓" : s.n}</span>
                <span class="sub-step-lbl">${s.lbl}</span>
              </div>
              ${idx < steps.length - 1 ? `<div class="sub-step-line ${idx < curIdx ? "done" : ""}"></div>` : ""}
            `;
          }).join("")}
        </div>
      `;
    };

    const renderPlansContent = () => {
      const isYearly = self.planCycle !== "monthly";
      const cycleKey = isYearly ? "yearly" : "monthly";
      const sel = self.selectedPlanPrototype || {
        id: "clinic_store",
        name: "Clinic + Store Pro",
        cycle: cycleKey,
        price: isYearly ? 2999 : 299
      };
      const draft = self.planCustomerDraft || { storeName: "", pharmacistName: "", phone: "", email: "", dlNo: "", address: "" };
      const order = self.planOrder;
      const prov = self.planProvisioned;
      const pend = self.planPendingSummary;

      let bodyHtml = "";
      if (self.planStep === "select") {
        bodyHtml = `
          <div class="login-plans-toolbar">
            <div class="plans-cycle-toggle" role="tablist" aria-label="Billing Cycle">
              <button type="button" class="plans-cycle-btn ${!isYearly ? "active" : ""}" data-cycle="monthly">
                Monthly Billing
              </button>
              <button type="button" class="plans-cycle-btn ${isYearly ? "active" : ""}" data-cycle="yearly">
                Yearly Billing <span class="plans-save-chip">Save ~17% (2 Months Free)</span>
              </button>
            </div>
            <span class="plans-proto-note">Step 1: Choose Your Plan</span>
          </div>

          <div class="login-plans-grid">
            ${plans.map(p => {
              const price = isYearly ? p.yearly : p.monthly;
              const period = isYearly ? "/ year" : "/ month";
              const subNote = isYearly
                ? `Only ₹${p.yearlyMonthlyEq}/month (Save ₹${(p.monthly * 12) - p.yearly}/yr)`
                : `Or ₹${p.yearly}/year with yearly plan`;
              const isSelected = sel && sel.id === p.id && sel.cycle === cycleKey;

              return `
                <div class="login-plan-card ${p.featured ? "featured" : ""} ${isSelected ? "selected" : ""}">
                  <div class="plan-card-top">
                    <span class="plan-tag-badge">${p.tag}</span>
                    <h3 class="plan-card-name">${p.name}</h3>
                    <p class="plan-card-desc">${p.desc}</p>
                    <div class="plan-price-row">
                      <span class="plan-currency">₹</span>
                      <span class="plan-amount">${price.toLocaleString("en-IN")}</span>
                      <span class="plan-period">${period}</span>
                    </div>
                    <div class="plan-sub-note">${subNote}</div>
                  </div>
                  <ul class="plan-feature-list">
                    ${p.features.map(f => `<li>✓ ${f}</li>`).join("")}
                  </ul>
                  <button type="button" class="plan-select-btn ${p.featured ? "primary" : ""}" data-plan-id="${p.id}">
                    Select ${p.name} &amp; Continue →
                  </button>
                </div>
              `;
            }).join("")}
          </div>
        `;
      } else if (self.planStep === "details") {
        const pickedPlan = plans.find(p => p.id === sel.id) || plans[1];
        const planPrice = isYearly ? pickedPlan.yearly : pickedPlan.monthly;
        bodyHtml = `
          <div class="sub-step-panel">
            <div class="sub-chosen-strip">
              <div>
                <span class="sub-chosen-tag">${pickedPlan.tag}</span>
                <strong>${pickedPlan.name}</strong> • ${isYearly ? "Yearly Billing" : "Monthly Billing"}
              </div>
              <div style="display:flex;align-items:center;gap:12px;">
                <strong style="font-size:16px;color:#1d4ed8;">₹${planPrice.toLocaleString("en-IN")}</strong>
                <button type="button" class="btn-outline-sm" id="btn-sub-back-plans">← Change Plan</button>
              </div>
            </div>

            <form id="sub-store-details-form" class="sub-details-form">
              <div class="form-row-2">
                <div class="form-group">
                  <label class="form-label">Medical Store Name <span class="req">*</span></label>
                  <input type="text" id="sub-store-name" class="input-field" placeholder="e.g. Sagar Medical Store" value="${(draft.storeName || "").replace(/"/g, "&quot;")}" required autofocus />
                </div>
                <div class="form-group">
                  <label class="form-label">Owner / Pharmacist Name <span class="req">*</span></label>
                  <input type="text" id="sub-pharm-name" class="input-field" placeholder="e.g. Dr. Vikash Kumar" value="${(draft.pharmacistName || "").replace(/"/g, "&quot;")}" required />
                </div>
              </div>
              <div class="form-row-2" style="margin-top: 12px;">
                <div class="form-group">
                  <label class="form-label">10-Digit Mobile / WhatsApp <span class="req">*</span></label>
                  <input type="tel" id="sub-phone" class="input-field" placeholder="10-digit mobile" maxlength="10" value="${(draft.phone || "").replace(/"/g, "&quot;")}" required />
                </div>
                <div class="form-group">
                  <label class="form-label">Email Address (Optional)</label>
                  <input type="email" id="sub-email" class="input-field" placeholder="Auto-generated if left blank" value="${(draft.email || "").replace(/"/g, "&quot;")}" />
                </div>
              </div>
              <div class="form-row-2" style="margin-top: 12px;">
                <div class="form-group">
                  <label class="form-label">Drug License No (20B)</label>
                  <input type="text" id="sub-dl" class="input-field" placeholder="e.g. RLF20UP2026..." value="${(draft.dlNo || "").replace(/"/g, "&quot;")}" />
                </div>
                <div class="form-group">
                  <label class="form-label">City / Store Address</label>
                  <input type="text" id="sub-address" class="input-field" placeholder="Market Road, City" value="${(draft.address || "").replace(/"/g, "&quot;")}" />
                </div>
              </div>

              ${self.planError ? `<div class="sub-error-box">${self.planError}</div>` : ""}

              <div class="sub-action-row">
                <button type="button" class="btn-outline" id="btn-sub-back-plans-2">← Back</button>
                <button type="submit" class="plan-select-btn primary" style="width:auto;padding:11px 22px;" ${self.planBusy ? "disabled" : ""}>
                  ${self.planBusy ? "Creating Payment Order..." : `Proceed to Pay ₹${planPrice.toLocaleString("en-IN")} →`}
                </button>
              </div>
            </form>
          </div>
        `;
      } else if (self.planStep === "payment" && order) {
        const isRazorpayLive = order.mode === "razorpay" && Boolean(order.keyId);
        bodyHtml = `
          <div class="sub-step-panel">
            <div class="sub-chosen-strip">
              <div>
                <strong>${order.planName}</strong> (${order.cycle === "yearly" ? "Yearly" : "Monthly"})
                <div style="font-size:11.5px;color:#475569;margin-top:2px;">
                  Store: <strong>${draft.storeName}</strong> • Order Ref: <code>${order.orderId}</code>
                </div>
              </div>
              <div style="text-align:right;">
                <div style="font-size:11px;color:#64748b;font-weight:700;">AMOUNT PAYABLE</div>
                <strong style="font-size:20px;color:#1d4ed8;">₹${Number(order.amountInr).toLocaleString("en-IN")}</strong>
              </div>
            </div>

            ${self.planError ? `<div class="sub-error-box">${self.planError}</div>` : ""}

            ${isRazorpayLive ? `
              <div class="sub-pay-box">
                <h4 style="margin:0 0 6px;font-size:15px;color:#0f2557;">Pay Securely via Razorpay</h4>
                <p style="margin:0 0 14px;font-size:12.5px;color:#475569;">
                  Supports UPI (GPay, PhonePe, Paytm), Debit/Credit Cards &amp; NetBanking. Your Store Login Username &amp; Password will be issued immediately after payment verification.
                </p>
                <button type="button" class="plan-select-btn primary" id="btn-sub-razorpay-pay" style="max-width:340px;margin:0 auto;padding:12px 18px;" ${self.planBusy ? "disabled" : ""}>
                  ${self.planBusy ? "Verifying Payment & Creating Login..." : `💳 Pay ₹${Number(order.amountInr).toLocaleString("en-IN")} via Razorpay`}
                </button>
              </div>
            ` : `
              <div class="sub-pay-upi-grid">
                <div class="sub-qr-box">
                  <img src="images/subscription-upi-qr.png?v=20261206g" alt="Official Store UPI Payment QR" style="width:190px;max-width:100%;height:auto;border-radius:12px;border:1px solid #cbd5e1;background:#fff;display:block;margin:0 auto;" />
                  <div style="font-size:11px;color:#475569;margin-top:8px;font-weight:600;">Scan using Google Pay / PhonePe / Paytm</div>
                </div>
                <div class="sub-utr-box">
                  <h4 style="margin:0 0 6px;font-size:14.5px;color:#0f2557;">Step 3: Scan &amp; Enter 12-Digit UPI UTR</h4>
                  <p style="margin:0 0 12px;font-size:12.5px;color:#475569;line-height:1.5;">
                    Pay exact <strong>₹${Number(order.amountInr).toLocaleString("en-IN")}</strong> on the QR code, then enter the <strong>12-digit UPI UTR / Transaction Reference</strong> from your payment app to submit your store for activation.
                  </p>
                  <div class="form-group">
                    <label class="form-label">12-Digit UPI UTR / Reference No. <span class="req">*</span></label>
                    <input type="text" id="sub-utr-input" class="input-field" inputmode="numeric" pattern="[0-9]{12}" placeholder="Enter 12-digit numeric UTR (e.g. 435612987654)" maxlength="12" />
                  </div>
                  <div style="margin-top:12px;">
                    <button type="button" class="plan-select-btn primary" id="btn-sub-confirm-utr" style="width:100%;padding:11px 16px;" ${self.planBusy ? "disabled" : ""}>
                      ${self.planBusy ? "Submitting for Verification..." : "✓ Submit Payment Reference for Activation"}
                    </button>
                  </div>
                </div>
              </div>
            `}

            <div class="sub-action-row" style="margin-top:14px;">
              <button type="button" class="btn-outline" id="btn-sub-back-details" ${self.planBusy ? "disabled" : ""}>← Edit Store Details</button>
            </div>
          </div>
        `;
      } else if (self.planStep === "credentials" && prov) {
        const validFmt = new Date(prov.validUntil).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
        bodyHtml = `
          <div class="sub-step-panel">
            <div class="sub-success-banner">
              <div class="sub-success-icon">✓</div>
              <div>
                <h3 style="margin:0;font-size:16px;color:#065f46;">Payment Confirmed &amp; Store Activated!</h3>
                <p style="margin:3px 0 0;font-size:12.5px;color:#047857;">
                  <strong>${prov.storeName}</strong> • ${prov.planName} (${prov.cycle === "yearly" ? "Annual" : "Monthly"} • ₹${Number(prov.amountPaid).toLocaleString("en-IN")}) • Ref: <code>${prov.paymentRef}</code> • Valid until ${validFmt}
                </p>
              </div>
            </div>

            <div class="sub-cred-card">
              <div class="sub-cred-header">
                <span>🔐 Your Auto-Generated Store Login Credentials</span>
                <span class="badge-status status-paid">ACTIVE</span>
              </div>
              <div class="sub-cred-grid">
                <div class="sub-cred-field">
                  <span class="sub-cred-lbl">Store Login Username</span>
                  <div class="sub-cred-val-row">
                    <code id="sub-cred-username" class="sub-cred-code">${prov.username}</code>
                    <button type="button" class="btn-outline-sm" id="btn-copy-sub-user">Copy</button>
                  </div>
                </div>
                <div class="sub-cred-field">
                  <span class="sub-cred-lbl">Store Password</span>
                  <div class="sub-cred-val-row">
                    <code id="sub-cred-password" class="sub-cred-code">${prov.password}</code>
                    <button type="button" class="btn-outline-sm" id="btn-copy-sub-pass">Copy</button>
                  </div>
                </div>
              </div>
              <div class="sub-cred-note">
                Please store these login credentials safely. You can reset your password anytime from Master Admin.
              </div>
            </div>

            <div class="sub-action-row" style="justify-content: space-between;">
              <button type="button" class="btn-outline" id="btn-copy-sub-both">📋 Copy Both Credentials</button>
              <button type="button" class="plan-select-btn primary" id="btn-sub-autologin" style="width:auto;padding:11px 22px;">
                Sign In to ${prov.storeName} Now →
              </button>
            </div>
          </div>
        `;
      } else if (self.planStep === "credentials" && pend) {
        bodyHtml = `
          <div class="sub-step-panel">
            <div class="sub-chosen-strip" style="border-color:#f59e0b;background:#fffbeb;">
              <div>
                <h3 style="margin:0;font-size:15.5px;color:#92400e;">⏳ Payment Submitted — Awaiting Verification</h3>
                <p style="margin:4px 0 0;font-size:12.5px;color:#78350f;line-height:1.5;">
                  Thank you! Your registration for <strong>${pend.storeName}</strong> (${pend.planName} • ₹${Number(pend.amountPaid).toLocaleString("en-IN")}) has been queued under UTR <code>${pend.paymentRef}</code>.
                </p>
              </div>
              <span class="badge-status status-low">PENDING VERIFICATION</span>
            </div>

            <div class="sub-cred-card" style="border-color:#f59e0b;">
              <div class="sub-cred-header">
                <span>🔒 Security Notice</span>
              </div>
              <p style="margin:0;font-size:13px;color:#334155;line-height:1.6;">
                For account security, login passwords are activated only after your UPI payment reference (<strong>${pend.paymentRef}</strong>) is verified against the merchant account. Once approved by the Administrator, sign in using your assigned Store ID <code>${pend.username}</code>.
              </p>
            </div>
          </div>
        `;
      }

      wrap.innerHTML = `
        <div class="login-terms-overlay" id="login-plans-overlay" role="dialog" aria-modal="true" aria-labelledby="login-plans-title">
          <div class="login-plans-dialog">
            <div class="login-terms-head">
              <div>
                <span class="login-terms-pill">STORE SUBSCRIPTION • INSTANT ACTIVATION</span>
                <h2 id="login-plans-title" class="login-terms-title">Cost-Effective Monthly &amp; Yearly Store Plans</h2>
                <p class="login-terms-sub">Pay via Razorpay / UPI &amp; automatically receive your Store Login Username + Password</p>
              </div>
              <button type="button" class="login-terms-close-x" id="btn-close-plans-x" aria-label="Close">&times;</button>
            </div>

            ${renderStepBar(self.planStep)}
            ${bodyHtml}

            <div class="login-terms-foot" style="justify-content: space-between; align-items: center;">
              <span class="modal-copyright-note">${MedHub.COPYRIGHT_TEXT || "© 2026 MediCare Pharma OS. All Rights Reserved."}</span>
              <button type="button" class="login-terms-btn-secondary" id="btn-close-plans-footer">Close</button>
            </div>
          </div>
        </div>
      `;

      wrap.querySelector("#btn-close-plans-x")?.addEventListener("click", closePlansModal);
      wrap.querySelector("#btn-close-plans-footer")?.addEventListener("click", closePlansModal);
      wrap.querySelector("#login-plans-overlay")?.addEventListener("click", (ev) => {
        if (ev.target && ev.target.id === "login-plans-overlay" && !self.planBusy) closePlansModal();
      });

      wrap.querySelectorAll(".plans-cycle-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          self.planCycle = btn.dataset.cycle === "monthly" ? "monthly" : "yearly";
          if (self.selectedPlanPrototype) {
            const p = plans.find(x => x.id === self.selectedPlanPrototype.id) || plans[1];
            self.selectedPlanPrototype.cycle = self.planCycle;
            self.selectedPlanPrototype.price = self.planCycle === "yearly" ? p.yearly : p.monthly;
          }
          renderPlansContent();
        });
      });

      wrap.querySelectorAll(".plan-select-btn[data-plan-id]").forEach(btn => {
        btn.addEventListener("click", () => {
          const picked = plans.find(p => p.id === btn.dataset.planId);
          if (!picked) return;
          const cycle = self.planCycle === "monthly" ? "monthly" : "yearly";
          self.selectedPlanPrototype = {
            id: picked.id,
            name: picked.name,
            cycle,
            price: cycle === "yearly" ? picked.yearly : picked.monthly
          };
          self.planError = null;
          self.planStep = "details";
          renderPlansContent();
        });
      });

      const backToPlans = () => {
        self.planError = null;
        self.planStep = "select";
        renderPlansContent();
      };
      wrap.querySelector("#btn-sub-back-plans")?.addEventListener("click", backToPlans);
      wrap.querySelector("#btn-sub-back-plans-2")?.addEventListener("click", backToPlans);

      wrap.querySelector("#sub-store-details-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const storeName = wrap.querySelector("#sub-store-name")?.value.trim() || "";
        const pharmacistName = wrap.querySelector("#sub-pharm-name")?.value.trim() || "";
        const phone = (wrap.querySelector("#sub-phone")?.value || "").replace(/\D/g, "").slice(-10);
        const email = wrap.querySelector("#sub-email")?.value.trim() || "";
        const dlNo = wrap.querySelector("#sub-dl")?.value.trim() || "";
        const address = wrap.querySelector("#sub-address")?.value.trim() || "";

        if (storeName.length < 2 || pharmacistName.length < 2) {
          self.planError = "Please enter valid Store Name and Pharmacist Name.";
          renderPlansContent();
          return;
        }
        if (!/^[0-9]{10}$/.test(phone)) {
          self.planError = "Please enter a valid 10-digit mobile number.";
          renderPlansContent();
          return;
        }

        self.planCustomerDraft = { storeName, pharmacistName, phone, email, dlNo, address };
        self.planBusy = true;
        self.planError = null;
        renderPlansContent();

        const orderRes = await MedHub.api.createSubscriptionOrder({
          planId: sel.id,
          cycle: self.planCycle === "monthly" ? "monthly" : "yearly",
          storeName,
          pharmacistName,
          phone
        });
        self.planBusy = false;
        if (!orderRes || !orderRes.ok) {
          self.planError = orderRes?.error || "Could not create payment order. Please try again.";
          renderPlansContent();
          return;
        }
        self.planOrder = orderRes;
        self.planStep = "payment";
        renderPlansContent();
      });

      wrap.querySelector("#btn-sub-back-details")?.addEventListener("click", () => {
        self.planError = null;
        self.planStep = "details";
        renderPlansContent();
      });

      const runProvisioning = async (paymentProof) => {
        self.planBusy = true;
        self.planError = null;
        renderPlansContent();
        const res = await MedHub.api.confirmSubscriptionAndProvision(self.planOrder, self.planCustomerDraft, paymentProof);
        self.planBusy = false;
        if (!res || !res.ok || (!res.provisioned && !res.pendingSummary)) {
          self.planError = res?.error || "Payment verification or provisioning failed.";
          renderPlansContent();
          return;
        }
        if (res.activated === true && res.provisioned) {
          self.planProvisioned = res.provisioned;
          self.planPendingSummary = null;
          MedHub.toast("Payment confirmed! Store login credentials generated.", "success");
        } else {
          self.planProvisioned = null;
          self.planPendingSummary = res.pendingSummary;
          MedHub.toast("Payment reference submitted for verification.", "info");
        }
        self.planStep = "credentials";
        renderPlansContent();
      };

      wrap.querySelector("#btn-sub-razorpay-pay")?.addEventListener("click", async () => {
        self.planBusy = true;
        self.planError = null;
        renderPlansContent();
        const loaded = await self._ensureRazorpayScript();
        self.planBusy = false;
        if (!loaded || !window.Razorpay) {
          self.planError = "Unable to load Razorpay Checkout script. Please check internet connection.";
          renderPlansContent();
          return;
        }
        const rzp = new window.Razorpay({
          key: order.keyId,
          amount: order.amountPaise,
          currency: order.currency || "INR",
          name: "MediCare Pharma OS",
          description: `${order.planName} (${order.cycle})`,
          order_id: order.orderId,
          prefill: {
            name: draft.pharmacistName || draft.storeName,
            contact: draft.phone || "",
            email: draft.email || ""
          },
          theme: { color: "#1d4ed8" },
          handler: (rzpResp) => {
            runProvisioning({
              paymentMethod: "razorpay",
              razorpay_order_id: rzpResp.razorpay_order_id,
              razorpay_payment_id: rzpResp.razorpay_payment_id,
              razorpay_signature: rzpResp.razorpay_signature
            });
          },
          modal: {
            ondismiss: () => {
              self.planBusy = false;
              renderPlansContent();
            }
          }
        });
        rzp.on("payment.failed", (failResp) => {
          self.planBusy = false;
          self.planError = failResp?.error?.description || "Payment was declined or cancelled.";
          renderPlansContent();
        });
        rzp.open();
      });

      wrap.querySelector("#btn-sub-confirm-utr")?.addEventListener("click", () => {
        const utr = wrap.querySelector("#sub-utr-input")?.value.trim() || "";
        if (!/^\d{12}$/.test(utr)) {
          self.planError = "Please enter a valid 12-digit numeric UPI UTR / Transaction Reference Number.";
          renderPlansContent();
          return;
        }
        runProvisioning({ paymentMethod: "upi_utr", paymentRef: utr });
      });

      const copyText = async (txt, msg) => {
        try {
          if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(txt);
          MedHub.toast(msg, "success");
        } catch (e) {
          MedHub.toast(txt, "info");
        }
      };
      wrap.querySelector("#btn-copy-sub-user")?.addEventListener("click", () => copyText(prov.username, "Username copied!"));
      wrap.querySelector("#btn-copy-sub-pass")?.addEventListener("click", () => copyText(prov.password, "Password copied!"));
      wrap.querySelector("#btn-copy-sub-both")?.addEventListener("click", () => {
        copyText(
          `MediCare Pharma OS Store Login\nStore: ${prov.storeName}\nUsername: ${prov.username}\nPassword: ${prov.password}\nPlan: ${prov.planName} (${prov.cycle})`,
          "Store Username & Password copied!"
        );
      });

      wrap.querySelector("#btn-sub-autologin")?.addEventListener("click", () => {
        const u = prov.username;
        const p = prov.password;
        closePlansModal();
        const userEl = document.getElementById("login-username");
        const passEl = document.getElementById("login-password");
        const termsEl = document.getElementById("login-accept-terms");
        if (termsEl) {
          self.acceptedTerms = true;
          termsEl.checked = true;
        }
        if (userEl) userEl.value = u;
        if (passEl) passEl.value = p;
        const form = document.getElementById("step1-auth-form");
        if (form && typeof form.requestSubmit === "function") {
          form.requestSubmit();
        } else {
          form?.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
        }
      });
    };

    renderPlansContent();
  }
};
