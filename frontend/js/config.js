// ============================================================================
// MedEduHub - Configuration, State & Utilities (js/config.js)
// ============================================================================

window.MedHub = window.MedHub || {};

// 1. DYNAMIC SUPABASE CONNECTION CONFIGURATION
// Priority: Vercel Environment Variables (/api/config), window.__ENV__, localStorage, or public publishable fallback
MedHub.DEFAULT_SUPABASE_URL = "https://vmeelrdhkedcnzdkhrgg.supabase.co";
MedHub.DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_cCP_WY3MxQ9T2nCTJtl0BA_n4j3dpKR";
MedHub.supabaseUrl = "";
MedHub.supabaseAnonKey = "";
MedHub.supabaseClient = null;
MedHub.isLiveSupabase = false;

MedHub._configLoadPromise = null;

MedHub.loadConfig = async function () {
  if (MedHub._configLoadPromise) {
    return MedHub._configLoadPromise;
  }

  MedHub._configLoadPromise = (async () => {
    // Fast synchronous init from localStorage or public publishable config so boot never stalls on cold /api/config
    let url = window.__ENV__?.SUPABASE_URL || window.__ENV__?.NEXT_PUBLIC_SUPABASE_URL || window.__ENV__?.VITE_SUPABASE_URL
      || localStorage.getItem("supabase_url") || localStorage.getItem("NEXT_PUBLIC_SUPABASE_URL") || MedHub.DEFAULT_SUPABASE_URL || "";
    let key = window.__ENV__?.SUPABASE_ANON_KEY || window.__ENV__?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || window.__ENV__?.NEXT_PUBLIC_SUPABASE_ANON_KEY || window.__ENV__?.VITE_SUPABASE_ANON_KEY
      || localStorage.getItem("supabase_anon_key") || localStorage.getItem("supabase_publishable_key") || localStorage.getItem("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") || MedHub.DEFAULT_SUPABASE_PUBLISHABLE_KEY || "";

    if (url && key) {
      MedHub.supabaseUrl = url;
      MedHub.supabaseAnonKey = key;
      MedHub.initSupabaseClient(url, key);
    }

    // Background refresh from /api/config (never blocks UI or login startup)
    const refreshRemoteConfig = async () => {
      try {
        const res = await fetch("/api/config", { cache: "no-store" });
        if (res && res.ok) {
          const data = await res.json();
          const fetchedUrl = data && (data.supabaseUrl || data.SUPABASE_URL || data.NEXT_PUBLIC_SUPABASE_URL || data.VITE_SUPABASE_URL || "");
          const fetchedKey = data && (data.supabaseAnonKey || data.supabasePublishableKey || data.SUPABASE_ANON_KEY || data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || data.NEXT_PUBLIC_SUPABASE_ANON_KEY || data.VITE_SUPABASE_ANON_KEY || "");
          if (fetchedUrl && fetchedKey) {
            const cleanUrl = String(fetchedUrl).trim();
            const cleanKey = String(fetchedKey).trim();
            try {
              localStorage.setItem("supabase_url", cleanUrl);
              localStorage.setItem("supabase_anon_key", cleanKey);
            } catch (e) {}
            if (cleanUrl !== MedHub.supabaseUrl || cleanKey !== MedHub.supabaseAnonKey) {
              MedHub.supabaseUrl = cleanUrl;
              MedHub.supabaseAnonKey = cleanKey;
              MedHub.initSupabaseClient(cleanUrl, cleanKey);
            }
          }
        }
      } catch (err) {}
    };

    if (url && key) {
      refreshRemoteConfig().catch(() => {});
    } else {
      await refreshRemoteConfig();
    }

    if (!MedHub.supabaseClient) {
      MedHub.isLiveSupabase = false;
      if (MedHub.state) MedHub.state.isLiveSupabase = false;
    }
    return Boolean(MedHub.supabaseClient);
  })();

  try {
    return await MedHub._configLoadPromise;
  } finally {
    MedHub._configLoadPromise = null;
  }
};

MedHub.ensureSupabaseClient = async function () {
  if (MedHub.supabaseClient) return MedHub.supabaseClient;
  if (MedHub.supabaseUrl && MedHub.supabaseAnonKey) {
    MedHub.initSupabaseClient(MedHub.supabaseUrl, MedHub.supabaseAnonKey);
    if (MedHub.supabaseClient) return MedHub.supabaseClient;
  }
  await MedHub.loadConfig();
  return MedHub.supabaseClient;
};

