// ============================================================================
// api/subscription.js — Store Subscription Payment & Auto-Credential Provisioning
// Supports live Razorpay (Orders API + HMAC-SHA256 verification -> instant active login)
// and Verified UPI UTR intake (pending Master Admin verification, zero unverified access).
// Zero external dependencies (Node built-in crypto + fetch + Supabase PostgREST).
// ============================================================================
const crypto = require("crypto");
const { sbFetch } = require("./_lib/middleware");

const PLAN_CATALOG = {
  retail: {
    id: "retail",
    name: "Retail Chemist",
    tag: "COST-EFFECTIVE",
    monthly: 199,
    yearly: 1999
  },
  clinic_store: {
    id: "clinic_store",
    name: "Clinic + Store Pro",
    tag: "MOST POPULAR",
    monthly: 299,
    yearly: 2999
  }
};

function safeParseBody(req) {
  if (req?.body && typeof req.body === "object") return req.body;
  if (typeof req?.body === "string" && req.body.trim()) {
    try { return JSON.parse(req.body); } catch (e) { return {}; }
  }
  return {};
}

function getOrderIntegritySecret() {
  return (
    process.env.SUBSCRIPTION_ORDER_SECRET ||
    process.env.RAZORPAY_KEY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VERCEL_PROJECT_ID ||
    "mededuhub_server_hmac_key"
  );
}

function signOrderToken(orderId, planId, cycle, amountInr) {
  return crypto
    .createHmac("sha256", getOrderIntegritySecret())
    .update(`${orderId}|${planId}|${cycle}|${amountInr}`)
    .digest("hex");
}

function timingSafeHexEqual(a, b) {
  const sa = String(a || "").trim().toLowerCase();
  const sb = String(b || "").trim().toLowerCase();
  if (!sa || sa.length !== sb.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(sa, "utf8"), Buffer.from(sb, "utf8"));
  } catch (e) {
    return false;
  }
}

function isPlausibleUpiUtr(utr) {
  const clean = String(utr || "").trim();
  if (!/^\d{12}$/.test(clean)) return false;
  if (/^(\d)\1{11}$/.test(clean)) return false;
  if (clean === "123456789012" || clean === "012345678901" || clean === "987654321098") return false;
  return true;
}

function slugifyStoreUsername(storeName) {
  const base = String(storeName || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 14);
  return base.length >= 3 ? base : `medstore${base}`;
}

function generateStrongStorePassword() {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const syms = "@#$";
  const pick = (pool) => pool[crypto.randomInt(0, pool.length)];
  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(syms),
    pick(digits),
    pick(digits),
    pick(digits),
    pick(digits)
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join("");
}

async function resolveUniqueUsername(storeName, requestedEmail) {
  const baseSlug = slugifyStoreUsername(storeName);
  const existingRes = await sbFetch("authorized_users", {
    method: "GET",
    params: { select: "username,email", limit: "500" }
  });
  const rows = Array.isArray(existingRes.data) ? existingRes.data : [];
  const takenUsernames = new Set(rows.map(r => String(r.username || "").trim().toLowerCase()).filter(Boolean));
  const takenEmails = new Set(rows.map(r => String(r.email || "").trim().toLowerCase()).filter(Boolean));

  let username = baseSlug;
  if (takenUsernames.has(username)) {
    for (let attempt = 0; attempt < 25; attempt++) {
      const suffix = crypto.randomInt(10, 999);
      const candidate = `${baseSlug.slice(0, 11)}_${suffix}`;
      if (!takenUsernames.has(candidate)) {
        username = candidate;
        break;
      }
    }
  }

  let email = String(requestedEmail || "").trim().toLowerCase();
  if (!email || takenEmails.has(email)) {
    email = `${username}@mededuhub.com`;
    if (takenEmails.has(email)) {
      email = `${username}.${crypto.randomInt(10, 99)}@mededuhub.com`;
    }
  }

  return { username, email };
}

