// ============================================================================
// MedEduHub - Supabase & Data Access Layer (js/api.js)
// ============================================================================

window.MedHub = window.MedHub || {};

// In-Memory / Local Cache Fallbacks (Ensures zero downtime & works offline)
let mockStore = {
  store_name: "MedEdu Pharmacy",
  address: "Shop 4, Medical Plaza, Main Road, Mumbai - 400001",
  phone: "9876543210",
  gstin: "27ABCDE1234F1Z5",
  drug_license_no: "MH-20-DL-12345",
  bill_footer: "Medicines once sold cannot be returned. Get well soon!",
  show_gst_breakup: false,
};

let mockMedicines = [
  { id: "1", name: "Dolo 650 Tablet", generic_name: "Paracetamol", company: "Micro Labs Ltd", salt_composition: "Paracetamol 650mg", category: "Tablet", drug_schedule: "General (OTC / Non-Rx)", pack_size: "1x15", barcode: "8901234567890", purchase_price: 24.50, selling_rate: 33.00, mrp: 35.00, gst_percent: 12, reorder_level: 20, rack_location: "A-01", available_qty: 180, nearest_expiry: "2027-12-31", status: "in" },
  { id: "2", name: "Azithromycin 500mg", generic_name: "Azithromycin", company: "Sun Pharma", salt_composition: "Azithromycin 500mg", category: "Tablet", drug_schedule: "Schedule H", pack_size: "1x3", barcode: "8902345678901", purchase_price: 88.00, selling_rate: 119.00, mrp: 126.00, gst_percent: 12, reorder_level: 15, rack_location: "B-04", available_qty: 84, nearest_expiry: "2027-09-15", status: "in" },
  { id: "3", name: "Amoxicillin 250mg", generic_name: "Amoxicillin", company: "Aristo", salt_composition: "Amoxicillin Trihydrate 250mg", category: "Capsule", drug_schedule: "Schedule H", pack_size: "1x10", barcode: "8903456789012", purchase_price: 52.00, selling_rate: 70.00, mrp: 74.00, gst_percent: 12, reorder_level: 10, rack_location: "B-09", available_qty: 36, nearest_expiry: "2026-12-25", status: "in" },
  { id: "4", name: "Cetirizine 10mg", generic_name: "Cetirizine", company: "Dr. Reddy’s", salt_composition: "Cetirizine Dihydrochloride 10mg", category: "Tablet", drug_schedule: "General (OTC / Non-Rx)", pack_size: "1x10", barcode: "8904567890123", purchase_price: 21.00, selling_rate: 30.00, mrp: 32.00, gst_percent: 12, reorder_level: 10, rack_location: "C-02", available_qty: 7, nearest_expiry: "2026-11-30", status: "low" },
  { id: "5", name: "Pantoprazole 40mg", generic_name: "Pantoprazole", company: "Alkem", salt_composition: "Pantoprazole Sodium 40mg", category: "Tablet", drug_schedule: "Schedule H", pack_size: "1x10", barcode: "8905678901234", purchase_price: 64.00, selling_rate: 86.00, mrp: 92.00, gst_percent: 12, reorder_level: 15, rack_location: "C-11", available_qty: 0, nearest_expiry: "—", status: "out" },
  { id: "6", name: "Alprazolam 0.5mg", generic_name: "Alprazolam", company: "Torrent", salt_composition: "Alprazolam 0.5mg", category: "Tablet", drug_schedule: "Schedule H1", pack_size: "1x10", barcode: "8906789012345", purchase_price: 28.00, selling_rate: 42.00, mrp: 45.00, gst_percent: 12, reorder_level: 10, rack_location: "Lock-01", available_qty: 50, nearest_expiry: "2027-08-30", status: "in" }
];

let mockBatches = [
  { id: "b-101", medicine_id: "1", batch_no: "DL-650-01", expiry_date: "2027-12-31", purchase_price: 24.50, selling_price: 33.00, quantity: 180 },
  { id: "b-102", medicine_id: "2", batch_no: "AZ-500-11", expiry_date: "2027-09-15", purchase_price: 88.00, selling_price: 119.00, quantity: 84 },
  { id: "b-103", medicine_id: "3", batch_no: "AM-250-05", expiry_date: "2026-12-25", purchase_price: 52.00, selling_price: 70.00, quantity: 36 },
  { id: "b-104", medicine_id: "4", batch_no: "CT-010-02", expiry_date: "2026-11-30", purchase_price: 21.00, selling_price: 30.00, quantity: 7 },
  { id: "b-105", medicine_id: "6", batch_no: "ALP-05-99", expiry_date: "2027-08-30", purchase_price: 28.00, selling_price: 42.00, quantity: 50 }
];

let mockBills = [
  {
    id: "bill-001",
    bill_no: 101,
    bill_date: new Date().toISOString(),
    customer_name: "Ramesh Verma",
    customer_mobile: "9845123067",
    patient_address: "House 42, Civil Lines, Delhi",
    doctor_name: "Dr. Rajesh Sharma",
    doctor_hospital: "Apex City Hospital",
    subtotal: 330.00,
    discount: 0,
    grand_total: 330.00,
    paid_amount: 330.00,
    due_amount: 0,
    payment_status: "PAID",
    payment_mode: "UPI",
    is_cancelled: false,
    items: [
      { medicine_name: "Dolo 650 Tablet", batch_no: "DL-650-01", expiry_date: "2027-12-31", quantity: 10, rate: 33.00, line_total: 330.00, drug_schedule: "General (OTC / Non-Rx)" }
    ]
  }
];

let mockSuppliers = [
  { id: "sup-1", name: "Sun Pharma Distributors", phone: "9811223344", gstin: "27AABCS1429B1Z1", dl_no: "MH-MZ2-102938", address: "Bhiwandi Pharma Hub, Thane", balance: 0.00 },
  { id: "sup-2", name: "Cipla Care Logistics", phone: "9822334455", gstin: "27AABCC1234F1Z9", dl_no: "MH-MZ2-203948", address: "Kurla West, Mumbai", balance: 14500.00 },
  { id: "sup-3", name: "Abbott Healthcare Depot", phone: "9833445566", gstin: "27AABCA5678G1Z2", dl_no: "MH-MZ2-304958", address: "Andheri East, Mumbai", balance: 0.00 }
];

let mockPurchases = [
  { id: "pur-1", invoice_no: "INV-2026-901", supplier_name: "Sun Pharma Distributors", purchase_date: new Date().toISOString().slice(0, 10), total_amount: 14200.00, paid_amount: 14200.00, status: "RECEIVED" }
];