MedHub._createFetchSupabaseClient = function (baseUrl, apiKey) {
  const cleanUrl = String(baseUrl || "").replace(/\/+$/, "");
  if (!cleanUrl || !apiKey || typeof fetch !== "function") return null;

  const restBase = `${cleanUrl}/rest/v1`;
  const baseHeaders = {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`
  };

  function buildQueryBuilder(table) {
    let op = "select";
    let selectCols = "*";
    let returnRepresentation = false;
    let bodyPayload = null;
    let onConflict = "";
    const queryParams = [];
    let singleMode = null; // null | "single" | "maybeSingle"

    const addOp = (col, operator, val) => {
      queryParams.push([col, `${operator}.${val}`]);
      return builder;
    };

    const exec = async () => {
      try {
        const sp = new URLSearchParams();
        if (op === "select" || returnRepresentation) {
          sp.set("select", selectCols || "*");
        }
        for (const [k, v] of queryParams) {
          sp.append(k, v);
        }
        if (op === "upsert" && onConflict) {
          sp.set("on_conflict", onConflict);
        }

        const qs = sp.toString();
        const url = `${restBase}/${encodeURIComponent(table)}${qs ? `?${qs}` : ""}`;
        const headers = { ...baseHeaders };
        let method = "GET";
        const prefers = [];

        if (op === "insert") {
          method = "POST";
          headers["Content-Type"] = "application/json";
          if (returnRepresentation || singleMode) prefers.push("return=representation");
        } else if (op === "upsert") {
          method = "POST";
          headers["Content-Type"] = "application/json";
          prefers.push("resolution=merge-duplicates");
          if (returnRepresentation || singleMode) prefers.push("return=representation");
        } else if (op === "update") {
          method = "PATCH";
          headers["Content-Type"] = "application/json";
          if (returnRepresentation || singleMode) prefers.push("return=representation");
        } else if (op === "delete") {
          method = "DELETE";
          if (returnRepresentation || singleMode) prefers.push("return=representation");
        }

        if (prefers.length > 0) {
          headers["Prefer"] = prefers.join(",");
        }

        const fetchOpts = { method, headers };
        if (bodyPayload !== null && method !== "GET" && method !== "DELETE") {
          fetchOpts.body = JSON.stringify(bodyPayload);
        }

        const res = await fetch(url, fetchOpts);
        const text = await res.text();
        let parsed = null;
        if (text) {
          try { parsed = JSON.parse(text); } catch (e) { parsed = text; }
        }

        if (!res.ok) {
          return {
            data: null,
            error: {
              message: (parsed && parsed.message) || res.statusText || `HTTP ${res.status}`,
              code: (parsed && parsed.code) || String(res.status),
              details: (parsed && parsed.details) || null,
              status: res.status
            }
          };
        }

        if (singleMode === "single") {
          if (!Array.isArray(parsed) || parsed.length === 0) {
            return { data: null, error: { message: "Row not found", code: "PGRST116" } };
          }
          return { data: parsed[0], error: null };
        }
        if (singleMode === "maybeSingle") {
          return { data: Array.isArray(parsed) ? (parsed[0] || null) : parsed, error: null };
        }
        return { data: parsed === null ? [] : parsed, error: null };
      } catch (err) {
        return { data: null, error: { message: err?.message || "Network error" } };
      }
    };

    const builder = {
      select(cols = "*") {
        selectCols = cols || "*";
        if (op !== "select") returnRepresentation = true;
        return builder;
      },
      insert(rows) { op = "insert"; bodyPayload = rows; return builder; },
      update(patch) { op = "update"; bodyPayload = patch; return builder; },
      upsert(rows, opts = {}) {
        op = "upsert";
        bodyPayload = rows;
        onConflict = (opts && opts.onConflict) || "";
        return builder;
      },
      delete() { op = "delete"; return builder; },
      eq(col, val) { return addOp(col, "eq", val); },
      neq(col, val) { return addOp(col, "neq", val); },
      gt(col, val) { return addOp(col, "gt", val); },
      gte(col, val) { return addOp(col, "gte", val); },
      lt(col, val) { return addOp(col, "lt", val); },
      lte(col, val) { return addOp(col, "lte", val); },
      ilike(col, val) { return addOp(col, "ilike", val); },
      like(col, val) { return addOp(col, "like", val); },
      is(col, val) { return addOp(col, "is", val); },
      in(col, arr) {
        const list = Array.isArray(arr) ? arr.join(",") : String(arr || "");
        queryParams.push([col, `in.(${list})`]);
        return builder;
      },
      or(expr) {
        queryParams.push(["or", `(${expr})`]);
        return builder;
      },
      order(col, opts = {}) {
        const dir = opts && opts.ascending === false ? "desc" : "asc";
        queryParams.push(["order", `${col}.${dir}`]);
        return builder;
      },
      limit(n) {
        queryParams.push(["limit", String(n)]);
        return builder;
      },
      offset(n) {
        queryParams.push(["offset", String(n)]);
        return builder;
      },
      range(from, to) {
        const start = Math.max(0, Number(from) || 0);
        const end = Math.max(start, Number(to) || start);
        queryParams.push(["offset", String(start)]);
        queryParams.push(["limit", String(end - start + 1)]);
        return builder;
      },
      single() {
        singleMode = "single";
        return exec();
      },
      maybeSingle() {
        singleMode = "maybeSingle";
        return exec();
      },
      then(resolve, reject) {
        return exec().then(resolve, reject);
      }
    };

    return builder;
  }

  return {
    from(table) {
      return buildQueryBuilder(table);
    },
    async rpc(fnName, params = {}) {
      try {
        const res = await fetch(`${restBase}/rpc/${encodeURIComponent(fnName)}`, {
          method: "POST",
          headers: { ...baseHeaders, "Content-Type": "application/json" },
          body: JSON.stringify(params || {})
        });
        const text = await res.text();
        let parsed = null;
        if (text) {
          try { parsed = JSON.parse(text); } catch (e) { parsed = text; }
        }
        if (!res.ok) {
          return { data: null, error: { message: (parsed && parsed.message) || res.statusText || `HTTP ${res.status}` } };
        }
        return { data: parsed, error: null };
      } catch (err) {
        return { data: null, error: { message: err?.message || "Network error" } };
      }
    }
  };
};

MedHub.initSupabaseClient = function (customUrl, customKey) {
  const url = customUrl || MedHub.supabaseUrl;
  const key = customKey || MedHub.supabaseAnonKey;

  if (url && key) {
    try {
      if (window.supabase && typeof window.supabase.createClient === "function") {
        MedHub.supabaseClient = window.supabase.createClient(url, key);
      } else {
        MedHub.supabaseClient = MedHub._createFetchSupabaseClient(url, key);
      }
      MedHub.supabaseUrl = url;
      MedHub.supabaseAnonKey = key;
      MedHub.isLiveSupabase = Boolean(MedHub.supabaseClient);
    } catch (err) {
      MedHub.safeWarn("Supabase init fallback");
      MedHub.supabaseClient = MedHub._createFetchSupabaseClient(url, key);
      MedHub.isLiveSupabase = Boolean(MedHub.supabaseClient);
    }
  } else {
    MedHub.supabaseClient = null;
    MedHub.isLiveSupabase = false;
  }
  if (MedHub.state) MedHub.state.isLiveSupabase = MedHub.isLiveSupabase;
};

// 2. SVG ICONS
MedHub.icons = {
  dashboard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
  pos: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 15h0M2 9.5h20M12 15h5"/></svg>`,
  bills: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></svg>`,
  medicines: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>`,
  purchases: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/></svg>`,
  ledger: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  suppliers: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13" rx="1"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>`,
  reports: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  store: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>`,
  stethoscope: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6"/><path d="M16 16l5 5"/></svg>`,
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
  print: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`,
  logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>`,
  whatsapp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`
};

// 3. STORE PROFILE & REACTIVE STATE
let storedStore = null;
try {
  storedStore = JSON.parse(
    localStorage.getItem("medhub_store_settings") ||
    localStorage.getItem("mededuhub_store_settings") ||
    "null"
  );
} catch (e) {}

MedHub.defaultStore = {
  store_name: "SAGAR MEDICAL STORE",
  tagline: "Retail & Wholesale Chemists",
  address: "Shop 4, Medical Plaza, Main Road",
  city: "New Delhi",
  state: "Delhi",
  pincode: "110001",
  phone: "9876543210",
  gstin: "",
  dl_no_20b: "DL-20B-123456",
  dl_no_21b: "DL-21B-654321",
  drug_license_no: "DL-20B-123456",
  fssai_no: "",
  upi_id: "sagarmedical@upi",
  bill_terms: "Medicines once sold cannot be returned. Get well soon!",
  bill_footer: "Medicines once sold cannot be returned. Get well soon!"
};

MedHub.state = {
  page: "billing",
  isAuthenticated: localStorage.getItem("medhub_authenticated") === "true",
  user: {
    username: localStorage.getItem("medhub_username") || "",
    email: localStorage.getItem("medhub_current_user") || "admin@mededuhub.com",
    role: localStorage.getItem("medhub_user_role") || "admin",
    name: localStorage.getItem("medhub_user_name") || "Dr. Anil Kumar",
    store_id: localStorage.getItem("medhub_store_id") ? (Number(localStorage.getItem("medhub_store_id")) || localStorage.getItem("medhub_store_id")) : null
  },
  store: storedStore || MedHub.defaultStore,
  editingBill: null,
  cart: [],
  customer: { name: "", mobile: "", address: "" },
  doctor: { name: "", phone: "", hospital: "" },
  paymentMode: "CASH",
  amountReceived: "",
  discount: 0,
  discountType: "AMOUNT",
  notes: "",
  inventoryTab: "all",
  searchSelectedIndex: -1,
  searchResults: [],
  categories: [
    { id: "c1", name: "Tablet" },
    { id: "c2", name: "Capsule" },
    { id: "c3", name: "Syrup" },
    { id: "c4", name: "Injection" },
    { id: "c5", name: "Ointment" },
    { id: "c6", name: "Drops" },
    { id: "c7", name: "Powder" },
    { id: "c8", name: "Sachet" },
    { id: "c9", name: "Inhaler" },
    { id: "c10", name: "Device" }
  ],
  companies: [
    { id: "co1", name: "Cipla" },
    { id: "co2", name: "Sun Pharma" },
    { id: "co3", name: "Micro Labs Ltd" },
    { id: "co4", name: "Abbott" },
    { id: "co5", name: "Dr. Reddy's" },
    { id: "co6", name: "Aristo" },
    { id: "co7", name: "Alkem" },
    { id: "co8", name: "Torrent" },
    { id: "co9", name: "Mankind Pharma" },
    { id: "co10", name: "Lupin" },
    { id: "co11", name: "Zydus Cadila" },
    { id: "co12", name: "Glenmark" },
    { id: "co13", name: "Intas" },
    { id: "co14", name: "GSK" },
    { id: "co15", name: "Pfizer" }
  ],
  drugSchedules: [
    { id: "ds1", name: "General (OTC / Non-Rx)" },
    { id: "ds2", name: "Schedule H" },
    { id: "ds3", name: "Schedule H1" },
    { id: "ds4", name: "Schedule C" },
    { id: "ds5", name: "Schedule C1" },
    { id: "ds6", name: "Schedule G" },
    { id: "ds7", name: "Schedule K" },
    { id: "ds8", name: "Schedule X" },
    { id: "ds9", name: "NRx (Narcotic / Psychotropic)" }
  ],
  isLiveSupabase: false
};

MedHub.requiresDoctorForSchedule = function (scheduleStr) {
  const s = String(scheduleStr || "").trim().toUpperCase();
  if (!s) return false;
  return /\bH1\b/.test(s) ||
    /\bSCHEDULE[\s\-]*H1\b/.test(s) ||
    /\bSCHEDULE[\s\-]*G\b/.test(s) ||
    /^G$/.test(s) ||
    /\bNRX\b/.test(s) ||
    /NARCOTIC/.test(s);
};

// Cleanly resolves the active store without overwriting explicitly empty optional fields with dummy defaults
MedHub.resolveActiveStore = function (apiStore) {
  const active = (apiStore && apiStore.store_name)
    ? apiStore
    : ((MedHub.state.store && MedHub.state.store.store_name) ? MedHub.state.store : MedHub.defaultStore);
  return {
    ...active,
    store_name: (active.store_name || MedHub.defaultStore.store_name).trim(),
    gstin: (active.gstin || "").trim().toUpperCase(),
    dl_no_20b: (active.dl_no_20b || active.drug_license_no || "").trim(),
    dl_no_21b: (active.dl_no_21b || "").trim(),
    drug_license_no: (active.drug_license_no || active.dl_no_20b || "").trim()
  };
};

// Formats store GSTIN & DL numbers accurately (no fake fallback values when omitted)
MedHub.formatStoreLicenses = function (store) {
  const s = store || {};
  const gstin = (s.gstin || "").trim().toUpperCase();
  const dl20 = (s.dl_no_20b || s.drug_license_no || "").trim();
  const dl21 = (s.dl_no_21b || "").trim();
  const dlParts = [];
  if (dl20) dlParts.push(dl20);
  if (dl21 && dl21.toLowerCase() !== dl20.toLowerCase()) dlParts.push(dl21);
  return {
    gstin,
    dl20,
    dl21,
    dlDisplay: dlParts.join(", ")
  };
};

// REAL-TIME STORE HEADER UPDATE (Screenshot 3 header banner)
MedHub.updateStoreHeader = function (storeData) {
  const isSuper = (MedHub.state.user && MedHub.state.user.role === "superadmin") || 
                  (localStorage.getItem("medhub_user_role") === "superadmin");
  const storeBadgeEl = document.getElementById("topbar-store-badge");

  if (isSuper) {
    if (storeBadgeEl) {
      storeBadgeEl.innerHTML = `
        <span class="store-badge-icon">${MedHub.icons.shield}</span>
        <span class="store-badge-name" style="color: #fbbf24; font-weight: 800;">DEVELOPER CONSOLE</span>
        <span class="store-badge-meta" style="color: #10b981; font-weight: 700;">🟢 Live Supabase Connected</span>
      `;
    }
    return;
  }

  if (storeData) {
    MedHub.state.store = { ...MedHub.state.store, ...storeData };
    try {
      const json = JSON.stringify(MedHub.state.store);
      localStorage.setItem("medhub_store_settings", json);
      localStorage.setItem("mededuhub_store_settings", json);
    } catch (e) {}
  }
  const s = MedHub.state.store;
  const lic = MedHub.formatStoreLicenses(s);
  if (storeBadgeEl) {
    storeBadgeEl.innerHTML = `
      <span class="store-badge-icon">${MedHub.icons.store}</span>
      <span class="store-badge-name">${s.store_name || "SAGAR MEDICAL STORE"}</span>
      ${lic.gstin ? `<span class="store-badge-meta">GSTIN: ${lic.gstin}</span>` : ""}
      ${lic.dlDisplay ? `<span class="store-badge-meta">D.L: ${lic.dlDisplay}</span>` : ""}
    `;
  }
};

// REAL-TIME USER & PHARMACIST BADGE UPDATE (Sidebar bottom avatar & name)
MedHub.getInitials = function (name) {
  if (!name || !name.trim()) return "DA";
  const clean = name.trim().replace(/^Dr\.\s*/i, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PH";
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

MedHub.updateUserBadge = function (name, role) {
  if (name) {
    MedHub.state.user = MedHub.state.user || {};
    MedHub.state.user.name = name;
    if (role) MedHub.state.user.role = role;
    try {
      localStorage.setItem("medhub_user_name", name);
      if (role) localStorage.setItem("medhub_user_role", role);
    } catch (e) {}
  }
  const storedName = MedHub.state.user?.name || localStorage.getItem("medhub_user_name") || "";
  const storePharma = MedHub.state.store?.pharmacist_name || "";
  const currentName = (storedName && storedName !== "Dr. Anil Kumar") ? storedName : (storePharma || storedName || "Dr. Anil Kumar");
  const currentRole = MedHub.state.user?.role || localStorage.getItem("medhub_user_role") || "Pharmacist Admin";
  const initials = MedHub.getInitials(currentName);

  const avatarEl = document.querySelector(".sidebar-footer .user-avatar");
  const nameEl = document.querySelector(".sidebar-footer .user-name");
  const roleEl = document.querySelector(".sidebar-footer .user-role");

  if (avatarEl) avatarEl.textContent = initials;
  if (nameEl) nameEl.textContent = currentName;
  if (roleEl) roleEl.textContent = currentRole;
};

// WORLD-CLASS MEDICAL OS LOGO EMBLEM & BRAND TYPOGRAPHY (Full-HD Caduceus + MediCare)
MedHub.COPYRIGHT_YEAR = 2026;
MedHub.COPYRIGHT_OWNER = "MediCare Pharma OS";
MedHub.COPYRIGHT_TEXT = "© 2026 MediCare Pharma OS. All Rights Reserved.";

MedHub.renderLogo = function (size = 42) {
  return `
    <div class="brand-logo-emblem medicare-logo-wrap" style="width:${size}px;height:${size}px;flex-shrink:0;">
      <img src="images/medicare-logo.png?v=20261206a" alt="MediCare Medical Emblem" width="${size}" height="${size}" class="brand-caduceus-img" />
    </div>
    <div class="brand-text-wrap">
      <span class="brand-title">Medi<span class="brand-title-hub">Care</span></span>
      <span class="brand-sub">
        <span class="brand-status-dot"></span> PHARMA OS <span class="brand-v-tag">v2.0</span>
      </span>
    </div>
  `;
};

// 4. PRIVACY, CONSOLE GUARD & OFFLINE ISO-18004 QR GENERATOR (Zero external requests / zero console leaks)
MedHub.DEBUG_CONSOLE = false;
MedHub.safeWarn = function (label) {
  if (!MedHub.DEBUG_CONSOLE) return;
  if (typeof console !== "undefined" && typeof console.warn === "function") {
    console.warn("[MediCare]", String(label || "notice"));
  }
};

MedHub._qrBuildMatrix = function (text) {
  const bytes = [];
  const raw = unescape(encodeURIComponent(String(text || "")));
  for (let i = 0; i < raw.length; i++) bytes.push(raw.charCodeAt(i) & 0xff);

  // Version 1..10 Error Correction Level M: [totalDataCw, ecPerBlk, blocksArray, alignCenters, remBits]
  const VERSIONS_M = [
    null,
    [16, 10, [16], [], 0],
    [28, 16, [28], [6, 18], 7],
    [44, 26, [44], [6, 22], 7],
    [64, 18, [32, 32], [6, 26], 7],
    [86, 24, [43, 43], [6, 30], 7],
    [108, 16, [27, 27, 27, 27], [6, 34], 7],
    [124, 18, [31, 31, 31, 31], [6, 22, 38], 0],
    [154, 22, [38, 38, 39, 39], [6, 24, 42], 0],
    [182, 22, [36, 36, 36, 37, 37], [6, 26, 46], 0],
    [216, 26, [43, 43, 43, 43, 44], [6, 28, 50], 3]
  ];

  let ver = 1;
  while (ver <= 10) {
    const ccBits = ver < 10 ? 8 : 16;
    const capBytes = VERSIONS_M[ver][0] - (ccBits === 8 ? 2 : 3);
    if (bytes.length <= capBytes) break;
    ver++;
  }
  if (ver > 10) {
    ver = 10;
    bytes.length = 213;
  }

  const [totalDataCw, ecPerBlk, blocksSpec, alignCenters, remBits] = VERSIONS_M[ver];
  const n = ver * 4 + 17;

  // GF(256) with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x;
    EXP[i + 255] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  const gfMul = (a, b) => (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];

  const rsPoly = (deg) => {
    let p = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(p.length + 1).fill(0);
      const root = EXP[i];
      for (let j = 0; j < p.length; j++) {
        next[j] ^= p[j];
        next[j + 1] ^= gfMul(p[j], root);
      }
      p = next;
    }
    return p;
  };
  const rsEncode = (data, ecLen) => {
    const gen = rsPoly(ecLen);
    const buf = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const coef = buf[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          buf[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return buf.slice(data.length);
  };

  // Encode Byte-mode bitstream
  const bits = [];
  const pushBits = (val, len) => {
    for (let b = len - 1; b >= 0; b--) bits.push((val >>> b) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, ver < 10 ? 8 : 16);
  for (const byteVal of bytes) pushBits(byteVal, 8);
  const maxDataBits = totalDataCw * 8;
  const termLen = Math.min(4, maxDataBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  for (let idx = 0; bits.length < maxDataBits; idx++) {
    pushBits(padBytes[idx % 2], 8);
  }

  const dataCw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i + b];
    dataCw.push(v);
  }

  // Split into blocks & compute RS EC codewords
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const blLen of blocksSpec) {
    const blk = dataCw.slice(offset, offset + blLen);
    offset += blLen;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecPerBlk));
  }

  const interleaved = [];
  const maxDataLen = Math.max(...blocksSpec);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) interleaved.push(blk[i]);
  }
  for (let i = 0; i < ecPerBlk; i++) {
    for (const ecBlk of ecBlocks) if (i < ecBlk.length) interleaved.push(ecBlk[i]);
  }

  const streamBits = [];
  for (const cw of interleaved) {
    for (let b = 7; b >= 0; b--) streamBits.push((cw >>> b) & 1);
  }
  for (let i = 0; i < remBits; i++) streamBits.push(0);

  // Build base matrix with function patterns
  const mat = Array.from({ length: n }, () => new Int8Array(n)); // 0=empty, 1=black-data, -1=white-reserved? Use separate isFunc
  const isFunc = Array.from({ length: n }, () => new Uint8Array(n));
  const setFunc = (r, c, dark) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      mat[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    }
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inOuter && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment patterns
  for (let i = 0; i < alignCenters.length; i++) {
    for (let j = 0; j < alignCenters.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === alignCenters.length - 1) || (i === alignCenters.length - 1 && j === 0)) continue;
      const cr = alignCenters[i], cc = alignCenters[j];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFunc(cr + dr, cc + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Dark module & reserve format info
  setFunc(n - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, n - 1 - i, false);
    if (i < 7) setFunc(n - 1 - i, 8, false);
  }

  // Reserve & write Version Info (v >= 7)
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ (((rem >>> 11) & 1) * 0x1f25);
    const vBits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = Boolean((vBits >>> i) & 1);
      const a = Math.floor(i / 3), b = (n - 11) + (i % 3);
      setFunc(a, b, dark);
      setFunc(b, a, dark);
    }
  }

  // Zig-zag place codeword bits
  let bitIdx = 0;
  let upward = true;
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < n; i++) {
      const r = upward ? (n - 1 - i) : i;
      for (let k = 0; k < 2; k++) {
        const c = col - k;
        if (!isFunc[r][c]) {
          mat[r][c] = bitIdx < streamBits.length ? streamBits[bitIdx++] : 0;
        }
      }
    }
    upward = !upward;
  }

  const applyFormat = (grid, maskId) => {
    const fmtData = (0b00 << 3) | maskId; // EC level M = 00
    let rem = fmtData;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
    const fmt = ((fmtData << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) grid[8][i] = (fmt >>> (14 - i)) & 1;
    grid[8][7] = (fmt >>> 8) & 1;
    grid[8][8] = (fmt >>> 7) & 1;
    grid[7][8] = (fmt >>> 6) & 1;
    for (let i = 9; i <= 14; i++) grid[14 - i][8] = (fmt >>> (14 - i)) & 1;
    for (let i = 0; i <= 7; i++) grid[n - 1 - i][8] = (fmt >>> (14 - i)) & 1;
    for (let i = 0; i <= 7; i++) grid[8][n - 8 + i] = (fmt >>> (7 - i)) & 1;
  };

  const maskFns = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2 + (r * c) % 3) === 0,
    (r, c) => (((r * c) % 2 + (r * c) % 3) % 2) === 0,
    (r, c) => (((r + c) % 2 + (r * c) % 3) % 2) === 0
  ];

  let bestGrid = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const grid = mat.map((row, r) => row.map((v, c) => isFunc[r][c] ? v : (v ^ (maskFns[m](r, c) ? 1 : 0))));
    applyFormat(grid, m);
    let score = 0;
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (grid[r][c] === grid[r][c - 1]) { run++; if (run === 5) score += 3; else if (run > 5) score += 1; }
        else run = 1;
      }
      for (let c = 0; c <= n - 11; c++) {
        if (grid[r][c] && !grid[r][c + 1] && grid[r][c + 2] && grid[r][c + 3] && grid[r][c + 4] && !grid[r][c + 5] && grid[r][c + 6] && !grid[r][c + 7] && !grid[r][c + 8] && !grid[r][c + 9] && !grid[r][c + 10]) score += 40;
        if (!grid[r][c] && !grid[r][c + 1] && !grid[r][c + 2] && !grid[r][c + 3] && grid[r][c + 4] && !grid[r][c + 5] && grid[r][c + 6] && grid[r][c + 7] && grid[r][c + 8] && !grid[r][c + 9] && grid[r][c + 10]) score += 40;
      }
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (grid[r][c] === grid[r - 1][c]) { run++; if (run === 5) score += 3; else if (run > 5) score += 1; }
        else run = 1;
      }
      for (let r = 0; r <= n - 11; r++) {
        if (grid[r][c] && !grid[r + 1][c] && grid[r + 2][c] && grid[r + 3][c] && grid[r + 4][c] && !grid[r + 5][c] && grid[r + 6][c] && !grid[r + 7][c] && !grid[r + 8][c] && !grid[r + 9][c] && !grid[r + 10][c]) score += 40;
        if (!grid[r][c] && !grid[r + 1][c] && !grid[r + 2][c] && !grid[r + 3][c] && grid[r + 4][c] && !grid[r + 5][c] && grid[r + 6][c] && grid[r + 7][c] && grid[r + 8][c] && !grid[r + 9][c] && grid[r + 10][c]) score += 40;
      }
    }
    let darkCount = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (grid[r][c]) darkCount++;
        if (r < n - 1 && c < n - 1 && grid[r][c] === grid[r][c + 1] && grid[r][c] === grid[r + 1][c] && grid[r][c] === grid[r + 1][c + 1]) score += 3;
      }
    }
    const pct = Math.abs(Math.floor((darkCount * 100) / (n * n)) - 50) / 5;
    score += Math.floor(pct) * 10;
    if (score < bestScore) {
      bestScore = score;
      bestGrid = grid;
    }
  }
  return bestGrid;
};

MedHub.generateQrSvgDataUrl = function (text, size = 140) {
  const grid = this._qrBuildMatrix(text);
  const n = grid.length;
  const pad = 2;
  const vb = n + pad * 2;
  const pathParts = [];
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (grid[r][c]) {
        const start = c;
        while (c < n && grid[r][c]) c++;
        pathParts.push(`M${start + pad} ${r + pad}h${c - start}v1h-${c - start}z`);
      } else {
        c++;
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/><path d="${pathParts.join("")}" fill="#000000"/></svg>`;
  const encodeBase64Ascii = (str) => {
    if (typeof btoa === "function") return btoa(str);
    if (typeof Buffer !== "undefined") return Buffer.from(str, "utf8").toString("base64");
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "";
    for (let i = 0; i < str.length; i += 3) {
      const a = str.charCodeAt(i) & 0xff;
      const b = i + 1 < str.length ? (str.charCodeAt(i + 1) & 0xff) : 0;
      const c = i + 2 < str.length ? (str.charCodeAt(i + 2) & 0xff) : 0;
      const triple = (a << 16) | (b << 8) | c;
      out += chars[(triple >>> 18) & 63];
      out += chars[(triple >>> 12) & 63];
      out += i + 1 < str.length ? chars[(triple >>> 6) & 63] : "=";
      out += i + 2 < str.length ? chars[triple & 63] : "=";
    }
    return out;
  };
  return `data:image/svg+xml;base64,${encodeBase64Ascii(svg)}`;
};

MedHub.getUpiQrSrc = function (store, amount = null, billNo = null, size = 140) {
  const s = store || {};
  if (s.custom_qr_image && String(s.custom_qr_image).trim()) {
    return String(s.custom_qr_image).trim();
  }
  const upiId = (s.upi_id || "sagarstore@upi").trim();
  const payeeName = (s.payee_name || s.store_name || "Pharmacy").trim();
  const params = [
    `pa=${encodeURIComponent(upiId)}`,
    `pn=${encodeURIComponent(payeeName)}`,
    ...(amount !== null && amount !== undefined && Number(amount) > 0 ? [`am=${Number(amount).toFixed(2)}`] : []),
    `cu=INR`,
    ...(billNo !== null && billNo !== undefined ? [`tn=${encodeURIComponent(`Bill-${billNo}`)}`] : [])
  ];
  return this.generateQrSvgDataUrl(`upi://pay?${params.join("&")}`, size);
};

MedHub.getStorePrintLogo = function (store) {
  const s = store || {};
  if (s.custom_logo_image === "__NONE__") return "";
  if (s.custom_logo_image && String(s.custom_logo_image).trim()) {
    return String(s.custom_logo_image).trim();
  }
  if (/sagar/i.test(String(s.store_name || ""))) {
    return "images/sagar-print-logo.png?v=20261206a";
  }
  return "";
};

// 5. UTILITIES
MedHub.rupee = function (val) {
  return "₹" + Number(val || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

MedHub.formatDate = function (dateStr) {
  if (!dateStr || dateStr === "—") return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  } catch (e) {
    return dateStr;
  }
};

// Formats medicine expiry strictly as Month/Year (e.g. 11/28) without exact day or time
MedHub.formatExpiry = function (dateStr) {
  if (!dateStr || dateStr === "—" || dateStr === "null" || dateStr === "undefined") return "—";
  const str = String(dateStr).trim();
  if (/^\d{1,2}\/\d{2}$/.test(str)) return str;
  try {
    const sep = str.includes("-") ? "-" : (str.includes("/") ? "/" : null);
    if (sep) {
      const parts = str.split(sep);
      if (parts.length === 3) {
        // YYYY-MM-DD vs DD-MM-YYYY
        if (parts[0].length === 4) {
          return `${parts[1].padStart(2, "0")}/${parts[0].slice(-2)}`;
        } else if (parts[2].length === 4 || parts[2].length === 2) {
          return `${parts[1].padStart(2, "0")}/${parts[2].slice(-2)}`;
        }
      } else if (parts.length === 2) {
        // YYYY-MM or MM/YY
        if (parts[0].length === 4) {
          return `${parts[1].padStart(2, "0")}/${parts[0].slice(-2)}`;
        } else if (parts[1].length === 4 || parts[1].length === 2) {
          return `${parts[0].padStart(2, "0")}/${parts[1].slice(-2)}`;
        }
      }
    }
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const y = String(d.getFullYear()).slice(-2);
      return `${m}/${y}`;
    }
  } catch (e) {}
  return str;
};

// Parses YYYY-MM, YYYY-MM-DD, MM/YY, MM/YYYY into { month: "11", year: "2026" }
MedHub.parseMonthYear = function (dateStr) {
  if (!dateStr || dateStr === "—" || dateStr === "null" || dateStr === "undefined") {
    return { month: "", year: "" };
  }
  const str = String(dateStr).trim();
  const sep = str.includes("-") ? "-" : (str.includes("/") ? "/" : null);
  if (sep) {
    const parts = str.split(sep).map(p => p.trim());
    if (parts.length >= 2) {
      if (parts[0].length === 4) {
        return { month: parts[1].padStart(2, "0"), year: parts[0] };
      }
      if (parts[1].length === 4) {
        return { month: parts[0].padStart(2, "0"), year: parts[1] };
      }
      if (parts[1].length === 2 && parts.length === 2) {
        return { month: parts[0].padStart(2, "0"), year: `20${parts[1]}` };
      }
      if (parts.length === 3 && parts[2].length === 4) {
        return { month: parts[1].padStart(2, "0"), year: parts[2] };
      }
      if (parts.length === 3 && parts[2].length === 2) {
        return { month: parts[1].padStart(2, "0"), year: `20${parts[2]}` };
      }
    }
  }
  return { month: "", year: "" };
};

MedHub.getExpiryMonthsRemaining = function (dateStr, refDate = new Date()) {
  const { month, year } = this.parseMonthYear(dateStr);
  const mNum = Number(month);
  const yNum = Number(year);
  if (!yNum || !mNum || mNum < 1 || mNum > 12) return null;
  return (yNum - refDate.getFullYear()) * 12 + (mNum - (refDate.getMonth() + 1));
};

MedHub.isExpiringWithinMonths = function (dateStr, maxMonths = 2, refDate = new Date()) {
  const diff = this.getExpiryMonthsRemaining(dateStr, refDate);
  return diff !== null && diff <= maxMonths;
};

// Parses pack size string (e.g. "1x10", "2 x 15", "15", "1x100ml") to compute tablets/units per pack
MedHub.parsePackSize = function (packStr) {
  const raw = String(packStr || "").trim();
  if (!raw) {
    return { packA: 1, packB: 10, unitsPerPack: 10, isMeasureUnit: false, formatted: "1x10" };
  }
  const parts = raw.split(/[xX×*]/).map(s => s.trim()).filter(Boolean);
  const measureRegex = /(?:[0-9]\s*|\b)(ml|l|ltr|gm|g|mg|kg|drop|drops)\b/i;
  if (parts.length >= 2) {
    const aNum = Math.max(1, parseFloat(parts[0]) || 1);
    const bStr = parts[1];
    const hasVolumeOrWeight = measureRegex.test(bStr);
    const bNumMatch = bStr.match(/^([0-9]+(?:\.[0-9]+)?)/);
    const bNum = bNumMatch ? Math.max(1, parseFloat(bNumMatch[1])) : 1;
    const unitsPerPack = hasVolumeOrWeight ? aNum : Math.max(1, Number((aNum * bNum).toFixed(2)));
    return {
      packA: aNum,
      packB: hasVolumeOrWeight ? bStr : bNum,
      unitsPerPack,
      isMeasureUnit: hasVolumeOrWeight,
      formatted: `${aNum}x${bStr}`
    };
  }
  const singleHasMeasure = measureRegex.test(raw);
  const singleMatch = raw.match(/^([0-9]+(?:\.[0-9]+)?)/);
  if (!singleHasMeasure && singleMatch) {
    const val = Math.max(1, parseFloat(singleMatch[1]) || 1);
    return { packA: 1, packB: val, unitsPerPack: val, isMeasureUnit: false, formatted: `1x${val}` };
  }
  return { packA: 1, packB: 1, unitsPerPack: 1, isMeasureUnit: singleHasMeasure, formatted: raw };
};

// Clean Month & Year dual dropdown control (replaces browser <input type="month">)
MedHub.renderMonthYearPicker = function (idPrefix, currentVal = "", opts = {}) {
  const { month, year } = MedHub.parseMonthYear(currentVal);
  const nowYear = new Date().getFullYear();
  const baseYears = [];
  for (let y = nowYear - 1; y <= nowYear + 12; y++) {
    baseYears.push(String(y));
  }
  if (year && !baseYears.includes(year)) {
    baseYears.unshift(year);
    baseYears.sort();
  }

  const months = [
    { val: "01", short: "01", full: "01 - Jan" },
    { val: "02", short: "02", full: "02 - Feb" },
    { val: "03", short: "03", full: "03 - Mar" },
    { val: "04", short: "04", full: "04 - Apr" },
    { val: "05", short: "05", full: "05 - May" },
    { val: "06", short: "06", full: "06 - Jun" },
    { val: "07", short: "07", full: "07 - Jul" },
    { val: "08", short: "08", full: "08 - Aug" },
    { val: "09", short: "09", full: "09 - Sep" },
    { val: "10", short: "10", full: "10 - Oct" },
    { val: "11", short: "11", full: "11 - Nov" },
    { val: "12", short: "12", full: "12 - Dec" }
  ];

  const reqAttr = opts.required ? "required" : "";
  const compact = !!opts.compact;
  const mmCls = opts.mmClass ? `${opts.mmClass} expiry-my-select` : "input-field select-field expiry-my-select";
  const yyCls = opts.yyClass ? `${opts.yyClass} expiry-my-select` : "input-field select-field expiry-my-select";
  const dataAttr = opts.dataIdx !== undefined ? `data-idx="${opts.dataIdx}"` : "";

  return `
    <div class="expiry-my-wrap ${compact ? 'expiry-my-compact' : ''}">
      <select ${idPrefix ? `id="${idPrefix}-mm"` : ""} class="${mmCls}" ${dataAttr} ${reqAttr} title="Expiry Month (MM)">
        <option value="">MM</option>
        ${months.map(m => `<option value="${m.val}" ${month === m.val ? "selected" : ""}>${compact ? m.short : m.full}</option>`).join("")}
      </select>
      <span class="expiry-my-sep">/</span>
      <select ${idPrefix ? `id="${idPrefix}-yy"` : ""} class="${yyCls}" ${dataAttr} ${reqAttr} title="Expiry Year (YYYY)">
        <option value="">YYYY</option>
        ${baseYears.map(y => `<option value="${y}" ${year === y ? "selected" : ""}>${compact ? y.slice(-2) : y}</option>`).join("")}
      </select>
    </div>
  `;
};

MedHub.readMonthYearValue = function (idPrefix, rootEl) {
  const scope = rootEl || document;
  const mm = scope.querySelector(`#${idPrefix}-mm`)?.value?.trim() || "";
  const yy = scope.querySelector(`#${idPrefix}-yy`)?.value?.trim() || "";
  if (mm && yy) return `${yy}-${mm}`;
  return "";
};

MedHub.numberToWords = function (amount) {
  const rawNum = Math.round(Number(amount) || 0);
  const num = Math.abs(rawNum);
  if (num === 0) return "Rs. Zero only";

  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function convert(n) {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? " " + a[n % 10] : "");
    if (n < 1000) return a[Math.floor(n / 100)] + " Hundred" + (n % 100 !== 0 ? " and " + convert(n % 100) : "");
    if (n < 100000) return convert(Math.floor(n / 1000)) + " Thousand" + (n % 1000 !== 0 ? " " + convert(n % 1000) : "");
    if (n < 10000000) return convert(Math.floor(n / 100000)) + " Lakh" + (n % 100000 !== 0 ? " " + convert(n % 100000) : "");
    return convert(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 !== 0 ? " " + convert(n % 10000000) : "");
  }

  return `${rawNum < 0 ? "-" : ""}Rs. ${convert(num)} only`;
};