async function isUtrAlreadySubmitted(utr) {
  const existing = await sbFetch("store_settings", {
    method: "GET",
    params: { select: "id,tagline", tagline: `ilike.*UTR:${utr}*`, limit: "1" }
  });
  return Array.isArray(existing.data) && existing.data.length > 0;
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const keyId = String(process.env.RAZORPAY_KEY_ID || "").trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || "").trim();
  const razorpayEnabled = Boolean(keyId && keySecret);
  const platformPayeeName = String(process.env.PLATFORM_PAYEE_NAME || "MediCare Pharma OS").trim();

  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      razorpayEnabled,
      razorpayKeyId: razorpayEnabled ? keyId : "",
      platformPayeeName,
      plans: Object.values(PLAN_CATALOG)
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const body = safeParseBody(req);
  const action = String(body.action || "").trim().toLowerCase();
  const plan = PLAN_CATALOG[String(body.planId || "").trim()];
  const cycle = String(body.cycle || "yearly").trim().toLowerCase() === "monthly" ? "monthly" : "yearly";

  if (!plan) {
    return res.status(400).json({ ok: false, error: "Invalid subscription plan selected" });
  }

  const amountInr = cycle === "yearly" ? plan.yearly : plan.monthly;
  const amountPaise = amountInr * 100;

  if (action === "create_order") {
    const storeName = String(body.storeName || "").trim();
    const pharmacistName = String(body.pharmacistName || "").trim();
    const phone = String(body.phone || "").replace(/\D/g, "").slice(-10);

    if (storeName.length < 2 || pharmacistName.length < 2) {
      return res.status(400).json({ ok: false, error: "Store Name and Pharmacist Name are required" });
    }
    if (!/^[0-9]{10}$/.test(phone)) {
      return res.status(400).json({ ok: false, error: "Please enter a valid 10-digit mobile number" });
    }

    const receipt = `MED-${Date.now().toString(36).toUpperCase()}`;

    if (razorpayEnabled) {
      try {
        const authHeader = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
        const rzpResp = await fetch("https://api.razorpay.com/v1/orders", {
          method: "POST",
          headers: {
            Authorization: authHeader,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: "INR",
            receipt,
            notes: {
              plan_id: plan.id,
              cycle,
              store_name: storeName,
              phone
            }
          })
        });
        const rzpData = await rzpResp.json();
        if (!rzpResp.ok || !rzpData || !rzpData.id) {
          return res.status(502).json({
            ok: false,
            error: rzpData?.error?.description || "Unable to create Razorpay payment order"
          });
        }
        return res.status(200).json({
          ok: true,
          mode: "razorpay",
          keyId,
          orderId: rzpData.id,
          orderToken: signOrderToken(rzpData.id, plan.id, cycle, amountInr),
          receipt,
          amountInr,
          amountPaise,
          currency: "INR",
          planId: plan.id,
          planName: plan.name,
          cycle
        });
      } catch (err) {
        return res.status(502).json({ ok: false, error: "Razorpay gateway error: " + (err?.message || "network error") });
      }
    }

    const orderId = `MEDORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomInt(100, 999)}`;
    return res.status(200).json({
      ok: true,
      mode: "upi_qr",
      keyId: "",
      orderId,
      orderToken: signOrderToken(orderId, plan.id, cycle, amountInr),
      receipt,
      amountInr,
      amountPaise,
      currency: "INR",
      platformPayeeName,
      planId: plan.id,
      planName: plan.name,
      cycle
    });
  }

  if (action === "confirm_and_provision") {
    const orderId = String(body.orderId || "").trim();
    const orderToken = String(body.orderToken || "").trim();
    const expectedToken = signOrderToken(orderId, plan.id, cycle, amountInr);
    if (!orderId || !timingSafeHexEqual(orderToken, expectedToken)) {
      return res.status(400).json({ ok: false, error: "Invalid or expired subscription order token" });
    }

    let verifiedPaymentRef = "";
    let paymentMethod = String(body.paymentMethod || "").trim().toLowerCase();
    let instantActivate = false;

    if (razorpayEnabled) {
      const rzpOrderId = String(body.razorpay_order_id || "").trim();
      const rzpPaymentId = String(body.razorpay_payment_id || "").trim();
      const rzpSignature = String(body.razorpay_signature || "").trim();
      if (!rzpOrderId || !rzpPaymentId || !rzpSignature || rzpOrderId !== orderId) {
        return res.status(400).json({ ok: false, error: "Incomplete Razorpay payment verification payload" });
      }
      const expectedSig = crypto
        .createHmac("sha256", keySecret)
        .update(`${rzpOrderId}|${rzpPaymentId}`)
        .digest("hex");
      if (!timingSafeHexEqual(rzpSignature, expectedSig)) {
        return res.status(400).json({ ok: false, error: "Payment signature verification failed. Store was not activated." });
      }
      verifiedPaymentRef = rzpPaymentId;
      paymentMethod = "razorpay";
      instantActivate = true;
    } else if (paymentMethod === "upi_utr") {
      const utr = String(body.paymentRef || "").trim();
      if (!isPlausibleUpiUtr(utr)) {
        return res.status(400).json({ ok: false, error: "Please enter your genuine 12-digit numeric UPI UTR / Transaction Reference Number" });
      }
      if (await isUtrAlreadySubmitted(utr)) {
        return res.status(409).json({ ok: false, error: "This UPI UTR reference has already been submitted for another order." });
      }
      verifiedPaymentRef = utr;
      instantActivate = false; // Strict security: manual UPI UTR awaits Master Admin verification before activation!
    } else {
      return res.status(400).json({ ok: false, error: "Verified payment confirmation is required" });
    }

    const storeDetails = body.storeDetails || {};
    const storeName = String(storeDetails.storeName || body.storeName || "").trim();
    const pharmacistName = String(storeDetails.pharmacistName || body.pharmacistName || "").trim() || storeName;
    const phone = String(storeDetails.phone || body.phone || "").replace(/\D/g, "").slice(-10);
    const address = String(storeDetails.address || "").trim() || "India";
    const dlNo = String(storeDetails.dlNo || "").trim();

    if (!storeName || !/^[0-9]{10}$/.test(phone)) {
      return res.status(400).json({ ok: false, error: "Valid Store Name and 10-digit Mobile are required" });
    }

    const { username, email } = await resolveUniqueUsername(storeName, storeDetails.email || "");
    const password = generateStrongStorePassword();
    const now = new Date();
    const validUntilDate = new Date(now.getTime() + (cycle === "yearly" ? 365 : 30) * 86400000);
    const validUntil = validUntilDate.toISOString();
    const accountStatus = instantActivate ? "active" : "pending";
    const refTag = paymentMethod === "upi_utr"
      ? `${plan.name} (${cycle === "yearly" ? "Annual" : "Monthly"}) • UTR:${verifiedPaymentRef}`
      : `${plan.name} (${cycle === "yearly" ? "Annual" : "Monthly"}) • RZP:${verifiedPaymentRef}`;

    const storeInsertPayload = {
      store_name: storeName,
      pharmacist_name: pharmacistName,
      user_email: email,
      phone,
      address,
      dl_no_20b: dlNo,
      drug_license_no: dlNo || "PENDING-DL",
      tagline: refTag,
      payee_name: storeName,
      bill_footer: "Medicines once sold cannot be returned. Get well soon!",
      bill_terms: "Medicines once sold cannot be returned. Get well soon!",
      status: accountStatus,
      updated_at: now.toISOString()
    };

    const storeRes = await sbFetch("store_settings", {
      method: "POST",
      body: storeInsertPayload
    });
    if (storeRes.error || !Array.isArray(storeRes.data) || !storeRes.data[0]?.id) {
      return res.status(502).json({
        ok: false,
        error: storeRes.error?.message || "Failed to provision store workspace in database"
      });
    }
    const createdStore = storeRes.data[0];

    const userInsertPayload = {
      username,
      email,
      password,
      full_name: pharmacistName,
      role: "admin",
      status: accountStatus,
      store_id: createdStore.id,
      store_name: storeName,
      updated_at: now.toISOString()
    };

    const userRes = await sbFetch("authorized_users", {
      method: "POST",
      body: userInsertPayload
    });
    if (userRes.error) {
      return res.status(502).json({
        ok: false,
        error: userRes.error?.message || "Store created, but failed to save authorized login credentials"
      });
    }

    if (!instantActivate) {
      // Security: Never expose an active usable password to an unverified client submission
      return res.status(200).json({
        ok: true,
        activated: false,
        pendingVerification: true,
        pendingSummary: {
          storeName,
          pharmacistName,
          username,
          email,
          phone,
          planId: plan.id,
          planName: plan.name,
          cycle,
          amountPaid: amountInr,
          paymentRef: verifiedPaymentRef,
          status: "pending",
          submittedAt: now.toISOString()
        }
      });
    }

    return res.status(200).json({
      ok: true,
      activated: true,
      pendingVerification: false,
      provisioned: {
        storeId: createdStore.id,
        storeName,
        pharmacistName,
        username,
        password,
        email,
        phone,
        address,
        dlNo,
        planId: plan.id,
        planName: plan.name,
        cycle,
        amountPaid: amountInr,
        paymentRef: verifiedPaymentRef,
        paymentMethod,
        issuedAt: now.toISOString(),
        validUntil
      }
    });
  }

  return res.status(400).json({ ok: false, error: "Unsupported subscription action" });
};