MedHub.api = {
  _memCache: new Map(),
  _inflightCache: new Map(),
  _cacheVersion: new Map(),
  _noStoreScopeSet: new Set(),
  _customerByMobileCache: new Map(),
  _schemaFlags: {},
  _lastClientRef: MedHub.supabaseClient || null,

  _getCacheVer(key) {
    return this._cacheVersion.get(key) || 0;
  },

  _bumpCacheVer(...prefixes) {
    const keys = new Set([
      ...Array.from(this._memCache.keys()),
      ...Array.from(this._cacheVersion.keys())
    ]);
    for (const prefix of prefixes) {
      this._cacheVersion.set(prefix, (this._cacheVersion.get(prefix) || 0) + 1);
      for (const k of keys) {
        if (k.startsWith(prefix)) {
          this._cacheVersion.set(k, (this._cacheVersion.get(k) || 0) + 1);
        }
      }
    }
  },

  _ensureCacheContext() {
    if (this._lastClientRef !== MedHub.supabaseClient) {
      this._lastClientRef = MedHub.supabaseClient;
      this._memCache.clear();
      this._inflightCache.clear();
      this._cacheVersion.clear();
      this._noStoreScopeSet.clear();
      this._customerByMobileCache.clear();
      this._schemaFlags = {};
    }
  },

  _isSchemaError(err) {
    if (!err) return false;
    const code = String(err.code || "");
    const status = Number(err.status || 0);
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
  },

  _syncMedicinesMemCache(list) {
    if (!Array.isArray(list)) return;
    this._ensureCacheContext();
    const storeId = this.getActiveStoreId();
    const key = `medicines:${storeId || "default"}`;
    const dashKey = `dashboard:${storeId || "default"}`;
    this._bumpCacheVer(key, dashKey);
    this._memCache.set(key, { ts: Date.now(), data: list });
    this._memCache.delete(dashKey);
    if (MedHub.state) MedHub.state.medicines = list;
  },

  _syncBillsMemCache(list) {
    if (!Array.isArray(list)) return;
    this._ensureCacheContext();
    const storeId = this.getActiveStoreId();
    const key = `bills:${storeId || "default"}`;
    const dashKey = `dashboard:${storeId || "default"}`;
    this._bumpCacheVer(key, dashKey);
    this._memCache.set(key, { ts: Date.now(), data: list });
    this._memCache.delete(dashKey);
  },

  _syncPurchasesMemCache(list) {
    if (!Array.isArray(list)) return;
    this._ensureCacheContext();
    const storeId = this.getActiveStoreId();
    const key = `purchases:${storeId || "default"}`;
    this._bumpCacheVer(key);
    this._memCache.set(key, { ts: Date.now(), data: list });
  },

  _notifyDataUpdated(...prefixes) {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("medhub:data_updated", { detail: { prefixes } }));
    }
  },

  async _callMiddleware(section, method = "GET", opts = {}) {
    if (this._skipServerMiddleware) return null;
    // Fast-path rule: when direct 1-hop Supabase client is live, do NOT route interactive
    // clicks through a Vercel serverless proxy hop (eliminates 1.5s-3s cold-start + double-hop latency).
    // Server /api/<section> middleware handles fallback when offline/unconfigured or explicit queue sync.
    if (MedHub.supabaseClient && !opts.forceServerProxy) return null;
    if (!MedHub.middleware || typeof MedHub.middleware.isServerAvailable !== "function") return null;
    if (!MedHub.middleware.isServerAvailable()) return null;
    const pipe = MedHub.middleware[section];
    if (!pipe || typeof pipe.request !== "function") return null;
    return await pipe.request(method, opts);
  },

  _getMedTaxSplitKey() {
    const scope = (this.getActiveStoreId() || "default").toString().toLowerCase().trim();
    return `medhub_med_tax_split:${scope}`;
  },

  _getMedTaxSplitMap() {
    try {
      const raw = localStorage.getItem(this._getMedTaxSplitKey());
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      return {};
    }
  },

  _saveMedTaxSplit(medId, name, cgstPct, sgstPct) {
    const cgst = Math.max(0, Number(cgstPct) || 0);
    const sgst = Math.max(0, Number(sgstPct) || 0);
    const gst = Number((cgst + sgst).toFixed(2));
    const map = this._getMedTaxSplitMap();
    const rec = { cgst: Number(cgst.toFixed(2)), sgst: Number(sgst.toFixed(2)), gst };
    if (medId) map[String(medId)] = rec;
    const normName = String(name || "").trim().toLowerCase();
    if (normName) map[`name:${normName}`] = rec;
    try {
      localStorage.setItem(this._getMedTaxSplitKey(), JSON.stringify(map));
    } catch (e) {}
    return rec;
  },

  ensureMedicinesTaxSplit(rows) {
    const list = Array.isArray(rows) ? rows : [];
    const map = this._getMedTaxSplitMap();
    let mapChanged = false;
    const dbBackfillIds = [];

    const out = list.map(m => {
      if (!m) return m;
      const idKey = m.id ? String(m.id) : "";
      const nameKey = m.name ? `name:${String(m.name).trim().toLowerCase()}` : "";
      const saved = (idKey && map[idKey]) || (nameKey && map[nameKey]) || null;

      let cgst = m.cgst_percent !== undefined && m.cgst_percent !== null && m.cgst_percent !== ""
        ? Number(m.cgst_percent)
        : (saved ? Number(saved.cgst) : null);
      let sgst = m.sgst_percent !== undefined && m.sgst_percent !== null && m.sgst_percent !== ""
        ? Number(m.sgst_percent)
        : (saved ? Number(saved.sgst) : null);

      const hasDbGst = m.gst_percent !== undefined && m.gst_percent !== null && m.gst_percent !== "" && !isNaN(Number(m.gst_percent));
      const baseGst = saved
        ? Number(saved.gst)
        : (hasDbGst ? Number(m.gst_percent) : 5);

      if (cgst === null || isNaN(cgst)) cgst = Number((baseGst / 2).toFixed(2));
      if (sgst === null || isNaN(sgst)) sgst = Number((baseGst / 2).toFixed(2));
      const totalGst = Number((cgst + sgst).toFixed(2));

      if (!saved || (idKey && !map[idKey]) || (nameKey && !map[nameKey])) {
        const rec = { cgst: Number(cgst.toFixed(2)), sgst: Number(sgst.toFixed(2)), gst: totalGst };
        if (idKey) map[idKey] = rec;
        if (nameKey) map[nameKey] = rec;
        mapChanged = true;
      }

      if (!hasDbGst && idKey && this._isUuid(idKey) && !(this._backfilledGstIds && this._backfilledGstIds.has(idKey))) {
        dbBackfillIds.push({ id: idKey, gst: totalGst });
      }

      return {
        ...m,
        cgst_percent: Number(cgst.toFixed(2)),
        sgst_percent: Number(sgst.toFixed(2)),
        gst_percent: totalGst
      };
    });

    if (mapChanged) {
      try {
        localStorage.setItem(this._getMedTaxSplitKey(), JSON.stringify(map));
      } catch (e) {}
    }

    if (dbBackfillIds.length && MedHub.supabaseClient) {
      this._backfilledGstIds = this._backfilledGstIds || new Set();
      dbBackfillIds.forEach(item => {
        this._backfilledGstIds.add(item.id);
        Promise.resolve(
          MedHub.supabaseClient.from("medicines").update({ gst_percent: Math.round(item.gst) }).eq("id", item.id)
        ).catch(() => {});
      });
    }

    return out;
  },

  _normalizeMedicines(rows) {
    const fracByMed = this._getMedFracTotals ? this._getMedFracTotals() : new Map();
    const mapped = (Array.isArray(rows) ? rows : []).map(m => {
      const fracAdd = Number(fracByMed.get(String(m.id)) || 0);
      const rawQty = Number(m.available_qty) || 0;
      const qty = (fracAdd > 0 && Number.isInteger(rawQty))
        ? Number((rawQty + fracAdd).toFixed(4))
        : rawQty;
      const normMrp = Number(m.mrp) > 0 ? Number(m.mrp) : (Number(m.selling_rate) || 0);
      const inferredCat = typeof MedHub.inferMedicineCategory === "function" ? MedHub.inferMedicineCategory(m.name) : "";
      const normCat = (!m.category || (m.category === "Tablet" && inferredCat && inferredCat !== "Tablet"))
        ? (inferredCat || "Tablet")
        : m.category;
      return {
        ...m,
        mrp: normMrp,
        selling_rate: Number(m.selling_rate) > 0 ? Number(m.selling_rate) : normMrp,
        category: normCat,
        available_qty: qty,
        nearest_expiry: m.nearest_expiry || "—",
        status: MedHub.computeStockStatus ? MedHub.computeStockStatus(qty) : (qty <= 0 ? "out" : (qty <= 1 ? "low" : "in"))
      };
    });
    return this.ensureMedicinesTaxSplit(mapped);
  },

  async getDashboardSnapshot() {
    const storeId = this.getActiveStoreId();
    const dashKey = `dashboard:${storeId || "default"}`;
    const cachedMeds = this._memCache.get(`medicines:${storeId || "default"}`);
    const cachedBills = this._memCache.get(`bills:${storeId || "default"}`);
    const cachedPurs = this._memCache.get(`purchases:${storeId || "default"}`);
    if (cachedMeds && cachedBills && cachedPurs) {
      // Instant 0ms return; let getMedicines/getBills/getPurchases SWR refresh silently if needed
      const [medicines, bills, purchases] = await Promise.all([this.getMedicines(), this.getBills(), this.getPurchases()]);
      return { medicines, bills, purchases };
    }
    return await this._cachedFetch(dashKey, 60000, async () => {
      const mwRes = await this._callMiddleware("dashboard", "GET");
      if (mwRes && Array.isArray(mwRes.medicines) && Array.isArray(mwRes.bills)) {
        const medicines = this._normalizeMedicines(mwRes.medicines);
        const bills = mwRes.bills.map(b => this._unpackBillMeta(b));
        const purchases = Array.isArray(mwRes.purchases)
          ? mwRes.purchases.map(p => this._unpackPurchaseMeta(p))
          : (await this.getPurchases());
        this._saveLocalMedicines(medicines);
        this._saveLocalBills(bills);
        this._syncMedicinesMemCache(medicines);
        this._syncBillsMemCache(bills);
        if (Array.isArray(mwRes.purchases)) {
          this._saveLocalPurchases(purchases);
          this._syncPurchasesMemCache(purchases);
        }
        return { medicines, bills, purchases };
      }
      const [medicines, bills, purchases] = await Promise.all([
        this.getMedicines(),
        this.getBills(),
        this.getPurchases ? this.getPurchases() : Promise.resolve([])
      ]);
      return { medicines, bills, purchases };
    });
  },

  _getMedReturnKey(med) {
    if (!med) return "";
    const nm = String(med.name || med.medicine_name || "").trim().toLowerCase();
    return nm || String(med.id || "");
  },

  _getLocalMedSellReturns() {
    const storeId = this.getActiveStoreId();
    try {
      const raw = localStorage.getItem(`medhub_med_returns:${storeId || "default"}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return {};
  },

  _saveLocalMedSellReturns(mapObj) {
    const storeId = this.getActiveStoreId();
    try {
      localStorage.setItem(`medhub_med_returns:${storeId || "default"}`, JSON.stringify(mapObj || {}));
    } catch (e) {}
  },

  async adjustMedicineSellReturn(med, qtyVal, { mode = "add", batchNo = "", expiryDate = "" } = {}) {
    this._ensureCacheContext();
    const rawQ = Math.max(0, Number(qtyVal) || 0);
    if (!med) return false;
    const key = this._getMedReturnKey(med);
    if (!key) return false;

    const retMap = this._getLocalMedSellReturns();
    const prevRec = retMap[key] || { qty: 0, value: 0 };
    const prevDirectQty = Math.max(0, Number(prevRec.qty) || 0);
    const nextDirectQty = mode === "set" ? rawQ : Number((prevDirectQty + rawQ).toFixed(4));
    const deltaReturn = Number((nextDirectQty - prevDirectQty).toFixed(4));
    const unitRate = Number(med.purchase_price || med.mrp || med.selling_rate || 0);

    if (nextDirectQty > 0) {
      retMap[key] = {
        id: med.id || "",
        name: med.name || med.medicine_name || "",
        qty: nextDirectQty,
        value: Number((nextDirectQty * unitRate).toFixed(2)),
        updated_at: new Date().toISOString()
      };
    } else {
      delete retMap[key];
    }
    this._saveLocalMedSellReturns(retMap);

    if (Math.abs(deltaReturn) > 0.0001) {
      // Deduct positive return delta from stock (or restore negative delta) in cloud batches & local stock
      if (deltaReturn > 0) {
        const decItem = {
          medicine_id: med.id,
          name: med.name || med.medicine_name || "",
          pack_size: med.pack_size || "1x10",
          qty_unit: "pack",
          batch_no: batchNo || "",
          quantity: deltaReturn,
          free_qty: 0
        };
        if (MedHub.supabaseClient && this._isUuid(String(med.id))) {
          await this._resolveBillItemRefsInSupabase([decItem]);
          const bid = decItem._resolvedBatchId || decItem.batch_id;
          if (bid) {
            await this._deductBatchInSupabase(bid, deltaReturn, String(med.id), decItem._medBatchesSnapshot || null);
          }
        }
        this._adjustLocalStock([decItem], -1);
      } else {
        const restoreQty = Math.abs(deltaReturn);
        if (MedHub.supabaseClient && this._isUuid(String(med.id))) {
          await this.addStockBatch(med.id, {
            batch_no: batchNo || "RET-ADJ",
            expiry_date: expiryDate || med.nearest_expiry || "2028-12",
            quantity: restoreQty,
            purchase_price: Number(med.purchase_price) || 0,
            selling_price: Number(med.selling_rate || med.mrp) || 0
          });
        } else {
          this._adjustLocalStock([{
            medicine_id: med.id,
            name: med.name,
            pack_size: med.pack_size || "1x10",
            qty_unit: "pack",
            quantity: restoreQty,
            free_qty: 0
          }], +1);
        }
      }
    }

    const storeId = this.getActiveStoreId();
    this._bumpCacheVer(`medicines:${storeId || "default"}`, `dashboard:${storeId || "default"}`);
    this._notifyDataUpdated("medicines:", "batches:", "purchases:");
    return true;
  },

  getSellReturnStats(medicines = [], purchases = [], bills = []) {
    const byMed = new Map();
    const norm = (s) => String(s || "").trim().toLowerCase();
    const medMetaMap = new Map();
    for (const m of (medicines || [])) {
      const k = norm(m?.name || m?.medicine_name);
      const idStr = m?.id ? String(m.id) : "";
      const pStr = m?.pack_size || "1x10";
      const pInfo = MedHub.parsePackSize ? MedHub.parsePackSize(pStr) : { unitsPerPack: 10 };
      const upp = Math.max(1, Number(pInfo.unitsPerPack) || 1);
      if (k) medMetaMap.set(k, { packSize: pStr, unitsPerPack: upp });
      if (idStr) medMetaMap.set(`id:${idStr}`, { packSize: pStr, unitsPerPack: upp });
    }
    const resolveUnitsPerPack = (it) => {
      if (it?.units_per_pack && Number(it.units_per_pack) >= 1) return Number(it.units_per_pack);
      if (it?.pack_size && MedHub.parsePackSize) return Math.max(1, Number(MedHub.parsePackSize(it.pack_size).unitsPerPack) || 1);
      const mk = norm(it?.medicine_name || it?.name);
      const mByName = mk ? medMetaMap.get(mk) : null;
      if (mByName) return mByName.unitsPerPack;
      const mById = it?.medicine_id ? medMetaMap.get(`id:${it.medicine_id}`) : null;
      return mById ? mById.unitsPerPack : 10;
    };
    const ensureEntry = (k, upp = 10) => {
      if (!byMed.has(k)) {
        byMed.set(k, {
          purchaseQty: 0,
          purchaseVal: 0,
          directQty: 0,
          directVal: 0,
          billQty: 0,
          billUnits: 0,
          billVal: 0,
          unitsPerPack: upp
        });
      }
      return byMed.get(k);
    };

    for (const p of (purchases || [])) {
      const pItems = Array.isArray(p?.items) ? p.items : [];
      for (const it of pItems) {
        const rq = Math.max(0, Number(it?.sell_return_qty ?? it?.sellReturn ?? 0) || 0);
        if (rq <= 0) continue;
        const k = norm(it?.medicine_name || it?.name) || String(it?.medicine_id || "");
        if (!k) continue;
        const upp = resolveUnitsPerPack(it);
        const rate = Number(it?.purchase_rate ?? it?.mrp ?? 0);
        const rec = ensureEntry(k, upp);
        rec.purchaseQty = Number((rec.purchaseQty + rq).toFixed(4));
        rec.purchaseVal = Number((rec.purchaseVal + (rq * rate)).toFixed(2));
      }
    }

    const directMap = this._getLocalMedSellReturns();
    for (const [k, d] of Object.entries(directMap)) {
      const rq = Math.max(0, Number(d?.qty) || 0);
      if (rq <= 0) continue;
      const key = norm(d?.name || k);
      const upp = resolveUnitsPerPack(d || { medicine_id: k });
      const rec = ensureEntry(key, upp);
      rec.directQty = Number((rec.directQty + rq).toFixed(4));
      rec.directVal = Number((rec.directVal + (Number(d?.value) || 0)).toFixed(2));
    }

    for (const b of (bills || [])) {
      const meta = b?.sales_return_meta;
      if (!meta || !meta.is_return_source || !Array.isArray(meta.returned_items)) continue;
      for (const rit of meta.returned_items) {
        const rqUnits = Math.max(0, Number(rit?.return_qty ?? rit?.quantity ?? 0) || 0);
        if (rqUnits <= 0) continue;
        const k = norm(rit?.medicine_name || rit?.name) || String(rit?.medicine_id || "");
        if (!k) continue;
        const upp = resolveUnitsPerPack(rit);
        const rqPacks = rit?.qty_unit === "pack" ? rqUnits : Number((rqUnits / upp).toFixed(4));
        const rv = Math.max(0, Number(rit?.return_amount ?? (rqUnits * (Number(rit?.rate) || 0))) || 0);
        const rec = ensureEntry(k, upp);
        rec.billQty = Number((rec.billQty + rqPacks).toFixed(4));
        rec.billUnits = Number(((rec.billUnits || 0) + (rit?.qty_unit === "pack" ? rqUnits * upp : rqUnits)).toFixed(2));
        rec.billVal = Number((rec.billVal + rv).toFixed(2));
      }
    }

    let totalReturnPacks = 0;
    let totalReturnUnits = 0;
    let totalReturnValue = 0;
    let returnSkuCount = 0;
    const matchedKeys = new Set();

    const addSummary = (rec, medObj = null) => {
      const upp = medObj
        ? resolveUnitsPerPack(medObj)
        : (rec.unitsPerPack || 10);
      const qPacks = Number((rec.purchaseQty + rec.directQty + rec.billQty).toFixed(4));
      const qUnits = Number((((rec.purchaseQty + rec.directQty) * upp) + (rec.billUnits || 0)).toFixed(2));
      rec.totalPacks = qPacks;
      rec.totalUnits = qUnits;
      const v = Number((rec.purchaseVal + rec.directVal + rec.billVal).toFixed(2));
      if (qPacks > 0 || qUnits > 0) {
        returnSkuCount++;
        totalReturnPacks = Number((totalReturnPacks + qPacks).toFixed(2));
        totalReturnUnits = Number((totalReturnUnits + qUnits).toFixed(2));
        totalReturnValue = Number((totalReturnValue + v).toFixed(2));
      }
    };

    for (const m of (medicines || [])) {
      const k = norm(m?.name || m?.medicine_name) || String(m?.id || "");
      const rec = byMed.get(k);
      if (rec) {
        matchedKeys.add(k);
        addSummary(rec, m);
      }
    }

    for (const [k, rec] of byMed.entries()) {
      if (!matchedKeys.has(k)) addSummary(rec, null);
    }

    return {
      totalReturnPacks: Number(totalReturnPacks.toFixed(2)),
      totalReturnUnits: Number(totalReturnUnits.toFixed(2)),
      totalReturnValue: Number(totalReturnValue.toFixed(2)),
      returnSkuCount,
      byMed
    };
  },

  async getReportsSnapshot() {
    const storeId = this.getActiveStoreId();
    const cachedBills = this._memCache.get(`bills:${storeId || "default"}`);
    if (cachedBills) {
      const bills = await this.getBills();
      return { bills };
    }
    const mwRes = await this._callMiddleware("reports", "GET");
    if (mwRes && Array.isArray(mwRes.bills)) {
      const bills = mwRes.bills.map(b => this._unpackBillMeta(b));
      this._saveLocalBills(bills);
      this._syncBillsMemCache(bills);
      if (Array.isArray(mwRes.medicines)) {
        const meds = this._normalizeMedicines(mwRes.medicines);
        this._saveLocalMedicines(meds);
        this._syncMedicinesMemCache(meds);
      }
      return {
        bills,
        purchases: Array.isArray(mwRes.purchases) ? mwRes.purchases.map(p => this._unpackPurchaseMeta(p)) : [],
        medicines: Array.isArray(mwRes.medicines) ? mwRes.medicines : []
      };
    }
    const bills = await this.getBills();
    return { bills };
  },

  async getLedgerSnapshot() {
    const storeId = this.getActiveStoreId();
    const cachedBills = this._memCache.get(`bills:${storeId || "default"}`);
    if (cachedBills) {
      const bills = await this.getBills();
      return { bills, customers: [] };
    }
    const mwRes = await this._callMiddleware("ledger", "GET");
    if (mwRes && Array.isArray(mwRes.bills)) {
      const bills = mwRes.bills.map(b => this._unpackBillMeta(b));
      this._saveLocalBills(bills);
      this._syncBillsMemCache(bills);
      return { bills, customers: Array.isArray(mwRes.customers) ? mwRes.customers : [] };
    }
    const bills = await this.getBills();
    return { bills, customers: [] };
  },

  invalidateCache(...prefixes) {
    this._ensureCacheContext();
    if (!prefixes.length) {
      for (const k of this._memCache.keys()) this._bumpCacheVer(k);
      this._memCache.clear();
      this._inflightCache.clear();
    } else {
      this._bumpCacheVer(...prefixes);
      for (const k of Array.from(this._memCache.keys())) {
        if (prefixes.some(p => k.startsWith(p))) this._memCache.delete(k);
      }
      for (const k of Array.from(this._inflightCache.keys())) {
        if (prefixes.some(p => k.startsWith(p))) this._inflightCache.delete(k);
      }
    }
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("medhub:data_updated", { detail: { prefixes } }));
    }
  },

  async _cachedFetch(cacheKey, ttlMs, loaderFn, swrMs = 240000) {
    this._ensureCacheContext();
    const now = Date.now();
    const cached = this._memCache.get(cacheKey);
    if (cached) {
      const age = now - cached.ts;
      if (age < ttlMs) {
        return cached.data;
      }
      // Stale-While-Revalidate: return warm snapshot in 0ms and refresh quietly in background
      if (swrMs > ttlMs && age < swrMs) {
        if (!this._inflightCache.has(cacheKey)) {
          const startVer = this._getCacheVer(cacheKey);
          const bg = Promise.resolve().then(async () => {
            try {
              const fresh = await loaderFn();
              if (this._getCacheVer(cacheKey) === startVer) {
                this._memCache.set(cacheKey, { ts: Date.now(), data: fresh });
              }
              return fresh;
            } catch (e) {
              return cached.data;
            } finally {
              this._inflightCache.delete(cacheKey);
            }
          });
          this._inflightCache.set(cacheKey, bg);
        }
        return cached.data;
      }
    }
    if (this._inflightCache.has(cacheKey)) {
      return await this._inflightCache.get(cacheKey);
    }
    const startVer = this._getCacheVer(cacheKey);
    const p = (async () => {
      try {
        const data = await loaderFn();
        if (this._getCacheVer(cacheKey) === startVer) {
          this._memCache.set(cacheKey, { ts: Date.now(), data });
        }
        return data;
      } finally {
        this._inflightCache.delete(cacheKey);
      }
    })();
    this._inflightCache.set(cacheKey, p);
    return await p;
  },

  getActiveStoreId() {
    const raw = MedHub.state.store?.id || MedHub.state.user?.store_id || localStorage.getItem("medhub_store_id");
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? n : null;
  },

  async _queryByStoreScope(buildQueryFn, storeId, scopeKey = "") {
    this._ensureCacheContext();
    if (!MedHub.supabaseClient) return { data: null, error: new Error("Offline") };
    if (storeId && (!scopeKey || !this._noStoreScopeSet.has(scopeKey))) {
      try {
        const res = await buildQueryFn(true);
        if (!res.error) return res;
        const msg = String(res.error.message || "").toLowerCase();
        // If store_id column is not yet added in Supabase schema, remember and retry unfiltered safely
        if (!msg.includes("store_id") && !msg.includes("column")) {
          return res;
        }
        if (scopeKey) this._noStoreScopeSet.add(scopeKey);
      } catch (e) {}
    }
    return await buildQueryFn(false);
  },

  // --------------------------------------------------------------------------
  // MEDICINE & STOCK EDIT SECURITY LOCK HELPERS (Synced via store_settings)
  // --------------------------------------------------------------------------
  _SEC_MARKER_REGEX: /\n?<!--medhub_sec2?:([A-Za-z0-9:+/=_-]+)-->/gi,
  _LOGO_MARKER_REGEX: /\n?<!--medhub_logo:([A-Za-z0-9+/=_-]+)-->/gi,

  _stripSecurityMarker(text) {
    return String(text || "")
      .replace(/\n?<!--medhub_sec2?:[A-Za-z0-9:+/=_-]+-->/gi, "")
      .replace(/\n?<!--medhub_logo:[A-Za-z0-9+/=_-]+-->/gi, "")
      .trim();
  },

  _encodeSecBase64(str) {
    try {
      if (typeof btoa === "function") {
        return btoa(unescape(encodeURIComponent(str)));
      }
      if (typeof Buffer !== "undefined") {
        return Buffer.from(str, "utf8").toString("base64");
      }
    } catch (e) {}
    // Pure-JS Base64 fallback for restricted runtimes without btoa/Buffer
    const utf8 = unescape(encodeURIComponent(String(str || "")));
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "";
    for (let i = 0; i < utf8.length; i += 3) {
      const b1 = utf8.charCodeAt(i);
      const has2 = i + 1 < utf8.length;
      const has3 = i + 2 < utf8.length;
      const b2 = has2 ? utf8.charCodeAt(i + 1) : 0;
      const b3 = has3 ? utf8.charCodeAt(i + 2) : 0;
      const triplet = (b1 << 16) | (b2 << 8) | b3;
      out += chars[(triplet >> 18) & 63];
      out += chars[(triplet >> 12) & 63];
      out += has2 ? chars[(triplet >> 6) & 63] : "=";
      out += has3 ? chars[triplet & 63] : "=";
    }
    return out;
  },

  _decodeSecBase64(b64) {
    try {
      if (typeof atob === "function") {
        return decodeURIComponent(escape(atob(b64)));
      }
      if (typeof Buffer !== "undefined") {
        return Buffer.from(b64, "base64").toString("utf8");
      }
    } catch (e) {}
    const clean = String(b64 || "").replace(/[^A-Za-z0-9+/=]/g, "");
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let bytes = "";
    for (let i = 0; i < clean.length; i += 4) {
      const c1 = chars.indexOf(clean[i]);
      const c2 = chars.indexOf(clean[i + 1]);
      const c3 = clean[i + 2] === "=" ? -1 : chars.indexOf(clean[i + 2]);
      const c4 = clean[i + 3] === "=" ? -1 : chars.indexOf(clean[i + 3]);
      if (c1 < 0 || c2 < 0) break;
      const n1 = (c1 << 2) | (c2 >> 4);
      bytes += String.fromCharCode(n1);
      if (c3 >= 0) {
        const n2 = ((c2 & 15) << 4) | (c3 >> 2);
        bytes += String.fromCharCode(n2);
        if (c4 >= 0) {
          const n3 = ((c3 & 3) << 6) | c4;
          bytes += String.fromCharCode(n3);
        }
      }
    }
    try {
      return decodeURIComponent(escape(bytes));
    } catch (e) {
      return bytes;
    }
  },

  _packBillTermsWithSecurity(billTerms, hash, question = "", answerHash = "", storeLogo = undefined) {
    const clean = this._stripSecurityMarker(billTerms);
    const parts = clean ? [clean] : [];
    const cleanHash = String(hash || "").trim();
    if (cleanHash) {
      const payload = {
        h: cleanHash,
        q: String(question || "").trim(),
        a: String(answerHash || "").trim()
      };
      const encoded = this._encodeSecBase64(JSON.stringify(payload));
      parts.push(encoded ? `<!--medhub_sec2:${encoded}-->` : `<!--medhub_sec:${cleanHash}-->`);
    }
    if (storeLogo !== undefined && storeLogo !== null && String(storeLogo).trim()) {
      const encodedLogo = this._encodeSecBase64(String(storeLogo).trim());
      if (encodedLogo) parts.push(`<!--medhub_logo:${encodedLogo}-->`);
    }
    return parts.join("\n");
  },

  _getPrintLogoLocalKey(store) {
    const scope = (store?.id || store?.user_email || MedHub.state.user?.store_id || MedHub.state.user?.email || MedHub.state.user?.username || localStorage.getItem("medhub_store_id") || localStorage.getItem("medhub_current_user") || "default")
      .toString()
      .toLowerCase()
      .trim();
    return `medhub_print_logo_${scope}`;
  },

  _saveLocalPrintLogo(store, logoVal) {
    try {
      const key = this._getPrintLogoLocalKey(store);
      if (logoVal !== undefined && logoVal !== null && String(logoVal).trim()) {
        localStorage.setItem(key, String(logoVal).trim());
      } else {
        localStorage.removeItem(key);
      }
    } catch (e) {}
  },

  _getEditSecurityLocalKey(store) {
    const scope = (store?.id || store?.user_email || MedHub.state.user?.store_id || MedHub.state.user?.email || MedHub.state.user?.username || localStorage.getItem("medhub_store_id") || localStorage.getItem("medhub_current_user") || "default")
      .toString()
      .toLowerCase()
      .trim();
    return `medhub_edit_sec_${scope}`;
  },

  _saveLocalSecurityMeta(store, meta) {
    try {
      const key = this._getEditSecurityLocalKey(store);
      if (meta && meta.h) {
        localStorage.setItem(key + "_meta", JSON.stringify(meta));
        localStorage.setItem(key, meta.h);
      } else {
        localStorage.removeItem(key + "_meta");
        localStorage.removeItem(key);
      }
    } catch (e) {}
  },

  _unpackStoreSecurityMeta(store) {
    if (!store || typeof store !== "object") return store;
    const copy = { ...store };
    const rawTerms = String(copy.bill_terms || "");
    const matchV2 = rawTerms.match(/<!--medhub_sec2:([A-Za-z0-9+/=]+)-->/i);
    const matchV1 = rawTerms.match(/<!--medhub_sec:([a-z0-9:]+)-->/i);

    if (matchV2 && matchV2[1]) {
      try {
        const parsed = JSON.parse(this._decodeSecBase64(matchV2[1]) || "{}");
        copy.edit_security_hash = String(parsed.h || "").trim();
        copy.edit_security_question = String(parsed.q || "").trim();
        copy.edit_security_answer_hash = String(parsed.a || "").trim();
      } catch (e) {}
    } else if (matchV1 && matchV1[1]) {
      copy.edit_security_hash = matchV1[1].trim();
      copy.edit_security_question = copy.edit_security_question || "";
      copy.edit_security_answer_hash = copy.edit_security_answer_hash || "";
    } else if (copy.edit_security_hash === undefined) {
      try {
        const key = this._getEditSecurityLocalKey(copy);
        const rawMeta = localStorage.getItem(key + "_meta");
        if (rawMeta) {
          const parsed = JSON.parse(rawMeta);
          copy.edit_security_hash = String(parsed.h || "").trim();
          copy.edit_security_question = String(parsed.q || "").trim();
          copy.edit_security_answer_hash = String(parsed.a || "").trim();
        } else {
          const localHash = localStorage.getItem(key);
          if (localHash) copy.edit_security_hash = localHash;
        }
      } catch (e) {}
    }

    const matchLogo = rawTerms.match(/<!--medhub_logo:([A-Za-z0-9+/=]+)-->/i);
    if (matchLogo && matchLogo[1]) {
      try {
        copy.custom_logo_image = String(this._decodeSecBase64(matchLogo[1]) || "").trim();
      } catch (e) {}
    } else if (copy.custom_logo_image === undefined) {
      try {
        const localLogo = localStorage.getItem(this._getPrintLogoLocalKey(copy));
        if (localLogo) copy.custom_logo_image = localLogo;
      } catch (e) {}
    }

    copy.bill_terms = this._stripSecurityMarker(rawTerms);
    return copy;
  },

  getEditSecurityHash() {
    const store = MedHub.state.store;
    if (store && typeof store.edit_security_hash === "string") {
      return store.edit_security_hash.trim();
    }
    try {
      return String(localStorage.getItem(this._getEditSecurityLocalKey(store)) || "").trim();
    } catch (e) {
      return "";
    }
  },

  getEditSecurityQuestion() {
    const store = MedHub.state.store;
    if (store && typeof store.edit_security_question === "string") {
      return store.edit_security_question.trim();
    }
    try {
      const raw = localStorage.getItem(this._getEditSecurityLocalKey(store) + "_meta");
      return raw ? String(JSON.parse(raw).q || "").trim() : "";
    } catch (e) {
      return "";
    }
  },

  getEditSecurityAnswerHash() {
    const store = MedHub.state.store;
    if (store && typeof store.edit_security_answer_hash === "string") {
      return store.edit_security_answer_hash.trim();
    }
    try {
      const raw = localStorage.getItem(this._getEditSecurityLocalKey(store) + "_meta");
      return raw ? String(JSON.parse(raw).a || "").trim() : "";
    } catch (e) {
      return "";
    }
  },

  hasEditSecurityQuestion() {
    return Boolean(this.getEditSecurityQuestion() && this.getEditSecurityAnswerHash());
  },

  isEditSecurityEnabled() {
    return Boolean(this.getEditSecurityHash());
  },

  verifyEditSecurityPassword(inputPassword) {
    const storedHash = this.getEditSecurityHash();
    if (!storedHash) return true;
    const raw = String(inputPassword || "");
    if (!raw) return false;
    return MedHub.hashSecuritySecret(raw) === storedHash;
  },

  verifySecurityAnswer(inputAnswer) {
    const storedAnsHash = this.getEditSecurityAnswerHash();
    if (!storedAnsHash) return false;
    const normalized = String(inputAnswer || "").trim().toLowerCase();
    if (!normalized) return false;
    return MedHub.hashSecuritySecret(normalized) === storedAnsHash;
  },

  async verifyCurrentStoreLoginPassword(inputPassword) {
    const raw = String(inputPassword || "");
    if (!raw) return false;
    const user = MedHub.state.user || {};
    const identifier = user.username || user.email || localStorage.getItem("medhub_username") || localStorage.getItem("medhub_current_user") || "";
    if (!identifier) return false;
    try {
      const auth = await this.authenticateUser(identifier, raw, user.role === "superadmin" ? "superadmin" : "store");
      return Boolean(auth && auth.success);
    } catch (e) {
      return false;
    }
  },

  async setEditSecurityPassword(newPassword, opts = {}) {
    const rawNew = String(newPassword || "").trim();
    if (rawNew.length < 4) {
      return { success: false, message: "Security password must be at least 4 characters long." };
    }

    const wasEnabled = this.isEditSecurityEnabled();
    if (wasEnabled && !opts.skipAuthCheck) {
      let authorized = false;
      if (opts.currentPassword && this.verifyEditSecurityPassword(opts.currentPassword)) {
        authorized = true;
      } else if (opts.securityAnswer && this.verifySecurityAnswer(opts.securityAnswer)) {
        authorized = true;
      } else if (opts.loginPassword && await this.verifyCurrentStoreLoginPassword(opts.loginPassword)) {
        authorized = true;
      }
      if (!authorized) {
        if (opts.securityAnswer !== undefined) {
          return { success: false, message: "Incorrect security answer. Please try again." };
        }
        if (opts.loginPassword !== undefined) {
          return { success: false, message: "Incorrect store account login password." };
        }
        return { success: false, message: "Incorrect current security password." };
      }
    }

    const nextQuestion = String(
      opts.securityQuestion !== undefined ? opts.securityQuestion : this.getEditSecurityQuestion()
    ).trim();
    const rawAnswer = String(opts.securityAnswerInput !== undefined ? opts.securityAnswerInput : "").trim();
    let nextAnswerHash = rawAnswer
      ? MedHub.hashSecuritySecret(rawAnswer.toLowerCase())
      : (opts.preserveExistingAnswer ? this.getEditSecurityAnswerHash() : "");

    if (!wasEnabled && !rawAnswer) {
      nextAnswerHash = "";
    }

    if (!nextQuestion || !nextAnswerHash) {
      return {
        success: false,
        message: "Please select or enter a security question and its recovery answer."
      };
    }

    const newHash = MedHub.hashSecuritySecret(rawNew);
    const saved = await this.saveStoreSettings({
      edit_security_hash: newHash,
      edit_security_question: nextQuestion,
      edit_security_answer_hash: nextAnswerHash
    });
    this._saveLocalSecurityMeta(saved || MedHub.state.store, {
      h: newHash,
      q: nextQuestion,
      a: nextAnswerHash
    });
    this.lockEditSession();
    this._callMiddleware("security", "POST", { body: { action: "verify", section: "security" } }).catch(() => {});
    return { success: true, cloudSynced: Boolean(saved && saved._cloudSynced) };
  },

  async removeEditSecurityPassword(opts = {}) {
    if (!this.isEditSecurityEnabled()) {
      return { success: true };
    }
    let authorized = false;
    if (opts.currentPassword && this.verifyEditSecurityPassword(opts.currentPassword)) {
      authorized = true;
    } else if (opts.securityAnswer && this.verifySecurityAnswer(opts.securityAnswer)) {
      authorized = true;
    } else if (opts.loginPassword && await this.verifyCurrentStoreLoginPassword(opts.loginPassword)) {
      authorized = true;
    }
    if (!authorized) {
      if (opts.securityAnswer !== undefined) {
        return { success: false, message: "Incorrect security answer. Lock was not removed." };
      }
      if (opts.loginPassword !== undefined) {
        return { success: false, message: "Incorrect login password. Lock was not removed." };
      }
      return { success: false, message: "Incorrect current security password." };
    }

    const saved = await this.saveStoreSettings({
      edit_security_hash: "",
      edit_security_question: "",
      edit_security_answer_hash: ""
    });
    this._saveLocalSecurityMeta(saved || MedHub.state.store, null);
    this.lockEditSession();
    return { success: true, cloudSynced: Boolean(saved && saved._cloudSynced) };
  },

  EDIT_AWAY_TIMEOUT_MS: 2 * 60 * 1000,
  _editSessionScopes: {},
  _editSectionLeftAt: {},
  _editAutoLockTimers: {},

  _resolveSecuritySection(section) {
    const raw = String(section || MedHub.router?.currentPage || MedHub.state?.page || "default")
      .toLowerCase()
      .trim();
    if (["dashboard", "invoices", "purchases", "reports", "ledger"].includes(raw)) {
      return "common";
    }
    return raw || "default";
  },

  _getEditSessionKey(section) {
    const scope = (MedHub.state.store?.id || MedHub.state.store?.user_email || MedHub.state.user?.store_id || MedHub.state.user?.email || "default")
      .toString()
      .toLowerCase()
      .trim();
    const sec = this._resolveSecuritySection(section);
    return `medhub_edit_unlocked_${scope}_${sec}`;
  },

  _getEditSessionPrefix() {
    const scope = (MedHub.state.store?.id || MedHub.state.store?.user_email || MedHub.state.user?.store_id || MedHub.state.user?.email || "default")
      .toString()
      .toLowerCase()
      .trim();
    return `medhub_edit_unlocked_${scope}_`;
  },

  _getSectionLeftAt(sec) {
    if (this._editSectionLeftAt[sec]) return Number(this._editSectionLeftAt[sec]) || 0;
    try {
      if (typeof sessionStorage !== "undefined") {
        const raw = sessionStorage.getItem(this._getEditSessionKey(sec) + "_left_at");
        const num = Number(raw || 0);
        if (num > 0) {
          this._editSectionLeftAt[sec] = num;
          return num;
        }
      }
    } catch (e) {}
    return 0;
  },

  _setSectionLeftAt(sec, ts) {
    if (ts && ts > 0) {
      this._editSectionLeftAt[sec] = ts;
      try {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem(this._getEditSessionKey(sec) + "_left_at", String(ts));
        }
      } catch (e) {}
    } else {
      delete this._editSectionLeftAt[sec];
      try {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.removeItem(this._getEditSessionKey(sec) + "_left_at");
        }
      } catch (e) {}
    }
  },

  _clearSectionAutoLockTimer(sec) {
    if (this._editAutoLockTimers[sec]) {
      try { clearTimeout(this._editAutoLockTimers[sec]); } catch (e) {}
      delete this._editAutoLockTimers[sec];
    }
  },

  _isSectionAwayExpired(sec, nowMs = Date.now()) {
    const leftAt = this._getSectionLeftAt(sec);
    if (!leftAt) return false;
    return (nowMs - leftAt) >= this.EDIT_AWAY_TIMEOUT_MS;
  },

  _getUnlockedSections() {
    const set = new Set(Object.keys(this._editSessionScopes || {}));
    try {
      if (typeof sessionStorage !== "undefined") {
        const prefix = this._getEditSessionPrefix();
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith(prefix) && !k.endsWith("_left_at")) {
            set.add(k.slice(prefix.length));
          }
        }
      }
    } catch (e) {}
    return Array.from(set);
  },

  onEditSecurityPageChange(newPageId, nowMs = Date.now()) {
    const storedHash = this.getEditSecurityHash();
    if (!storedHash) return;
    const activeSec = this._resolveSecuritySection(newPageId);
    const unlockedSecs = this._getUnlockedSections();

    for (const sec of unlockedSecs) {
      if (sec === "default") continue;
      if (this._isSectionAwayExpired(sec, nowMs)) {
        this.lockEditSession(sec);
        continue;
      }
      if (sec === activeSec) {
        // User returned to this unlocked section before 2 minutes elapsed
        this._clearSectionAutoLockTimer(sec);
        this._setSectionLeftAt(sec, 0);
      } else {
        // User left this unlocked section -> start 2-minute inactivity countdown if not already running
        if (!this._getSectionLeftAt(sec)) {
          this._setSectionLeftAt(sec, nowMs);
        }
        if (!this._editAutoLockTimers[sec]) {
          const remaining = Math.max(0, this.EDIT_AWAY_TIMEOUT_MS - (nowMs - this._getSectionLeftAt(sec)));
          const timer = setTimeout(() => {
            delete this._editAutoLockTimers[sec];
            const curPage = this._resolveSecuritySection(MedHub.router?.currentPage || MedHub.state?.page || "");
            if (curPage !== sec && this._isSectionAwayExpired(sec, Date.now())) {
              this.lockEditSession(sec);
              const labelMap = {
                common: "Summary & Edit Lock",
                inventory: "Medicines & Stock",
                invoices: "Invoices & Bills",
                purchases: "Purchases",
                suppliers: "Suppliers",
                ledger: "Customers & Ledger",
                dashboard: "Dashboard",
                security: "Security"
              };
              MedHub.toast && MedHub.toast(`${labelMap[sec] || sec} auto-locked after 2 min away.`, "info");
            }
          }, remaining);
          if (timer && typeof timer.unref === "function") timer.unref();
          this._editAutoLockTimers[sec] = timer;
        }
      }
    }
  },

  isEditModeUnlocked(section, nowMs = Date.now()) {
    const storedHash = this.getEditSecurityHash();
    if (!storedHash) return true;
    const sec = this._resolveSecuritySection(section);
    if (this._isSectionAwayExpired(sec, nowMs)) {
      this.lockEditSession(sec);
      return false;
    }
    if (this._editSessionScopes[sec] && this._editSessionScopes[sec] === storedHash) return true;
    try {
      if (typeof sessionStorage !== "undefined") {
        const sVal = String(sessionStorage.getItem(this._getEditSessionKey(sec)) || "").trim();
        if (sVal && sVal === storedHash) {
          this._editSessionScopes[sec] = sVal;
          return true;
        }
      }
    } catch (e) {}
    return false;
  },

  canShowEditControls(section) {
    return this.isEditModeUnlocked(section);
  },

  unlockEditSession(password, section) {
    const storedHash = this.getEditSecurityHash();
    if (!storedHash) return true;
    if (!this.verifyEditSecurityPassword(password)) return false;
    const sec = this._resolveSecuritySection(section);
    this._clearSectionAutoLockTimer(sec);
    this._setSectionLeftAt(sec, 0);
    this._editSessionScopes[sec] = storedHash;
    try {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem(this._getEditSessionKey(sec), storedHash);
      }
    } catch (e) {}
    return true;
  },

  lockEditSession(section = null) {
    if (section) {
      const sec = this._resolveSecuritySection(section);
      this._clearSectionAutoLockTimer(sec);
      this._setSectionLeftAt(sec, 0);
      delete this._editSessionScopes[sec];
      try {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.removeItem(this._getEditSessionKey(sec));
        }
      } catch (e) {}
      return;
    }
    for (const sec of Object.keys(this._editAutoLockTimers || {})) {
      this._clearSectionAutoLockTimer(sec);
    }
    this._editSessionScopes = {};
    this._editSectionLeftAt = {};
    try {
      if (typeof sessionStorage !== "undefined") {
        const prefix = `medhub_edit_unlocked_`;
        for (let i = sessionStorage.length - 1; i >= 0; i--) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith(prefix)) sessionStorage.removeItem(k);
        }
      }
    } catch (e) {}
  },

  async promptUnlockEditMode(actionLabel = "Edit Options", section = null) {
    if (!MedHub.state.store) {
      try { await this.getStoreSettings(); } catch (e) {}
    }
    if (!this.isEditSecurityEnabled()) return true;
    const sec = this._resolveSecuritySection(section);
    if (this.isEditModeUnlocked(sec)) return true;

    const entered = await MedHub.prompt(
      `Enter your Store Security Password to unlock "${actionLabel}":`,
      "",
      {
        title: "Security Lock Required",
        type: "password",
        placeholder: "Enter security password...",
        confirmText: "Unlock Edit Mode",
        cancelText: "Cancel",
        icon: "🔒"
      }
    );

    if (entered === null) {
      return false;
    }

    if (!this.unlockEditSession(entered, sec)) {
      MedHub.toast("Incorrect security password. Edit options remain hidden.", "error");
      return false;
    }

    MedHub.toast(`${actionLabel} unlocked for this section.`, "success");
    return true;
  },

  async requireEditSecurityAuth(actionLabel = "Medicine & Stock Changes", section = null) {
    if (!MedHub.state.store) {
      try { await this.getStoreSettings(); } catch (e) {}
    }
    if (!this.isEditSecurityEnabled()) return true;
    const sec = this._resolveSecuritySection(section);
    if (this.isEditModeUnlocked(sec)) return true;
    return await this.promptUnlockEditMode(actionLabel, sec);
  },

  // 1. STORE SETTINGS (Per-Store / Per-User with Supabase & LocalStorage)
  async getStoreSettings(userEmailOrUser, opts = {}) {
    const allowFallback = opts.allowFallback !== false;
    let targetEmail = "";
    let targetUsername = "";
    let targetStoreId = null;
    let targetName = "";

    if (typeof userEmailOrUser === "object" && userEmailOrUser !== null) {
      targetEmail = userEmailOrUser.email || "";
      targetUsername = userEmailOrUser.username || "";
      targetStoreId = userEmailOrUser.store_id || null;
      targetName = userEmailOrUser.name || userEmailOrUser.full_name || "";
    } else if (typeof userEmailOrUser === "string") {
      targetEmail = userEmailOrUser;
      targetUsername = userEmailOrUser.includes("@") ? userEmailOrUser.split("@")[0] : userEmailOrUser;
    } else {
      targetEmail = MedHub.state.user?.email || localStorage.getItem("medhub_current_user") || "";
      targetUsername = MedHub.state.user?.username || localStorage.getItem("medhub_username") || "";
      targetStoreId = MedHub.state.user?.store_id || localStorage.getItem("medhub_store_id") || null;
    }

    targetEmail = (targetEmail || "").toLowerCase().trim();
    targetUsername = (targetUsername || "").toLowerCase().trim();
    const cacheKey = `store_settings:${targetStoreId || ""}:${targetEmail}:${targetUsername}:${allowFallback}`;

    if (opts.forceRefresh) {
      this.invalidateCache("store_settings:");
    }

    return await this._cachedFetch(cacheKey, 120000, async () => {
      // 1. Check local per-user cache
      let localStore = null;
      if (targetEmail) {
        try {
          const ls = localStorage.getItem("medhub_store_" + targetEmail);
          if (ls) localStore = JSON.parse(ls);
        } catch (e) {}
      }
      if (!localStore && targetUsername) {
        try {
          const ls = localStorage.getItem("medhub_store_" + targetUsername);
          if (ls) localStore = JSON.parse(ls);
        } catch (e) {}
      }

      if (!MedHub.supabaseClient && typeof MedHub.ensureSupabaseClient === "function") {
        try { await MedHub.ensureSupabaseClient(); } catch (e) {}
      }

      // 2. Check Supabase Live Database
      let cloudStore = null;
      if (MedHub.supabaseClient) {
        try {
          // Resolve missing store_id/email from authorized_users when loading an existing session by username/email
          if (!targetStoreId && (targetUsername || targetEmail)) {
            try {
              const lookupKey = targetUsername || targetEmail;
              let authRes = await MedHub.supabaseClient
                .from("authorized_users")
                .select("username,email,full_name,store_id,store_name")
                .ilike("username", lookupKey)
                .limit(1);
              if ((!authRes.data || !authRes.data.length) && (targetEmail || lookupKey)) {
                authRes = await MedHub.supabaseClient
                  .from("authorized_users")
                  .select("username,email,full_name,store_id,store_name")
                  .ilike("email", targetEmail || lookupKey)
                  .limit(1);
              }
              let au = authRes && Array.isArray(authRes.data) && authRes.data[0];
              if (!au) {
                const allAu = await MedHub.supabaseClient
                  .from("authorized_users")
                  .select("username,email,full_name,store_id,store_name")
                  .limit(200);
                if (allAu && Array.isArray(allAu.data)) {
                  au = allAu.data.find(row => {
                    const u = String(row.username || "").trim().toLowerCase();
                    const em = String(row.email || "").trim().toLowerCase();
                    return (lookupKey && u === lookupKey) || (targetEmail && (u === targetEmail || em === targetEmail));
                  }) || null;
                }
              }
              if (au) {
                if (au.store_id) targetStoreId = au.store_id;
                if (au.email && (!targetEmail || !targetEmail.includes("@mededuhub.com"))) {
                  targetEmail = String(au.email).trim().toLowerCase();
                }
                if (au.full_name && !targetName) targetName = String(au.full_name).trim();
              }
            } catch (e) {}
          }

          // Priority A: Match by store_id if known
          if (targetStoreId) {
            const { data } = await MedHub.supabaseClient
              .from("store_settings")
              .select("*")
              .eq("id", targetStoreId)
              .limit(1);
            if (data && data.length) cloudStore = data[0];
          }

          // Priority B: Match by user_email
          if (!cloudStore && targetEmail) {
            const { data } = await MedHub.supabaseClient
              .from("store_settings")
              .select("*")
              .ilike("user_email", targetEmail)
              .limit(1);
            if (data && data.length) cloudStore = data[0];
          }

          // Priority C: Match by username or pharmacist_name
          if (!cloudStore && (targetUsername || targetName)) {
            const { data } = await MedHub.supabaseClient
              .from("store_settings")
              .select("*")
              .or(`user_email.ilike.%${targetUsername}%,pharmacist_name.ilike.%${targetName || targetUsername}%`)
              .limit(1);
            if (data && data.length) cloudStore = data[0];
          }

          // Priority D: Fallback to primary store ONLY when allowed or root admin
          if (!cloudStore && (allowFallback || targetUsername === "admin" || targetEmail === "admin@mededuhub.com")) {
            const { data } = await MedHub.supabaseClient
              .from("store_settings")
              .select("*")
              .order("id", { ascending: true })
              .limit(1);
            if (data && data.length) cloudStore = data[0];
          }
        } catch (e) {
          MedHub.safeWarn && MedHub.safeWarn("Store settings fetch error:");
        }
      }

      let found = cloudStore || localStore;
      if (!found && allowFallback) {
        const all = this._getAllLocalStores();
        found = all.find(s =>
          (targetEmail && s.user_email?.toLowerCase() === targetEmail) ||
          (targetUsername && s.username?.toLowerCase() === targetUsername) ||
          (targetStoreId && String(s.id) === String(targetStoreId))
        ) || all[0] || mockStore;
      }

      if (found) {
        found = this._unpackStoreSecurityMeta(found);
        try {
          const json = JSON.stringify(found);
          if (targetEmail) localStorage.setItem("medhub_store_" + targetEmail, json);
          if (targetUsername) localStorage.setItem("medhub_store_" + targetUsername, json);
          localStorage.setItem("medhub_store_settings", json);
          localStorage.setItem("mededuhub_store_settings", json);
          if (found.id) localStorage.setItem("medhub_store_id", String(found.id));
          if (found.edit_security_hash) {
            this._saveLocalSecurityMeta(found, {
              h: found.edit_security_hash,
              q: found.edit_security_question || "",
              a: found.edit_security_answer_hash || ""
            });
          }
        } catch (e) {}
        MedHub.state.store = found;
        return found;
      }

      return null;
    });
  },

  async saveStoreSettings(settings, userEmail) {
    const email = (userEmail || MedHub.state.user?.email || localStorage.getItem("medhub_current_user") || "admin@mededuhub.com").toLowerCase().trim();

    const activeSecHash = settings && settings.edit_security_hash !== undefined
      ? String(settings.edit_security_hash || "").trim()
      : this.getEditSecurityHash();
    const activeSecQuestion = settings && settings.edit_security_question !== undefined
      ? String(settings.edit_security_question || "").trim()
      : this.getEditSecurityQuestion();
    const activeSecAnswerHash = settings && settings.edit_security_answer_hash !== undefined
      ? String(settings.edit_security_answer_hash || "").trim()
      : this.getEditSecurityAnswerHash();

    const merged = {
      ...(MedHub.state.store || {}),
      ...settings,
      user_email: email,
      updated_at: new Date().toISOString()
    };
    merged.edit_security_hash = activeSecHash;
    merged.edit_security_question = activeSecQuestion;
    merged.edit_security_answer_hash = activeSecAnswerHash;
    merged.bill_terms = this._stripSecurityMarker(merged.bill_terms);

    if (merged.gstin !== undefined) {
      merged.gstin = String(merged.gstin || "").trim().toUpperCase();
    }
    if (merged.dl_no_20b !== undefined) {
      merged.dl_no_20b = String(merged.dl_no_20b || "").trim();
      merged.drug_license_no = merged.dl_no_20b;
    }
    if (merged.dl_no_21b !== undefined) {
      merged.dl_no_21b = String(merged.dl_no_21b || "").trim();
    }

    // Ensure Supabase client is initialized before saving
    if (!MedHub.supabaseClient && typeof MedHub.ensureSupabaseClient === "function") {
      try { await MedHub.ensureSupabaseClient(); } catch (e) {}
    }

    let cloudSynced = false;
    let cloudError = null;

    // Persist to Supabase via dedicated Settings Middleware first, falling back to direct client
    const mwSetRes = await this._callMiddleware("settings", "POST", {
      body: {
        id: typeof merged.id === "number" ? merged.id : undefined,
        dbPayload: {
          ...merged,
          bill_terms: this._packBillTermsWithSecurity(
            merged.bill_terms || "",
            activeSecHash,
            activeSecQuestion,
            activeSecAnswerHash,
            merged.custom_logo_image
          )
        }
      }
    });
    if (mwSetRes && mwSetRes.store && mwSetRes.store.id) {
      merged.id = mwSetRes.store.id;
      cloudSynced = true;
    }

    if (!cloudSynced && MedHub.supabaseClient) {
      try {
        const allowedCols = [
          "store_name", "address", "phone", "gstin", "drug_license_no", 
          "bill_footer", "show_gst_breakup", "tagline", "city", "state", 
          "pincode", "dl_no_20b", "dl_no_21b", "fssai_no", "upi_id", 
          "payee_name", "custom_qr_image", "bill_terms", "user_email", 
          "pharmacist_name", "last_login_user", "last_login_at", "status", "updated_at"
        ];
        const dbPayload = {};
        for (const col of allowedCols) {
          if (merged[col] !== undefined) {
            dbPayload[col] = merged[col];
          }
        }
        // Pack security & store print logo metadata cleanly inside bill_terms ONLY in cloud payload
        if (activeSecHash || dbPayload.bill_terms !== undefined || merged.custom_logo_image !== undefined) {
          dbPayload.bill_terms = this._packBillTermsWithSecurity(
            dbPayload.bill_terms || "",
            activeSecHash,
            activeSecQuestion,
            activeSecAnswerHash,
            merged.custom_logo_image
          );
        }
        this._saveLocalPrintLogo(merged, merged.custom_logo_image);
        dbPayload.updated_at = new Date().toISOString();

        // Check if row exists by integer id OR user_email
        let existingId = null;
        if (typeof merged.id === "number" && !isNaN(merged.id)) {
          existingId = merged.id;
        } else {
          const { data: existingList } = await MedHub.supabaseClient
            .from("store_settings")
            .select("id")
            .ilike("user_email", email)
            .limit(1);
          if (existingList && existingList.length && existingList[0].id) {
            existingId = existingList[0].id;
            merged.id = existingId;
          }
        }

        if (existingId) {
          const { data: updData, error: updErr } = await MedHub.supabaseClient
            .from("store_settings")
            .update(dbPayload)
            .eq("id", existingId)
            .select()
            .maybeSingle();
          if (!updErr && updData && updData.id) {
            merged.id = updData.id;
            cloudSynced = true;
          } else if (updErr) {
            cloudError = updErr.message;
            MedHub.safeWarn && MedHub.safeWarn("Supabase store_settings update error:");
          }
        }

        if (!cloudSynced) {
          const { data: inserted, error: insErr } = await MedHub.supabaseClient
            .from("store_settings")
            .insert(dbPayload)
            .select()
            .maybeSingle();
          if (!insErr && inserted && inserted.id) {
            merged.id = inserted.id;
            cloudSynced = true;
            cloudError = null;
          } else if (insErr) {
            // Handle duplicate user_email unique constraint by updating existing row
            const { data: byEmail } = await MedHub.supabaseClient
              .from("store_settings")
              .select("id")
              .ilike("user_email", email)
              .limit(1);
            if (byEmail && byEmail.length && byEmail[0].id) {
              const { data: upd2, error: updErr2 } = await MedHub.supabaseClient
                .from("store_settings")
                .update(dbPayload)
                .eq("id", byEmail[0].id)
                .select()
                .maybeSingle();
              if (!updErr2 && upd2 && upd2.id) {
                merged.id = upd2.id;
                cloudSynced = true;
                cloudError = null;
              }
            }
            if (!cloudSynced) {
              cloudError = insErr.message;
              MedHub.safeWarn && MedHub.safeWarn("Supabase store_settings insert error:");
            }
          }
        }
      } catch (e) {
        cloudError = e?.message || "Sync error";
        MedHub.safeWarn && MedHub.safeWarn("Store settings save error:");
      }
    }

    merged._cloudSynced = cloudSynced;
    if (cloudError) merged._cloudError = cloudError;

    // Save to local per-store and active cache
    try {
      const json = JSON.stringify(merged);
      localStorage.setItem("medhub_store_" + email, json);
      localStorage.setItem("medhub_store_settings", json);
      localStorage.setItem("mededuhub_store_settings", json);
      localStorage.setItem("medhub_current_user", email);
      if (merged.id) localStorage.setItem("medhub_store_id", String(merged.id));

      // Sync to all stores directory for Master Admin
      let allStores = this._getAllLocalStores();
      const existingIdx = allStores.findIndex(s => s.user_email?.toLowerCase() === email || (merged.id && s.id === merged.id));
      if (existingIdx >= 0) {
        allStores[existingIdx] = { ...allStores[existingIdx], ...merged };
      } else {
        allStores.push(merged);
      }
      this._saveAllLocalStores(allStores);
    } catch (e) {}
    mockStore = merged;
    MedHub.state.store = merged;
    this.invalidateCache("store_settings:");

    return merged;
  },

  async syncUnsyncedLocalDataToCloud(opts = {}) {
    const force = opts.force === true;
    if (!MedHub.supabaseClient && typeof MedHub.ensureSupabaseClient === "function") {
      try { await MedHub.ensureSupabaseClient(); } catch (e) {}
    }
    if (!MedHub.supabaseClient) {
      return { synced: false, reason: "offline", storeSynced: false, usersSynced: 0, medicinesSynced: 0, billsSynced: 0, purchasesSynced: 0, suppliersSynced: 0 };
    }

    const report = { synced: true, storeSynced: false, usersSynced: 0, medicinesSynced: 0, billsSynced: 0, purchasesSynced: 0, suppliersSynced: 0 };
    const starterMockIds = new Set(["1", "2", "3", "4", "5", "6", "b-101", "b-102", "b-103", "b-104", "b-105", "bill-001", "sup-1", "sup-2", "sup-3", "pur-1"]);

    // 1. Upload unsynced local store settings (including Custom QR & store details created offline)
    let resolvedStore = null;
    try {
      const rawStore = localStorage.getItem("medhub_store_settings") || localStorage.getItem("mededuhub_store_settings");
      const localStore = rawStore ? JSON.parse(rawStore) : null;
      if (localStore && localStore.store_name && localStore.store_name !== "MedEdu Pharmacy") {
        const email = (localStore.user_email || MedHub.state.user?.email || localStorage.getItem("medhub_current_user") || "admin@mededuhub.com").toLowerCase().trim();
        let cloudRow = null;
        if (typeof localStore.id === "number" && localStore.id > 0) {
          const { data } = await MedHub.supabaseClient.from("store_settings").select("*").eq("id", localStore.id).limit(1);
          if (data && data.length) cloudRow = data[0];
        }
        if (!cloudRow && email) {
          const { data } = await MedHub.supabaseClient.from("store_settings").select("*").ilike("user_email", email).limit(1);
          if (data && data.length) cloudRow = data[0];
        }

        const localIsNewer = !cloudRow ||
          (typeof localStore.id !== "number") ||
          (localStore.custom_qr_image && !cloudRow.custom_qr_image) ||
          (localStore.updated_at && (!cloudRow.updated_at || new Date(localStore.updated_at) > new Date(cloudRow.updated_at)));

        if (force || localIsNewer) {
          const payload = { ...localStore };
          if (cloudRow && cloudRow.id) payload.id = cloudRow.id;
          else if (typeof payload.id !== "number") delete payload.id;
          const saved = await this.saveStoreSettings(payload, email);
          if (saved && saved._cloudSynced) {
            report.storeSynced = true;
            resolvedStore = saved;
          }
        } else {
          resolvedStore = cloudRow;
        }
      }
    } catch (e) {}

    // 2. Upload any local authorized_users not yet present in Supabase
    try {
      const localUsers = this._getLocalUsers();
      const { data: cloudUsers } = await MedHub.supabaseClient.from("authorized_users").select("id,username,email");
      const existingUsernames = new Set((cloudUsers || []).map(u => String(u.username || "").trim().toLowerCase()));

      for (const lu of localUsers) {
        const uname = String(lu.username || "").trim().toLowerCase();
        const pass = String(lu.password || "").trim();
        if (!uname || !pass) continue;
        // Skip untouched starter seed admin unless force-synced with custom password
        if (uname === "admin" && pass === "admin123" && !force) continue;
        if (!existingUsernames.has(uname)) {
          const savedU = await this.createAuthorizedUser({
            username: uname,
            email: lu.email || resolvedStore?.user_email || `${uname}@mededuhub.com`,
            password: pass,
            full_name: lu.full_name || resolvedStore?.pharmacist_name || uname,
            role: lu.role || "Pharmacist",
            store_id: lu.store_id || resolvedStore?.id || this.getActiveStoreId(),
            store_name: lu.store_name || resolvedStore?.store_name || MedHub.state.store?.store_name
          });
          if (savedU && savedU.id) {
            report.usersSynced += 1;
            existingUsernames.add(uname);
          }
        }
      }
    } catch (e) {}

    // 3. Upload non-mock, non-UUID local suppliers
    try {
      const rawSup = localStorage.getItem("medhub_suppliers");
      if (rawSup) {
        const localSups = JSON.parse(rawSup);
        if (Array.isArray(localSups)) {
          let changed = false;
          for (let i = 0; i < localSups.length; i++) {
            const s = localSups[i];
            const sid = String(s?.id || "");
            if (!s?.name || starterMockIds.has(sid) || this._isUuid(sid)) continue;
            const created = await this.createSupplier(s);
            if (created && this._isUuid(String(created.id || ""))) {
              localSups[i] = created;
              changed = true;
              report.suppliersSynced += 1;
            }
          }
          if (changed) this._saveLocalSuppliers(localSups);
        }
      }
    } catch (e) {}

    // 4. Upload non-mock, non-UUID local medicines + their batches
    try {
      const rawMeds = localStorage.getItem("medhub_medicines");
      const rawBats = localStorage.getItem("medhub_batches");
      if (rawMeds) {
        const localMeds = JSON.parse(rawMeds);
        const localBats = rawBats ? JSON.parse(rawBats) : [];
        if (Array.isArray(localMeds)) {
          let medsChanged = false;
          for (let i = 0; i < localMeds.length; i++) {
            const m = localMeds[i];
            const mid = String(m?.id || "");
            if (!m?.name || starterMockIds.has(mid) || this._isUuid(mid)) continue;
            const medBatch = Array.isArray(localBats) ? localBats.find(b => String(b.medicine_id) === mid) : null;
            const created = await this.createMedicine(m, medBatch ? {
              batch_no: medBatch.batch_no,
              expiry_date: medBatch.expiry_date,
              quantity: medBatch.quantity,
              purchase_price: medBatch.purchase_price,
              selling_price: medBatch.selling_price
            } : null);
            if (created && this._isUuid(String(created.id || ""))) {
              localMeds[i] = created;
              medsChanged = true;
              report.medicinesSynced += 1;
            }
          }
          if (medsChanged) this._saveLocalMedicines(localMeds);
        }
      }
    } catch (e) {}

    // 5. Upload non-mock, non-UUID local purchases
    try {
      const rawPurs = localStorage.getItem("medhub_purchases");
      if (rawPurs) {
        const localPurs = JSON.parse(rawPurs);
        if (Array.isArray(localPurs)) {
          let changed = false;
          for (let i = 0; i < localPurs.length; i++) {
            const p = localPurs[i];
            const pid = String(p?.id || "");
            if (!p?.invoice_no || starterMockIds.has(pid) || this._isUuid(pid)) continue;
            const created = await this.createPurchase(p);
            if (created && this._isUuid(String(created.id || ""))) {
              localPurs[i] = created;
              changed = true;
              report.purchasesSynced += 1;
            }
          }
          if (changed) this._saveLocalPurchases(localPurs);
        }
      }
    } catch (e) {}

    // 6. Upload non-mock, non-UUID local bills
    try {
      const rawBills = localStorage.getItem("medhub_bills");
      if (rawBills) {
        const localBills = JSON.parse(rawBills);
        if (Array.isArray(localBills)) {
          let changed = false;
          for (let i = 0; i < localBills.length; i++) {
            const b = localBills[i];
            const bid = String(b?.id || "");
            if (!bid || starterMockIds.has(bid) || this._isUuid(bid)) continue;
            const created = await this.createBill(b);
            if (created && this._isUuid(String(created.id || ""))) {
              localBills[i] = created;
              changed = true;
              report.billsSynced += 1;
            }
          }
          if (changed) this._saveLocalBills(localBills);
        }
      }
    } catch (e) {}

    return report;
  },

  // Master Admin Credentials & All Stores Directory
  _getMasterAdminCredentials() {
    try {
      const ls = localStorage.getItem("medhub_master_admin");
      if (ls) {
        const parsed = JSON.parse(ls);
        if (parsed.username && parsed.password) return parsed;
      }
    } catch (e) {}
    const defaultMaster = {
      username: "masteradmin",
      password: "superpassword123",
      role: "superadmin",
      name: "Platform Master Administrator",
      email: "masteradmin@mededuhub.com"
    };
    try {
      localStorage.setItem("medhub_master_admin", JSON.stringify(defaultMaster));
    } catch (e) {}
    return defaultMaster;
  },

  _saveMasterAdminCredentials(creds) {
    try {
      localStorage.setItem("medhub_master_admin", JSON.stringify(creds));
    } catch (e) {}
  },

  _getAllLocalStores() {
    try {
      const ls = localStorage.getItem("medhub_all_stores");
      if (ls) {
        const parsed = JSON.parse(ls);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    const initialStores = [
      {
        id: "store-001",
        store_name: "MedEdu Pharmacy",
        pharmacist_name: "Dr. Anil Kumar",
        username: "admin",
        user_email: "admin@mededuhub.com",
        phone: "9876543210",
        address: "Shop 4, Medical Plaza, Main Road, Mumbai - 400001",
        gstin: "27ABCDE1234F1Z5",
        dl_no_20b: "MH-20-DL-12345",
        dl_no_21b: "DL-21B-654321",
        drug_license_no: "MH-20-DL-12345",
        fssai_no: "10012345678901",
        upi_id: "sagarstore@upi",
        status: "active",
        created_at: "2026-01-15T10:00:00Z"
      },
      {
        id: "store-002",
        store_name: "Sagar Medical Store",
        pharmacist_name: "Sagar Sharma",
        username: "sagar",
        user_email: "sagar@mededuhub.com",
        phone: "9811223344",
        address: "Shop 12, Gandhi Chowk, Bhagalpur - 812001",
        gstin: "10ABCDE1234F1Z1",
        dl_no_20b: "BR-20-DL-98765",
        dl_no_21b: "BR-21-DL-54321",
        drug_license_no: "BR-20-DL-98765",
        fssai_no: "10098765432109",
        upi_id: "sagarstore@upi",
        status: "active",
        created_at: "2026-02-10T14:30:00Z"
      },
      {
        id: "store-003",
        store_name: "Apex Chemist & Druggist",
        pharmacist_name: "Rajesh Verma",
        username: "apex",
        user_email: "apex@mededuhub.com",
        phone: "9822334455",
        address: "Plot 8, Civil Lines, New Delhi - 110054",
        gstin: "07AABCA5678G1Z2",
        dl_no_20b: "DL-20B-112233",
        dl_no_21b: "DL-21B-445566",
        drug_license_no: "DL-20B-112233",
        fssai_no: "10055443322110",
        upi_id: "apexchemist@okhdfcbank",
        status: "active",
        created_at: "2026-03-01T09:15:00Z"
      }
    ];
    try {
      localStorage.setItem("medhub_all_stores", JSON.stringify(initialStores));
    } catch (e) {}
    return initialStores;
  },

  _saveAllLocalStores(stores) {
    try {
      localStorage.setItem("medhub_all_stores", JSON.stringify(stores));
    } catch (e) {}
  },

  async getAllStores() {
    let cloudStores = [];
    let cloudUsers = [];
    if (MedHub.supabaseClient) {
      try {
        const [storesRes, usersRes] = await Promise.all([
          MedHub.supabaseClient.from("store_settings").select("*").order("id", { ascending: true }),
          MedHub.supabaseClient.from("authorized_users").select("*").order("id", { ascending: true })
        ]);
        if (!storesRes.error && storesRes.data) cloudStores = storesRes.data;
        if (!usersRes.error && usersRes.data) cloudUsers = usersRes.data;
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("getAllStores Supabase error:");
      }
    }

    const localStores = this._getAllLocalStores();
    const localUsers = this._getLocalUsers();
    const allUsers = [...cloudUsers, ...localUsers];

    // Combined unique stores
    const mergedList = [...cloudStores];

    localStores.forEach(ls => {
      if (!mergedList.some(s => 
        (s.id && String(s.id) === String(ls.id)) || 
        (s.user_email && ls.user_email && s.user_email.toLowerCase() === ls.user_email.toLowerCase())
      )) {
        mergedList.push(ls);
      }
    });

    // Attach user status, real-time login activity & contact
    mergedList.forEach(s => {
      const email = s.user_email?.toLowerCase();
      const user = allUsers.find(u => 
        (s.id && u.store_id === s.id) || 
        (u.email && email && u.email.toLowerCase() === email) || 
        (u.username && email && u.username.toLowerCase() === email) ||
        (u.username && s.username && u.username.toLowerCase() === s.username.toLowerCase())
      );
      if (user) {
        s.username = user.username || s.username || (email ? email.split("@")[0] : "pharmacist");
        s.pharmacist_name = s.pharmacist_name || user.full_name || "Pharmacist In-Charge";
        s.last_login_at = s.last_login_at || user.last_login_at || null;
        s.last_login_user = s.last_login_user || user.username || null;
        if (!s.status) s.status = user.status || "active";
      } else {
        if (!s.status) s.status = "active";
        if (!s.username) s.username = s.user_email ? s.user_email.split("@")[0] : "pharmacist";
      }
    });

    this._saveAllLocalStores(mergedList);
    return mergedList;
  },

  async createStoreAdmin(storePayload, userCredentials) {
    const email = (storePayload.user_email || `${userCredentials.username}@mededuhub.com`).toLowerCase().trim();
    const newStore = {
      ...storePayload,
      user_email: email,
      status: "active",
      created_at: new Date().toISOString()
    };

    // 1. Save store settings to Supabase and LocalStorage
    await this.saveStoreSettings(newStore, email);

    // 2. Create user login credentials in Supabase and LocalStorage
    if (userCredentials && userCredentials.username && userCredentials.password) {
      await this.createAuthorizedUser({
        username: userCredentials.username,
        email: email,
        password: userCredentials.password,
        full_name: storePayload.pharmacist_name || storePayload.store_name,
        role: "admin",
        status: "active",
        store_id: newStore.id,
        store_name: storePayload.store_name
      });
    }

    // 3. Save to all stores directory
    const all = this._getAllLocalStores();
    all.unshift(newStore);
    this._saveAllLocalStores(all);

    return newStore;
  },

  async createSubscriptionOrder(details) {
    const payload = {
      action: "create_order",
      planId: details?.planId,
      cycle: details?.cycle || "yearly",
      storeName: details?.storeName || "",
      pharmacistName: details?.pharmacistName || "",
      phone: details?.phone || ""
    };

    try {
      if (typeof fetch !== "function") {
        return { ok: false, error: "Network client unavailable." };
      }
      const resp = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const ct = String(resp.headers?.get?.("content-type") || "").toLowerCase();
      if (!ct.includes("application/json")) {
        return { ok: false, error: "Subscription payment server is unavailable right now. Please try on the live site." };
      }
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        return { ok: false, error: data?.error || "Failed to initialize payment order" };
      }
      return data;
    } catch (e) {
      return { ok: false, error: "Unable to reach payment verification server." };
    }
  },

  async confirmSubscriptionAndProvision(orderCtx, storeDetails, paymentProof) {
    if (!orderCtx || !orderCtx.orderId || !orderCtx.orderToken) {
      return { ok: false, error: "Invalid payment order session. Please restart checkout." };
    }
    const reqBody = {
      action: "confirm_and_provision",
      planId: orderCtx.planId,
      cycle: orderCtx.cycle || "yearly",
      orderId: orderCtx.orderId,
      orderToken: orderCtx.orderToken,
      paymentMethod: paymentProof?.paymentMethod || "",
      paymentRef: paymentProof?.paymentRef || "",
      razorpay_order_id: paymentProof?.razorpay_order_id || "",
      razorpay_payment_id: paymentProof?.razorpay_payment_id || "",
      razorpay_signature: paymentProof?.razorpay_signature || "",
      storeDetails
    };

    try {
      if (typeof fetch !== "function") {
        return { ok: false, error: "Network client unavailable." };
      }
      const resp = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reqBody)
      });
      const ct = String(resp.headers?.get?.("content-type") || "").toLowerCase();
      if (!ct.includes("application/json")) {
        return { ok: false, error: "Payment verification server unavailable." };
      }
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        return { ok: false, error: data?.error || "Payment verification failed" };
      }
      if (data.activated === true && data.provisioned) {
        const p = data.provisioned;
        const localUsers = this._getLocalUsers();
        localUsers.push({
          id: Date.now(),
          username: p.username,
          email: p.email,
          password: p.password,
          full_name: p.pharmacistName,
          role: "admin",
          status: "active",
          store_id: p.storeId,
          store_name: p.storeName
        });
        this._saveLocalUsers(localUsers);
      }
      return data;
    } catch (e) {
      return { ok: false, error: "Payment verification request failed." };
    }
  },

  async updateStoreAdmin(userEmailOrId, updatedData) {
    const all = this._getAllLocalStores();
    const idx = all.findIndex(s => 
      String(s.id) === String(userEmailOrId) || 
      s.user_email?.toLowerCase() === String(userEmailOrId).toLowerCase()
    );

    if (idx >= 0) {
      all[idx] = { ...all[idx], ...updatedData, updated_at: new Date().toISOString() };
      this._saveAllLocalStores(all);

      const email = all[idx].user_email;
      if (email) {
        try {
          localStorage.setItem("medhub_store_" + email.toLowerCase(), JSON.stringify(all[idx]));
        } catch (e) {}
      }

      // Update Supabase if available
      if (MedHub.supabaseClient && all[idx].id) {
        try {
          await MedHub.supabaseClient
            .from("store_settings")
            .update(all[idx])
            .eq("user_email", email);
        } catch (e) {}
      }
      return all[idx];
    }
    return null;
  },

  async setStoreStatus(userEmailOrId, status) {
    const key = String(userEmailOrId).toLowerCase().trim();
    const all = this._getAllLocalStores();
    const idx = all.findIndex(s => 
      String(s.id).toLowerCase() === key || 
      s.user_email?.toLowerCase() === key ||
      s.username?.toLowerCase() === key ||
      (s.user_email && s.user_email.toLowerCase().startsWith(key + "@"))
    );

    if (idx >= 0) {
      all[idx].status = status;
      this._saveAllLocalStores(all);

      // Also update in authorized_users
      const users = this._getLocalUsers();
      const targetEmail = all[idx].user_email?.toLowerCase();
      const targetUsername = all[idx].username?.toLowerCase();
      const uIdx = users.findIndex(u => 
        u.email?.toLowerCase() === targetEmail || 
        u.username?.toLowerCase() === targetUsername ||
        u.username?.toLowerCase() === key ||
        u.email?.toLowerCase() === key ||
        (u.email && u.email.toLowerCase().startsWith(key + "@"))
      );
      if (uIdx >= 0) {
        users[uIdx].status = status;
        this._saveLocalUsers(users);
      }

      if (MedHub.supabaseClient) {
        try {
          await MedHub.supabaseClient
            .from("store_settings")
            .update({ status: status })
            .eq("user_email", all[idx].user_email);
          await MedHub.supabaseClient
            .from("authorized_users")
            .update({ status: status })
            .eq("email", all[idx].user_email);
        } catch (e) {}
      }
      return true;
    } else {
      // If store is not yet in directory list, update directly in authorized users
      const users = this._getLocalUsers();
      const uIdx = users.findIndex(u => 
        u.username?.toLowerCase() === key ||
        u.email?.toLowerCase() === key ||
        (u.email && u.email.toLowerCase().startsWith(key + "@"))
      );
      if (uIdx >= 0) {
        users[uIdx].status = status;
        this._saveLocalUsers(users);
        return true;
      }
    }
    return false;
  },

  async resetStorePassword(usernameOrEmail, newPassword) {
    const clean = usernameOrEmail.toLowerCase().trim();
    const users = this._getLocalUsers();
    const u = users.find(u => u.username?.toLowerCase() === clean || u.email?.toLowerCase() === clean);
    if (u) {
      u.password = newPassword.trim();
      this._saveLocalUsers(users);

      if (MedHub.supabaseClient) {
        try {
          await MedHub.supabaseClient
            .from("authorized_users")
            .update({ password: newPassword.trim() })
            .or(`username.ilike.${clean},email.ilike.${clean}`);
        } catch (e) {}
      }
      return true;
    }
    return false;
  },

  async deleteStore(userEmailOrId) {
    let all = this._getAllLocalStores();
    const store = all.find(s => String(s.id) === String(userEmailOrId) || s.user_email?.toLowerCase() === String(userEmailOrId).toLowerCase());
    if (store) {
      all = all.filter(s => s !== store);
      this._saveAllLocalStores(all);

      try {
        localStorage.removeItem("medhub_store_" + store.user_email?.toLowerCase());
      } catch (e) {}

      // Delete from authorized users
      let users = this._getLocalUsers();
      users = users.filter(u => u.email?.toLowerCase() !== store.user_email?.toLowerCase() && u.username !== store.username);
      this._saveLocalUsers(users);

      if (MedHub.supabaseClient) {
        try {
          await MedHub.supabaseClient.from("store_settings").delete().eq("user_email", store.user_email);
          await MedHub.supabaseClient.from("authorized_users").delete().eq("email", store.user_email);
        } catch (e) {}
      }
      return true;
    }
    return false;
  },

  // Helper for offline & per-user local storage
  _getLocalUsers() {
    try {
      const ls = localStorage.getItem("medhub_authorized_users");
      if (ls) {
        const parsed = JSON.parse(ls);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [
      { id: 1, username: "admin", email: "admin@mededuhub.com", password: "admin123", full_name: "Dr. Anil Kumar", role: "admin", status: "active" }
    ];
  },

  _saveLocalUsers(users) {
    try {
      localStorage.setItem("medhub_authorized_users", JSON.stringify(users));
    } catch (e) {}
  },

  // 1.5. AUTHORIZED USERS & AUTHENTICATION
  // Supports Store Pharmacist Login & Master Admin Super Portal
  async authenticateUser(usernameOrEmail, password, portalMode = "store") {
    if (!usernameOrEmail || !password) {
      return { success: false, message: "Please provide both username/email and password." };
    }

    const cleanInput = usernameOrEmail.trim().toLowerCase();
    const rawPass = String(password);
    const cleanPass = rawPass.trim();
    const cleanEmail = cleanInput.includes("@") ? cleanInput : `${cleanInput}@mededuhub.com`;

    // 1. CHECK MASTER ADMIN CREDENTIALS
    const masterAdmin = this._getMasterAdminCredentials();
    const isMasterUser = (cleanInput === masterAdmin.username.toLowerCase() || cleanInput === masterAdmin.email.toLowerCase());
    const isMasterPass = (cleanPass === masterAdmin.password);

    if (portalMode === "superadmin") {
      // Must match Master Admin credentials
      if (isMasterUser && isMasterPass) {
        return {
          success: true,
          isSuperAdmin: true,
          isNew: false,
          user: {
            id: "superadmin-root",
            username: masterAdmin.username,
            email: masterAdmin.email,
            name: masterAdmin.name || "Platform Master Administrator",
            role: "superadmin"
          }
        };
      } else {
        return {
          success: false,
          message: "🚫 Unauthorized: Invalid Master Admin Username or Security Key. Access restricted to Platform Owner."
        };
      }
    }

    // If logging in via standard store login with Master Admin credentials:
    if (isMasterUser && isMasterPass) {
      return {
        success: true,
        isSuperAdmin: true,
        isNew: false,
        user: {
          id: "superadmin-root",
          username: masterAdmin.username,
          email: masterAdmin.email,
          name: masterAdmin.name || "Platform Master Administrator",
          role: "superadmin"
        }
      };
    }

    // Ensure Supabase client is initialized (handles late loadConfig or transient startup errors)
    if (!MedHub.supabaseClient && typeof MedHub.ensureSupabaseClient === "function") {
      try {
        await MedHub.ensureSupabaseClient();
      } catch (e) {}
    }

    const passwordMatches = (storedPassword) => {
      if (storedPassword === undefined || storedPassword === null) return false;
      const storedStr = String(storedPassword);
      return storedStr === rawPass || storedStr.trim() === cleanPass;
    };

    const pickBestUserRow = (rows) => {
      if (!Array.isArray(rows) || rows.length === 0) return null;
      const exactUserMatch = rows.find(u =>
        String(u.username || "").trim().toLowerCase() === cleanInput && passwordMatches(u.password)
      );
      if (exactUserMatch) return exactUserMatch;
      const anyPassMatch = rows.find(u => passwordMatches(u.password));
      if (anyPassMatch) return anyPassMatch;
      const byUsername = rows.find(u => String(u.username || "").trim().toLowerCase() === cleanInput);
      return byUsername || rows[0];
    };

    // 2. Check Supabase Database for Store Pharmacist
    let supabaseAuthError = null;
    if (MedHub.supabaseClient) {
      try {
        let userRows = [];
        const byUsername = await MedHub.supabaseClient
          .from("authorized_users")
          .select("*")
          .ilike("username", cleanInput)
          .limit(10);

        if (byUsername.error) {
          supabaseAuthError = byUsername.error;
        } else if (Array.isArray(byUsername.data) && byUsername.data.length > 0) {
          userRows = byUsername.data;
        }

        if (userRows.length === 0 && !supabaseAuthError) {
          const byEmail = await MedHub.supabaseClient
            .from("authorized_users")
            .select("*")
            .ilike("email", cleanInput)
            .limit(10);
          if (byEmail.error) {
            supabaseAuthError = byEmail.error;
          } else if (Array.isArray(byEmail.data) && byEmail.data.length > 0) {
            userRows = byEmail.data;
          }
        }

        // Resilient scan fallback (handles trailing spaces in manually entered DB rows or .ilike edge cases)
        if (userRows.length === 0) {
          const allRes = await MedHub.supabaseClient
            .from("authorized_users")
            .select("*")
            .limit(200);
          if (!allRes.error && Array.isArray(allRes.data)) {
            supabaseAuthError = null;
            userRows = allRes.data.filter(u =>
              String(u.username || "").trim().toLowerCase() === cleanInput ||
              String(u.email || "").trim().toLowerCase() === cleanInput
            );
          } else if (allRes.error && !supabaseAuthError) {
            supabaseAuthError = allRes.error;
          }
        }

        const data = pickBestUserRow(userRows);
        if (data) {
          const cleanStatus = String(data.status || "active").trim().toLowerCase();
          if (cleanStatus === "suspended") {
            return {
              success: false,
              message: "🚫 Store Suspended: Your store account has been deactivated by the Master Administrator."
            };
          }
          if (cleanStatus === "pending") {
            return {
              success: false,
              message: "⏳ Verification Pending: Your UPI payment is awaiting confirmation by the Master Administrator before login activates."
            };
          }
          if (passwordMatches(data.password)) {
            const trimmedUsername = String(data.username || cleanInput).trim();
            const trimmedEmail = String(data.email || "").trim();
            const trimmedRole = String(data.role || "admin").trim() || "admin";
            const trimmedFullName = String(data.full_name || trimmedUsername).trim();

            // Find associated store in Supabase store_settings
            let matchedStore = null;
            if (data.store_id) {
              const { data: stById } = await MedHub.supabaseClient
                .from("store_settings")
                .select("*")
                .eq("id", data.store_id)
                .limit(1);
              if (stById && stById.length) matchedStore = stById[0];
            }
            if (!matchedStore && trimmedEmail) {
              const { data: stByEmail } = await MedHub.supabaseClient
                .from("store_settings")
                .select("*")
                .ilike("user_email", trimmedEmail)
                .limit(1);
              if (stByEmail && stByEmail.length) matchedStore = stByEmail[0];
            }
            if (!matchedStore) {
              const { data: stByUsername } = await MedHub.supabaseClient
                .from("store_settings")
                .select("*")
                .or(`user_email.ilike.%${trimmedUsername}%,pharmacist_name.ilike.%${trimmedFullName || trimmedUsername}%`)
                .limit(1);
              if (stByUsername && stByUsername.length) matchedStore = stByUsername[0];
            }
            if (!matchedStore && data.store_name) {
              const { data: stByName } = await MedHub.supabaseClient
                .from("store_settings")
                .select("*")
                .ilike("store_name", String(data.store_name).trim())
                .limit(1);
              if (stByName && stByName.length) matchedStore = stByName[0];
            }
            if (!matchedStore && (trimmedUsername.toLowerCase() === "admin" || trimmedEmail.toLowerCase() === "admin@mededuhub.com")) {
              const { data: stFallback } = await MedHub.supabaseClient
                .from("store_settings")
                .select("*")
                .order("id", { ascending: true })
                .limit(1);
              if (stFallback && stFallback.length) matchedStore = stFallback[0];
            }

            const matchedStatus = String(matchedStore?.status || "").trim().toLowerCase();
            if (matchedStore && matchedStatus === "suspended") {
              return {
                success: false,
                message: `🚫 Store Suspended: Your store account "${matchedStore.store_name || trimmedUsername}" has been suspended by the Master Administrator.`
              };
            }
            if (matchedStore && matchedStatus === "pending") {
              return {
                success: false,
                message: `⏳ Verification Pending: Payment confirmation for "${matchedStore.store_name || trimmedUsername}" is pending Master Admin approval.`
              };
            }

            // Cache verified DB user locally for seamless offline fallback (without deleting existing cache)
            try {
              const localUsers = this._getLocalUsers();
              const cachedUser = {
                id: data.id,
                username: trimmedUsername.toLowerCase(),
                email: (trimmedEmail || (matchedStore ? matchedStore.user_email : cleanEmail)).toLowerCase(),
                password: String(data.password ?? cleanPass),
                full_name: trimmedFullName,
                role: trimmedRole,
                status: cleanStatus || "active",
                store_id: matchedStore ? matchedStore.id : data.store_id,
                store_name: matchedStore ? matchedStore.store_name : data.store_name
              };
              const lIdx = localUsers.findIndex(u =>
                String(u.username || "").trim().toLowerCase() === cachedUser.username
              );
              if (lIdx >= 0) localUsers[lIdx] = { ...localUsers[lIdx], ...cachedUser };
              else localUsers.push(cachedUser);
              this._saveLocalUsers(localUsers);
            } catch (e) {}

            // Real-time update last_login_at (and link store_id if missing) in Supabase authorized_users
            try {
              const userPatch = {
                last_login_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
              };
              if (matchedStore && matchedStore.id && !data.store_id) {
                userPatch.store_id = matchedStore.id;
                userPatch.store_name = matchedStore.store_name;
              }
              await MedHub.supabaseClient
                .from("authorized_users")
                .update(userPatch)
                .eq("id", data.id);
            } catch (err) {}

            // Real-time update store_settings in Supabase with last_login_user and last_login_at
            if (matchedStore && matchedStore.id) {
              try {
                await MedHub.supabaseClient
                  .from("store_settings")
                  .update({
                    last_login_user: trimmedUsername,
                    last_login_at: new Date().toISOString()
                  })
                  .eq("id", matchedStore.id);
              } catch (err) {}
            }

            return {
              success: true,
              isNew: !matchedStore,
              user: {
                id: data.id,
                username: trimmedUsername,
                email: trimmedEmail || (matchedStore ? matchedStore.user_email : cleanEmail),
                name: trimmedFullName || trimmedUsername,
                role: trimmedRole,
                store_id: matchedStore ? matchedStore.id : data.store_id,
                store_name: matchedStore ? matchedStore.store_name : data.store_name
              },
              store: matchedStore
            };
          } else {
            return {
              success: false,
              message: `Incorrect password for user "${cleanInput}". Please check your password.`
            };
          }
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("Supabase auth check error:");
        supabaseAuthError = e;
      }
    }

    // 3. Check local users cache & suspension ONLY if not found/offline
    const allStores = this._getAllLocalStores();
    const matchedLocalSuspended = allStores.find(s =>
      (s.user_email?.toLowerCase() === cleanEmail ||
      s.user_email?.toLowerCase() === cleanInput ||
      s.username?.toLowerCase() === cleanInput) &&
      s.status === "suspended"
    );
    if (matchedLocalSuspended) {
      return {
        success: false,
        message: `🚫 Store Suspended: Your store account "${matchedLocalSuspended.store_name || cleanInput}" has been suspended by the Master Administrator. Contact support.`
      };
    }

    // 4. Check local users cache
    const localUsers = this._getLocalUsers();
    const existingLocal = localUsers.find(
      u => String(u.username || "").trim().toLowerCase() === cleanInput ||
           String(u.email || "").trim().toLowerCase() === cleanInput
    );

    if (existingLocal) {
      if (existingLocal.status === "suspended") {
        return {
          success: false,
          message: "🚫 Store Suspended: Your store account has been deactivated by the Master Administrator."
        };
      }
      if (
        passwordMatches(existingLocal.password) ||
        (cleanInput === "admin" && (cleanPass === "123456" || cleanPass === "admin123"))
      ) {
        const localMatchedStore = this._getAllLocalStores().find(s => 
          (existingLocal.store_id && String(s.id) === String(existingLocal.store_id)) ||
          s.user_email?.toLowerCase() === existingLocal.email?.toLowerCase() || 
          s.username?.toLowerCase() === existingLocal.username?.toLowerCase()
        ) || this._getAllLocalStores()[0];

        return {
          success: true,
          isNew: false,
          user: {
            id: existingLocal.id,
            username: existingLocal.username,
            email: existingLocal.email || cleanEmail,
            name: existingLocal.full_name || existingLocal.username,
            role: existingLocal.role || "admin",
            store_id: existingLocal.store_id || (localMatchedStore ? localMatchedStore.id : null),
            store_name: existingLocal.store_name || (localMatchedStore ? localMatchedStore.store_name : null)
          },
          store: localMatchedStore
        };
      } else {
        return {
          success: false,
          message: `Incorrect password for user "${cleanInput}". Please check your password.`
        };
      }
    }

    // If Supabase failed with an explicit query/network error, do NOT treat existing user as a brand new signup
    if (supabaseAuthError) {
      return {
        success: false,
        message: `Database connection error (${supabaseAuthError.message || "network error"}). Please check internet / Supabase config and retry.`
      };
    }

    // 5. Root admin credentials fallback
    if (
      (cleanInput === "admin" || cleanInput === "admin@mededuhub.com") &&
      (cleanPass === "123456" || cleanPass === "admin123")
    ) {
      return {
        success: true,
        isNew: false,
        user: {
          username: "admin",
          email: "admin@mededuhub.com",
          name: "Dr. Anil Kumar",
          role: "admin"
        }
      };
    }

    // If Cloud DB is NOT connected at all on this device (e.g. local static server without /api/config),
    // avoid falsely creating an empty offline store for a registered cloud user unless they connect DB or confirm.
    if (!MedHub.supabaseClient) {
      return {
        success: false,
        offlineUnconfigured: true,
        message: "Cloud Database (Supabase) is not connected. Open the live URL or enter your Supabase URL & Key under 'Connect Cloud Database' below."
      };
    }

    // 6. NEW USER: Auto-register new pharmacist account!
    const newUser = {
      id: Date.now(),
      username: cleanInput,
      email: cleanEmail,
      password: cleanPass,
      full_name: cleanInput.charAt(0).toUpperCase() + cleanInput.slice(1),
      role: "admin",
      status: "active",
      created_at: new Date().toISOString()
    };

    localUsers.push(newUser);
    this._saveLocalUsers(localUsers);

    if (MedHub.supabaseClient) {
      try {
        const { data: dbUser } = await MedHub.supabaseClient
          .from("authorized_users")
          .upsert({
            username: cleanInput,
            email: cleanEmail,
            password: cleanPass,
            full_name: newUser.full_name,
            role: "admin",
            status: "active",
            updated_at: new Date().toISOString()
          }, { onConflict: "username" })
          .select()
          .maybeSingle();

        if (dbUser && dbUser.id) {
          newUser.id = dbUser.id;
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("Could not insert new user to Supabase:");
      }
    }

    return {
      success: true,
      isNew: true,
      user: newUser
    };
  },

  async getAuthorizedUsers() {
    if (MedHub.supabaseClient) {
      try {
        const { data, error } = await MedHub.supabaseClient
          .from("authorized_users")
          .select("id, username, email, full_name, role, status, created_at")
          .order("id", { ascending: true });
        if (!error && data && data.length > 0) return data;
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("Get authorized users error:");
      }
    }
    return this._getLocalUsers().map(u => ({
      id: u.id,
      username: u.username,
      email: u.email,
      full_name: u.full_name,
      role: u.role,
      status: u.status,
      created_at: u.created_at
    }));
  },

  async createAuthorizedUser(user) {
    if (!user || !user.username || !user.password) return null;
    const cleanUser = {
      username: user.username.trim().toLowerCase(),
      email: (user.email || user.username).trim().toLowerCase(),
      password: user.password.trim(),
      full_name: user.full_name?.trim() || "Pharmacist",
      role: user.role || "admin",
      status: "active",
      updated_at: new Date().toISOString()
    };
    const numericStoreId = Number(user.store_id);
    if (Number.isInteger(numericStoreId) && numericStoreId > 0) {
      cleanUser.store_id = numericStoreId;
    }
    if (user.store_name && String(user.store_name).trim()) {
      cleanUser.store_name = String(user.store_name).trim();
    }

    // Save locally
    const localUsers = this._getLocalUsers();
    const idx = localUsers.findIndex(u => u.username === cleanUser.username || u.email === cleanUser.email);
    if (idx >= 0) {
      localUsers[idx] = { ...localUsers[idx], ...cleanUser };
    } else {
      localUsers.push({ id: Date.now(), ...cleanUser });
    }
    this._saveLocalUsers(localUsers);

    if (MedHub.supabaseClient) {
      try {
        const { data, error } = await MedHub.supabaseClient
          .from("authorized_users")
          .upsert(cleanUser, { onConflict: "username" })
          .select()
          .maybeSingle();
        if (!error && data) return data;
        // If conflict occurred on email or existing row, update directly
        const { data: updData } = await MedHub.supabaseClient
          .from("authorized_users")
          .update(cleanUser)
          .or(`username.ilike.${cleanUser.username},email.ilike.${cleanUser.email}`)
          .select()
          .limit(1);
        if (updData && updData.length) return updData[0];
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("Create authorized user error:");
      }
    }
    return cleanUser;
  },

  async deleteAuthorizedUser(id) {
    if (MedHub.supabaseClient && id) {
      try {
        await MedHub.supabaseClient
          .from("authorized_users")
          .delete()
          .eq("id", id);
        return true;
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("Delete authorized user error:");
      }
    }
    return false;
  },

  // 2. CATEGORIES
  async getCategories() {
    if (MedHub.supabaseClient) {
      try {
        const { data, error } = await MedHub.supabaseClient
          .from("categories")
          .select("*")
          .order("name", { ascending: true });
        if (!error && data && data.length > 0) {
          MedHub.state.categories = data;
          return data;
        }
      } catch (e) {
        // Table may not yet be created via migration_v2.sql; fallback gracefully
      }
    }
    return MedHub.state.categories;
  },

  async createCategory(name) {
    if (!name || !name.trim()) return null;
    const cleanName = name.trim();
    if (MedHub.supabaseClient) {
      try {
        const { data, error } = await MedHub.supabaseClient
          .from("categories")
          .insert({ name: cleanName })
          .select()
          .maybeSingle();
        if (!error && data) {
          MedHub.state.categories.push(data);
          return data;
        }
      } catch (e) {}
    }
    const newCat = { id: "cat-" + Date.now(), name: cleanName };
    MedHub.state.categories.push(newCat);
    return newCat;
  },

  // 2.5. COMPANIES / MANUFACTURERS & DRUG SCHEDULES MASTER LISTS
  _getLocalCompanies() {
    try {
      const ls = localStorage.getItem("medhub_companies");
      if (ls) {
        const parsed = JSON.parse(ls);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return MedHub.state.companies || [];
  },

  _saveLocalCompanies(list) {
    try {
      MedHub.state.companies = list;
      localStorage.setItem("medhub_companies", JSON.stringify(list));
    } catch (e) {}
  },

  async getCompanies() {
    return await this._cachedFetch("companies", 60000, async () => {
      let cloudList = [];
      if (MedHub.supabaseClient) {
        try {
          const { data, error } = await MedHub.supabaseClient
            .from("companies")
            .select("*")
            .order("name", { ascending: true });
          if (!error && data && data.length > 0) {
            cloudList = data;
          }
        } catch (e) {}
      }

      const baseList = this._getLocalCompanies();
      const merged = [];
      const seen = new Set();
      const addUnique = (item) => {
        const name = (typeof item === "string" ? item : item?.name || "").trim();
        if (!name) return;
        const key = name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(typeof item === "string" ? { id: "co-" + key, name } : { ...item, name });
        }
      };

      cloudList.forEach(addUnique);
      baseList.forEach(addUnique);
      (this._getLocalMedicines() || []).forEach(m => {
        if (m.company) addUnique(m.company);
      });

      merged.sort((a, b) => a.name.localeCompare(b.name));
      this._saveLocalCompanies(merged);
      return merged;
    });
  },

  async createCompany(name) {
    if (!name || !name.trim()) return null;
    const cleanName = name.trim();
    const existing = this._getLocalCompanies().find(c => c.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) return existing;

    let created = null;
    if (MedHub.supabaseClient) {
      try {
        const { data, error } = await MedHub.supabaseClient
          .from("companies")
          .upsert({ name: cleanName }, { onConflict: "name" })
          .select()
          .maybeSingle();
        if (!error && data) created = data;
      } catch (e) {}
    }

    const newCompany = created || { id: "co-" + Date.now(), name: cleanName };
    const list = this._getLocalCompanies();
    list.push(newCompany);
    list.sort((a, b) => a.name.localeCompare(b.name));
    this._saveLocalCompanies(list);
    this.invalidateCache("companies");
    return newCompany;
  },

  _getLocalDrugSchedules() {
    try {
      const ls = localStorage.getItem("medhub_drug_schedules");
      if (ls) {
        const parsed = JSON.parse(ls);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return MedHub.state.drugSchedules || [];
  },

  _saveLocalDrugSchedules(list) {
    try {
      MedHub.state.drugSchedules = list;
      localStorage.setItem("medhub_drug_schedules", JSON.stringify(list));
    } catch (e) {}
  },

  async getDrugSchedules() {
    return await this._cachedFetch("schedules", 60000, async () => {
      let cloudList = [];
      if (MedHub.supabaseClient) {
        try {
          const { data, error } = await MedHub.supabaseClient
            .from("drug_schedules")
            .select("*")
            .order("name", { ascending: true });
          if (!error && data && data.length > 0) {
            cloudList = data;
          }
        } catch (e) {}
      }

      const baseList = this._getLocalDrugSchedules();
      const merged = [];
      const seen = new Set();
      const addUnique = (item) => {
        const name = (typeof item === "string" ? item : item?.name || "").trim();
        if (!name) return;
        const key = name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(typeof item === "string" ? { id: "ds-" + key, name } : { ...item, name });
        }
      };

      cloudList.forEach(addUnique);
      baseList.forEach(addUnique);
      (MedHub.state.drugSchedules || []).forEach(addUnique);
      (this._getLocalMedicines() || []).forEach(m => {
        if (m.drug_schedule) addUnique(m.drug_schedule);
      });

      this._saveLocalDrugSchedules(merged);
      return merged;
    });
  },

  async createDrugSchedule(name, description = "") {
    if (!name || !name.trim()) return null;
    const cleanName = name.trim();
    const existing = this._getLocalDrugSchedules().find(s => s.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) return existing;

    let created = null;
    if (MedHub.supabaseClient) {
      try {
        const { data, error } = await MedHub.supabaseClient
          .from("drug_schedules")
          .upsert({ name: cleanName, description: description || null }, { onConflict: "name" })
          .select()
          .maybeSingle();
        if (!error && data) created = data;
      } catch (e) {}
    }

    const newSchedule = created || { id: "ds-" + Date.now(), name: cleanName, description };
    const list = this._getLocalDrugSchedules();
    list.push(newSchedule);
    this._saveLocalDrugSchedules(list);
    this.invalidateCache("schedules");
    return newSchedule;
  },

  // 3. MEDICINES & PERSISTENCE
  _getLocalMedicines() {
    try {
      const saved = localStorage.getItem("medhub_medicines");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (e) {}
    try {
      localStorage.setItem("medhub_medicines", JSON.stringify(mockMedicines));
    } catch (e) {}
    return mockMedicines;
  },

  _saveLocalMedicines(list) {
    try {
      mockMedicines = list;
      localStorage.setItem("medhub_medicines", JSON.stringify(list));
    } catch (e) {}
  },

  _getLocalBatches() {
    try {
      const saved = localStorage.getItem("medhub_batches");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    try {
      localStorage.setItem("medhub_batches", JSON.stringify(mockBatches));
    } catch (e) {}
    return mockBatches;
  },

  _saveLocalBatches(list) {
    try {
      mockBatches = list;
      localStorage.setItem("medhub_batches", JSON.stringify(list));
    } catch (e) {}
  },

  async getMedicines() {
    const storeId = this.getActiveStoreId();
    return await this._cachedFetch(`medicines:${storeId || "default"}`, 60000, async () => {
      let list = null;
      const mwRes = await this._callMiddleware("inventory", "GET");
      if (mwRes && Array.isArray(mwRes.medicines)) {
        list = this._normalizeMedicines(mwRes.medicines);
      }
      if (!list && MedHub.supabaseClient) {
        try {
          const applyStore = (q) => {
            if (!storeId) return q;
            return storeId === 1 ? q.or("store_id.eq.1,store_id.is.null") : q.eq("store_id", storeId);
          };

          // First try medicine_stock view
          const { data, error } = await this._queryByStoreScope((withStore) => {
            let q = MedHub.supabaseClient
              .from("medicine_stock")
              .select("*")
              .neq("is_active", false)
              .order("name", { ascending: true });
            return withStore ? applyStore(q) : q;
          }, storeId, "medicine_stock");

          if (!error && Array.isArray(data)) {
            const fracByMed = this._getMedFracTotals();
            list = data.map(m => {
              const fracAdd = Number(fracByMed.get(String(m.id)) || 0);
              const qty = Number(((Number(m.available_qty) || 0) + fracAdd).toFixed(4));
              const normMrp = Number(m.mrp) > 0 ? Number(m.mrp) : (Number(m.selling_rate) || 0);
              const inferredCat = typeof MedHub.inferMedicineCategory === "function" ? MedHub.inferMedicineCategory(m.name) : "";
              const normCat = (!m.category || (m.category === "Tablet" && inferredCat && inferredCat !== "Tablet"))
                ? (inferredCat || "Tablet")
                : m.category;
              return {
                ...m,
                mrp: normMrp,
                selling_rate: Number(m.selling_rate) > 0 ? Number(m.selling_rate) : normMrp,
                category: normCat,
                available_qty: qty,
                nearest_expiry: m.nearest_expiry || "—",
                status: MedHub.computeStockStatus ? MedHub.computeStockStatus(qty) : (qty <= 0 ? "out" : (qty <= 1 ? "low" : "in"))
              };
            });
          } else {
            // Fallback: fetch from medicines directly
            const { data: rawMeds, error: medErr } = await this._queryByStoreScope((withStore) => {
              let q = MedHub.supabaseClient
                .from("medicines")
                .select("*")
                .neq("is_active", false)
                .order("name", { ascending: true });
              return withStore ? applyStore(q) : q;
            }, storeId, "medicines");

            if (!medErr && Array.isArray(rawMeds)) {
              const fracByMed = this._getMedFracTotals();
              list = rawMeds.map(m => {
                const fracAdd = Number(fracByMed.get(String(m.id)) || 0);
                const qty = Number(((Number(m.available_qty) || 0) + fracAdd).toFixed(4));
                const normMrp = Number(m.mrp) > 0 ? Number(m.mrp) : (Number(m.selling_rate) || 0);
                const inferredCat = typeof MedHub.inferMedicineCategory === "function" ? MedHub.inferMedicineCategory(m.name) : "";
                const normCat = (!m.category || (m.category === "Tablet" && inferredCat && inferredCat !== "Tablet"))
                  ? (inferredCat || "Tablet")
                  : m.category;
                return {
                  ...m,
                  mrp: normMrp,
                  selling_rate: Number(m.selling_rate) > 0 ? Number(m.selling_rate) : normMrp,
                  category: normCat,
                  available_qty: qty,
                  nearest_expiry: m.nearest_expiry || "—",
                  status: MedHub.computeStockStatus ? MedHub.computeStockStatus(qty) : (qty <= 0 ? "out" : (qty <= 1 ? "low" : "in"))
                };
              });
            }
          }
        } catch (e) {
          MedHub.safeWarn && MedHub.safeWarn("Medicines fetch fallback:");
        }
      }

      if (Array.isArray(list)) {
        list = this.ensureMedicinesTaxSplit(list);
        this._saveLocalMedicines(list);
        if (MedHub.state) MedHub.state.medicines = list;
        return list;
      }
      const localFallback = this.ensureMedicinesTaxSplit(this._getLocalMedicines());
      if (MedHub.state && (!MedHub.state.medicines || !MedHub.state.medicines.length)) {
        MedHub.state.medicines = localFallback;
      }
      return localFallback;
    });
  },

  async searchMedicines(query) {
    if (!query || query.trim().length === 0) return [];
    const q = query.trim().toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);

    // Fast path: search hydrated in-memory/local catalog instantly with zero keystroke network lag
    const localStoreMeds = (MedHub.state?.medicines && MedHub.state.medicines.length)
      ? MedHub.state.medicines
      : this._getLocalMedicines();
    const hasLiveCache = Boolean(
      (MedHub.state?.medicines && MedHub.state.medicines.length) ||
      Array.from(this._memCache.keys()).some(k => k.startsWith("medicines:"))
    );

    let results = [];
    if (!hasLiveCache && MedHub.supabaseClient) {
      try {
        const { data, error } = await MedHub.supabaseClient
          .from("medicine_stock")
          .select("*")
          .neq("is_active", false)
          .or(`name.ilike.%${q}%,generic_name.ilike.%${q}%,company.ilike.%${q}%,salt_composition.ilike.%${q}%,category.ilike.%${q}%`)
          .limit(100);
        if (!error && data && data.length) {
          results = data;
        } else {
          const { data: rawMeds, error: medErr } = await MedHub.supabaseClient
            .from("medicines")
            .select("*")
            .neq("is_active", false)
            .or(`name.ilike.%${q}%,generic_name.ilike.%${q}%,company.ilike.%${q}%,salt_composition.ilike.%${q}%,category.ilike.%${q}%`)
            .limit(100);
          if (!medErr && rawMeds && rawMeds.length) {
            results = rawMeds;
          }
        }
      } catch (e) {}
    }

    const localMatches = localStoreMeds.filter(m => {
      if (m.is_active === false) return false;
      const fullText = `${m.name || ""} ${m.generic_name || ""} ${m.salt_composition || ""} ${m.company || ""} ${m.category || ""} ${m.barcode || ""}`.toLowerCase();
      return tokens.every(token => fullText.includes(token));
    });

    if (!results.length) {
      results = localMatches;
    } else {
      localMatches.forEach(lm => {
        if (!results.some(r => String(r.id) === String(lm.id) || (r.name && r.name.toLowerCase() === lm.name.toLowerCase()))) {
          results.push(lm);
        }
      });
    }

    if (tokens.length > 1) {
      results = results.filter(m => {
        const fullText = `${m.name || ""} ${m.generic_name || ""} ${m.salt_composition || ""} ${m.company || ""} ${m.category || ""} ${m.barcode || ""}`.toLowerCase();
        return tokens.every(token => fullText.includes(token));
      });
    }

    results.sort((a, b) => {
      const aStarts = (a.name || "").toLowerCase().startsWith(q);
      const bStarts = (b.name || "").toLowerCase().startsWith(q);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;
      return (a.name || "").localeCompare(b.name || "");
    });

    return results;
  },

  async getBatches(medicineId) {
    return await this._cachedFetch(`batches:${medicineId}`, 60000, async () => {
      const mwRes = await this._callMiddleware("inventory", "GET", { query: { medicine_id: medicineId } });
      if (mwRes && Array.isArray(mwRes.batches) && mwRes.batches.length) {
        const applied = this._applyBatchFracToList(mwRes.batches);
        const active = applied.filter(b => Number(b.quantity) > 0);
        if (active.length) return active;
      }
      if (MedHub.supabaseClient && this._isUuid(String(medicineId))) {
        try {
          const { data, error } = await MedHub.supabaseClient
            .from("medicine_batches")
            .select("*")
            .eq("medicine_id", medicineId)
            .order("expiry_date", { ascending: true });
          if (!error && data && data.length) {
            const applied = this._applyBatchFracToList(data).filter(b => Number(b.quantity) > 0);
            if (applied.length) {
              const today = new Date().toISOString().slice(0, 10);
              const nonExpired = applied.filter(b => !b.expiry_date || String(b.expiry_date).slice(0, 10) >= today);
              return nonExpired.length ? nonExpired : applied;
            }
          }
        } catch (e) {
          MedHub.safeWarn && MedHub.safeWarn("Batches query err:");
        }
      }
      const localBatches = this._getLocalBatches();
      return localBatches.filter(b => String(b.medicine_id) === String(medicineId) && Number(b.quantity) > 0);
    });
  },

  async createMedicine(medData, initialBatch = null) {
    this._ensureCacheContext();
    let createdMed = null;
    const storeId = this.getActiveStoreId();

    const hasCgst = medData.cgst_percent !== undefined && medData.cgst_percent !== null && medData.cgst_percent !== "";
    const hasSgst = medData.sgst_percent !== undefined && medData.sgst_percent !== null && medData.sgst_percent !== "";
    const hasGst = medData.gst_percent !== undefined && medData.gst_percent !== null && medData.gst_percent !== "";
    const cgstVal = hasCgst ? Math.max(0, Number(medData.cgst_percent) || 0) : (hasGst ? Number(((Number(medData.gst_percent) || 0) / 2).toFixed(2)) : 2.5);
    const sgstVal = hasSgst ? Math.max(0, Number(medData.sgst_percent) || 0) : (hasGst ? Number(((Number(medData.gst_percent) || 0) / 2).toFixed(2)) : cgstVal);
    const gstTotal = Number((cgstVal + sgstVal).toFixed(2));
    const medDataNorm = { ...medData, cgst_percent: cgstVal, sgst_percent: sgstVal, gst_percent: gstTotal };

    const mwMedRes = await this._callMiddleware("inventory", "POST", {
      body: { medicine: medDataNorm, initialBatch }
    });
    if (mwMedRes && mwMedRes.medicine && mwMedRes.medicine.id) {
      createdMed = { ...mwMedRes.medicine, cgst_percent: cgstVal, sgst_percent: sgstVal, gst_percent: gstTotal };
      this._saveMedTaxSplit(createdMed.id, createdMed.name, cgstVal, sgstVal);
    }

    if (!createdMed && MedHub.supabaseClient) {
      try {
        const basePayload = {
          name: medDataNorm.name,
          company: medDataNorm.company,
          generic_name: medDataNorm.generic_name || "",
          category: medDataNorm.category || "Tablet",
          mrp: Number(medDataNorm.mrp) || 0,
          gst_percent: Math.round(gstTotal),
          reorder_level: Number(medDataNorm.reorder_level) || 10,
          is_active: true
        };
        const payload = { ...basePayload };
        if (storeId) payload.store_id = storeId;
        if (medData.salt_composition) payload.salt_composition = medData.salt_composition;
        if (medData.drug_schedule) payload.drug_schedule = medData.drug_schedule;
        if (medData.pack_size) payload.pack_size = medData.pack_size;
        if (medData.hsn_code) payload.hsn_code = medData.hsn_code;
        if (medData.barcode) payload.barcode = medData.barcode;
        if (medData.purchase_price) payload.purchase_price = Number(medData.purchase_price);
        if (medData.selling_rate) payload.selling_rate = Number(medData.selling_rate);

        const noStorePayload = { ...payload };
        delete noStorePayload.store_id;
        const candidates = [];
        if (storeId) candidates.push({ mode: "full_store", data: payload });
        candidates.push({ mode: "full_no_store", data: noStorePayload });
        candidates.push({ mode: "base", data: basePayload });
        if (this._schemaFlags.medInsertMode) {
          const mIdx = candidates.findIndex(c => c.mode === this._schemaFlags.medInsertMode);
          if (mIdx > 0) {
            const [picked] = candidates.splice(mIdx, 1);
            candidates.unshift(picked);
          }
        }

        let res = { data: null, error: null };
        for (const cand of candidates) {
          res = await MedHub.supabaseClient.from("medicines").insert(cand.data).select().single();
          if (!res.error && res.data) {
            this._schemaFlags.medInsertMode = cand.mode;
            break;
          }
          if (!this._isSchemaError(res.error)) break;
        }

        if (!res.error && res.data) {
          createdMed = res.data;
          if (initialBatch && initialBatch.batch_no) {
            const normExp = this._normalizeDateForPg(initialBatch.expiry_date) || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
            const rawQty = Math.max(0, Number(initialBatch.quantity) || 0);
            const batchPayload = {
              medicine_id: createdMed.id,
              batch_no: initialBatch.batch_no,
              expiry_date: normExp,
              purchase_price: Number(medData.purchase_price) || 0,
              selling_price: Number(medData.selling_rate) || Number(medData.mrp) || 0,
              quantity: this._schemaFlags.batchIntQty && !Number.isInteger(rawQty)
                ? (rawQty > 0 ? Math.max(1, Math.round(rawQty)) : 0)
                : rawQty
            };
            if (storeId && !this._schemaFlags.batchInsertNoStore) batchPayload.store_id = storeId;
            let bRes = await MedHub.supabaseClient.from("medicine_batches").insert(batchPayload);
            if (bRes.error && batchPayload.store_id && this._isSchemaError(bRes.error)) {
              this._schemaFlags.batchInsertNoStore = true;
              delete batchPayload.store_id;
              bRes = await MedHub.supabaseClient.from("medicine_batches").insert(batchPayload);
            }
            if (bRes.error && !Number.isInteger(batchPayload.quantity)) {
              this._schemaFlags.batchIntQty = true;
              batchPayload.quantity = batchPayload.quantity > 0 ? Math.max(1, Math.round(batchPayload.quantity)) : 0;
              await MedHub.supabaseClient.from("medicine_batches").insert(batchPayload);
            }
          }
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("createMedicine Supabase error");
      }
    }

    const newId = createdMed ? createdMed.id : "med-" + Date.now();
    const qty = (initialBatch && Number(initialBatch.quantity)) || 0;
    const normMrp = Number(medData.mrp) > 0 ? Number(medData.mrp) : (Number(medData.selling_rate) || 0);
    const inferredCat = typeof MedHub.inferMedicineCategory === "function" ? MedHub.inferMedicineCategory(medData.name) : "";
    const normCat = (!medData.category || (medData.category === "Tablet" && inferredCat && inferredCat !== "Tablet"))
      ? (inferredCat || "Tablet")
      : medData.category;
    const finalMed = {
      id: newId,
      store_id: storeId || undefined,
      ...medData,
      category: normCat,
      mrp: normMrp,
      selling_rate: Number(medData.selling_rate) > 0 ? Number(medData.selling_rate) : normMrp,
      reorder_level: 1,
      available_qty: qty,
      nearest_expiry: (initialBatch && initialBatch.expiry_date) || "—",
      status: MedHub.computeStockStatus ? MedHub.computeStockStatus(qty) : (qty <= 0 ? "out" : (qty <= 1 ? "low" : "in")),
      is_active: true
    };

    const localMeds = this._getLocalMedicines();
    localMeds.unshift(finalMed);
    this._saveLocalMedicines(localMeds);
    this._syncMedicinesMemCache(localMeds);

    if (initialBatch && initialBatch.batch_no) {
      const localBatches = this._getLocalBatches();
      localBatches.push({
        id: "b-" + Date.now(),
        medicine_id: newId,
        batch_no: initialBatch.batch_no,
        expiry_date: initialBatch.expiry_date,
        purchase_price: Number(medData.purchase_price) || 0,
        selling_price: Number(medData.selling_rate) || Number(medData.mrp) || 0,
        quantity: qty
      });
      this._saveLocalBatches(localBatches);
    }

    this._memCache.delete(`batches:${newId}`);
    this._notifyDataUpdated("medicines:", "batches:");
    return finalMed;
  },

  async updateMedicine(id, medData) {
    let updatedMed = null;
    const hasCgst = medData.cgst_percent !== undefined && medData.cgst_percent !== null && medData.cgst_percent !== "";
    const hasSgst = medData.sgst_percent !== undefined && medData.sgst_percent !== null && medData.sgst_percent !== "";
    const hasGst = medData.gst_percent !== undefined && medData.gst_percent !== null && medData.gst_percent !== "";
    const cgstVal = hasCgst ? Math.max(0, Number(medData.cgst_percent) || 0) : (hasGst ? Number(((Number(medData.gst_percent) || 0) / 2).toFixed(2)) : 2.5);
    const sgstVal = hasSgst ? Math.max(0, Number(medData.sgst_percent) || 0) : (hasGst ? Number(((Number(medData.gst_percent) || 0) / 2).toFixed(2)) : cgstVal);
    const gstTotal = Number((cgstVal + sgstVal).toFixed(2));
    this._saveMedTaxSplit(id, medData.name, cgstVal, sgstVal);

    if (MedHub.supabaseClient && id && this._isUuid(String(id))) {
      try {
        const payload = {
          name: medData.name,
          company: medData.company,
          generic_name: medData.generic_name || "",
          category: medData.category || "Tablet",
          mrp: Number(medData.mrp) || 0,
          gst_percent: Math.round(gstTotal),
          reorder_level: Number(medData.reorder_level) || 10
        };
        if (medData.salt_composition !== undefined) payload.salt_composition = medData.salt_composition;
        if (medData.drug_schedule !== undefined) payload.drug_schedule = medData.drug_schedule;
        if (medData.pack_size !== undefined) payload.pack_size = medData.pack_size;
        if (medData.hsn_code !== undefined) payload.hsn_code = medData.hsn_code;
        if (medData.barcode !== undefined) payload.barcode = medData.barcode;
        if (medData.purchase_price !== undefined) payload.purchase_price = Number(medData.purchase_price);
        if (medData.selling_rate !== undefined) payload.selling_rate = Number(medData.selling_rate);
        if (medData.rack_location !== undefined) payload.rack_location = medData.rack_location;

        let { data, error } = await MedHub.supabaseClient
          .from("medicines")
          .update(payload)
          .eq("id", id)
          .select()
          .maybeSingle();
        if (error && this._isSchemaError(error) && payload.hsn_code !== undefined) {
          const fallbackPayload = { ...payload };
          delete fallbackPayload.hsn_code;
          ({ data, error } = await MedHub.supabaseClient
            .from("medicines")
            .update(fallbackPayload)
            .eq("id", id)
            .select()
            .maybeSingle());
        }
        if (!error && data) {
          updatedMed = data;
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("updateMedicine Supabase error:");
      }
    }

    const localMeds = this._getLocalMedicines();
    const localIdx = localMeds.findIndex(m => String(m.id) === String(id));
    if (localIdx >= 0) {
      localMeds[localIdx] = {
        ...localMeds[localIdx],
        ...medData,
        ...(updatedMed || {}),
        cgst_percent: cgstVal,
        sgst_percent: sgstVal,
        gst_percent: gstTotal
      };
      this._saveLocalMedicines(localMeds);
      this._syncMedicinesMemCache(localMeds);
      this._notifyDataUpdated("medicines:");
      return localMeds[localIdx];
    }
    this._notifyDataUpdated("medicines:");
    return { ...(updatedMed || medData), cgst_percent: cgstVal, sgst_percent: sgstVal, gst_percent: gstTotal };
  },

  async deleteMedicine(id) {
    if (MedHub.supabaseClient && id && this._isUuid(String(id))) {
      try {
        await MedHub.supabaseClient.from("medicine_batches").delete().eq("medicine_id", id);
        const { error } = await MedHub.supabaseClient.from("medicines").delete().eq("id", id);
        if (error) {
          MedHub.safeWarn && MedHub.safeWarn("Hard delete failed");
          await MedHub.supabaseClient.from("medicines").update({ is_active: false }).eq("id", id);
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("deleteMedicine Supabase error");
        try {
          await MedHub.supabaseClient.from("medicines").update({ is_active: false }).eq("id", id);
        } catch (e2) {}
      }
    }

    let localMeds = this._getLocalMedicines();
    localMeds = localMeds.filter(m => String(m.id) !== String(id));
    this._saveLocalMedicines(localMeds);

    let localBatches = this._getLocalBatches();
    localBatches = localBatches.filter(b => String(b.medicine_id) !== String(id));
    this._saveLocalBatches(localBatches);

    this.invalidateCache("medicines:", `batches:${id}`);
    return true;
  },

  async addStockBatch(medicineId, batchData) {
    this._ensureCacheContext();
    const qty = Number(batchData.quantity) || 0;
    const batchNo = (batchData.batch_no || "BT-" + Date.now().toString().slice(-4)).trim();
    const expiry = batchData.expiry_date || "2027-12";
    const normExp = this._normalizeDateForPg(expiry) || (expiry.length === 7 ? `${expiry}-01` : expiry);
    const purRate = Number(batchData.purchase_price) || 0;
    const selRate = Number(batchData.selling_price) || 0;
    const storeId = this.getActiveStoreId();

    let batchSyncedCloud = false;
    const mwBatchRes = await this._callMiddleware("inventory", "POST", {
      body: { action: "add_batch", medicine_id: medicineId, batch: batchData }
    });
    if (mwBatchRes && mwBatchRes.added) {
      batchSyncedCloud = true;
    }

    const cloudTasks = [];
    if (!batchSyncedCloud && MedHub.supabaseClient && medicineId && this._isUuid(String(medicineId))) {
      cloudTasks.push((async () => {
        try {
          const { data: existingBatches } = await MedHub.supabaseClient
            .from("medicine_batches")
            .select("id, quantity")
            .eq("medicine_id", medicineId)
            .eq("batch_no", batchNo)
            .limit(1);

          if (existingBatches && existingBatches.length > 0) {
            const cur = existingBatches[0];
            const rawNextQty = Number(((Number(cur.quantity) || 0) + qty).toFixed(4));
            const updPayload = {
              quantity: this._schemaFlags.batchIntQty && !Number.isInteger(rawNextQty)
                ? (rawNextQty > 0 ? Math.max(1, Math.round(rawNextQty)) : 0)
                : rawNextQty,
              expiry_date: normExp
            };
            if (purRate > 0) updPayload.purchase_price = purRate;
            if (selRate > 0) updPayload.selling_price = selRate;
            const updRes = await MedHub.supabaseClient.from("medicine_batches").update(updPayload).eq("id", cur.id);
            if (updRes.error && !Number.isInteger(updPayload.quantity)) {
              this._schemaFlags.batchIntQty = true;
              updPayload.quantity = updPayload.quantity > 0 ? Math.max(1, Math.round(updPayload.quantity)) : 0;
              await MedHub.supabaseClient.from("medicine_batches").update(updPayload).eq("id", cur.id);
            }
          } else {
            const batchPayload = {
              medicine_id: medicineId,
              batch_no: batchNo,
              expiry_date: normExp,
              purchase_price: purRate,
              selling_price: selRate,
              quantity: this._schemaFlags.batchIntQty && !Number.isInteger(qty)
                ? (qty > 0 ? Math.max(1, Math.round(qty)) : 0)
                : qty
            };
            if (storeId && !this._schemaFlags.batchInsertNoStore) batchPayload.store_id = storeId;
            let bRes = await MedHub.supabaseClient.from("medicine_batches").insert(batchPayload);
            if (bRes.error && batchPayload.store_id && this._isSchemaError(bRes.error)) {
              this._schemaFlags.batchInsertNoStore = true;
              delete batchPayload.store_id;
              bRes = await MedHub.supabaseClient.from("medicine_batches").insert(batchPayload);
            }
            if (bRes.error && !Number.isInteger(batchPayload.quantity)) {
              this._schemaFlags.batchIntQty = true;
              batchPayload.quantity = batchPayload.quantity > 0 ? Math.max(1, Math.round(batchPayload.quantity)) : 0;
              await MedHub.supabaseClient.from("medicine_batches").insert(batchPayload);
            }
          }
        } catch (e) {
          MedHub.safeWarn && MedHub.safeWarn("addStockBatch Supabase error:");
        }
      })());

      const medUpd = {};
      if (purRate > 0) medUpd.purchase_price = purRate;
      if (selRate > 0) {
        medUpd.selling_rate = selRate;
        medUpd.mrp = Number(batchData.mrp) > 0 ? Number(batchData.mrp) : selRate;
      }
      if (Object.keys(medUpd).length) {
        cloudTasks.push(
          Promise.resolve(MedHub.supabaseClient.from("medicines").update(medUpd).eq("id", medicineId)).catch(() => {})
        );
      }
      await Promise.all(cloudTasks);
    }

    const localBatches = this._getLocalBatches();
    localBatches.push({
      id: "b-" + Date.now(),
      medicine_id: medicineId,
      batch_no: batchNo,
      expiry_date: expiry,
      purchase_price: purRate,
      selling_price: selRate,
      quantity: qty
    });
    this._saveLocalBatches(localBatches);

    const localMeds = this._getLocalMedicines();
    const med = localMeds.find(m => String(m.id) === String(medicineId));
    if (med) {
      med.available_qty = (Number(med.available_qty) || 0) + qty;
      med.nearest_expiry = expiry;
      med.status = MedHub.computeStockStatus ? MedHub.computeStockStatus(med.available_qty) : (med.available_qty <= 0 ? "out" : (med.available_qty <= 1 ? "low" : "in"));
      if (purRate > 0) med.purchase_price = purRate;
      if (selRate > 0) {
        med.selling_rate = selRate;
        med.mrp = Number(batchData.mrp) > 0 ? Number(batchData.mrp) : selRate;
      }
      this._saveLocalMedicines(localMeds);
      this._syncMedicinesMemCache(localMeds);
    }
    this._memCache.delete(`batches:${medicineId}`);
    this._notifyDataUpdated("medicines:", `batches:${medicineId}`);
    return true;
  },

  async updateStockBatch(batchId, newQuantity, medicineId) {
    const qty = Math.max(0, Number(newQuantity) || 0);
    if (MedHub.supabaseClient && batchId) {
      try {
        await MedHub.supabaseClient
          .from("medicine_batches")
          .update({ quantity: qty })
          .eq("id", batchId);
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("updateStockBatch Supabase error:");
      }
    }

    const localBatches = this._getLocalBatches();
    const b = localBatches.find(x => String(x.id) === String(batchId));
    if (b) {
      b.quantity = qty;
      this._saveLocalBatches(localBatches);
    }
    this.invalidateCache("medicines:", "batches:");
    return true;
  },

  async updateMedicineBatch(batchId, medicineId, patchData) {
    const expPg = patchData.expiry_date ? (this._normalizeDateForPg(patchData.expiry_date) || patchData.expiry_date) : null;
    const qty = patchData.quantity !== undefined ? Math.max(0, Number(patchData.quantity) || 0) : undefined;
    const batchNo = patchData.batch_no ? String(patchData.batch_no).trim() : undefined;

    if (MedHub.supabaseClient && this._isUuid(String(batchId))) {
      try {
        const upd = {};
        if (batchNo !== undefined) upd.batch_no = batchNo;
        if (expPg) upd.expiry_date = expPg;
        if (qty !== undefined) upd.quantity = qty;
        if (Object.keys(upd).length > 0) {
          const updRes = await MedHub.supabaseClient.from("medicine_batches").update(upd).eq("id", batchId);
          if (updRes.error && upd.quantity !== undefined && !Number.isInteger(upd.quantity)) {
            upd.quantity = upd.quantity > 0 ? Math.max(1, Math.round(upd.quantity)) : 0;
            await MedHub.supabaseClient.from("medicine_batches").update(upd).eq("id", batchId);
          }
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("updateMedicineBatch Supabase error:");
      }
    } else if (MedHub.supabaseClient && this._isUuid(String(medicineId)) && expPg) {
      // If no batchId existed yet, create one when user sets expiry/qty in Edit Medicine
      try {
        const insPayload = {
          medicine_id: medicineId,
          batch_no: batchNo || "BT-" + Date.now().toString().slice(-4),
          expiry_date: expPg,
          purchase_price: Number(patchData.purchase_price) || 0,
          selling_price: Number(patchData.selling_price) || 0,
          quantity: qty !== undefined ? qty : 0
        };
        const insRes = await MedHub.supabaseClient.from("medicine_batches").insert(insPayload);
        if (insRes.error && !Number.isInteger(insPayload.quantity)) {
          insPayload.quantity = insPayload.quantity > 0 ? Math.max(1, Math.round(insPayload.quantity)) : 0;
          await MedHub.supabaseClient.from("medicine_batches").insert(insPayload);
        }
      } catch (e) {}
    }

    const localBatches = this._getLocalBatches();
    let localB = batchId ? localBatches.find(x => String(x.id) === String(batchId)) : null;
    if (!localB && medicineId) {
      localB = localBatches.find(x => String(x.medicine_id) === String(medicineId));
    }
    if (localB) {
      if (batchNo !== undefined) localB.batch_no = batchNo;
      if (expPg || patchData.expiry_date) localB.expiry_date = expPg || patchData.expiry_date;
      if (qty !== undefined) localB.quantity = qty;
    } else if (medicineId && (expPg || patchData.expiry_date)) {
      localBatches.push({
        id: "b-" + Date.now(),
        medicine_id: medicineId,
        batch_no: batchNo || "BT-01",
        expiry_date: expPg || patchData.expiry_date,
        purchase_price: Number(patchData.purchase_price) || 0,
        selling_price: Number(patchData.selling_price) || 0,
        quantity: qty !== undefined ? qty : 0
      });
    }
    this._saveLocalBatches(localBatches);

    // Sync nearest_expiry and available_qty on local medicine record
    if (medicineId) {
      const localMeds = this._getLocalMedicines();
      const med = localMeds.find(m => String(m.id) === String(medicineId));
      if (med) {
        const medBatches = localBatches.filter(x => String(x.medicine_id) === String(medicineId));
        if (medBatches.length > 0) {
          med.available_qty = medBatches.reduce((sum, x) => sum + (Number(x.quantity) || 0), 0);
          const sortedExp = medBatches.map(x => x.expiry_date).filter(Boolean).sort();
          if (sortedExp.length > 0) med.nearest_expiry = sortedExp[0];
        } else if (expPg || patchData.expiry_date) {
          med.nearest_expiry = expPg || patchData.expiry_date;
          if (qty !== undefined) med.available_qty = qty;
        }
        med.status = MedHub.computeStockStatus ? MedHub.computeStockStatus(med.available_qty) : (med.available_qty <= 0 ? "out" : (med.available_qty <= 1 ? "low" : "in"));
        this._saveLocalMedicines(localMeds);
        this._syncMedicinesMemCache(localMeds);
      }
    }
    if (medicineId) this._memCache.delete(`batches:${medicineId}`);
    this._notifyDataUpdated("medicines:", "batches:");
    return true;
  },

  async getAllStockBatches() {
    let list = [];
    if (MedHub.supabaseClient) {
      try {
        const { data: batches, error } = await MedHub.supabaseClient
          .from("medicine_batches")
          .select("*, medicines(name, generic_name, company, category, pack_size, mrp, salt_composition)")
          .order("created_at", { ascending: false });
        if (!error && batches && batches.length) {
          list = batches.map(b => ({
            id: b.id,
            medicine_id: b.medicine_id,
            batch_no: b.batch_no || "BT-DEFAULT",
            expiry_date: b.expiry_date,
            purchase_price: Number(b.purchase_price) || 0,
            selling_price: Number(b.selling_price) || Number(b.medicines?.mrp) || 0,
            mrp: Number(b.medicines?.mrp) || Number(b.selling_price) || 0,
            quantity: Number(b.quantity) || 0,
            medicine_name: b.medicines?.name || "Medicine",
            generic_name: b.medicines?.generic_name || "",
            company: b.medicines?.company || "Pharma",
            category: b.medicines?.category || "Tablet",
            pack_size: b.medicines?.pack_size || "1x10",
            salt_composition: b.medicines?.salt_composition || b.medicines?.generic_name || ""
          }));
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("getAllStockBatches Supabase error:");
      }
    }

    if (!list.length) {
      const meds = this._getLocalMedicines();
      const batches = this._getLocalBatches();
      list = batches.map(b => {
        const med = meds.find(m => String(m.id) === String(b.medicine_id)) || {};
        return {
          id: b.id,
          medicine_id: b.medicine_id,
          batch_no: b.batch_no || "BT-01",
          expiry_date: b.expiry_date,
          purchase_price: Number(b.purchase_price) || 0,
          selling_price: Number(b.selling_price) || Number(med.mrp) || 0,
          mrp: Number(med.mrp) || Number(b.selling_price) || 0,
          quantity: Number(b.quantity) || 0,
          medicine_name: med.name || "Medicine",
          generic_name: med.generic_name || "",
          company: med.company || "Standard Pharma",
          category: med.category || "Tablet",
          pack_size: med.pack_size || "1x10",
          salt_composition: med.salt_composition || med.generic_name || ""
        };
      });
    }

    return list;
  },

  // 4. BILLS & SALES
  _isUuid(val) {
    return typeof val === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
  },

  _normalizeDateForPg(dateStr) {
    if (!dateStr || dateStr === "—") return null;
    const s = String(dateStr).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
    if (/^\d{1,2}\/\d{2}$/.test(s)) {
      const [mm, yy] = s.split("/");
      return `20${yy}-${mm.padStart(2, "0")}-01`;
    }
    if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(s)) {
      const [dd, mm, yyyy] = s.split("-");
      return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
    }
    return null;
  },

  _getLocalBills() {
    try {
      const saved = localStorage.getItem("medhub_bills");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return mockBills;
  },

  _saveLocalBills(list) {
    try {
      mockBills = list;
      localStorage.setItem("medhub_bills", JSON.stringify(list));
    } catch (e) {}
  },

  isNrxSchedule(sch) {
    return /\bNRX\b|NARCOTIC/i.test(String(sch || "").trim());
  },

  _getSavedDoctorsStorageKey() {
    const scope = (this.getActiveStoreId() || "default").toString().toLowerCase().trim();
    return `medhub_saved_doctors:${scope}`;
  },

  getSavedDoctors() {
    const byName = new Map();
    let hiddenSet = new Set();
    try {
      const delRaw = localStorage.getItem(`${this._getSavedDoctorsStorageKey()}:deleted`);
      const delArr = delRaw ? JSON.parse(delRaw) : [];
      if (Array.isArray(delArr)) hiddenSet = new Set(delArr.map(x => String(x || "").trim().toLowerCase()));
    } catch (e) {}

    const upsertDoc = (name, phone, updatedAt = "", allowFromStorage = false) => {
      const cleanName = String(name || "").trim();
      const cleanPhone = String(phone || "").replace(/\D/g, "").slice(-10);
      if (!cleanName || cleanName.toLowerCase() === "self / direct" || cleanName.toLowerCase() === "self") return;
      const key = cleanName.toLowerCase();
      if (!allowFromStorage && hiddenSet.has(key)) return;
      const prev = byName.get(key);
      if (!prev) {
        byName.set(key, { name: cleanName, phone: cleanPhone, updatedAt: updatedAt || "" });
      } else {
        if (cleanPhone && (!prev.phone || updatedAt > (prev.updatedAt || ""))) {
          prev.phone = cleanPhone;
        }
        if (updatedAt && updatedAt > (prev.updatedAt || "")) {
          prev.name = cleanName;
          prev.updatedAt = updatedAt;
        }
      }
    };

    try {
      const raw = localStorage.getItem(this._getSavedDoctorsStorageKey());
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        parsed.forEach(d => upsertDoc(d?.name, d?.phone, d?.updatedAt || "", true));
      }
    } catch (e) {}

    // Also include doctors already present in stored bills
    try {
      const bills = this._getLocalBills();
      for (const b of bills) {
        if (b?.doctor_name) {
          upsertDoc(b.doctor_name, b.doctor_phone || "", b.bill_date || b.created_at || "", false);
        }
      }
    } catch (e) {}

    return Array.from(byName.values()).sort((a, b) => {
      const ta = new Date(a.updatedAt || 0).getTime() || 0;
      const tb = new Date(b.updatedAt || 0).getTime() || 0;
      if (tb !== ta) return tb - ta;
      return a.name.localeCompare(b.name);
    });
  },

  saveDoctorProfile(name, phone) {
    const cleanName = String(name || "").trim();
    const cleanPhone = String(phone || "").replace(/\D/g, "").slice(-10);
    if (!cleanName || cleanName.length < 2) return null;
    try {
      const delKey = `${this._getSavedDoctorsStorageKey()}:deleted`;
      const delRaw = localStorage.getItem(delKey);
      const delArr = delRaw ? JSON.parse(delRaw) : [];
      if (Array.isArray(delArr)) {
        const filteredDel = delArr.filter(x => String(x || "").trim().toLowerCase() !== cleanName.toLowerCase());
        localStorage.setItem(delKey, JSON.stringify(filteredDel));
      }
    } catch (e) {}

    const list = this.getSavedDoctors();
    const idx = list.findIndex(d => d.name.toLowerCase() === cleanName.toLowerCase());
    const entry = {
      name: cleanName,
      phone: cleanPhone || (idx >= 0 ? list[idx].phone : ""),
      updatedAt: new Date().toISOString()
    };
    if (idx >= 0) list.splice(idx, 1);
    list.unshift(entry);
    try {
      localStorage.setItem(this._getSavedDoctorsStorageKey(), JSON.stringify(list.slice(0, 200)));
    } catch (e) {}
    return entry;
  },

  deleteDoctorProfile(name) {
    const cleanName = String(name || "").trim().toLowerCase();
    if (!cleanName) return false;
    try {
      const raw = localStorage.getItem(this._getSavedDoctorsStorageKey());
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        const kept = parsed.filter(d => String(d?.name || "").trim().toLowerCase() !== cleanName);
        localStorage.setItem(this._getSavedDoctorsStorageKey(), JSON.stringify(kept));
      }
      const delKey = `${this._getSavedDoctorsStorageKey()}:deleted`;
      const delRaw = localStorage.getItem(delKey);
      const delArr = Array.isArray(delRaw ? JSON.parse(delRaw) : null) ? JSON.parse(delRaw) : [];
      if (!delArr.some(x => String(x || "").trim().toLowerCase() === cleanName)) {
        delArr.push(cleanName);
        localStorage.setItem(delKey, JSON.stringify(delArr.slice(-200)));
      }
    } catch (e) {}
    return true;
  },

  _getNrxRecordsStorageKey() {
    const scope = (this.getActiveStoreId() || "default").toString().toLowerCase().trim();
    return `medhub_nrx_records:${scope}`;
  },

  formatAadhaarNumber(val) {
    const d = String(val || "").replace(/\D/g, "").slice(0, 12);
    if (!d) return "";
    return d.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
  },

  _extractCleanAadhaar(val) {
    const d = String(val || "").replace(/\D/g, "");
    return d.length === 12 ? d : "";
  },

  getSavedNrxRecords() {
    const map = new Map();
    const mergeHistory = (existingHist = [], incomingHist = []) => {
      const merged = [...(Array.isArray(incomingHist) ? incomingHist : []), ...(Array.isArray(existingHist) ? existingHist : [])];
      const seen = new Set();
      const out = [];
      for (const h of merged) {
        if (!h) continue;
        const mNames = Array.isArray(h.medicines)
          ? h.medicines.map(m => `${String(m?.name || m || "").toLowerCase()}:${m?.qty || 0}`).join("|")
          : "";
        const k = `${String(h.billNo || "")}__${String(h.billDate || h.date || "").slice(0, 19)}__${mNames}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(h);
      }
      out.sort((a, b) => (new Date(b.billDate || b.date || 0).getTime() || 0) - (new Date(a.billDate || a.date || 0).getTime() || 0));
      return out.slice(0, 25);
    };
    const addRec = (rec) => {
      if (!rec) return;
      const aadhaar = this._extractCleanAadhaar(rec.aadhaarNo || rec.aadhaar_no || rec.nrxRef || rec.nrx_ref);
      const mob = String(rec.patientMobile || rec.customer_mobile || "").replace(/\D/g, "").slice(-10);
      const name = String(rec.patientName || rec.customer_name || "").trim();
      const key = aadhaar || mob || (name && name.toLowerCase() !== "walk-in customer" ? name.toLowerCase() : "");
      if (!key) return;
      const prev = map.get(key);
      const ts = new Date(rec.updatedAt || rec.billDate || 0).getTime() || 0;
      const prevTs = prev ? (new Date(prev.updatedAt || prev.billDate || 0).getTime() || 0) : -1;
      const nextHist = mergeHistory(prev?.history, rec.history);
      const recAadhaarFmt = aadhaar ? this.formatAadhaarNumber(aadhaar) : String(rec.nrxRef || rec.nrx_ref || prev?.nrxRef || "").trim();
      map.set(key, {
        patientName: (ts >= prevTs ? (name || prev?.patientName) : (prev?.patientName || name)) || "",
        patientMobile: (ts >= prevTs ? (mob || prev?.patientMobile) : (prev?.patientMobile || mob)) || "",
        patientAddress: (ts >= prevTs ? (String(rec.patientAddress || rec.patient_address || "").trim() || prev?.patientAddress) : (prev?.patientAddress || "")) || "",
        aadhaarNo: aadhaar || prev?.aadhaarNo || "",
        aadhaar_no: aadhaar || prev?.aadhaarNo || "",
        nrxRef: recAadhaarFmt,
        nrx_ref: recAadhaarFmt,
        doctorName: (ts >= prevTs ? (String(rec.doctorName || rec.doctor_name || "").trim() || prev?.doctorName) : (prev?.doctorName || "")) || "",
        doctorPhone: (ts >= prevTs ? (String(rec.doctorPhone || rec.doctor_phone || "").trim() || prev?.doctorPhone) : (prev?.doctorPhone || "")) || "",
        updatedAt: (ts >= prevTs ? (rec.updatedAt || rec.billDate || prev?.updatedAt) : prev?.updatedAt) || "",
        history: nextHist
      });
    };

    try {
      const raw = localStorage.getItem(this._getNrxRecordsStorageKey());
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) parsed.forEach(addRec);
    } catch (e) {}

    try {
      const bills = this._getLocalBills();
      for (const b of bills) {
        if (!b || b.is_cancelled) continue;
        const bItems = Array.isArray(b.items) ? b.items : (Array.isArray(b.bill_items) ? b.bill_items : []);
        const nrxItems = bItems.filter(it => this.isNrxSchedule(it?.drug_schedule));
        if (b.nrx_meta || nrxItems.length > 0) {
          const aadhaarRaw = b.nrx_meta?.aadhaar_no || b.nrx_meta?.nrx_ref || "";
          const medsList = nrxItems.length
            ? nrxItems.map(it => ({
                name: it.medicine_name || it.name || "NRx Medicine",
                qty: Number(((Number(it.quantity) || 0) + Math.max(0, Number(it.free_qty) || 0)).toFixed(2)),
                pack_size: it.pack_size || "1x10"
              }))
            : (Array.isArray(b.nrx_meta?.medicines)
                ? b.nrx_meta.medicines
                : (Array.isArray(b.nrx_meta?.medicine_names) ? b.nrx_meta.medicine_names.map(n => ({ name: n, qty: b.nrx_meta?.units || 0 })) : []));
          const totalUnits = medsList.reduce((s, m) => s + (Number(m.qty) || 0), 0) || Number(b.nrx_meta?.units || 0);
          addRec({
            patientName: b.customer_name,
            patientMobile: b.customer_mobile,
            patientAddress: b.patient_address,
            aadhaarNo: aadhaarRaw,
            nrxRef: aadhaarRaw,
            doctorName: b.doctor_name,
            doctorPhone: b.doctor_phone,
            billDate: b.bill_date || b.created_at || "",
            history: [{
              billNo: b.bill_no ?? "—",
              billDate: b.bill_date || b.created_at || "",
              aadhaarNo: this._extractCleanAadhaar(aadhaarRaw),
              doctorName: String(b.doctor_name || "").trim() || "Self / Direct",
              doctorPhone: String(b.doctor_phone || "").trim(),
              medicines: medsList,
              units: Number(totalUnits.toFixed(2))
            }]
          });
        }
      }
    } catch (e) {}

    return Array.from(map.values());
  },

  saveNrxPatientRecord(record) {
    if (!record) return null;
    const mob = String(record.customer_mobile || record.patient_mobile || record.patientMobile || "").replace(/\D/g, "").slice(-10);
    const name = String(record.customer_name || record.patient_name || record.patientName || "").trim();
    const rawRef = String(record.aadhaar_no || record.aadhaarNo || record.nrx_ref || record.nrxRef || "").trim();
    const cleanAadhaar = this._extractCleanAadhaar(rawRef);
    const formattedRef = cleanAadhaar ? this.formatAadhaarNumber(cleanAadhaar) : rawRef;
    const addr = String(record.patient_address || record.patientAddress || "").trim();
    if (!cleanAadhaar && !mob && (!name || name.toLowerCase() === "walk-in customer") && !formattedRef) return null;

    let list = [];
    try {
      const raw = localStorage.getItem(this._getNrxRecordsStorageKey());
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) list = parsed;
    } catch (e) {}

    const key = cleanAadhaar || mob || name.toLowerCase();
    const existing = list.find(r => {
      const rAad = this._extractCleanAadhaar(r.aadhaarNo || r.aadhaar_no || r.nrxRef || r.nrx_ref);
      const rMob = String(r.patientMobile || r.patient_mobile || "").replace(/\D/g, "").slice(-10);
      const rName = String(r.patientName || r.patient_name || "").trim().toLowerCase();
      return (cleanAadhaar && rAad === cleanAadhaar) || (mob && rMob === mob) || (key && (rAad || rMob || rName) === key);
    });

    const rawMeds = Array.isArray(record.medicines)
      ? record.medicines
      : (Array.isArray(record.items)
          ? record.items.filter(it => this.isNrxSchedule(it?.drug_schedule)).map(it => ({
              name: it.medicine_name || it.name || "NRx Medicine",
              qty: Number(((Number(it.quantity) || 0) + Math.max(0, Number(it.free_qty) || 0)).toFixed(2)),
              pack_size: it.pack_size || "1x10"
            }))
          : []);
    const visitUnits = Number(record.units || rawMeds.reduce((s, m) => s + (Number(m.qty) || 0), 0)) || 0;
    const prevHist = Array.isArray(existing?.history) ? [...existing.history] : [];
    if (rawMeds.length > 0 || visitUnits > 0) {
      const visit = {
        billNo: record.bill_no || record.billNo || "—",
        billDate: record.bill_date || record.billDate || new Date().toISOString(),
        aadhaarNo: cleanAadhaar,
        doctorName: String(record.doctor_name || record.doctorName || existing?.doctorName || "").trim(),
        doctorPhone: String(record.doctor_phone || record.doctorPhone || existing?.doctorPhone || "").trim(),
        medicines: rawMeds,
        units: Number(visitUnits.toFixed(2))
      };
      const filteredHist = prevHist.filter(h => !(visit.billNo && visit.billNo !== "—" && String(h.billNo) === String(visit.billNo)));
      prevHist.length = 0;
      prevHist.push(visit, ...filteredHist);
    }

    const next = {
      patientName: name || existing?.patientName || "Walk-in Customer",
      patientMobile: mob || existing?.patientMobile || "",
      patientAddress: addr || existing?.patientAddress || "",
      aadhaarNo: cleanAadhaar || existing?.aadhaarNo || "",
      aadhaar_no: cleanAadhaar || existing?.aadhaarNo || "",
      nrxRef: formattedRef || existing?.nrxRef || "",
      nrx_ref: formattedRef || existing?.nrxRef || "",
      doctorName: String(record.doctor_name || record.doctorName || existing?.doctorName || "").trim(),
      doctorPhone: String(record.doctor_phone || record.doctorPhone || existing?.doctorPhone || "").trim(),
      updatedAt: new Date().toISOString(),
      history: prevHist.slice(0, 25)
    };
    const filtered = list.filter(r => r !== existing);
    filtered.unshift(next);
    try {
      localStorage.setItem(this._getNrxRecordsStorageKey(), JSON.stringify(filtered.slice(0, 300)));
    } catch (e) {}
    return next;
  },

  lookupSavedNrxRef(patientName, patientMobile, aadhaarNo = "") {
    const cleanAadhaar = this._extractCleanAadhaar(aadhaarNo);
    const mob = String(patientMobile || "").replace(/\D/g, "").slice(-10);
    const name = String(patientName || "").trim().toLowerCase();
    if (!cleanAadhaar && !mob && (!name || name === "walk-in customer")) return null;
    const list = this.getSavedNrxRecords();
    const match = list.find(r => {
      const rAadhaar = this._extractCleanAadhaar(r.aadhaarNo || r.aadhaar_no || r.nrxRef || r.nrx_ref);
      const rMob = String(r.patientMobile || r.patient_mobile || "").replace(/\D/g, "").slice(-10);
      const rName = String(r.patientName || r.patient_name || "").trim().toLowerCase();
      return (cleanAadhaar && rAadhaar === cleanAadhaar) ||
        (mob && rMob === mob) ||
        (name && name !== "walk-in customer" && rName === name);
    });
    if (!match) return null;
    const aadVal = this._extractCleanAadhaar(match.aadhaarNo || match.aadhaar_no || match.nrxRef || match.nrx_ref);
    const refVal = aadVal ? this.formatAadhaarNumber(aadVal) : String(match.nrx_ref || match.nrxRef || "").trim();
    return { ...match, aadhaarNo: aadVal, aadhaar_no: aadVal, nrxRef: refVal, nrx_ref: refVal };
  },

  getNrxCustomerHistory(patientName, patientMobile, aadhaarNo = "") {
    const match = this.lookupSavedNrxRef(patientName, patientMobile, aadhaarNo);
    if (!match) return { matched: false, visitCount: 0, totalUnits: 0, history: [] };
    const hist = Array.isArray(match.history) ? match.history : [];
    const totalUnits = hist.reduce((s, h) => s + (Number(h.units) || 0), 0);
    return {
      matched: true,
      patientName: match.patientName || "",
      patientMobile: match.patientMobile || "",
      patientAddress: match.patientAddress || "",
      aadhaarNo: match.aadhaarNo || "",
      nrxRef: match.nrxRef || "",
      doctorName: match.doctorName || "",
      doctorPhone: match.doctorPhone || "",
      visitCount: hist.length,
      totalUnits: Number(totalUnits.toFixed(2)),
      history: hist
    };
  },

  getNrxDispenseStats(bills = null) {
    const sourceBills = Array.isArray(bills) ? bills : this._getLocalBills();
    const uniquePeople = new Set();
    const records = [];
    const entries = [];
    let totalUnits = 0;
    const billIds = new Set();

    for (const b of (sourceBills || [])) {
      if (!b || b.is_cancelled) continue;
      const items = (Array.isArray(b.items) && b.items.length) ? b.items : (Array.isArray(b.bill_items) ? b.bill_items : []);
      const nrxItems = items.filter(it => this.isNrxSchedule(it?.drug_schedule));
      if (!nrxItems.length && !b.nrx_meta?.is_nrx) continue;

      const pName = String(b.customer_name || "").trim() || "Walk-in Customer";
      const pMob = String(b.customer_mobile || "").replace(/\D/g, "").slice(-10);
      const cleanAadhaar = this._extractCleanAadhaar(b.nrx_meta?.aadhaar_no || b.nrx_meta?.nrx_ref);
      const displayRef = cleanAadhaar ? this.formatAadhaarNumber(cleanAadhaar) : (b.nrx_meta?.nrx_ref || "");
      const personKey = cleanAadhaar || pMob || `${pName.toLowerCase()}|${String(b.patient_address || "").trim().toLowerCase()}`;
      uniquePeople.add(personKey);
      billIds.add(String(b.id || b.bill_no || billIds.size));

      let billUnits = 0;
      const medNames = [];
      for (const it of nrxItems) {
        const qtyNum = Math.max(0, Number(it.quantity || 0)) + Math.max(0, Number(it.free_qty || 0));
        billUnits += qtyNum;
        totalUnits += qtyNum;
        const mName = it.medicine_name || it.name || "NRx Medicine";
        if (!medNames.includes(mName)) medNames.push(mName);
        records.push({
          billNo: b.bill_no ?? "—",
          billDate: b.bill_date || b.created_at || "",
          patientName: pName,
          patientMobile: pMob,
          aadhaarNo: cleanAadhaar,
          nrxRef: displayRef,
          doctorName: String(b.doctor_name || "").trim() || "Self / Direct",
          doctorPhone: String(b.doctor_phone || "").trim(),
          medicineName: mName,
          batchNo: it.batch_no || "—",
          qty: qtyNum,
          lineTotal: Number(it.line_total || 0)
        });
      }
      if (!nrxItems.length && b.nrx_meta?.is_nrx) {
        const metaUnits = Math.max(0, Number(b.nrx_meta.units || 0));
        billUnits += metaUnits;
        totalUnits += metaUnits;
        if (Array.isArray(b.nrx_meta.medicine_names)) {
          b.nrx_meta.medicine_names.forEach(n => { if (n && !medNames.includes(n)) medNames.push(n); });
        }
      }
      entries.push({
        billNo: b.bill_no ?? "—",
        date: b.bill_date || b.created_at || "",
        patientName: pName,
        patientMobile: pMob,
        aadhaarNo: cleanAadhaar,
        nrxRef: displayRef,
        doctorName: String(b.doctor_name || "").trim() || "Self / Direct",
        doctorPhone: String(b.doctor_phone || "").trim(),
        medicines: medNames,
        units: Number(billUnits.toFixed(2))
      });
    }

    records.sort((a, b) => (new Date(b.billDate || 0).getTime() || 0) - (new Date(a.billDate || 0).getTime() || 0));
    entries.sort((a, b) => (new Date(b.date || 0).getTime() || 0) - (new Date(a.date || 0).getTime() || 0));
    return {
      peopleCount: uniquePeople.size,
      billCount: billIds.size,
      totalUnits: Number(totalUnits.toFixed(2)),
      records,
      entries
    };
  },

  _packNotesWithDocPhone(notes, docPhone, salesReturnMeta = null, billItems = null, nrxMeta = null) {
    let clean = String(notes || "")
      .replace(/\n?<!--medhub_docp:[^>-]+-->/gi, "")
      .replace(/\n?<!--medhub_sret:[A-Za-z0-9+/=_-]+-->/gi, "")
      .replace(/\n?<!--medhub_items:[A-Za-z0-9+/=_-]+-->/gi, "")
      .replace(/\n?<!--medhub_nrx:[A-Za-z0-9+/=_-]+-->/gi, "")
      .trim();
    const tags = [];
    const phone = String(docPhone || "").trim();
    if (phone) tags.push(`<!--medhub_docp:${phone.replace(/[^0-9+ -]/g, "")}-->`);
    if (salesReturnMeta && typeof salesReturnMeta === "object") {
      try {
        tags.push(`<!--medhub_sret:${this._encodeSecBase64(JSON.stringify(salesReturnMeta))}-->`);
      } catch (e) {}
    }
    if (nrxMeta && typeof nrxMeta === "object") {
      try {
        tags.push(`<!--medhub_nrx:${this._encodeSecBase64(JSON.stringify(nrxMeta))}-->`);
      } catch (e) {}
    }
    if (Array.isArray(billItems) && billItems.length) {
      try {
        const compactItems = billItems.map(it => ({
          medicine_id: it.medicine_id || null,
          batch_id: it.batch_id || null,
          medicine_name: it.medicine_name || it.name || "Medicine",
          name: it.name || it.medicine_name || "Medicine",
          batch_no: it.batch_no || "",
          expiry_date: it.expiry_date || "",
          pack_size: it.pack_size || "1x10",
          units_per_pack: it.units_per_pack || undefined,
          qty_unit: it.qty_unit || "tablet",
          drug_schedule: it.drug_schedule || "General (OTC / Non-Rx)",
          salt_composition: it.salt_composition || "",
          old_mrp: Number(it.old_mrp) || 0,
          quantity: Math.max(1, Number(it.quantity) || 1),
          free_qty: Math.max(0, Number(it.free_qty) || 0),
          mrp: Number(it.mrp ?? it.rate) || 0,
          rate: Number(it.rate ?? it.mrp) || 0,
          discount_percent: Number(it.discount_percent ?? it.discount) || 0,
          gst_percent: Number(it.gst_percent) || 0,
          line_total: Number(it.line_total) || 0
        }));
        tags.push(`<!--medhub_items:${this._encodeSecBase64(JSON.stringify(compactItems))}-->`);
      } catch (e) {}
    }
    if (!tags.length) return clean;
    return clean ? `${clean}\n${tags.join("\n")}` : tags.join("\n");
  },

  _unpackBillMeta(b) {
    let meta = null;
    let docPhoneFromNotes = "";
    let salesReturnMeta = b?.sales_return_meta || null;
    let nrxMeta = b?.nrx_meta || null;
    let itemsFromTag = null;
    if (typeof b?.notes === "string") {
      const mDoc = b.notes.match(/<!--medhub_docp:([^>-]+)-->/i);
      if (mDoc && mDoc[1]) docPhoneFromNotes = String(mDoc[1]).trim();
      const mRet = b.notes.match(/<!--medhub_sret:([A-Za-z0-9+/=_-]+)-->/i);
      if (mRet && mRet[1] && !salesReturnMeta) {
        try {
          const decoded = this._decodeSecBase64(mRet[1]);
          if (decoded) salesReturnMeta = JSON.parse(decoded);
        } catch (e) {}
      }
      const mNrx = b.notes.match(/<!--medhub_nrx:([A-Za-z0-9+/=_-]+)-->/i);
      if (mNrx && mNrx[1] && !nrxMeta) {
        try {
          const decodedNrx = this._decodeSecBase64(mNrx[1]);
          if (decodedNrx) nrxMeta = JSON.parse(decodedNrx);
        } catch (e) {}
      }
      const mItems = b.notes.match(/<!--medhub_items:([A-Za-z0-9+/=_-]+)-->/i);
      if (mItems && mItems[1]) {
        try {
          const decodedItems = this._decodeSecBase64(mItems[1]);
          const parsedItems = decodedItems ? JSON.parse(decodedItems) : null;
          if (Array.isArray(parsedItems) && parsedItems.length) itemsFromTag = parsedItems;
        } catch (e) {}
      }
      if (b.notes.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(b.notes);
          if (parsed && parsed.__medhub_bill_meta) meta = parsed;
        } catch (e) {}
      }
    }
    if (!salesReturnMeta && meta?.sales_return_meta) {
      salesReturnMeta = meta.sales_return_meta;
    }
    if (!nrxMeta && meta?.nrx_meta) {
      nrxMeta = meta.nrx_meta;
    }
    const dbItems = Array.isArray(b.bill_items) && b.bill_items.length ? b.bill_items : [];
    const propItems = Array.isArray(b.items) && b.items.length ? b.items : [];
    // Prefer authoritative full snapshot (notes tag / __medhub_bill_meta) whenever SQL bill_items is missing or partial
    let rawBaseItems;
    if (itemsFromTag && itemsFromTag.length) {
      rawBaseItems = itemsFromTag;
    } else if (propItems.length >= dbItems.length && propItems.length > 0) {
      rawBaseItems = propItems;
    } else if (Array.isArray(meta?.items) && meta.items.length > dbItems.length) {
      rawBaseItems = meta.items;
    } else {
      rawBaseItems = dbItems.length ? dbItems : (meta?.items || []);
    }
    const baseItems = rawBaseItems.map((it, idx) => {
      const sqlRow = dbItems[idx];
      const dPct = Number(it.discount_percent ?? it.discount ?? sqlRow?.discount ?? 0);
      const rVal = Number(it.rate ?? it.mrp ?? sqlRow?.rate ?? 0);
      return {
        ...it,
        id: it.id || sqlRow?.id,
        medicine_name: it.medicine_name || it.name || "Medicine",
        name: it.name || it.medicine_name || "Medicine",
        rate: rVal,
        mrp: Number(it.mrp ?? rVal) || rVal,
        discount_percent: dPct,
        free_qty: Math.max(0, Number(it.free_qty) || 0),
        line_total: Number(it.line_total !== undefined ? it.line_total : ((Number(it.quantity) || 0) * rVal * (1 - dPct / 100))).toFixed(2) * 1
      };
    });
    const cleanedNotes = (meta ? (meta.user_notes || "") : (b.notes || ""))
      .replace(/\n?<!--medhub_docp:[^>-]+-->/gi, "")
      .replace(/\n?<!--medhub_sret:[A-Za-z0-9+/=_-]+-->/gi, "")
      .replace(/\n?<!--medhub_items:[A-Za-z0-9+/=_-]+-->/gi, "")
      .replace(/\n?<!--medhub_nrx:[A-Za-z0-9+/=_-]+-->/gi, "")
      .trim();
    const pickNonWalkIn = (...vals) => {
      for (const v of vals) {
        const s = String(v || "").trim();
        if (s && s !== "Walk-in Customer") return s;
      }
      return "";
    };
    const resolvedCustName = pickNonWalkIn(
      b.customer_name,
      meta?.customer_name,
      salesReturnMeta?.customer_name,
      b.customers?.name
    ) || "Walk-in Customer";
    const resolvedCustMobile = b.customer_mobile || meta?.customer_mobile || salesReturnMeta?.customer_mobile || b.customers?.mobile || "";
    const resolvedAddress = b.patient_address || meta?.patient_address || salesReturnMeta?.patient_address || b.customers?.address || "";
    return {
      ...b,
      customer_name: resolvedCustName,
      customer_mobile: resolvedCustMobile,
      patient_address: resolvedAddress,
      doctor_phone: b.doctor_phone || b.doctor_mobile || meta?.doctor_phone || docPhoneFromNotes || "",
      payment_mode: b.payment_mode || meta?.payment_mode || "CASH",
      sales_return_meta: salesReturnMeta || null,
      nrx_meta: nrxMeta || null,
      notes: cleanedNotes,
      items: baseItems
    };
  },

  _reconcileReturnSourceBills(billsList) {
    if (!Array.isArray(billsList) || !billsList.length) return billsList;
    const byNo = new Map();
    for (const b of billsList) {
      if (b && b.bill_no !== undefined && b.bill_no !== null) {
        byNo.set(String(b.bill_no), b);
      }
    }
    return billsList.map(b => {
      if (!b) return b;
      const curName = String(b.customer_name || "").trim();
      if (curName && curName !== "Walk-in Customer") return b;
      let revNo = b.sales_return_meta?.replaced_by_bill_no;
      if (!revNo && typeof b.cancel_reason === "string") {
        const m = b.cancel_reason.match(/Revised\s+Bill\s+#?(\d+)/i);
        if (m && m[1]) revNo = m[1];
      }
      const revBill = revNo ? byNo.get(String(revNo)) : null;
      if (revBill && revBill.customer_name && revBill.customer_name !== "Walk-in Customer") {
        return {
          ...b,
          customer_name: revBill.customer_name,
          customer_mobile: b.customer_mobile || revBill.customer_mobile || "",
          patient_address: b.patient_address || revBill.patient_address || ""
        };
      }
      return b;
    });
  },

  async getBills() {
    const storeId = this.getActiveStoreId();
    return await this._cachedFetch(`bills:${storeId || "default"}`, 60000, async () => {
      const mwRes = await this._callMiddleware("invoices", "GET");
      if (mwRes && Array.isArray(mwRes.bills)) {
        const mapped = this._reconcileReturnSourceBills(mwRes.bills.map(b => this._unpackBillMeta(b)));
        this._saveLocalBills(mapped);
        return mapped;
      }
      if (MedHub.supabaseClient) {
        try {
          const applyStore = (q) => {
            if (!storeId) return q;
            return storeId === 1 ? q.or("store_id.eq.1,store_id.is.null") : q.eq("store_id", storeId);
          };
          const PAGE_SIZE = 1000;
          const allRows = [];
          let offset = 0;
          let fetchErr = null;
          let supportsPaging = null;

          while (true) {
            const { data, error } = await this._queryByStoreScope((withStore) => {
              let q = MedHub.supabaseClient
                .from("bills")
                .select("*, bill_items(*), customers(name, mobile, address)")
                .order("bill_date", { ascending: false });
              if (withStore) q = applyStore(q);
              if (typeof q.limit === "function") q = q.limit(PAGE_SIZE);
              if (typeof q.offset === "function") {
                supportsPaging = true;
                q = q.offset(offset);
              } else {
                supportsPaging = false;
              }
              return q;
            }, storeId, "bills");

            if (error) {
              fetchErr = error;
              break;
            }
            const chunk = Array.isArray(data) ? data : [];
            allRows.push(...chunk);
            if (!supportsPaging || chunk.length < PAGE_SIZE || offset >= 10000) break;
            offset += PAGE_SIZE;
          }

          if (!fetchErr && (allRows.length > 0 || offset === 0)) {
            const dedup = new Map();
            allRows.forEach(row => {
              const k = String(row?.id || row?.bill_no || dedup.size);
              if (!dedup.has(k)) dedup.set(k, row);
            });
            const mapped = this._reconcileReturnSourceBills(
              Array.from(dedup.values())
                .map(b => this._unpackBillMeta(b))
                .sort((a, b) => {
                  const ta = new Date(a.bill_date || a.created_at || 0).getTime() || 0;
                  const tb = new Date(b.bill_date || b.created_at || 0).getTime() || 0;
                  if (tb !== ta) return tb - ta;
                  return (Number(b.bill_no) || 0) - (Number(a.bill_no) || 0);
                })
            );
            this._saveLocalBills(mapped);
            return mapped;
          }
        } catch (e) {
          MedHub.safeWarn && MedHub.safeWarn("Bills query fallback:");
        }
      }
      return this._reconcileReturnSourceBills(this._getLocalBills().map(b => this._unpackBillMeta(b)));
    });
  },

  async _upsertCustomerForBill(billData) {
    if (!MedHub.supabaseClient) return null;
    const mobile = (billData.customer_mobile || "").trim();
    const name = (billData.customer_name || "").trim();
    const address = (billData.patient_address || "").trim();
    if (!/^[0-9]{10}$/.test(mobile)) return null;
    const storeId = this.getActiveStoreId();
    const custCacheKey = `${storeId || "default"}:${mobile}`;
    const cachedCustId = this._customerByMobileCache.get(custCacheKey);
    if (cachedCustId) {
      if ((name && name !== "Walk-in Customer") || address) {
        const upd = {};
        if (name && name !== "Walk-in Customer") upd.name = name;
        if (address) upd.address = address;
        if (Object.keys(upd).length) {
          Promise.resolve(MedHub.supabaseClient.from("customers").update(upd).eq("id", cachedCustId)).catch(() => {});
        }
      }
      return cachedCustId;
    }

    try {
      const { data: custList } = await this._queryByStoreScope((withStore) => {
        let q = MedHub.supabaseClient.from("customers").select("id").eq("mobile", mobile).limit(1);
        if (withStore && storeId) {
          q = storeId === 1 ? q.or("store_id.eq.1,store_id.is.null") : q.eq("store_id", storeId);
        }
        return q;
      }, storeId);
      const cust = custList && custList[0];

      if (cust && cust.id) {
        this._customerByMobileCache.set(custCacheKey, cust.id);
        if ((name && name !== "Walk-in Customer") || address) {
          const upd = {};
          if (name && name !== "Walk-in Customer") upd.name = name;
          if (address) upd.address = address;
          // Non-blocking background refresh of customer metadata so bill insert isn't delayed
          if (Object.keys(upd).length) {
            Promise.resolve(MedHub.supabaseClient.from("customers").update(upd).eq("id", cust.id)).catch(() => {});
          }
        }
        return cust.id;
      }

      if (name) {
        const insPayload = { name, mobile, address };
        if (storeId) insPayload.store_id = storeId;
        let res = await MedHub.supabaseClient
          .from("customers")
          .insert(insPayload)
          .select("id")
          .maybeSingle();
        if (res.error && insPayload.store_id) {
          delete insPayload.store_id;
          res = await MedHub.supabaseClient.from("customers").insert(insPayload).select("id").maybeSingle();
        }
        if (res.data) {
          this._customerByMobileCache.set(custCacheKey, res.data.id);
          return res.data.id;
        }
      }
    } catch (e) {}
    return null;
  },

  _getBatchFracMap() {
    try {
      const storeId = this.getActiveStoreId();
      const raw = localStorage.getItem(`medhub_batch_frac:${storeId || "default"}`);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      return {};
    }
  },

  _saveBatchFracMap(map) {
    try {
      const storeId = this.getActiveStoreId();
      const key = `medhub_batch_frac:${storeId || "default"}`;
      if (!map || !Object.keys(map).length) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, JSON.stringify(map));
      }
    } catch (e) {}
  },

  _setBatchFracOffset(batchId, remFrac, medId = null) {
    if (!batchId) return;
    const map = this._getBatchFracMap();
    const clean = Number(Number(remFrac || 0).toFixed(4));
    if (clean > 0.0005 && clean < 0.9995) {
      map[String(batchId)] = { medId: medId ? String(medId) : (map[String(batchId)]?.medId || null), remFrac: clean };
    } else {
      delete map[String(batchId)];
    }
    this._saveBatchFracMap(map);
  },

  _getMedFracTotals() {
    const map = this._getBatchFracMap();
    const totals = new Map();
    for (const entry of Object.values(map)) {
      if (!entry || !entry.medId) continue;
      const val = Number(entry.remFrac) || 0;
      if (val <= 0) continue;
      const k = String(entry.medId);
      totals.set(k, Number(((totals.get(k) || 0) + val).toFixed(4)));
    }
    return totals;
  },

  _applyBatchFracToList(batches = []) {
    const map = this._getBatchFracMap();
    return (Array.isArray(batches) ? batches : []).map(b => {
      const entry = b?.id ? map[String(b.id)] : null;
      if (!entry || !(Number(entry.remFrac) > 0)) return b;
      const baseQ = Number(b.quantity) || 0;
      if (!Number.isInteger(baseQ) && Math.abs(baseQ - Math.floor(baseQ)) > 0.001) return b;
      return { ...b, quantity: Number((baseQ + Number(entry.remFrac)).toFixed(4)) };
    });
  },

  _resolveBillItemPacksQty(item, packSizeFallback = null) {
    if (!item) return { rawUnits: 0, unitsPerPack: 1, packsQty: 0, isUnitMode: false };
    const rawUnits = Math.max(0, (Number(item.return_qty ?? item.quantity) || 0) + Math.max(0, Number(item.free_qty) || 0));
    if (rawUnits <= 0) return { rawUnits: 0, unitsPerPack: 1, packsQty: 0, isUnitMode: false };
    if (item.qty_unit === "pack") {
      return { rawUnits, unitsPerPack: 1, packsQty: Number(rawUnits.toFixed(4)), isUnitMode: false };
    }
    const hasExplicitUnit = Boolean(
      item.qty_unit === "tablet" ||
      item.qty_unit === "unit" ||
      Number(item.units_per_pack) >= 1 ||
      item.pack_size ||
      item.per_tab_mrp !== undefined
    );
    const hasBillLineMeta = Boolean(
      item.rate !== undefined ||
      item.mrp !== undefined ||
      item.selling_price !== undefined ||
      item.line_total !== undefined ||
      item.total_price !== undefined ||
      item.batch_no !== undefined
    );
    const isUnitMode = hasExplicitUnit || Boolean(packSizeFallback && hasBillLineMeta);
    if (!isUnitMode) {
      return { rawUnits, unitsPerPack: 1, packsQty: Number(rawUnits.toFixed(4)), isUnitMode: false };
    }
    const packStr = item.pack_size || packSizeFallback || "1x10";
    const parsedPack = MedHub.parsePackSize ? MedHub.parsePackSize(packStr) : { unitsPerPack: 10 };
    const unitsPerPack = Math.max(1, Number(item.units_per_pack || parsedPack.unitsPerPack || 1));
    const packsQty = Number((rawUnits / unitsPerPack).toFixed(4));
    return { rawUnits, unitsPerPack, packsQty, isUnitMode: true };
  },

  _adjustLocalStock(itemsList, sign = -1) {
    if (!Array.isArray(itemsList) || !itemsList.length) return;
    this._ensureCacheContext();
    const storeId = this.getActiveStoreId();
    const cacheKey = `medicines:${storeId || "default"}`;
    const cachedMeds = this._memCache.get(cacheKey)?.data;
    const storedMeds = this._getLocalMedicines();
    const norm = (s) => String(s || "").trim().toLowerCase();
    const countMatches = (arr) => {
      if (!Array.isArray(arr) || !arr.length) return 0;
      let hits = 0;
      for (const it of itemsList) {
        if (!it) continue;
        const mId = it._resolvedMedId || it.medicine_id;
        const iName = norm(it.medicine_name || it.name);
        if (arr.some(m => (mId && String(m.id) === String(mId)) || (iName && norm(m.name) === iName))) hits++;
      }
      return hits;
    };
    const storedHits = countMatches(storedMeds);
    const cachedHits = countMatches(cachedMeds);
    const stateHits = countMatches(MedHub.state?.medicines);
    const baseMeds = cachedHits > storedHits
      ? cachedMeds
      : (stateHits > storedHits ? MedHub.state.medicines : storedMeds);
    const localMeds = Array.isArray(baseMeds) ? baseMeds.map(m => ({ ...m })) : [];
    const localBatches = this._getLocalBatches().map(b => ({ ...b }));

    for (const it of itemsList) {
      if (!it) continue;

      const medId = it._resolvedMedId || it.medicine_id;
      const itName = norm(it.medicine_name || it.name);
      const med = localMeds.find(m => medId && String(m.id) === String(medId))
        || (itName ? localMeds.find(m => norm(m.name) === itName) : null);

      const qtyInfo = this._resolveBillItemPacksQty(it, med?.pack_size || null);
      const qtyUsed = qtyInfo.packsQty;
      if (qtyUsed <= 0) continue;

      if (med) {
        med.available_qty = Math.max(0, Number(((Number(med.available_qty) || 0) + sign * qtyUsed).toFixed(4)));
        med.status = MedHub.computeStockStatus
          ? MedHub.computeStockStatus(med.available_qty)
          : (med.available_qty <= 0 ? "out" : (med.available_qty <= 1 ? "low" : "in"));
      }

      const targetMedId = med ? med.id : medId;
      const batchId = it._resolvedBatchId || it.batch_id;
      const batchNo = norm(it.batch_no);
      const exactBatch = localBatches.find(b => batchId && String(b.id) === String(batchId))
        || localBatches.find(b => targetMedId && String(b.medicine_id) === String(targetMedId) && batchNo && norm(b.batch_no) === batchNo);

      if (sign < 0) {
        let rem = qtyUsed;
        if (exactBatch) {
          const curQ = Number(exactBatch.quantity) || 0;
          const take = Math.min(curQ, rem);
          exactBatch.quantity = Math.max(0, Number((curQ - take).toFixed(4)));
          rem = Number((rem - take).toFixed(4));
        }
        if (rem > 0 && targetMedId) {
          const fefo = localBatches
            .filter(b => b !== exactBatch && String(b.medicine_id) === String(targetMedId) && Number(b.quantity) > 0)
            .sort((a, b) => String(a.expiry_date || "9999").localeCompare(String(b.expiry_date || "9999")));
          for (const fb of fefo) {
            if (rem <= 0) break;
            const curQ = Number(fb.quantity) || 0;
            const take = Math.min(curQ, rem);
            fb.quantity = Math.max(0, Number((curQ - take).toFixed(4)));
            rem = Number((rem - take).toFixed(4));
          }
        }
      } else {
        const restoreTarget = exactBatch
          || (targetMedId ? localBatches.find(b => String(b.medicine_id) === String(targetMedId)) : null);
        if (restoreTarget) {
          restoreTarget.quantity = Number(((Number(restoreTarget.quantity) || 0) + qtyUsed).toFixed(4));
        }
      }

      if (targetMedId) this._memCache.delete(`batches:${targetMedId}`);
      if (it.medicine_id && String(it.medicine_id) !== String(targetMedId)) {
        this._memCache.delete(`batches:${it.medicine_id}`);
      }
    }

    this._saveLocalMedicines(localMeds);
    this._saveLocalBatches(localBatches);
    this._syncMedicinesMemCache(localMeds);
  },

  async _patchBatchQtyInSupabase(batchId, nextRawQty, medId = null) {
    if (!MedHub.supabaseClient || !batchId) return;
    const safeRaw = Math.max(0, Number(Number(nextRawQty).toFixed(4)));
    let wholePacks = Math.floor(safeRaw + 1e-6);
    let remFrac = Number((safeRaw - wholePacks).toFixed(4));
    if (remFrac >= 0.9995) {
      wholePacks += 1;
      remFrac = 0;
    } else if (remFrac <= 0.0005) {
      remFrac = 0;
    }

    const useIntNow = this._schemaFlags.batchIntQty && remFrac > 0;
    const nextQty = useIntNow ? wholePacks : (remFrac === 0 ? wholePacks : safeRaw);
    const { error } = await MedHub.supabaseClient
      .from("medicine_batches")
      .update({ quantity: nextQty })
      .eq("id", batchId);
    if (!error) {
      this._setBatchFracOffset(batchId, useIntNow ? remFrac : 0, medId);
      return;
    }
    if (!Number.isInteger(nextQty)) {
      this._schemaFlags.batchIntQty = true;
      await MedHub.supabaseClient
        .from("medicine_batches")
        .update({ quantity: wholePacks })
        .eq("id", batchId);
      this._setBatchFracOffset(batchId, remFrac, medId);
    }
  },

  async _resolveBillItemRefsInSupabase(itemsList) {
    if (!MedHub.supabaseClient || !Array.isArray(itemsList) || !itemsList.length) return;
    const storeId = this.getActiveStoreId();
    const todayIso = new Date().toISOString().slice(0, 10);
    const isNotExpired = (b) => !b?.expiry_date || String(b.expiry_date).slice(0, 10) > todayIso;

    for (const item of itemsList) {
      let medId = this._isUuid(item._resolvedMedId || item.medicine_id) ? String(item._resolvedMedId || item.medicine_id) : null;
      if (!medId) {
        const medName = String(item.name || item.medicine_name || "").trim();
        if (medName) {
          for (const pat of [medName, `%${medName}%`]) {
            try {
              const { data: mRows } = await this._queryByStoreScope((withStore) => {
                let q = MedHub.supabaseClient
                  .from("medicines")
                  .select("id, pack_size")
                  .ilike("name", pat)
                  .limit(1);
                if (withStore && storeId) {
                  q = storeId === 1 ? q.or("store_id.eq.1,store_id.is.null") : q.eq("store_id", storeId);
                }
                return q;
              }, storeId, "medicines");
              if (Array.isArray(mRows) && mRows[0]?.id) {
                medId = mRows[0].id;
                if (!item.pack_size && mRows[0].pack_size) item.pack_size = mRows[0].pack_size;
                break;
              }
            } catch (e) {}
          }
        }
      } else if (!item.pack_size && !item.units_per_pack) {
        try {
          const { data: mRows } = await MedHub.supabaseClient
            .from("medicines")
            .select("id, pack_size")
            .eq("id", medId)
            .limit(1);
          if (Array.isArray(mRows) && mRows[0]?.pack_size) item.pack_size = mRows[0].pack_size;
        } catch (e) {}
      }
      if (medId) item._resolvedMedId = medId;

      if (medId) {
        try {
          const { data: rawBatches } = await MedHub.supabaseClient
            .from("medicine_batches")
            .select("id, medicine_id, batch_no, expiry_date, quantity")
            .eq("medicine_id", medId)
            .order("expiry_date", { ascending: true });
          const batches = this._applyBatchFracToList(Array.isArray(rawBatches) ? rawBatches : []);
          if (batches.length) {
            item._medBatchesSnapshot = rawBatches;
            const reqBatchId = this._isUuid(item._resolvedBatchId || item.batch_id) ? String(item._resolvedBatchId || item.batch_id) : null;
            const normBt = String(item.batch_no || "").trim().toLowerCase();
            const chosen =
              (reqBatchId && batches.find(b => String(b.id) === reqBatchId && Number(b.quantity) > 0 && isNotExpired(b))) ||
              (normBt && batches.find(b => String(b.batch_no || "").trim().toLowerCase() === normBt && Number(b.quantity) > 0 && isNotExpired(b))) ||
              batches.find(b => Number(b.quantity) > 0 && isNotExpired(b)) ||
              (reqBatchId && batches.find(b => String(b.id) === reqBatchId && Number(b.quantity) > 0)) ||
              (normBt && batches.find(b => String(b.batch_no || "").trim().toLowerCase() === normBt && Number(b.quantity) > 0)) ||
              batches.find(b => Number(b.quantity) > 0) ||
              (reqBatchId && batches.find(b => String(b.id) === reqBatchId)) ||
              batches[0];
            if (chosen?.id) {
              item._resolvedBatchId = chosen.id;
              if (!item.batch_no && chosen.batch_no) item.batch_no = chosen.batch_no;
            }
          }
        } catch (e) {}
      }
    }
  },

  async _deductMedicineDirectInSupabase(medId, qtySum) {
    if (!MedHub.supabaseClient || !medId || qtySum <= 0) return;
    try {
      const { data: mRow } = await MedHub.supabaseClient
        .from("medicines")
        .select("id, available_qty")
        .eq("id", medId)
        .maybeSingle();
      if (mRow && mRow.available_qty !== undefined && mRow.available_qty !== null) {
        const cur = Number(mRow.available_qty) || 0;
        const next = Math.max(0, Number((cur - qtySum).toFixed(4)));
        const { error } = await MedHub.supabaseClient
          .from("medicines")
          .update({ available_qty: next })
          .eq("id", medId);
        if (error) {
          await MedHub.supabaseClient
            .from("medicines")
            .update({ available_qty: Math.max(0, Math.floor(next)) })
            .eq("id", medId);
        }
      }
    } catch (e) {}
  },

  async _deductBatchInSupabase(batchId, qtySum, medId = null, preloadedBatches = null) {
    if (!MedHub.supabaseClient || qtySum <= 0) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    const sortFefo = (list, primaryId) => {
      const isNotExpired = (b) => !b?.expiry_date || String(b.expiry_date).slice(0, 10) > todayIso;
      return [...(list || [])].sort((a, b) => {
        const aExpOk = isNotExpired(a) ? 1 : 0;
        const bExpOk = isNotExpired(b) ? 1 : 0;
        if (aExpOk !== bExpOk) return bExpOk - aExpOk;
        const aPrim = (primaryId && String(a.id) === String(primaryId)) ? 1 : 0;
        const bPrim = (primaryId && String(b.id) === String(primaryId)) ? 1 : 0;
        if (aPrim !== bPrim) return bPrim - aPrim;
        return String(a.expiry_date || "9999").localeCompare(String(b.expiry_date || "9999"));
      });
    };

    let batches = Array.isArray(preloadedBatches) && preloadedBatches.length
      ? this._applyBatchFracToList(preloadedBatches)
      : null;
    let resolvedMedId = medId || null;

    if (!batches && resolvedMedId) {
      const { data: allB } = await MedHub.supabaseClient
        .from("medicine_batches")
        .select("id, medicine_id, quantity, expiry_date")
        .eq("medicine_id", resolvedMedId)
        .order("expiry_date", { ascending: true });
      if (Array.isArray(allB) && allB.length) {
        batches = this._applyBatchFracToList(allB);
      }
    }

    if (!batches && batchId) {
      const { data: curB } = await MedHub.supabaseClient
        .from("medicine_batches")
        .select("id, medicine_id, quantity, expiry_date")
        .eq("id", batchId)
        .maybeSingle();
      if (curB) {
        const curWithFrac = this._applyBatchFracToList([curB])[0];
        resolvedMedId = resolvedMedId || curWithFrac.medicine_id || null;
        const curQty = Number(curWithFrac.quantity) || 0;
        if (curQty >= qtySum || !resolvedMedId) {
          await this._patchBatchQtyInSupabase(batchId, curQty - qtySum, resolvedMedId);
          return;
        }
        const { data: allB } = await MedHub.supabaseClient
          .from("medicine_batches")
          .select("id, medicine_id, quantity, expiry_date")
          .eq("medicine_id", resolvedMedId)
          .order("expiry_date", { ascending: true });
        const activeAll = this._applyBatchFracToList(allB || []).filter(x => Number(x.quantity) > 0);
        batches = activeAll.length ? [curWithFrac, ...activeAll.filter(x => String(x.id) !== String(batchId))] : [curWithFrac];
      }
    }

    if (!batches || !batches.length) {
      if (resolvedMedId) await this._deductMedicineDirectInSupabase(resolvedMedId, qtySum);
      return;
    }

    const ordered = sortFefo(batches, batchId);
    let remaining = qtySum;
    for (const b of ordered) {
      if (remaining <= 0.0001) break;
      const curQty = Number(b.quantity) || 0;
      if (curQty <= 0) continue;
      const take = Math.min(curQty, remaining);
      b.quantity = Math.max(0, Number((curQty - take).toFixed(4)));
      remaining = Number((remaining - take).toFixed(4));
      await this._patchBatchQtyInSupabase(b.id, b.quantity, resolvedMedId || b.medicine_id || null);
    }
  },

  async createBill(billData, opts = {}) {
    this._ensureCacheContext();
    let savedBill = null;
    const nowIso = new Date().toISOString();
    const payMode = (billData.payment_mode || "CASH").toUpperCase();
    const safePayMode = ["CASH", "UPI", "CARD"].includes(payMode) ? payMode : "CASH";
    const storeId = this.getActiveStoreId();
    const skipStockDeduct = Boolean(opts.skipStockDeduct || billData.skipStockDeduct);
    const itemsList = Array.isArray(billData.items) ? billData.items.map(it => ({ ...it })) : [];

    if (billData.doctor_name) {
      this.saveDoctorProfile(billData.doctor_name, billData.doctor_phone || "");
    }
    if (billData.nrx_meta) {
      this.saveNrxPatientRecord({
        customer_name: billData.customer_name,
        customer_mobile: billData.customer_mobile,
        patient_address: billData.patient_address,
        aadhaar_no: billData.nrx_meta.aadhaar_no || billData.nrx_meta.nrx_ref || "",
        nrx_ref: billData.nrx_meta.nrx_ref || "",
        doctor_name: billData.doctor_name,
        doctor_phone: billData.doctor_phone,
        bill_date: nowIso,
        items: itemsList,
        medicines: billData.nrx_meta.medicines || null,
        units: billData.nrx_meta.units || 0
      });
    }

    // Try dedicated /api/billing middleware first when server middleware is available
    const mwBillRes = await this._callMiddleware("billing", "POST", { body: { bill: billData, skipStockDeduct } });
    if (mwBillRes && mwBillRes.bill && mwBillRes.bill.id) {
      if (Array.isArray(mwBillRes.batchUpdates)) {
        for (const bu of mwBillRes.batchUpdates) {
          if (bu?.batchId) {
            this._setBatchFracOffset(bu.batchId, bu.intFallback ? bu.remFrac : 0, bu.medId || null);
          }
        }
      }
      savedBill = this._unpackBillMeta(mwBillRes.bill);
      savedBill.items = itemsList;
      if (billData.sales_return_meta) savedBill.sales_return_meta = billData.sales_return_meta;
      if (!skipStockDeduct) this._adjustLocalStock(itemsList, -1);

      const localList = this._getLocalBills();
      localList.unshift(savedBill);
      this._saveLocalBills(localList);
      this._syncBillsMemCache(localList);
      this._notifyDataUpdated("bills:", "medicines:", "batches:");
      return savedBill;
    }

    const billMetaJson = JSON.stringify({
      __medhub_bill_meta: true,
      customer_name: billData.customer_name || "Walk-in Customer",
      customer_mobile: billData.customer_mobile || "",
      patient_address: billData.patient_address || "",
      doctor_phone: String(billData.doctor_phone || "").trim(),
      payment_mode: payMode,
      sales_return_meta: billData.sales_return_meta || null,
      nrx_meta: billData.nrx_meta || null,
      user_notes: billData.notes || "",
      items: itemsList
    });

    if (MedHub.supabaseClient) {
      try {
        const customerId = await this._upsertCustomerForBill(billData);

        const baseBillPayload = {
          customer_id: customerId,
          doctor_name: billData.doctor_name || "",
          doctor_hospital: billData.doctor_hospital || "",
          patient_address: billData.patient_address || "",
          subtotal: Number(billData.subtotal) || 0,
          discount: Number(billData.discount) || 0,
          gst_amount: Number(billData.gst_amount) || 0,
          grand_total: Number(billData.grand_total) || 0,
          paid_amount: Number(billData.paid_amount) || 0,
          notes: billMetaJson
        };

        const extendedBillPayload = {
          ...baseBillPayload,
          customer_name: billData.customer_name || "Walk-in Customer",
          customer_mobile: billData.customer_mobile || "",
          payment_mode: payMode,
          notes: this._packNotesWithDocPhone(billData.notes || "", billData.doctor_phone, billData.sales_return_meta || null, itemsList, billData.nrx_meta || null)
        };
        if (storeId) extendedBillPayload.store_id = storeId;

        const modePayloads = [];
        if (storeId) modePayloads.push({ mode: "ext_store", payload: extendedBillPayload });
        const extNoStore = { ...extendedBillPayload };
        delete extNoStore.store_id;
        modePayloads.push({ mode: "ext_no_store", payload: extNoStore });
        if (storeId) modePayloads.push({ mode: "base_store", payload: { ...baseBillPayload, store_id: storeId } });
        modePayloads.push({ mode: "base", payload: baseBillPayload });

        // Put previously learned working schema mode first to avoid redundant 400 roundtrips
        const learnedMode = this._schemaFlags.billsMode;
        if (learnedMode) {
          const mIdx = modePayloads.findIndex(x => x.mode === learnedMode);
          if (mIdx > 0) {
            const [picked] = modePayloads.splice(mIdx, 1);
            modePayloads.unshift(picked);
          }
        }

        let bData = null;
        let bErr = null;
        for (const candidate of modePayloads) {
          const res = await MedHub.supabaseClient
            .from("bills")
            .insert(candidate.payload)
            .select()
            .single();
          bData = res.data;
          bErr = res.error;
          if (!bErr && bData) {
            this._schemaFlags.billsMode = candidate.mode;
            break;
          }
          if (!this._isSchemaError(bErr)) break;
        }

        if (!bErr && bData) {
          savedBill = {
            ...bData,
            customer_name: bData.customer_name || billData.customer_name || "Walk-in Customer",
            customer_mobile: bData.customer_mobile || billData.customer_mobile || "",
            payment_mode: bData.payment_mode || payMode,
            notes: billData.notes || ""
          };

          await this._resolveBillItemRefsInSupabase(itemsList);

          const baseItems = [];
          const extItems = [];
          const batchDeductMap = new Map();

          for (const item of itemsList) {
            const medIdValid = this._isUuid(item._resolvedMedId || item.medicine_id) ? (item._resolvedMedId || item.medicine_id) : null;
            const batchIdValid = this._isUuid(item._resolvedBatchId || item.batch_id) ? (item._resolvedBatchId || item.batch_id) : null;
            const qty = Math.max(1, Number(item.quantity) || 1);
            const catMed = (MedHub.state?.medicines || this._getLocalMedicines()).find(m =>
              (medIdValid && String(m.id) === String(medIdValid)) ||
              (item.name && String(m.name || "").trim().toLowerCase() === String(item.name).trim().toLowerCase())
            );
            const qtyUsed = this._resolveBillItemPacksQty(item, catMed?.pack_size || null).packsQty;
            const expPg = this._normalizeDateForPg(item.expiry_date);

            const baseItem = {
              bill_id: savedBill.id,
              medicine_id: medIdValid,
              batch_id: batchIdValid,
              medicine_name: item.name || item.medicine_name || "Medicine",
              batch_no: item.batch_no || "",
              expiry_date: expPg,
              quantity: qty,
              rate: Number(item.rate) || 0,
              discount: Number(item.discount_percent || item.discount || 0),
              gst_percent: Number(item.gst_percent || 0),
              line_total: Number(item.line_total) || 0
            };
            const extItem = {
              ...baseItem,
              pack_size: item.pack_size || "1x10",
              drug_schedule: item.drug_schedule || "General (OTC / Non-Rx)",
              salt_composition: item.salt_composition || null
            };
            baseItems.push(baseItem);
            extItems.push(extItem);

            if ((batchIdValid || medIdValid) && qtyUsed > 0) {
              const dedKey = batchIdValid ? String(batchIdValid) : `MED:${medIdValid}`;
              const prev = batchDeductMap.get(dedKey);
              if (prev) {
                prev.qtySum += qtyUsed;
              } else {
                batchDeductMap.set(dedKey, {
                  batchId: batchIdValid || null,
                  qtySum: qtyUsed,
                  medId: medIdValid,
                  batches: item._medBatchesSnapshot || null
                });
              }
            }
          }

          let anyItemFailed = false;
          const bulkItemsPromise = (async () => {
            if (!itemsList.length) return;
            const useBaseFirst = this._schemaFlags.billItemsBase === true;
            const firstRes = await MedHub.supabaseClient
              .from("bill_items")
              .insert(useBaseFirst ? baseItems : extItems);
            if (firstRes.error) {
              if (!useBaseFirst && this._isSchemaError(firstRes.error)) {
                this._schemaFlags.billItemsBase = true;
                const retryRes = await MedHub.supabaseClient.from("bill_items").insert(baseItems);
                if (retryRes.error) anyItemFailed = true;
              } else {
                const retryRes = await MedHub.supabaseClient.from("bill_items").insert(baseItems);
                if (retryRes.error) anyItemFailed = true;
              }
            }
          })();

          const batchPromises = skipStockDeduct
            ? []
            : Array.from(batchDeductMap.values()).map((info) =>
                this._deductBatchInSupabase(info.batchId, info.qtySum, info.medId, info.batches)
              );

          const paymentPromise = Number(billData.paid_amount) > 0
            ? MedHub.supabaseClient.from("payments").insert({
                bill_id: savedBill.id,
                amount: Number(billData.paid_amount),
                mode: safePayMode
              })
            : Promise.resolve();

          await Promise.all([bulkItemsPromise, paymentPromise, ...batchPromises]);

          // If bulk bill_items insert failed, persist item backup in bills.notes
          if (anyItemFailed && bData.notes !== billMetaJson) {
            try {
              await MedHub.supabaseClient.from("bills").update({ notes: billMetaJson }).eq("id", savedBill.id);
            } catch (e) {}
          }

          savedBill.items = itemsList;
          if (billData.sales_return_meta) savedBill.sales_return_meta = billData.sales_return_meta;
          // Immediately update local & in-memory medicines/batches/bills so next UI view is instant
          if (!skipStockDeduct) this._adjustLocalStock(itemsList, -1);

          const localList = this._getLocalBills();
          localList.unshift(savedBill);
          this._saveLocalBills(localList);
          this._syncBillsMemCache(localList);
          this._notifyDataUpdated("bills:", "medicines:", "batches:");
          return savedBill;
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("createBill Supabase error");
      }
    }

    // Local / In-memory fallback
    const localList = this._getLocalBills();
    const billNo = localList.length ? (Math.max(...localList.map(b => Number(b.bill_no) || 0)) + 1) : 101;
    savedBill = {
      id: "bill-" + Date.now(),
      bill_no: billNo,
      bill_date: nowIso,
      customer_name: billData.customer_name || "Walk-in Customer",
      customer_mobile: billData.customer_mobile || "",
      patient_address: billData.patient_address || "",
      doctor_name: billData.doctor_name || "",
      doctor_phone: String(billData.doctor_phone || "").trim(),
      doctor_hospital: billData.doctor_hospital || "",
      subtotal: Number(billData.subtotal) || 0,
      discount: Number(billData.discount) || 0,
      gst_amount: Number(billData.gst_amount) || 0,
      grand_total: Number(billData.grand_total) || 0,
      paid_amount: Number(billData.paid_amount) || 0,
      due_amount: Math.max(0, (Number(billData.grand_total) || 0) - (Number(billData.paid_amount) || 0)),
      payment_status: Number(billData.paid_amount) >= Number(billData.grand_total) ? "PAID" : (Number(billData.paid_amount) > 0 ? "PARTIAL" : "UNPAID"),
      payment_mode: payMode,
      sales_return_meta: billData.sales_return_meta || null,
      notes: billData.notes || "",
      is_cancelled: false,
      items: itemsList
    };

    if (!skipStockDeduct) this._adjustLocalStock(itemsList, -1);

    localList.unshift(savedBill);
    this._saveLocalBills(localList);
    this._syncBillsMemCache(localList);
    if (MedHub.middleware && typeof MedHub.middleware.enqueueWrite === "function" && MedHub.supabaseClient) {
      MedHub.middleware.enqueueWrite("billing", "create_bill", { bill: billData, skipStockDeduct }, savedBill.id);
    }
    this._notifyDataUpdated("bills:", "medicines:", "batches:");
    return savedBill;
  },

  async _restoreReturnedBatchesInSupabase(returnedItems) {
    if (!MedHub.supabaseClient || !Array.isArray(returnedItems) || !returnedItems.length) return;
    await this._resolveBillItemRefsInSupabase(returnedItems);
    const medsPool = [...(MedHub.state?.medicines || []), ...this._getLocalMedicines()];
    for (const item of returnedItems) {
      const matchedMed = medsPool.find(m =>
        (item.medicine_id && String(m.id) === String(item.medicine_id)) ||
        (item.medicine_name && String(m.name || "").trim().toLowerCase() === String(item.medicine_name).trim().toLowerCase())
      );
      const qtyAdd = this._resolveBillItemPacksQty(item, matchedMed?.pack_size || null).packsQty;
      if (qtyAdd <= 0) continue;
      const batchIdValid = this._isUuid(item._resolvedBatchId || item.batch_id) ? (item._resolvedBatchId || item.batch_id) : null;
      const medIdValid = this._isUuid(item._resolvedMedId || item.medicine_id) ? (item._resolvedMedId || item.medicine_id) : null;
      if (batchIdValid) {
        try {
          const { data: curB } = await MedHub.supabaseClient
            .from("medicine_batches")
            .select("id, medicine_id, quantity")
            .eq("id", batchIdValid)
            .maybeSingle();
          if (curB) {
            const curWithFrac = this._applyBatchFracToList([curB])[0];
            await this._patchBatchQtyInSupabase(batchIdValid, (Number(curWithFrac.quantity) || 0) + qtyAdd, medIdValid || curWithFrac.medicine_id || null);
            continue;
          }
        } catch (e) {}
      }
      if (medIdValid) {
        await this.addStockBatch(medIdValid, {
          batch_no: item.batch_no || "RET-" + Date.now().toString().slice(-4),
          expiry_date: item.expiry_date || "2028-12",
          quantity: qtyAdd,
          purchase_price: 0,
          selling_price: Number(item.rate || item.mrp || 0)
        });
      }
    }
  },

  async processBillSalesReturn(origBill, returnPayload) {
    this._ensureCacheContext();
    if (!origBill) return null;
    const returnedItems = Array.isArray(returnPayload?.returnedItems) ? returnPayload.returnedItems : [];
    const keptItems = Array.isArray(returnPayload?.keptItems) ? returnPayload.keptItems : [];
    if (!returnedItems.length) return null;

    const totalReturnQty = Number(returnedItems.reduce((s, it) => s + Math.max(0, Number(it.return_qty ?? it.quantity) || 0), 0).toFixed(4));
    const returnAmount = Number(Number(returnPayload.returnAmount || 0).toFixed(2));
    const refundAmount = Number(Number(returnPayload.refundAmount || 0).toFixed(2));

    // 1. Restore returned medicine quantities back into stock (cloud + local/cache)
    const stockRestoreEntries = returnedItems.map(it => ({
      ...it,
      qty_unit: it.qty_unit || "tablet",
      pack_size: it.pack_size || "1x10",
      quantity: Math.max(0, Number(it.return_qty ?? it.quantity) || 0),
      free_qty: 0
    }));
    await this._restoreReturnedBatchesInSupabase(stockRestoreEntries);
    this._adjustLocalStock(stockRestoreEntries, +1);

    const retItemsMeta = returnedItems.map(it => ({
      medicine_id: it.medicine_id || null,
      batch_id: it.batch_id || null,
      medicine_name: it.medicine_name || it.name || "Medicine",
      name: it.name || it.medicine_name || "Medicine",
      pack_size: it.pack_size || "1x10",
      units_per_pack: it.units_per_pack || undefined,
      qty_unit: it.qty_unit || "tablet",
      batch_no: it.batch_no || "",
      expiry_date: it.expiry_date || "",
      return_qty: Math.max(0, Number(it.return_qty ?? it.quantity) || 0),
      rate: Number(it.rate) || 0,
      discount_percent: Number(it.discount_percent || 0),
      return_amount: Number(it.return_amount || 0)
    }));

    // 2. Generate New Revised Bill (with kept items, or ₹0 Return Credit Receipt if 100% returned)
    const origCustName = String(origBill.customer_name || "").trim() || "Walk-in Customer";
    const origCustMobile = String(origBill.customer_mobile || "").trim();
    const origAddress = String(origBill.patient_address || "").trim();
    const origDocPhone = String(origBill.doctor_phone || "").trim();
    const origPayMode = String(origBill.payment_mode || "CASH").toUpperCase();
    const revNotesBase = String(returnPayload.notes || origBill.notes || "").trim();
    const newBillMeta = {
      returned_from_bill_no: origBill.bill_no,
      is_return_revision: true,
      customer_name: origCustName,
      customer_mobile: origCustMobile,
      patient_address: origAddress,
      returned_items: retItemsMeta,
      total_return_qty: totalReturnQty,
      return_amount: returnAmount,
      refund_amount: refundAmount,
      original_grand_total: Number(origBill.grand_total) || 0,
      original_paid_amount: Number(origBill.paid_amount) || 0
    };

    let newBill = null;
    if (keptItems.length > 0) {
      newBill = await this.createBill({
        customer_name: origCustName,
        customer_mobile: origCustMobile,
        patient_address: origAddress,
        doctor_name: origBill.doctor_name || "",
        doctor_phone: origDocPhone,
        doctor_hospital: origBill.doctor_hospital || "",
        subtotal: Number(returnPayload.subtotal || 0),
        discount: Number(returnPayload.discount || 0),
        gst_amount: Number(returnPayload.gstAmount || 0),
        grand_total: Number(returnPayload.grandTotal || 0),
        paid_amount: Number(returnPayload.paidAmount || 0),
        payment_mode: origPayMode,
        notes: revNotesBase,
        sales_return_meta: newBillMeta,
        items: keptItems
      }, { skipStockDeduct: true });
    } else {
      newBill = {
        id: "ret-" + Date.now(),
        bill_no: origBill.bill_no,
        bill_date: new Date().toISOString(),
        customer_name: origCustName,
        customer_mobile: origCustMobile,
        patient_address: origAddress,
        doctor_name: origBill.doctor_name || "",
        doctor_phone: origDocPhone,
        subtotal: 0,
        discount: 0,
        gst_amount: 0,
        grand_total: 0,
        paid_amount: 0,
        due_amount: 0,
        payment_status: "RETURNED",
        payment_mode: origPayMode,
        notes: revNotesBase,
        sales_return_meta: newBillMeta,
        items: []
      };
    }

    // 3. Supersede original bill & preserve full patient/item metadata + return source metadata in Supabase
    const origReturnMeta = {
      is_return_source: true,
      returned_at: new Date().toISOString(),
      replaced_by_bill_no: keptItems.length > 0 ? newBill.bill_no : null,
      customer_name: origCustName,
      customer_mobile: origCustMobile,
      patient_address: origAddress,
      returned_items: retItemsMeta,
      total_return_qty: totalReturnQty,
      return_amount: returnAmount,
      refund_amount: refundAmount
    };
    const origId = origBill.id || origBill.bill_no;
    const cancelReason = keptItems.length > 0
      ? `Sales Return -> Revised Bill #${newBill.bill_no}`
      : `Full Sales Return (Refund ${MedHub.rupee ? MedHub.rupee(refundAmount) : refundAmount})`;

    const origItemsCopy = Array.isArray(origBill.items) ? origBill.items.map(it => ({ ...it })) : [];
    const origPackedNotes = JSON.stringify({
      __medhub_bill_meta: true,
      customer_name: origCustName,
      customer_mobile: origCustMobile,
      patient_address: origAddress,
      doctor_phone: origDocPhone,
      payment_mode: origPayMode,
      sales_return_meta: origReturnMeta,
      user_notes: origBill.notes || "",
      items: origItemsCopy
    });
    if (MedHub.supabaseClient && this._isUuid(String(origId))) {
      try {
        await MedHub.supabaseClient
          .from("bills")
          .update({
            is_cancelled: true,
            cancel_reason: cancelReason,
            notes: origPackedNotes
          })
          .eq("id", origId);
      } catch (e) {}
    }

    const billsList = this._getLocalBills();
    const oIdx = billsList.findIndex(b => String(b.id) === String(origId) || String(b.bill_no) === String(origBill.bill_no));
    if (oIdx >= 0) {
      billsList[oIdx] = {
        ...billsList[oIdx],
        customer_name: origCustName,
        customer_mobile: origCustMobile,
        patient_address: origAddress,
        is_cancelled: true,
        cancel_reason: cancelReason,
        sales_return_meta: origReturnMeta
      };
    }
    this._saveLocalBills(billsList);
    this._syncBillsMemCache(billsList);
    this._notifyDataUpdated("bills:", "medicines:", "batches:");

    return {
      newBill,
      originalBill: oIdx >= 0 ? billsList[oIdx] : origBill,
      returnedQty: totalReturnQty,
      returnAmount,
      refundAmount
    };
  },

  async updateBill(billIdOrNo, billData) {
    this._ensureCacheContext();
    const subtotal = Number(billData.subtotal) || 0;
    const discount = Number(billData.discount) || 0;
    const gstAmount = Number(billData.gst_amount) || 0;
    const grandTotal = Number(billData.grand_total) || 0;
    const paidAmount = Math.max(0, Number(billData.paid_amount) || 0);
    const dueAmount = Math.max(0, grandTotal - paidAmount);
    const payStatus = paidAmount >= grandTotal ? "PAID" : (paidAmount > 0 ? "PARTIAL" : "UNPAID");
    const payMode = (billData.payment_mode || "CASH").toUpperCase();
    const safePayMode = ["CASH", "UPI", "CARD"].includes(payMode) ? payMode : "CASH";
    const items = Array.isArray(billData.items) ? billData.items : [];
    const safeCustName = String(billData.customer_name || "").trim() || "Walk-in Customer";
    if (billData.doctor_name) {
      this.saveDoctorProfile(billData.doctor_name, billData.doctor_phone || "");
    }
    if (billData.nrx_meta) {
      this.saveNrxPatientRecord({
        customer_name: billData.customer_name,
        customer_mobile: billData.customer_mobile,
        patient_address: billData.patient_address,
        aadhaar_no: billData.nrx_meta.aadhaar_no || billData.nrx_meta.nrx_ref || "",
        nrx_ref: billData.nrx_meta.nrx_ref || "",
        doctor_name: billData.doctor_name,
        doctor_phone: billData.doctor_phone,
        bill_no: existingLocalForMetaPre?.bill_no || billData.bill_no,
        bill_date: existingLocalForMetaPre?.bill_date || new Date().toISOString(),
        items,
        medicines: billData.nrx_meta.medicines || null,
        units: billData.nrx_meta.units || 0
      });
    }
    const existingLocalForMetaPre = this._getLocalBills().find(b => String(b.id) === String(billIdOrNo) || String(b.bill_no) === String(billIdOrNo));
    const billMetaJson = JSON.stringify({
      __medhub_bill_meta: true,
      customer_name: safeCustName,
      customer_mobile: billData.customer_mobile || "",
      patient_address: billData.patient_address || "",
      doctor_phone: String(billData.doctor_phone || "").trim(),
      payment_mode: payMode,
      sales_return_meta: billData.sales_return_meta || existingLocalForMetaPre?.sales_return_meta || null,
      nrx_meta: billData.nrx_meta || existingLocalForMetaPre?.nrx_meta || null,
      user_notes: billData.notes || "",
      items
    });

    let updatedCloudBill = null;

    if (MedHub.supabaseClient && this._isUuid(String(billIdOrNo))) {
      try {
        // 1. Attempt transactional RPC update_bill first
        const packedNotes = this._packNotesWithDocPhone(
          billData.notes || "",
          billData.doctor_phone,
          billData.sales_return_meta || existingLocalForMetaPre?.sales_return_meta || null,
          items,
          billData.nrx_meta || existingLocalForMetaPre?.nrx_meta || null
        );
        const rpcPayload = {
          customer_name: safeCustName,
          customer_mobile: billData.customer_mobile || "",
          patient_address: billData.patient_address || "",
          doctor_name: billData.doctor_name || "",
          doctor_hospital: billData.doctor_hospital || "",
          subtotal,
          discount,
          gst_amount: gstAmount,
          round_off: Number(billData.round_off) || 0,
          grand_total: grandTotal,
          paid_amount: paidAmount,
          payment_mode: payMode,
          notes: packedNotes,
          items: items.map(it => ({
            medicine_id: it.medicine_id || null,
            batch_id: it.batch_id || null,
            medicine_name: it.medicine_name || it.name || "Medicine",
            name: it.medicine_name || it.name || "Medicine",
            batch_no: it.batch_no || "",
            expiry_date: this._normalizeDateForPg(it.expiry_date) || it.expiry_date || "",
            pack_size: it.pack_size || "1x10",
            drug_schedule: it.drug_schedule || "General (OTC / Non-Rx)",
            salt_composition: it.salt_composition || "",
            old_mrp: Number(it.old_mrp) || 0,
            quantity: Math.max(1, Number(it.quantity) || 1),
            rate: Number(it.rate) || 0,
            discount_percent: Number(it.discount_percent ?? it.discount ?? 0),
            gst_percent: Number(it.gst_percent) || 0,
            line_total: Number(it.line_total) || 0
          }))
        };

        const hasUnitBilledItems = items.some(it => it && it.qty_unit !== "pack");
        const { data: rpcData, error: rpcErr } = (hasUnitBilledItems || this._schemaFlags.hasUpdateBillRpc === false)
          ? { data: null, error: { message: "use-unit-aware-update-fallback" } }
          : await MedHub.supabaseClient.rpc("update_bill", {
              p_bill_id: billIdOrNo,
              p_payload: rpcPayload
            });

        if (!rpcErr && rpcData) {
          this._schemaFlags.hasUpdateBillRpc = true;
          const unpackedRpc = this._unpackBillMeta(rpcData);
          updatedCloudBill = {
            ...unpackedRpc,
            customer_name: (unpackedRpc.customer_name && unpackedRpc.customer_name !== "Walk-in Customer")
              ? unpackedRpc.customer_name
              : safeCustName,
            customer_mobile: unpackedRpc.customer_mobile || billData.customer_mobile || "",
            patient_address: unpackedRpc.patient_address || billData.patient_address || "",
            items: (unpackedRpc.items && unpackedRpc.items.length) ? unpackedRpc.items : items
          };
        } else {
          if (rpcErr && !hasUnitBilledItems && this._isSchemaError(rpcErr)) {
            this._schemaFlags.hasUpdateBillRpc = false;
          }
          // 2. Optimized parallel REST fallback
          const [{ data: oldItems }, customerId] = await Promise.all([
            MedHub.supabaseClient
              .from("bill_items")
              .select("medicine_id, batch_id, quantity, rate")
              .eq("bill_id", billIdOrNo),
            this._upsertCustomerForBill({ ...billData, customer_name: safeCustName })
          ]);

          // Compute ONE net stock delta per affected batch (restore old - deduct new) in pack equivalents
          const medsPool = [...(MedHub.state?.medicines || []), ...this._getLocalMedicines()];
          const findPackForMed = (mId, fallbackPack = "1x10") => {
            const m = mId ? medsPool.find(x => String(x.id) === String(mId)) : null;
            return m?.pack_size || fallbackPack;
          };
          const netBatchDelta = new Map();
          const batchMedMap = new Map();
          if (Array.isArray(oldItems)) {
            oldItems.forEach(oi => {
              if (this._isUuid(oi.batch_id)) {
                const pStr = findPackForMed(oi.medicine_id, "1x10");
                const oldPacks = this._resolveBillItemPacksQty(oi, pStr).packsQty;
                netBatchDelta.set(oi.batch_id, Number(((netBatchDelta.get(oi.batch_id) || 0) + oldPacks).toFixed(4)));
                if (oi.medicine_id) batchMedMap.set(oi.batch_id, oi.medicine_id);
              }
            });
          }
          await this._resolveBillItemRefsInSupabase(items);
          const rowsToInsert = [];
          const extRowsToInsert = [];
          items.forEach(it => {
            const medIdValid = this._isUuid(it._resolvedMedId || it.medicine_id) ? (it._resolvedMedId || it.medicine_id) : null;
            const batchIdValid = this._isUuid(it._resolvedBatchId || it.batch_id) ? (it._resolvedBatchId || it.batch_id) : null;
            const qty = Math.max(1, Number(it.quantity) || 1);
            const qtyUsed = this._resolveBillItemPacksQty(it, findPackForMed(medIdValid, it.pack_size || "1x10")).packsQty;
            if (batchIdValid && qtyUsed > 0) {
              netBatchDelta.set(batchIdValid, Number(((netBatchDelta.get(batchIdValid) || 0) - qtyUsed).toFixed(4)));
              if (medIdValid) batchMedMap.set(batchIdValid, medIdValid);
            }
            if (medIdValid && batchIdValid) {
              const baseRow = {
                bill_id: billIdOrNo,
                medicine_id: medIdValid,
                batch_id: batchIdValid,
                medicine_name: it.medicine_name || it.name || "Medicine",
                batch_no: it.batch_no || "",
                expiry_date: this._normalizeDateForPg(it.expiry_date),
                quantity: qty,
                rate: Number(it.rate ?? it.mrp) || 0,
                discount: Number(it.discount_percent ?? it.discount ?? 0),
                gst_percent: Number(it.gst_percent) || 0,
                line_total: Number(it.line_total) || 0
              };
              rowsToInsert.push(baseRow);
              extRowsToInsert.push({
                ...baseRow,
                pack_size: it.pack_size || "1x10",
                drug_schedule: it.drug_schedule || "General (OTC / Non-Rx)",
                salt_composition: it.salt_composition || null
              });
            }
          });

          const existingLocalForMeta = this._getLocalBills().find(b => String(b.id) === String(billIdOrNo) || String(b.bill_no) === String(billIdOrNo));
          const baseUpd = {
            doctor_name: billData.doctor_name || "",
            doctor_hospital: billData.doctor_hospital || "",
            patient_address: billData.patient_address || "",
            subtotal,
            discount,
            gst_amount: gstAmount,
            grand_total: grandTotal,
            notes: billMetaJson
          };
          if (customerId) baseUpd.customer_id = customerId;

          const extUpd = {
            ...baseUpd,
            notes: this._packNotesWithDocPhone(
              billData.notes || "",
              billData.doctor_phone,
              billData.sales_return_meta || existingLocalForMeta?.sales_return_meta || null,
              items,
              billData.nrx_meta || existingLocalForMeta?.nrx_meta || null
            ),
            customer_name: safeCustName,
            customer_mobile: billData.customer_mobile || "",
            payment_mode: payMode
          };

          let usedBaseUpd = false;
          const updateBillHeaderPromise = (async () => {
            const useBaseFirst = this._schemaFlags.billsUpdateBase === true;
            const { error: uErr } = await MedHub.supabaseClient
              .from("bills")
              .update(useBaseFirst ? baseUpd : extUpd)
              .eq("id", billIdOrNo);
            if (useBaseFirst) usedBaseUpd = true;
            if (uErr && !useBaseFirst) {
              if (this._isSchemaError(uErr)) this._schemaFlags.billsUpdateBase = true;
              usedBaseUpd = true;
              await MedHub.supabaseClient.from("bills").update(baseUpd).eq("id", billIdOrNo);
            }
          })();

          let replaceItemsFailed = rowsToInsert.length < items.length;
          const replaceItemsPromise = (async () => {
            const { error: delErr } = await MedHub.supabaseClient.from("bill_items").delete().eq("bill_id", billIdOrNo);
            if (delErr) replaceItemsFailed = true;
            if (rowsToInsert.length) {
              const useBaseFirst = this._schemaFlags.billItemsBase === true;
              const firstRes = await MedHub.supabaseClient
                .from("bill_items")
                .insert(useBaseFirst ? rowsToInsert : extRowsToInsert);
              if (firstRes.error) {
                if (!useBaseFirst && this._isSchemaError(firstRes.error)) {
                  this._schemaFlags.billItemsBase = true;
                }
                const retryRes = await MedHub.supabaseClient.from("bill_items").insert(rowsToInsert);
                if (retryRes.error) replaceItemsFailed = true;
              }
            }
          })();

          const reconcilePaymentsPromise = (async () => {
            await MedHub.supabaseClient.from("payments").delete().eq("bill_id", billIdOrNo);
            if (paidAmount > 0) {
              await MedHub.supabaseClient.from("payments").insert({
                bill_id: billIdOrNo,
                amount: paidAmount,
                mode: safePayMode
              });
            } else {
              await MedHub.supabaseClient.from("bills").update({ paid_amount: 0 }).eq("id", billIdOrNo);
            }
          })();

          const batchReconcilePromises = Array.from(netBatchDelta.entries())
            .filter(([, delta]) => Math.abs(delta) > 0.0001)
            .map(async ([batchIdValid, delta]) => {
              if (delta < 0) {
                await this._deductBatchInSupabase(
                  batchIdValid,
                  Number(Math.abs(delta).toFixed(4)),
                  batchMedMap.get(batchIdValid) || null
                );
                return;
              }
              const { data: curB } = await MedHub.supabaseClient
                .from("medicine_batches")
                .select("id, medicine_id, quantity")
                .eq("id", batchIdValid)
                .maybeSingle();
              if (curB) {
                const curWithFrac = this._applyBatchFracToList([curB])[0];
                await this._patchBatchQtyInSupabase(
                  batchIdValid,
                  Math.max(0, Number(((Number(curWithFrac.quantity) || 0) + delta).toFixed(4))),
                  batchMedMap.get(batchIdValid) || curWithFrac.medicine_id || null
                );
              }
            });

          await Promise.all([
            updateBillHeaderPromise,
            replaceItemsPromise,
            reconcilePaymentsPromise,
            ...batchReconcilePromises
          ]);

          if (replaceItemsFailed && usedBaseUpd && extUpd.notes !== billMetaJson) {
            try {
              await MedHub.supabaseClient.from("bills").update({ notes: billMetaJson }).eq("id", billIdOrNo);
            } catch (e) {}
          }

          const itemsCopy = items.map(it => ({ ...it }));
          const existingLocal = this._getLocalBills().find(b => String(b.id) === String(billIdOrNo) || String(b.bill_no) === String(billIdOrNo));
          if (existingLocal) {
            updatedCloudBill = {
              ...existingLocal,
              customer_name: safeCustName,
              customer_mobile: billData.customer_mobile || "",
              patient_address: billData.patient_address || "",
              doctor_name: billData.doctor_name || "",
              doctor_phone: String(billData.doctor_phone || "").trim(),
              doctor_hospital: billData.doctor_hospital || "",
              subtotal,
              discount,
              gst_amount: gstAmount,
              grand_total: grandTotal,
              paid_amount: paidAmount,
              due_amount: dueAmount,
              payment_status: payStatus,
              payment_mode: payMode,
              notes: billData.notes || "",
              items: itemsCopy
            };
          } else {
            const { data: freshBill } = await MedHub.supabaseClient
              .from("bills")
              .select("*, bill_items(*), customers(name, mobile, address)")
              .eq("id", billIdOrNo)
              .maybeSingle();
            if (freshBill) {
              const unpackedFresh = this._unpackBillMeta(freshBill);
              updatedCloudBill = {
                ...unpackedFresh,
                customer_name: (unpackedFresh.customer_name && unpackedFresh.customer_name !== "Walk-in Customer")
                  ? unpackedFresh.customer_name
                  : safeCustName,
                customer_mobile: unpackedFresh.customer_mobile || billData.customer_mobile || "",
                patient_address: unpackedFresh.patient_address || billData.patient_address || "",
                payment_mode: unpackedFresh.payment_mode || payMode,
                items: itemsCopy
              };
            }
          }
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("updateBill Supabase error:");
      }
    }

    // Always synchronize local cache (and stock quantities) cleanly
    const localList = this._getLocalBills();
    const idx = localList.findIndex(b => String(b.id) === String(billIdOrNo) || String(b.bill_no) === String(billIdOrNo));
    const oldBill = idx >= 0 ? localList[idx] : null;

    if (oldBill) {
      this._adjustLocalStock(oldBill.items || oldBill.bill_items || [], +1);
      this._adjustLocalStock(items, -1);
    }

    const mergedLocal = updatedCloudBill || {
      ...(oldBill || {}),
      customer_name: billData.customer_name || "Walk-in Customer",
      customer_mobile: billData.customer_mobile || "",
      patient_address: billData.patient_address || "",
      doctor_name: billData.doctor_name || "",
      doctor_phone: String(billData.doctor_phone || "").trim(),
      doctor_hospital: billData.doctor_hospital || "",
      subtotal,
      discount,
      gst_amount: gstAmount,
      grand_total: grandTotal,
      paid_amount: paidAmount,
      due_amount: dueAmount,
      payment_status: payStatus,
      payment_mode: payMode,
      notes: billData.notes || "",
      items
    };

    if (idx >= 0) {
      localList[idx] = mergedLocal;
    } else {
      localList.unshift(mergedLocal);
    }
    this._saveLocalBills(localList);
    this._syncBillsMemCache(localList);
    const storeIdForDash = this.getActiveStoreId();
    this._bumpCacheVer(`dashboard:${storeIdForDash || "default"}`);
    this._notifyDataUpdated("bills:", "medicines:", "batches:");
    return mergedLocal;
  },

  async deleteBill(billIdOrNo) {
    let deletedCloud = false;
    if (MedHub.supabaseClient && billIdOrNo) {
      try {
        let billUuid = this._isUuid(String(billIdOrNo)) ? String(billIdOrNo) : null;
        if (!billUuid) {
          const { data: foundBill } = await MedHub.supabaseClient
            .from("bills")
            .select("id")
            .eq("bill_no", billIdOrNo)
            .maybeSingle();
          if (foundBill?.id) billUuid = foundBill.id;
        }

        if (billUuid) {
          const { data: oldItems } = await MedHub.supabaseClient
            .from("bill_items")
            .select("medicine_id, batch_id, quantity, rate")
            .eq("bill_id", billUuid);

          if (Array.isArray(oldItems) && oldItems.length > 0) {
            const medsPool = [...(MedHub.state?.medicines || []), ...this._getLocalMedicines()];
            for (const oi of oldItems) {
              if (oi.batch_id && this._isUuid(String(oi.batch_id))) {
                const catMed = oi.medicine_id ? medsPool.find(m => String(m.id) === String(oi.medicine_id)) : null;
                const restorePacks = this._resolveBillItemPacksQty(oi, catMed?.pack_size || null).packsQty;
                if (restorePacks <= 0) continue;
                const { data: bRow } = await MedHub.supabaseClient
                  .from("medicine_batches")
                  .select("id, medicine_id, quantity")
                  .eq("id", oi.batch_id)
                  .maybeSingle();
                if (bRow) {
                  const curWithFrac = this._applyBatchFracToList([bRow])[0];
                  await this._patchBatchQtyInSupabase(
                    oi.batch_id,
                    Number(((Number(curWithFrac.quantity) || 0) + restorePacks).toFixed(4)),
                    oi.medicine_id || curWithFrac.medicine_id || null
                  );
                }
              }
            }
          }

          await MedHub.supabaseClient.from("payments").delete().eq("bill_id", billUuid);
          await MedHub.supabaseClient.from("bill_items").delete().eq("bill_id", billUuid);
          const { error: delErr } = await MedHub.supabaseClient.from("bills").delete().eq("id", billUuid);
          if (!delErr) deletedCloud = true;
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("deleteBill Supabase error:");
      }
    }

    const localList = this._getLocalBills();
    const targetBill = localList.find(b => String(b.id) === String(billIdOrNo) || String(b.bill_no) === String(billIdOrNo));
    if (targetBill) {
      this._adjustLocalStock(targetBill.items || targetBill.bill_items || [], +1);
    }

    const filtered = localList.filter(b => String(b.id) !== String(billIdOrNo) && String(b.bill_no) !== String(billIdOrNo));
    this._saveLocalBills(filtered);
    this.invalidateCache("bills:", "medicines:", "batches:");
    return true;
  },

  // 5. SUPPLIERS (With full edit, delete & local persistence)
  _getLocalSuppliers() {
    try {
      const ls = localStorage.getItem("medhub_suppliers");
      if (ls) {
        const parsed = JSON.parse(ls);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    try {
      localStorage.setItem("medhub_suppliers", JSON.stringify(mockSuppliers));
    } catch (e) {}
    return mockSuppliers;
  },

  _saveLocalSuppliers(list) {
    try {
      mockSuppliers = list;
      localStorage.setItem("medhub_suppliers", JSON.stringify(list));
    } catch (e) {}
  },

  async getSuppliers() {
    const storeId = this.getActiveStoreId();
    return await this._cachedFetch(`suppliers:${storeId || "default"}`, 60000, async () => {
      const mwRes = await this._callMiddleware("suppliers", "GET");
      if (mwRes && Array.isArray(mwRes.suppliers)) {
        if (mwRes.suppliers.length > 0 || (storeId && storeId !== 1)) {
          this._saveLocalSuppliers(mwRes.suppliers);
          return mwRes.suppliers;
        }
      }
      if (MedHub.supabaseClient) {
        try {
          const applyStore = (q) => {
            if (!storeId) return q;
            return storeId === 1 ? q.or("store_id.eq.1,store_id.is.null") : q.eq("store_id", storeId);
          };
          const { data, error } = await this._queryByStoreScope((withStore) => {
            let q = MedHub.supabaseClient
              .from("suppliers")
              .select("*")
              .order("name", { ascending: true });
            return withStore ? applyStore(q) : q;
          }, storeId, "suppliers");
          if (!error && Array.isArray(data) && data.length > 0) {
            this._saveLocalSuppliers(data);
            return data;
          }
          if (!error && Array.isArray(data) && storeId && storeId !== 1) {
            this._saveLocalSuppliers([]);
            return [];
          }
        } catch (e) {}
      }
      return this._getLocalSuppliers();
    });
  },

  async createSupplier(sup) {
    let created = null;
    const storeId = this.getActiveStoreId();
    const mwRes = await this._callMiddleware("suppliers", "POST", { body: { supplier: sup } });
    if (mwRes && mwRes.supplier && mwRes.supplier.id) {
      created = mwRes.supplier;
    }
    if (!created && MedHub.supabaseClient) {
      try {
        const baseSup = {
          name: sup.name,
          phone: sup.phone || null,
          email: sup.email || null,
          gstin: sup.gstin || null,
          dl_no: sup.dl_no || null,
          address: sup.address || null,
          balance: Number(sup.balance) || 0
        };
        const extSup = storeId ? { ...baseSup, store_id: storeId } : baseSup;
        let res = await MedHub.supabaseClient.from("suppliers").insert(extSup).select().single();
        if (res.error && extSup.store_id) {
          res = await MedHub.supabaseClient.from("suppliers").insert(baseSup).select().single();
        }
        if (!res.error && res.data) {
          created = res.data;
        }
      } catch (e) {}
    }
    const newSup = created || { id: "sup-" + Date.now(), ...sup, balance: Number(sup.balance) || 0.00 };
    const list = this._getLocalSuppliers();
    list.push(newSup);
    this._saveLocalSuppliers(list);
    this.invalidateCache("suppliers:");
    return newSup;
  },

  async updateSupplier(id, supData) {
    let updated = null;
    const storeId = this.getActiveStoreId();
    if (MedHub.supabaseClient && id) {
      try {
        const cleanSup = {
          name: supData.name,
          phone: supData.phone || null,
          email: supData.email || null,
          gstin: supData.gstin || null,
          dl_no: supData.dl_no || null,
          address: supData.address || null,
          balance: Number(supData.balance) || 0
        };
        if (this._isUuid(String(id))) {
          const { data, error } = await MedHub.supabaseClient
            .from("suppliers")
            .update(cleanSup)
            .eq("id", id)
            .select()
            .maybeSingle();
          if (!error && data) updated = data;
        } else {
          // Promote starter/local supplier to Supabase row on edit
          const insSup = storeId ? { ...cleanSup, store_id: storeId } : cleanSup;
          let res = await MedHub.supabaseClient.from("suppliers").insert(insSup).select().maybeSingle();
          if (res.error && insSup.store_id) {
            res = await MedHub.supabaseClient.from("suppliers").insert(cleanSup).select().maybeSingle();
          }
          if (!res.error && res.data) updated = res.data;
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("updateSupplier Supabase error:");
      }
    }
    const list = this._getLocalSuppliers();
    const idx = list.findIndex(s => String(s.id) === String(id));
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...supData, ...(updated || {}) };
      this._saveLocalSuppliers(list);
      this.invalidateCache("suppliers:");
      return list[idx];
    }
    this.invalidateCache("suppliers:");
    return updated || supData;
  },

  async deleteSupplier(id) {
    if (MedHub.supabaseClient && id && this._isUuid(String(id))) {
      try {
        await MedHub.supabaseClient.from("suppliers").delete().eq("id", id);
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("deleteSupplier Supabase error:");
      }
    }
    let list = this._getLocalSuppliers();
    list = list.filter(s => String(s.id) !== String(id));
    this._saveLocalSuppliers(list);
    this.invalidateCache("suppliers:");
    return true;
  },

  // 6. PURCHASES & INWARD STOCK (Never erases existing store data)
  _getLocalPurchases() {
    try {
      const ls = localStorage.getItem("medhub_purchases");
      if (ls) {
        const parsed = JSON.parse(ls);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return mockPurchases;
  },

  _saveLocalPurchases(list) {
    try {
      localStorage.setItem("medhub_purchases", JSON.stringify(list));
    } catch (e) {}
  },

  async _upsertBatchInSupabase(medicineId, batchNo, normExp, rate, mrp, qty, storeId) {
    if (!MedHub.supabaseClient || !this._isUuid(String(medicineId))) return;
    try {
      const { data: existingRows } = await MedHub.supabaseClient
        .from("medicine_batches")
        .select("id, quantity")
        .eq("medicine_id", medicineId)
        .eq("batch_no", batchNo)
        .limit(1);

      if (existingRows && existingRows.length > 0) {
        const cur = existingRows[0];
        const upd = {
          quantity: (Number(cur.quantity) || 0) + qty,
          expiry_date: normExp
        };
        if (rate > 0) upd.purchase_price = rate;
        if (mrp > 0) upd.selling_price = mrp;
        await MedHub.supabaseClient.from("medicine_batches").update(upd).eq("id", cur.id);
      } else {
        const ins = {
          medicine_id: medicineId,
          batch_no: batchNo,
          expiry_date: normExp,
          purchase_price: rate,
          selling_price: mrp,
          quantity: qty
        };
        if (storeId) ins.store_id = storeId;
        const { error: bErr } = await MedHub.supabaseClient.from("medicine_batches").insert(ins);
        if (bErr && ins.store_id) {
          delete ins.store_id;
          await MedHub.supabaseClient.from("medicine_batches").insert(ins);
        }
      }
    } catch (e) {
      MedHub.safeWarn && MedHub.safeWarn("Batch Supabase upsert err:");
    }
  },

  async inwardStockFromPurchase(items) {
    this._ensureCacheContext();
    if (!Array.isArray(items) || !items.length) return;
    const localMeds = this._getLocalMedicines();
    const localBatches = this._getLocalBatches();
    const storeId = this.getActiveStoreId();

    const medByName = new Map();
    localMeds.forEach(m => {
      if (m && m.name) medByName.set(m.name.toLowerCase(), m);
    });

    const batchByKey = new Map();
    localBatches.forEach(b => {
      if (b && b.medicine_id) batchByKey.set(`${String(b.medicine_id)}|${String(b.batch_no || "")}`, b);
    });

    const missingNamesSet = new Set();
    const validEntries = [];
    for (const item of items) {
      const medName = (item.medicine_name || item.name || "").trim();
      if (!medName) continue;
      const paidQty = Math.max(0, Number(item.quantity) || 0);
      const freeQty = Math.max(0, Number(item.free_qty) || 0);
      const retQty = Math.max(0, Number(item.sell_return_qty) || 0);
      const qty = item.total_stock_packs !== undefined ? Math.max(0, Number(item.total_stock_packs) || 0) : Math.max(0, paidQty + freeQty - retQty);
      if (qty <= 0) continue;
      validEntries.push({ item, medName, qty });
      if (!medByName.has(medName.toLowerCase())) {
        missingNamesSet.add(medName);
      }
    }

    if (!validEntries.length) return;

    // Fetch missing catalog names concurrently (instead of sequential per-item DB lookup)
    if (missingNamesSet.size > 0 && MedHub.supabaseClient) {
      await Promise.all(Array.from(missingNamesSet).map(async (mName) => {
        try {
          const { data: cloudMeds } = await MedHub.supabaseClient
            .from("medicines")
            .select("*")
            .ilike("name", mName)
            .limit(1);
          if (cloudMeds && cloudMeds.length > 0 && cloudMeds[0].name) {
            const cm = cloudMeds[0];
            if (!medByName.has(cm.name.toLowerCase())) {
              localMeds.push(cm);
              medByName.set(cm.name.toLowerCase(), cm);
            }
          }
        } catch (e) {}
      }));
    }

    const cloudSyncTasks = [];
    const touchedMedIds = new Set();

    for (const entry of validEntries) {
      const { item, medName, qty } = entry;
      const rate = Number(item.purchase_rate) || 0;
      const mrp = Number(item.mrp) || rate || 0;
      const gstPct = item.gst_percent !== undefined ? Number(item.gst_percent) : 12;
      const batchNo = (item.batch_no || "BT-" + Date.now().toString().slice(-4)).trim();
      const rawExp = item.expiry_date || "2028-12-31";
      const normExp = this._normalizeDateForPg(rawExp) || "2028-12-31";

      const existingMed = medByName.get(medName.toLowerCase());
      if (existingMed) {
        existingMed.available_qty = (Number(existingMed.available_qty) || 0) + qty;
        existingMed.status = MedHub.computeStockStatus ? MedHub.computeStockStatus(existingMed.available_qty) : (existingMed.available_qty <= 0 ? "out" : (existingMed.available_qty <= 1 ? "low" : "in"));
        if (rate > 0) existingMed.purchase_price = rate;
        if (mrp > 0) {
          existingMed.mrp = mrp;
          existingMed.selling_rate = mrp;
        }
        if (item.gst_percent !== undefined) existingMed.gst_percent = gstPct;
        if (item.hsn_code) existingMed.hsn_code = item.hsn_code;
        touchedMedIds.add(String(existingMed.id));

        const bKey = `${String(existingMed.id)}|${batchNo}`;
        const existingBatch = batchByKey.get(bKey);
        if (existingBatch) {
          existingBatch.quantity = (Number(existingBatch.quantity) || 0) + qty;
          if (rate > 0) existingBatch.purchase_price = rate;
          if (mrp > 0) existingBatch.selling_price = mrp;
        } else {
          const nb = {
            id: "b-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
            medicine_id: existingMed.id,
            batch_no: batchNo,
            expiry_date: normExp,
            purchase_price: rate,
            selling_price: mrp,
            quantity: qty
          };
          localBatches.push(nb);
          batchByKey.set(bKey, nb);
        }

        if (MedHub.supabaseClient && this._isUuid(String(existingMed.id))) {
          cloudSyncTasks.push(() => this._upsertBatchInSupabase(existingMed.id, batchNo, normExp, rate, mrp, qty, storeId));
        }
      } else {
        const newMedId = "med-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
        const inferredCat = typeof MedHub.inferMedicineCategory === "function" ? MedHub.inferMedicineCategory(medName) : "";
        const newMed = {
          id: newMedId,
          store_id: storeId || undefined,
          name: medName,
          generic_name: medName,
          company: item.company || "Pharma Distributor",
          category: item.category || inferredCat || "Tablet",
          pack_size: item.pack_size || "1x10",
          hsn_code: item.hsn_code || "",
          purchase_price: rate,
          selling_rate: mrp,
          mrp: mrp,
          gst_percent: gstPct,
          reorder_level: 1,
          rack_location: "General",
          available_qty: qty,
          nearest_expiry: normExp,
          status: MedHub.computeStockStatus ? MedHub.computeStockStatus(qty) : (qty <= 0 ? "out" : (qty <= 1 ? "low" : "in"))
        };
        const newBatchObj = {
          id: "b-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
          medicine_id: newMed.id,
          batch_no: batchNo,
          expiry_date: normExp,
          purchase_price: rate,
          selling_price: mrp,
          quantity: qty
        };

        localMeds.push(newMed);
        medByName.set(medName.toLowerCase(), newMed);
        localBatches.push(newBatchObj);
        batchByKey.set(`${String(newMed.id)}|${batchNo}`, newBatchObj);

        if (MedHub.supabaseClient) {
          cloudSyncTasks.push(async () => {
            try {
              const medPayload = {
                name: newMed.name,
                generic_name: newMed.generic_name,
                company: newMed.company,
                category: newMed.category,
                pack_size: newMed.pack_size,
                hsn_code: newMed.hsn_code || null,
                purchase_price: rate,
                selling_rate: mrp,
                mrp: newMed.mrp,
                gst_percent: gstPct,
                is_active: true
              };
              if (storeId && !this._schemaFlags.medInsertNoStore) medPayload.store_id = storeId;
              let res = await MedHub.supabaseClient.from("medicines").insert(medPayload).select().maybeSingle();
              if (res.error && medPayload.store_id && this._isSchemaError(res.error)) {
                this._schemaFlags.medInsertNoStore = true;
                delete medPayload.store_id;
                res = await MedHub.supabaseClient.from("medicines").insert(medPayload).select().maybeSingle();
              }
              if (!res.error && res.data && res.data.id) {
                newMed.id = res.data.id;
                newBatchObj.medicine_id = res.data.id;
                await this._upsertBatchInSupabase(res.data.id, batchNo, normExp, rate, mrp, qty, storeId);
              }
            } catch (e) {}
          });
        }
      }
    }

    // Run cloud medicine/batch upserts in parallel chunks of 6 instead of slow 1-by-1 sequence
    for (let i = 0; i < cloudSyncTasks.length; i += 6) {
      await Promise.all(cloudSyncTasks.slice(i, i + 6).map(fn => fn()));
    }

    this._saveLocalMedicines(localMeds);
    this._saveLocalBatches(localBatches);
    this._syncMedicinesMemCache(localMeds);
    touchedMedIds.forEach(mid => this._memCache.delete(`batches:${mid}`));
    this._notifyDataUpdated("medicines:", "batches:");
  },

  _unpackPurchaseMeta(p) {
    let meta = null;
    if (typeof p?.notes === "string" && p.notes.trim().startsWith("{")) {
      try {
        const parsed = JSON.parse(p.notes);
        if (parsed && parsed.__medhub_meta) meta = parsed;
      } catch (e) {}
    }
    const metaItems = Array.isArray(meta?.items) ? meta.items : [];
    const rawItems = (Array.isArray(p?.items) && p.items.length)
      ? p.items
      : ((Array.isArray(p?.purchase_items) && p.purchase_items.length) ? p.purchase_items : metaItems);

    const norm = (v) => String(v || "").trim().toLowerCase();
    const usedMetaIdx = new Set();
    const matchMetaItem = (it, idx) => {
      if (!metaItems.length) return null;
      const nm = norm(it?.medicine_name || it?.name);
      const bt = norm(it?.batch_no);
      const idxCandidate = metaItems[idx];
      if (idxCandidate && !usedMetaIdx.has(idx) && norm(idxCandidate.medicine_name || idxCandidate.name) === nm) {
        if (!bt || !norm(idxCandidate.batch_no) || norm(idxCandidate.batch_no) === bt || rawItems.length === metaItems.length) {
          usedMetaIdx.add(idx);
          return idxCandidate;
        }
      }
      const exactIdx = metaItems.findIndex((m, mIdx) => !usedMetaIdx.has(mIdx)
        && norm(m?.medicine_name || m?.name) === nm
        && norm(m?.batch_no) === bt);
      if (exactIdx >= 0) {
        usedMetaIdx.add(exactIdx);
        return metaItems[exactIdx];
      }
      const nameIdx = metaItems.findIndex((m, mIdx) => !usedMetaIdx.has(mIdx) && norm(m?.medicine_name || m?.name) === nm);
      if (nameIdx >= 0) {
        usedMetaIdx.add(nameIdx);
        return metaItems[nameIdx];
      }
      return null;
    };

    const pickNum = (mVal, rVal, fallback = undefined) => {
      if (mVal !== undefined && mVal !== null && mVal !== "") return Number(mVal) || 0;
      if (rVal !== undefined && rVal !== null && rVal !== "") return Number(rVal) || 0;
      return fallback;
    };

    const items = rawItems.map((it, idx) => {
      const m = matchMetaItem(it, idx);
      if (!m) return it;
      const merged = {
        ...it,
        ...m,
        id: it?.id ?? m.id,
        purchase_id: it?.purchase_id ?? m.purchase_id,
        medicine_id: it?.medicine_id ?? m.medicine_id,
        medicine_name: m.medicine_name || m.name || it?.medicine_name || it?.name || "",
        name: m.name || m.medicine_name || it?.name || it?.medicine_name || "",
        free_qty: pickNum(m.free_qty, it?.free_qty, 0),
        free_scheme: m.free_scheme ?? it?.free_scheme ?? "",
        sell_return_qty: pickNum(m.sell_return_qty, it?.sell_return_qty, 0),
        discount_percent: pickNum(m.discount_percent ?? m.discPct, it?.discount_percent ?? it?.discPct, 0),
        discount_amount: pickNum(m.discount_amount, it?.discount_amount, 0),
        gst_percent: pickNum(m.gst_percent, it?.gst_percent, 0)
      };
      if (m.sgst_percent !== undefined || it?.sgst_percent !== undefined) {
        merged.sgst_percent = pickNum(m.sgst_percent, it?.sgst_percent, 0);
      }
      if (m.cgst_percent !== undefined || it?.cgst_percent !== undefined) {
        merged.cgst_percent = pickNum(m.cgst_percent, it?.cgst_percent, 0);
      }
      return merged;
    });

    return {
      ...p,
      payment_mode: meta?.payment_mode || p?.payment_mode || "BANK TRANSFER",
      taxable_amount: meta?.taxable_amount ?? p?.taxable_amount ?? 0,
      discount_amount: meta?.discount_amount ?? p?.discount_amount ?? 0,
      extra_discount: meta?.extra_discount ?? p?.extra_discount ?? 0,
      extra_discount_type: meta?.extra_discount_type || p?.extra_discount_type || "AMOUNT",
      sgst_amount: meta?.sgst_amount ?? p?.sgst_amount ?? 0,
      cgst_amount: meta?.cgst_amount ?? p?.cgst_amount ?? 0,
      gst_amount: meta?.gst_amount ?? p?.gst_amount ?? 0,
      items
    };
  },

  async _syncPurchaseItemsToSupabase(purchaseId, items, storeId) {
    if (!MedHub.supabaseClient || !this._isUuid(String(purchaseId)) || !Array.isArray(items)) return;
    try {
      await MedHub.supabaseClient.from("purchase_items").delete().eq("purchase_id", purchaseId);
      if (!items.length) return;
      const baseItems = [];
      const extItems = [];
      for (const it of items) {
        const baseItem = {
          purchase_id: purchaseId,
          medicine_name: it.medicine_name || it.name || "Medicine",
          batch_no: it.batch_no || "BT-01",
          expiry_date: this._normalizeDateForPg(it.expiry_date) || "2028-12-01",
          quantity: Math.max(1, Number(it.quantity) || 1),
          purchase_rate: Number(it.purchase_rate) || 0,
          mrp: Number(it.mrp) || 0,
          line_total: Number(it.line_total) || 0
        };
        const extItem = {
          ...baseItem,
          free_qty: Math.max(0, Number(it.free_qty) || 0),
          pack_size: it.pack_size || "1x10",
          discount_percent: Number(it.discount_percent) || 0,
          discount_amount: Number(it.discount_amount) || 0,
          gst_percent: Number(it.gst_percent) || 0,
          taxable_amount: Number(it.taxable_amount) || 0,
          gst_amount: Number(it.gst_amount) || 0
        };
        if (storeId) extItem.store_id = storeId;
        baseItems.push(baseItem);
        extItems.push(extItem);
      }

      const useBaseFirst = this._schemaFlags.purchaseItemsBase === true;
      const { error: iErr } = await MedHub.supabaseClient
        .from("purchase_items")
        .insert(useBaseFirst ? baseItems : extItems);
      if (iErr && !useBaseFirst) {
        if (this._isSchemaError(iErr)) this._schemaFlags.purchaseItemsBase = true;
        await MedHub.supabaseClient.from("purchase_items").insert(baseItems);
      }
    } catch (e) {
      MedHub.safeWarn && MedHub.safeWarn("purchase_items sync warn:");
    }
  },

  async getPurchases() {
    const storeId = this.getActiveStoreId();
    return await this._cachedFetch(`purchases:${storeId || "default"}`, 60000, async () => {
      let cloudData = null;
      const mwRes = await this._callMiddleware("purchases", "GET");
      if (mwRes && Array.isArray(mwRes.purchases)) {
        cloudData = mwRes.purchases.map(p => this._unpackPurchaseMeta(p));
      }
      if (!cloudData && MedHub.supabaseClient) {
        try {
          const applyStore = (q) => {
            if (!storeId) return q;
            return storeId === 1 ? q.or("store_id.eq.1,store_id.is.null") : q.eq("store_id", storeId);
          };
          let res = await this._queryByStoreScope((withStore) => {
            let q = MedHub.supabaseClient
              .from("purchases")
              .select("*, purchase_items(*)")
              .order("created_at", { ascending: false });
            return withStore ? applyStore(q) : q;
          }, storeId, "purchases_rel");
          if (res.error) {
            res = await this._queryByStoreScope((withStore) => {
              let q = MedHub.supabaseClient
                .from("purchases")
                .select("*")
                .order("created_at", { ascending: false });
              return withStore ? applyStore(q) : q;
            }, storeId, "purchases");
          }
          if (!res.error && Array.isArray(res.data)) {
            cloudData = res.data.map(p => this._unpackPurchaseMeta(p));
          }
        } catch (e) {}
      }

      if (Array.isArray(cloudData)) {
        const local = this._getLocalPurchases();
        const cloudMap = new Map();
        cloudData.forEach(p => cloudMap.set(String(p.id || p.invoice_no), p));
        const merged = [...cloudData];
        local.forEach(lp => {
          if (!this._isUuid(String(lp.id)) && lp.id !== "pur-1" && !cloudMap.has(String(lp.invoice_no))) {
            merged.push(lp);
          }
        });
        if (merged.length > 0 || (storeId && storeId !== 1)) {
          this._saveLocalPurchases(merged);
          mockPurchases = merged;
          return merged;
        }
      }
      return this._getLocalPurchases();
    });
  },

  async createPurchase(purchaseData) {
    this._ensureCacheContext();
    const storeId = this.getActiveStoreId();
    const newPur = {
      id: "pur-" + Date.now(),
      created_at: new Date().toISOString(),
      store_id: storeId || undefined,
      ...purchaseData
    };

    const metaBundle = {
      __medhub_meta: true,
      payment_mode: purchaseData.payment_mode || "BANK TRANSFER",
      taxable_amount: Number(purchaseData.taxable_amount) || 0,
      discount_amount: Number(purchaseData.discount_amount) || 0,
      extra_discount: Number(purchaseData.extra_discount) || 0,
      extra_discount_type: purchaseData.extra_discount_type || "AMOUNT",
      sgst_amount: Number(purchaseData.sgst_amount) || 0,
      cgst_amount: Number(purchaseData.cgst_amount) || 0,
      gst_amount: Number(purchaseData.gst_amount) || 0,
      items: purchaseData.items || []
    };
    newPur.notes = JSON.stringify(metaBundle);

    const compatPayload = {
      supplier_name: purchaseData.supplier_name || "",
      invoice_no: purchaseData.invoice_no || "",
      purchase_date: this._normalizeDateForPg(purchaseData.purchase_date) || new Date().toISOString().slice(0, 10),
      total_amount: Number(purchaseData.total_amount) || 0,
      paid_amount: Number(purchaseData.paid_amount) || 0,
      status: purchaseData.status || "RECEIVED",
      notes: JSON.stringify(metaBundle)
    };

    const extPayload = {
      ...compatPayload,
      payment_mode: metaBundle.payment_mode,
      taxable_amount: metaBundle.taxable_amount,
      discount_amount: metaBundle.discount_amount,
      extra_discount: metaBundle.extra_discount,
      extra_discount_type: metaBundle.extra_discount_type,
      gst_amount: metaBundle.gst_amount,
      items: metaBundle.items
    };
    if (storeId) extPayload.store_id = storeId;

    let insertedId = null;
    let handledViaMiddleware = false;
    const mwPurRes = await this._callMiddleware("purchases", "POST", { body: { purchase: purchaseData } });
    if (mwPurRes && mwPurRes.purchase && mwPurRes.purchase.id) {
      newPur.id = mwPurRes.purchase.id;
      insertedId = mwPurRes.purchase.id;
      handledViaMiddleware = true;
    }

    if (!handledViaMiddleware && MedHub.supabaseClient) {
      try {
        const useCompatFirst = this._schemaFlags.purchasesCompat === true;
        let res = await MedHub.supabaseClient
          .from("purchases")
          .insert(useCompatFirst ? compatPayload : extPayload)
          .select()
          .maybeSingle();
        if (res.error && !useCompatFirst) {
          if (this._isSchemaError(res.error)) this._schemaFlags.purchasesCompat = true;
          res = await MedHub.supabaseClient
            .from("purchases")
            .insert(compatPayload)
            .select()
            .maybeSingle();
        }
        if (!res.error && res.data && res.data.id) {
          newPur.id = res.data.id;
          insertedId = res.data.id;
        }
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("createPurchase Supabase error");
      }
    }

    // Run purchase_items sync & inward stock batching concurrently
    const postTasks = [];
    if (!handledViaMiddleware && insertedId) {
      postTasks.push(this._syncPurchaseItemsToSupabase(insertedId, purchaseData.items || [], storeId));
    }
    if (Array.isArray(purchaseData.items) && purchaseData.items.length > 0) {
      if (handledViaMiddleware) {
        // Server middleware already persisted stock in Supabase; keep local stock updated fast with zero duplicate DB calls
        const skipPrev = this._skipServerMiddleware;
        const sbSaved = MedHub.supabaseClient;
        MedHub.supabaseClient = null;
        try {
          await this.inwardStockFromPurchase(purchaseData.items);
        } finally {
          MedHub.supabaseClient = sbSaved;
          this._skipServerMiddleware = skipPrev;
        }
      } else {
        postTasks.push(this.inwardStockFromPurchase(purchaseData.items));
      }
    }
    if (postTasks.length) {
      await Promise.all(postTasks);
    }

    // Save locally without erasing existing purchases and keep cache warm!
    const current = this._getLocalPurchases();
    current.unshift(newPur);
    this._saveLocalPurchases(current);
    mockPurchases = current;
    if (!handledViaMiddleware && !insertedId && MedHub.middleware?.enqueueWrite && MedHub.supabaseClient) {
      MedHub.middleware.enqueueWrite("purchases", "create_purchase", { purchase: purchaseData }, newPur.id);
    }
    this._syncPurchasesMemCache(current);
    this._notifyDataUpdated("purchases:");
    return newPur;
  },

  async updatePurchase(id, updatedData, oldItems = null) {
    this._ensureCacheContext();
    const storeId = this.getActiveStoreId();
    const metaBundle = {
      __medhub_meta: true,
      payment_mode: updatedData.payment_mode || "BANK TRANSFER",
      taxable_amount: Number(updatedData.taxable_amount) || 0,
      discount_amount: Number(updatedData.discount_amount) || 0,
      extra_discount: Number(updatedData.extra_discount) || 0,
      extra_discount_type: updatedData.extra_discount_type || "AMOUNT",
      sgst_amount: Number(updatedData.sgst_amount) || 0,
      cgst_amount: Number(updatedData.cgst_amount) || 0,
      gst_amount: Number(updatedData.gst_amount) || 0,
      items: updatedData.items || []
    };
    const notesJson = JSON.stringify(metaBundle);

    const compatUpdate = {
      supplier_name: updatedData.supplier_name,
      invoice_no: updatedData.invoice_no,
      purchase_date: this._normalizeDateForPg(updatedData.purchase_date) || updatedData.purchase_date,
      total_amount: Number(updatedData.total_amount) || 0,
      paid_amount: Number(updatedData.paid_amount) || 0,
      status: updatedData.status,
      notes: notesJson
    };
    Object.keys(compatUpdate).forEach(k => compatUpdate[k] === undefined && delete compatUpdate[k]);

    const extUpdate = {
      ...compatUpdate,
      payment_mode: metaBundle.payment_mode,
      taxable_amount: metaBundle.taxable_amount,
      discount_amount: metaBundle.discount_amount,
      extra_discount: metaBundle.extra_discount,
      extra_discount_type: metaBundle.extra_discount_type,
      gst_amount: metaBundle.gst_amount,
      items: metaBundle.items
    };

    const current = this._getLocalPurchases();
    const idx = current.findIndex(p => String(p.id) === String(id) || String(p.invoice_no) === String(id));
    let updatedRecord = null;
    const prevItems = Array.isArray(oldItems) ? oldItems : (idx >= 0 && Array.isArray(current[idx].items) ? current[idx].items : []);

    // Compute delta/new items before syncing so both middleware and Supabase fallback can inward deltas once
    const deltaItems = [];
    if (Array.isArray(updatedData.items) && updatedData.items.length > 0) {
      updatedData.items.forEach(newIt => {
        const nm = (newIt.medicine_name || newIt.name || "").trim().toLowerCase();
        const bt = (newIt.batch_no || "").trim().toLowerCase();
        const prevMatch = prevItems.find(oldIt =>
          (oldIt.medicine_name || oldIt.name || "").trim().toLowerCase() === nm &&
          (oldIt.batch_no || "").trim().toLowerCase() === bt
        );
        const oldQty = prevMatch
          ? (prevMatch.total_stock_packs !== undefined
            ? Math.max(0, Number(prevMatch.total_stock_packs) || 0)
            : Math.max(0, (Number(prevMatch.quantity) || 0) + Math.max(0, Number(prevMatch.free_qty) || 0) - Math.max(0, Number(prevMatch.sell_return_qty) || 0)))
          : 0;
        const newQty = newIt.total_stock_packs !== undefined
          ? Math.max(0, Number(newIt.total_stock_packs) || 0)
          : Math.max(0, (Number(newIt.quantity) || 0) + Math.max(0, Number(newIt.free_qty) || 0) - Math.max(0, Number(newIt.sell_return_qty) || 0));
        if (newQty > oldQty) {
          deltaItems.push({ ...newIt, quantity: newQty - oldQty, free_qty: 0 });
        }
      });
    }

    let handledViaMiddleware = false;
    if (id && this._isUuid(String(id))) {
      const mwPutRes = await this._callMiddleware("purchases", "PUT", {
        body: { id, purchase: updatedData, deltaItems }
      });
      if (mwPutRes && mwPutRes.updated) {
        handledViaMiddleware = true;
      }
    }

    const purTasks = [];
    if (!handledViaMiddleware && MedHub.supabaseClient && id && this._isUuid(String(id))) {
      purTasks.push((async () => {
        try {
          const useCompatFirst = this._schemaFlags.purchasesCompat === true;
          let res = await MedHub.supabaseClient
            .from("purchases")
            .update(useCompatFirst ? compatUpdate : extUpdate)
            .eq("id", id);
          if (res.error && !useCompatFirst) {
            if (this._isSchemaError(res.error)) this._schemaFlags.purchasesCompat = true;
            await MedHub.supabaseClient
              .from("purchases")
              .update(compatUpdate)
              .eq("id", id);
          }
        } catch (e) {
          MedHub.safeWarn && MedHub.safeWarn("updatePurchase Supabase error:");
        }
      })());
      if (Array.isArray(updatedData.items) && updatedData.items.length > 0) {
        purTasks.push(this._syncPurchaseItemsToSupabase(id, updatedData.items, storeId));
      }
    }

    if (idx >= 0) {
      current[idx] = {
        ...current[idx],
        ...updatedData,
        notes: notesJson,
        purchase_items: Array.isArray(updatedData.items) ? updatedData.items : current[idx].purchase_items
      };
      this._saveLocalPurchases(current);
      mockPurchases = current;
      updatedRecord = current[idx];
    } else {
      updatedRecord = {
        id: id || ("pur-" + Date.now()),
        ...updatedData,
        notes: notesJson,
        purchase_items: Array.isArray(updatedData.items) ? updatedData.items : undefined
      };
      current.unshift(updatedRecord);
      this._saveLocalPurchases(current);
      mockPurchases = current;
    }

    if (deltaItems.length > 0) {
      if (handledViaMiddleware) {
        const sbSaved = MedHub.supabaseClient;
        MedHub.supabaseClient = null;
        try {
          await this.inwardStockFromPurchase(deltaItems);
        } finally {
          MedHub.supabaseClient = sbSaved;
        }
      } else {
        purTasks.push(this.inwardStockFromPurchase(deltaItems));
      }
    }

    if (purTasks.length) {
      await Promise.all(purTasks);
    }

    this._syncPurchasesMemCache(current);
    this._notifyDataUpdated("purchases:");
    return updatedRecord;
  },

  async deletePurchase(id) {
    if (MedHub.supabaseClient && id && this._isUuid(String(id))) {
      try {
        await MedHub.supabaseClient.from("purchase_items").delete().eq("purchase_id", id);
        await MedHub.supabaseClient
          .from("purchases")
          .delete()
          .eq("id", id);
      } catch (e) {
        MedHub.safeWarn && MedHub.safeWarn("deletePurchase Supabase error:");
      }
    }

    let current = this._getLocalPurchases();
    current = current.filter(p => String(p.id) !== String(id) && String(p.invoice_no) !== String(id));
    this._saveLocalPurchases(current);
    mockPurchases = current;
    this.invalidateCache("purchases:");
    return true;
  }
};