MedHub.toast = function (message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.innerHTML = `<span>${message}</span>`;
  container.appendChild(t);
  setTimeout(() => {
    t.style.opacity = "0";
    setTimeout(() => t.remove(), 300);
  }, 3200);
};

MedHub.debounce = function (fn, ms = 250) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn.apply(this, args), ms);
  };
};

MedHub.exportToExcel = function (data, fileName, sheetName = "Data") {
  if (!data || !data.length) {
    MedHub.toast("No data available to export", "warning");
    return;
  }
  if (window.XLSX && typeof window.XLSX.utils !== "undefined") {
    try {
      const ws = window.XLSX.utils.json_to_sheet(data);
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, sheetName);
      window.XLSX.writeFile(wb, `${fileName}.xlsx`);
      MedHub.toast(`Excel downloaded: ${fileName}.xlsx`, "success");
      return;
    } catch (err) {
      MedHub.safeWarn("XLSX export fallback");
    }
  }
  const keys = Object.keys(data[0]);
  const csvContent = "\uFEFF" + [
    keys.join(","),
    ...data.map((row) =>
      keys.map((k) => `"${String(row[k] ?? "").replace(/"/g, '""')}"`).join(",")
    )
  ].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  MedHub.toast(`CSV exported: ${fileName}.csv`, "success");
};

