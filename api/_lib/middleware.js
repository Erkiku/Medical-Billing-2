// ============================================================================
// api/_lib/middleware.js
// Shared Vercel Serverless Middleware Core (Zero External Dependencies)
// Provides CORS, Method Guard, Store Scope Context, Safe JSON Parsing,
// PostgREST Supabase Helper, Timing Headers & Zero-Data-Loss Error Handling.
// Note: Underscore prefix (_lib) prevents Vercel from counting this as a function.
// ============================================================================

const DEFAULT_SUPABASE_URL = "https://vmeelrdhkedcnzdkhrgg.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_cCP_WY3MxQ9T2nCTJtl0BA_n4j3dpKR";

function getSupabaseEnv() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  ).replace(/\/+$/, "");

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_ANON_KEY
  ).trim();

  return {
    url,
    key: (serviceKey || anonKey).trim(),
    hasEnvConfigured: Boolean(
      (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL) &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY)
    )
  };
}

function isUuid(val) {
  return typeof val === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

function normalizeDateForPg(val) {
  if (!val || val === "—") return null;
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
  const mY = s.match(/^(\d{2})\/(\d{2,4})$/);
  if (mY) {
    const yy = mY[2].length === 2 ? `20${mY[2]}` : mY[2];
    return `${yy}-${mY[1]}-01`;
  }
  return null;
}

function parseJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch (e) {
      return {};
    }
  }
  return {};
}

function isSchemaError(err) {
  if (!err) return false;
  const status = Number(err.status || 0);
  const code = String(err.code || "");
  const msg = String(err.message || err.details || "").toLowerCase();
  return (
    status === 400 ||
    status === 404 ||
    code.startsWith("PGRST") ||
    code === "42703" ||
    code === "42883" ||
    msg.includes("column") ||
    msg.includes("does not exist") ||
    msg.includes("could not find") ||
    msg.includes("schema cache")
  );
}

async function sbFetch(tableOrRpc, opts = {}) {
  const { url, key } = getSupabaseEnv();
  const method = (opts.method || "GET").toUpperCase();
  const params = new URLSearchParams();
  if (opts.params && typeof opts.params === "object") {
    for (const [k, v] of Object.entries(opts.params)) {
      if (v !== undefined && v !== null && v !== "") {
        params.append(k, String(v));
      }
    }
  }
  const qs = params.toString();
  const endpoint = opts.isRpc
    ? `${url}/rest/v1/rpc/${tableOrRpc}${qs ? `?${qs}` : ""}`
    : `${url}/rest/v1/${tableOrRpc}${qs ? `?${qs}` : ""}`;

  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json"
  };
  if (opts.prefer) headers.Prefer = opts.prefer;
  else if (["POST", "PATCH", "PUT"].includes(method)) {
    headers.Prefer = "return=representation";
  }

  const fetchOpts = { method, headers };
  if (opts.body !== undefined && method !== "GET" && method !== "HEAD") {
    fetchOpts.body = JSON.stringify(opts.body);
  }

  const res = await fetch(endpoint, fetchOpts);
  const rawText = await res.text();
  let parsed = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      parsed = rawText;
    }
  }
  if (!res.ok) {
    const errObj = typeof parsed === "object" && parsed !== null
      ? { ...parsed, status: res.status }
      : { message: String(parsed || res.statusText || "Supabase request failed"), status: res.status };
    return { data: null, error: errObj };
  }
  return { data: parsed, error: null };
}

async function sbQueryByStore(table, queryParams, storeId) {
  if (storeId) {
    const withStore = { ...queryParams };
    if (Number(storeId) === 1) {
      withStore.or = "(store_id.eq.1,store_id.is.null)";
    } else {
      withStore.store_id = `eq.${storeId}`;
    }
    const res = await sbFetch(table, { method: "GET", params: withStore });
    if (!res.error) return res;
    if (!isSchemaError(res.error)) return res;
  }
  return await sbFetch(table, { method: "GET", params: queryParams });
}

function setStandardHeaders(res, sectionName, allowedMethods, cacheControl) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", `${allowedMethods.join(", ")}, OPTIONS`);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Store-Id, X-User-Email, X-Middleware-Section, X-Requested-With");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Middleware-Section", sectionName);
  res.setHeader("Cache-Control", cacheControl || "no-store");
}

function withSectionMiddleware(sectionName, optionsOrHandler, maybeHandler) {
  const options = typeof optionsOrHandler === "function" ? {} : (optionsOrHandler || {});
  const handler = typeof optionsOrHandler === "function" ? optionsOrHandler : maybeHandler;
  const allowedMethods = Array.isArray(options.methods) && options.methods.length
    ? options.methods.map(m => m.toUpperCase())
    : ["GET", "POST", "PUT", "PATCH", "DELETE"];

  return async function sectionMiddlewareEntry(req, res) {
    const t0 = Date.now();
    const method = String(req.method || "GET").toUpperCase();
    const cacheHdr = method === "GET" ? (options.cacheControl || "no-store") : "no-store";
    setStandardHeaders(res, sectionName, allowedMethods, cacheHdr);

    if (method === "OPTIONS") {
      return res.status(200).end();
    }

    if (!allowedMethods.includes(method)) {
      return res.status(405).json({
        ok: false,
        middleware: sectionName,
        error: `Method ${method} not allowed`
      });
    }

    try {
      const body = parseJsonBody(req);
      const query = req.query || {};
      const rawStoreId = req.headers?.["x-store-id"] || query.store_id || body.store_id || "";
      const nStore = Number(rawStoreId);
      const storeId = Number.isInteger(nStore) && nStore > 0 ? nStore : null;
      const userEmail = String(req.headers?.["x-user-email"] || query.user_email || body.user_email || "").trim().toLowerCase();

      const ctx = {
        section: sectionName,
        method,
        storeId,
        userEmail,
        query,
        body,
        sbFetch,
        sbQueryByStore,
        isUuid,
        normalizeDateForPg,
        isSchemaError
      };

      const result = await handler(ctx, req, res);
      if (res.writableEnded) return;

      const elapsed = Date.now() - t0;
      res.setHeader("X-Middleware-Time-Ms", String(elapsed));
      return res.status(200).json({
        ok: true,
        middleware: sectionName,
        elapsedMs: elapsed,
        ...result
      });
    } catch (err) {
      const elapsed = Date.now() - t0;
      res.setHeader("X-Middleware-Time-Ms", String(elapsed));
      return res.status(500).json({
        ok: false,
        middleware: sectionName,
        retryable: true,
        error: String(err?.message || "Middleware processing error").slice(0, 200)
      });
    }
  };
}

module.exports = {
  withSectionMiddleware,
  sbFetch,
  sbQueryByStore,
  isUuid,
  normalizeDateForPg,
  isSchemaError,
  getSupabaseEnv
};