MedHub.exportToPdf = function (elementId, fileName) {
  const el = document.getElementById(elementId);
  if (!el) {
    MedHub.toast("Element not found for print/PDF", "error");
    return;
  }
  MedHub.toast("Generating PDF...", "info");

  if (window.html2pdf) {
    const clone = el.cloneNode(true);
    clone.id = elementId + "-pdf-render-clone";

    const isReceipt = elementId === "printable-invoice";
    const thCount = clone.querySelectorAll("thead th").length;
    const isWideReport = !isReceipt && (
      elementId === "formal-inventory-report-sheet" ||
      elementId === "printable-bills-table" ||
      thCount >= 7
    );

    // Strip any scrollbars/hidden wrappers inside clone
    clone.querySelectorAll(".table-wrap, .modal-body-scroll, [style*='overflow']").forEach(node => {
      node.style.overflow = "visible";
      node.style.maxHeight = "none";
      node.style.height = "auto";
    });

    // Omit interactive UI Action columns when exporting list tables (e.g. Bills table)
    if (elementId === "printable-bills-table") {
      clone.querySelectorAll("tr").forEach(tr => {
        const lastCell = tr.lastElementChild;
        if (lastCell && (lastCell.classList?.contains("table-actions-cell") || /action/i.test(lastCell.textContent || ""))) {
          lastCell.remove();
        }
      });
    }

        // IMPORTANT: Keep position static without negative offsets and full 100% width with margin 0
        // so html2pdf's container bounds match html2canvas capture with zero horizontal X-shift or clipping.
        clone.style.position = "static";
        clone.style.left = "0";
        clone.style.top = "0";
        clone.style.transform = "none";
        clone.style.opacity = "1";
        clone.style.width = "100%";
        clone.style.maxWidth = "100%";
        clone.style.height = "auto";
        clone.style.maxHeight = "none";
        clone.style.overflow = "visible";
        clone.style.background = "#ffffff";
        clone.style.boxShadow = "none";
        clone.style.margin = "0";
        clone.style.padding = isReceipt ? "6px" : "14px 16px";
        clone.style.boxSizing = "border-box";

        if (isWideReport) {
          const styleFix = document.createElement("style");
          styleFix.textContent = `
            #${clone.id} { width: 100% !important; max-width: 100% !important; margin: 0 !important; box-sizing: border-box !important; }
            #${clone.id} table { width: 100% !important; table-layout: auto !important; border-collapse: collapse !important; font-size: 10px !important; }
            #${clone.id} th, #${clone.id} td { white-space: normal !important; overflow-wrap: anywhere !important; padding: 5px 5px !important; line-height: 1.3 !important; }
            #${clone.id} th.pdf-nowrap, #${clone.id} td.pdf-nowrap { white-space: nowrap !important; word-break: normal !important; }
            #${clone.id} tr { page-break-inside: avoid !important; break-inside: avoid !important; }
          `;
          clone.prepend(styleFix);
        }

        const rowCount = clone.querySelectorAll("tbody tr").length;
        const safeScale = rowCount > 50 ? 1.15 : (rowCount > 20 ? 1.4 : 1.75);
        const opt = {
          margin: isReceipt ? [5, 5, 5, 5] : [6, 6, 8, 6],
          filename: `${fileName}.pdf`,
          image: { type: "jpeg", quality: 0.96 },
          pagebreak: { mode: ["css", "legacy"], avoid: ["tr", ".classic-total-row", ".invoice-summary"] },
          html2canvas: {
            scale: safeScale,
            useCORS: true,
            allowTaint: false,
            backgroundColor: "#ffffff",
            logging: false,
            scrollY: 0,
            scrollX: 0
          },
          jsPDF: isReceipt
            ? { unit: "mm", format: "a5", orientation: "landscape" }
            : { unit: "mm", format: "a4", orientation: isWideReport ? "landscape" : "portrait" }
    };

    let finished = false;
    const cleanup = () => {
      try { clone.remove(); } catch (e) {}
    };

    const safetyTimer = setTimeout(() => {
      if (!finished) {
        cleanup();
        MedHub.safeWarn("PDF generation timeout, opening print preview");
        window.print();
      }
    }, 20000);

    html2pdf().set(opt).from(clone).save().then(() => {
      finished = true;
      clearTimeout(safetyTimer);
      cleanup();
      MedHub.toast(`PDF downloaded: ${fileName}.pdf`, "success");
    }).catch(() => {
      finished = true;
      clearTimeout(safetyTimer);
      cleanup();
      MedHub.safeWarn("PDF export fallback");
      MedHub.toast("Opening print dialog...", "warning");
      window.print();
    });
  } else {
    window.print();
  }
};

// 10. KEYBOARD ENTER AUTO-SWITCHING ACROSS FORM INPUTS & SELECTS
MedHub.enableEnterNavigation = function (containerEl, options = {}) {
  if (!containerEl) return;

  const isFieldVisible = (el) => {
    if (!el || el.disabled || el.readOnly) return false;
    const tag = (el.tagName || "").toUpperCase();
    if (tag === "INPUT") {
      const t = (el.type || "text").toLowerCase();
      if (["hidden", "submit", "button", "reset", "image"].includes(t)) return false;
    } else if (tag !== "SELECT") {
      return false;
    }
    if (!options.includeQuickAdd && el.closest && el.closest(".inline-quick-add")) return false;
    let cur = el;
    while (cur && cur !== containerEl) {
      if (cur.style && cur.style.display === "none") return false;
      cur = cur.parentElement;
    }
    return true;
  };

  const getFocusableFields = () => {
    return Array.from(containerEl.querySelectorAll("input, select")).filter(isFieldVisible);
  };

  const focusField = (el) => {
    if (!el) return;
    el.focus();
    if (typeof el.select === "function" && (el.tagName || "").toUpperCase() === "INPUT") {
      try { el.select(); } catch (e) {}
    }
  };

  containerEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.keyCode !== 13) return;
    if (e.isComposing) return;

    const target = e.target;
    if (!target) return;
    const tag = (target.tagName || "").toUpperCase();
    if (tag === "TEXTAREA" || tag === "BUTTON") return;
    if (tag === "INPUT" && ["submit", "button", "reset"].includes((target.type || "").toLowerCase())) return;
    if (!options.includeQuickAdd && target.closest && target.closest(".inline-quick-add")) return;

    if (typeof options.onEnter === "function") {
      const handled = options.onEnter(target, e, { focusField, getFocusableFields });
      if (handled === true) return;
    }

    const fields = getFocusableFields();
    const idx = fields.indexOf(target);
    if (idx === -1) return;

    e.preventDefault();
    e.stopPropagation();

    if (e.shiftKey) {
      if (idx > 0) focusField(fields[idx - 1]);
      return;
    }

    if (idx + 1 < fields.length) {
      focusField(fields[idx + 1]);
    } else if (options.focusSubmitOnLast) {
      const submitBtn = containerEl.querySelector('button[type="submit"], input[type="submit"]');
      submitBtn?.focus();
    } else if (options.submitOnLast !== false) {
      if (typeof containerEl.requestSubmit === "function") {
        containerEl.requestSubmit();
      } else {
        containerEl.querySelector('button[type="submit"]')?.click();
      }
    }
  });

  if (options.autoFocusFirst) {
    setTimeout(() => {
      const fields = getFocusableFields();
      if (fields.length > 0) focusField(fields[0]);
    }, 30);
  }
};

// 11. SECURITY SECRET HASHER & CUSTOM WEBSITE IN-APP CONFIRM / PROMPT / ALERT MODALS
MedHub.hashSecuritySecret = function (secret) {
  const raw = String(secret || "");
  if (!raw) return "";
  const input = "medhub_sec_v1|" + raw + "|" + raw.length;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < input.length; i++) {
      const c = input.charCodeAt(i) ^ (round * 31 + i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ ((c << 3) | (i & 7)), 0x85ebca6b) >>> 0;
      h3 = Math.imul(h3 ^ (c + round * 17), 0xc2b2ae35) >>> 0;
      h4 = Math.imul(h4 ^ (h1 ^ h2 ^ h3), 0x27d4eb2f) >>> 0;
    }
  }
  const toHex = (n) => n.toString(16).padStart(8, "0");
  return "sec1:" + toHex(h1) + toHex(h2) + toHex(h3) + toHex(h4);
};

MedHub._openDialog = function ({ mode = "confirm", title = "Confirm Action", message = "", defaultValue = "", confirmText = "Confirm", cancelText = "Cancel", danger = false, inputType = "text", placeholder = "", icon = "" } = {}) {
  return new Promise((resolve) => {
    const existing = document.getElementById("medhub-dialog-overlay");
    if (existing) existing.remove();

    const escapeHtml = (str) => String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

    const headerIcon = icon || (danger ? "🗑️" : (mode === "prompt" ? (inputType === "password" ? "🔒" : "💳") : "💬"));

    const overlay = document.createElement("div");
    overlay.id = "medhub-dialog-overlay";
    overlay.className = "medhub-dialog-overlay";
    overlay.innerHTML = `
      <div class="medhub-dialog-card" role="dialog" aria-modal="true">
        <div class="medhub-dialog-head ${danger ? "is-danger" : ""}">
          <span class="medhub-dialog-icon">${escapeHtml(headerIcon)}</span>
          <h3 class="medhub-dialog-title">${escapeHtml(title)}</h3>
          <button type="button" class="medhub-dialog-close" id="medhub-dlg-x" aria-label="Close">✕</button>
        </div>
        <div class="medhub-dialog-body">
          <p class="medhub-dialog-msg">${escapeHtml(message)}</p>
          ${mode === "prompt" ? (
            inputType === "password" ? `
              <div class="medhub-dialog-input-wrap">
                <input type="password" id="medhub-dlg-input" class="medhub-dialog-input medhub-dialog-input-pwd" value="${escapeHtml(defaultValue)}" placeholder="${escapeHtml(placeholder)}" autocomplete="new-password" />
                <button type="button" id="medhub-dlg-eye" class="medhub-dialog-eye" aria-label="Show password" title="Show/Hide Password">👁️</button>
              </div>
            ` : `
              <input type="${escapeHtml(inputType || "text")}" id="medhub-dlg-input" class="medhub-dialog-input" value="${escapeHtml(defaultValue)}" placeholder="${escapeHtml(placeholder)}" />
            `
          ) : ""}
        </div>
        <div class="medhub-dialog-footer">
          ${mode !== "alert" ? `<button type="button" class="medhub-dlg-btn medhub-dlg-cancel" id="medhub-dlg-cancel">${escapeHtml(cancelText)}</button>` : ""}
          <button type="button" class="medhub-dlg-btn ${danger ? "medhub-dlg-danger" : "medhub-dlg-primary"}" id="medhub-dlg-ok">${escapeHtml(confirmText)}</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const inputEl = document.getElementById("medhub-dlg-input");
    const eyeBtn = document.getElementById("medhub-dlg-eye");
    const okBtn = document.getElementById("medhub-dlg-ok");
    const cancelBtn = document.getElementById("medhub-dlg-cancel");
    const closeBtn = document.getElementById("medhub-dlg-x");

    if (eyeBtn && inputEl) {
      eyeBtn.addEventListener("click", () => {
        const show = inputEl.type === "password";
        inputEl.type = show ? "text" : "password";
        eyeBtn.textContent = show ? "🙈" : "👁️";
        eyeBtn.setAttribute("aria-label", show ? "Hide password" : "Show password");
        inputEl.focus();
      });
    }

    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("keydown", onKeyDown, true);
      overlay.remove();
      resolve(val);
    };

    const onConfirm = () => {
      if (mode === "prompt") finish(inputEl ? inputEl.value : "");
      else if (mode === "alert") finish(undefined);
      else finish(true);
    };

    const onCancel = () => {
      if (mode === "prompt") finish(null);
      else if (mode === "alert") finish(undefined);
      else finish(false);
    };

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      } else if (e.key === "Enter") {
        if (document.activeElement === cancelBtn) {
          e.preventDefault();
          e.stopPropagation();
          onCancel();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onConfirm();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    okBtn?.addEventListener("click", onConfirm);
    cancelBtn?.addEventListener("click", onCancel);
    closeBtn?.addEventListener("click", onCancel);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) onCancel();
    });

    setTimeout(() => {
      if (inputEl) {
        inputEl.focus();
        inputEl.select();
      } else {
        okBtn?.focus();
      }
    }, 20);
  });
};

MedHub.confirm = function (message, options = {}) {
  const isDelete = /delete|remove|clear|permanently/i.test(String(message || ""));
  return MedHub._openDialog({
    mode: "confirm",
    title: options.title || (isDelete ? "Confirm Delete" : "Confirm Action"),
    message,
    confirmText: options.confirmText || (isDelete ? "Yes, Delete" : "Confirm"),
    cancelText: options.cancelText || "Cancel",
    danger: options.danger !== undefined ? options.danger : isDelete
  });
};

MedHub.prompt = function (message, defaultValue = "", options = {}) {
  return MedHub._openDialog({
    mode: "prompt",
    title: options.title || "Enter Details",
    message,
    defaultValue,
    confirmText: options.confirmText || "Submit",
    cancelText: options.cancelText || "Cancel",
    danger: Boolean(options.danger),
    inputType: options.type || "text",
    placeholder: options.placeholder || "",
    icon: options.icon || ""
  });
};

MedHub.alert = function (message, options = {}) {
  return MedHub._openDialog({
    mode: "alert",
    title: options.title || "Notice",
    message,
    confirmText: options.confirmText || "OK",
    danger: Boolean(options.danger)
  });
};

MedHub.LOW_STOCK_THRESHOLD_PACKS = 1;

MedHub.computeStockStatus = function (availableQty) {
  const qty = Number(availableQty) || 0;
  if (qty <= 0) return "out";
  if (qty <= MedHub.LOW_STOCK_THRESHOLD_PACKS) return "low";
  return "in";
};

MedHub.inferMedicineCategory = function (name, availableCategories = []) {
  const raw = String(name || "").trim();
  if (!raw) return "";

  let canonical = "";
  if (/\b(drop|drops|drp|eye\s*drop|ear\s*drop|nasal\s*drop)\b/i.test(raw)) {
    canonical = "Drops";
  } else if (/\b(syp|syrup|susp|suspension|elixir|tonic|oral\s*sol|solution|liq|liquid)\b/i.test(raw) || /\b\d+\s*ml\b/i.test(raw)) {
    if (/\b(inj|injection|iv|infusion|vial|amp)\b/i.test(raw)) canonical = "Injection";
    else canonical = "Syrup";
  } else if (/\b(cap|caps|capsule|capsules|softgel)\b/i.test(raw)) {
    canonical = "Capsule";
  } else if (/\b(inj|injection|iv|infusion|vial|amp|ampoule)\b/i.test(raw)) {
    canonical = "Injection";
  } else if (/\b(oint|ointment|cream|crm|gel|lotion|balm|paste|liniment)\b/i.test(raw)) {
    canonical = "Ointment / Cream";
  } else if (/\b(powder|pwd|sachet|granules|ors)\b/i.test(raw)) {
    canonical = "Powder / Sachet";
  } else if (/\b(spray|inhaler|rotacap|resp|respule|nasal)\b/i.test(raw)) {
    canonical = "Inhaler / Spray";
  } else if (/\b(soap|wash|shampoo|bandage|gauze|syringe|mask|gloves|surgical)\b/i.test(raw)) {
    canonical = "Surgical / Care";
  } else if (/\b(tab|tabs|tablet|tablets|dt|md|sr|er|cr|xl|pr)\b/i.test(raw)) {
    canonical = "Tablet";
  } else {
    return "";
  }

  const list = Array.isArray(availableCategories) && availableCategories.length
    ? availableCategories
    : (MedHub.state?.categories || []);
  const names = list.map(c => (typeof c === "string" ? c : c?.name)).filter(Boolean);
  const lowerCan = canonical.toLowerCase();
  const exact = names.find(n => n.toLowerCase() === lowerCan);
  if (exact) return exact;
  const fuzzy = names.find(n =>
    n.toLowerCase().includes(lowerCan.split("/")[0].trim()) ||
    lowerCan.includes(n.toLowerCase())
  );
  return fuzzy || canonical;
};

MedHub.getUnitLabels = function (medOrCategory, maybeName = "") {
  const catRaw = (medOrCategory && typeof medOrCategory === "object")
    ? String(medOrCategory.category || "")
    : String(medOrCategory || "");
  const nameRaw = (medOrCategory && typeof medOrCategory === "object")
    ? String(medOrCategory.name || "")
    : String(maybeName || "");
  const inferred = (!catRaw || catRaw.toLowerCase() === "tablet")
    ? (MedHub.inferMedicineCategory(nameRaw) || catRaw)
    : catRaw;
  const key = `${inferred} ${catRaw}`.toLowerCase();

  if (key.includes("drop") || key.includes("syrup") || key.includes("susp") || key.includes("liquid") || key.includes("tonic")) {
    return { singular: "btl", plural: "btls", packUnit: "btl/pk", modalUnit: "Bottles/Units" };
  }
  if (key.includes("capsul")) {
    return { singular: "cap", plural: "caps", packUnit: "caps/pk", modalUnit: "Capsules/Units" };
  }
  if (key.includes("oint") || key.includes("cream") || key.includes("gel") || key.includes("lotion") || key.includes("tube")) {
    return { singular: "tube", plural: "tubes", packUnit: "tube/pk", modalUnit: "Tubes/Units" };
  }
  if (key.includes("inj") || key.includes("vial")) {
    return { singular: "vial", plural: "vials", packUnit: "vial/pk", modalUnit: "Vials/Units" };
  }
  if (key.includes("powder") || key.includes("sachet")) {
    return { singular: "sach", plural: "sach", packUnit: "sach/pk", modalUnit: "Sachets/Units" };
  }
  if (key.includes("spray") || key.includes("inhaler")) {
    return { singular: "pc", plural: "pcs", packUnit: "pcs/pk", modalUnit: "Units/Pack" };
  }
  if (key.includes("surg") || key.includes("soap") || key.includes("wash")) {
    return { singular: "pc", plural: "pcs", packUnit: "pcs/pk", modalUnit: "Pieces/Units" };
  }
  return { singular: "tab", plural: "tabs", packUnit: "tabs/pk", modalUnit: "Tablets/Units" };
};

MedHub.formatCleanQtyNum = function (num) {
  const n = Number(num) || 0;
  if (Math.abs(n) < 1e-6) return "0";
  const rounded = Math.round(n);
  if (Math.abs(n - rounded) < 0.005) return String(rounded);
  return String(Number(n.toFixed(2)));
};

MedHub.convertUnitsToPacks = function (unitsQty, packStr = "1x10") {
  const units = Math.max(0, Number(unitsQty) || 0);
  const pInfo = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
  const unitsPerPack = Math.max(1, Number(pInfo.unitsPerPack) || 1);
  return Number((units / unitsPerPack).toFixed(4));
};

MedHub.convertPacksToUnits = function (packsQty, packStr = "1x10") {
  const packs = Math.max(0, Number(packsQty) || 0);
  const pInfo = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
  const unitsPerPack = Math.max(1, Number(pInfo.unitsPerPack) || 1);
  const raw = packs * unitsPerPack;
  const rounded = Math.round(raw);
  return Math.abs(raw - rounded) < 0.01 ? rounded : Number(raw.toFixed(2));
};

MedHub.splitUnitsToPackAndRem = function (totalUnitsRaw, packStr = "1x10") {
  const pInfo = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
  const unitsPerPack = Math.max(1, Number(pInfo.unitsPerPack) || 1);
  const rawUnits = Math.max(0, Number(totalUnitsRaw) || 0);
  const nearInt = Math.round(rawUnits);
  const totalUnits = Math.abs(rawUnits - nearInt) < 0.01 ? nearInt : Number(rawUnits.toFixed(2));

  if (unitsPerPack <= 1) {
    const packs = Math.floor(totalUnits + 1e-6);
    const rem = Number((totalUnits - packs).toFixed(2));
    return {
      unitsPerPack: 1,
      packs,
      remUnits: rem > 0.005 ? rem : 0,
      totalUnits,
      totalPacks: Number(totalUnits.toFixed(4))
    };
  }

  let packs = Math.floor((totalUnits + 1e-6) / unitsPerPack);
  let remUnits = Number((totalUnits - packs * unitsPerPack).toFixed(2));
  const remInt = Math.round(remUnits);
  if (Math.abs(remUnits - remInt) < 0.01) remUnits = remInt;
  if (remUnits >= unitsPerPack) {
    packs += Math.floor(remUnits / unitsPerPack);
    remUnits = Number((remUnits % unitsPerPack).toFixed(2));
  }
  return {
    unitsPerPack,
    packs,
    remUnits: remUnits > 0.005 ? remUnits : 0,
    totalUnits,
    totalPacks: Number((totalUnits / unitsPerPack).toFixed(4))
  };
};

// Intelligent tablet-wise quantity formatter:
// - Below 1 pack: "5 tabs"
// - Exact packs: "2 pk (20 tabs)" (or "2 pk" compact)
// - Above 1 pack with remainder: "14 tabs (1 pk + 4 tabs)" (and compactText: "1 pk + 4 tabs")
// - Single-unit items (1x1 Syrup/Drops): "2 btls"
MedHub.formatUnitBreakdown = function (unitsRaw, packStr = "1x10", medOrCat = "") {
  const split = MedHub.splitUnitsToPackAndRem(unitsRaw, packStr);
  const labels = MedHub.getUnitLabels(medOrCat);
  const fmt = MedHub.formatCleanQtyNum;
  const word = (n) => (Math.abs((Number(n) || 0) - 1) < 1e-6 ? labels.singular : labels.plural);
  const totalStr = `${fmt(split.totalUnits)} ${word(split.totalUnits)}`;

  if (split.unitsPerPack <= 1) {
    return {
      ...split,
      labels,
      primaryText: totalStr,
      packBreakdown: totalStr,
      compactText: totalStr,
      shortText: totalStr,
      detailText: totalStr
    };
  }

  if (split.totalUnits <= 0) {
    return {
      ...split,
      labels,
      primaryText: `0 ${labels.plural}`,
      packBreakdown: "",
      compactText: `0 ${labels.plural}`,
      shortText: `0 ${labels.plural}`,
      detailText: `0 ${labels.plural}`
    };
  }

  if (split.packs === 0) {
    const onlyUnits = `${fmt(split.remUnits)} ${word(split.remUnits)}`;
    return {
      ...split,
      labels,
      primaryText: onlyUnits,
      packBreakdown: onlyUnits,
      compactText: onlyUnits,
      shortText: onlyUnits,
      detailText: onlyUnits
    };
  }

  if (split.remUnits <= 0) {
    const pkOnly = `${split.packs} pk`;
    const pkAndTabs = `${split.packs} pk (${totalStr})`;
    return {
      ...split,
      labels,
      primaryText: totalStr,
      packBreakdown: pkOnly,
      compactText: pkOnly,
      shortText: pkAndTabs,
      detailText: `${totalStr} (${pkOnly})`
    };
  }

  const pkPlusRem = `${split.packs} pk + ${fmt(split.remUnits)} ${word(split.remUnits)}`;
  return {
    ...split,
    labels,
    primaryText: totalStr,
    packBreakdown: pkPlusRem,
    compactText: pkPlusRem,
    shortText: `${totalStr} (${pkPlusRem})`,
    detailText: `${totalStr} (${pkPlusRem})`
  };
};

MedHub.formatPackStockSmart = function (totalPacks, packStr = "1x10", medOrCat = "") {
  const totalUnits = MedHub.convertPacksToUnits(totalPacks, packStr);
  return MedHub.formatUnitBreakdown(totalUnits, packStr, medOrCat);
};

MedHub.renderSecurityLockedPanel = function ({
  title = "Details Locked by Security PIN",
  message = "Full medicine, pricing, invoice, and financial details are hidden while Security Lock is active. Enter your Security PIN once to unlock full details.",
  metaBadge = "",
  buttonId = "btn-unlock-locked-panel",
  buttonLabel = "🔒 Enter PIN to Show Full Details"
} = {}) {
  const esc = (s) => String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  return `
    <div class="security-locked-gate">
      <div class="security-locked-gate-icon">🔒</div>
      ${metaBadge ? `<div class="security-locked-gate-meta">${esc(metaBadge)}</div>` : ""}
      <h3 class="security-locked-gate-title">${esc(title)}</h3>
      <p class="security-locked-gate-desc">${esc(message)}</p>
      <button type="button" class="btn-primary" id="${esc(buttonId)}">
        ${esc(buttonLabel)}
      </button>
    </div>
  `;
};
