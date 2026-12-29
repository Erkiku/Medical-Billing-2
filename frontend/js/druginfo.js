// ============================================================================
// MedEduHub - Pharmacist Clinical Drug Monograph Fetcher (js/druginfo.js)
// Fetches live non-key data from openFDA Drug Label API & Wikipedia REST API
// Covers all 10 clinical reference sections with localStorage caching
// ============================================================================

window.MedHub = window.MedHub || {};

MedHub.drugInfo = {
  CACHE_PREFIX: "medhub_drug_info_v1:",
  SECTIONS: [
    { key: "introduction", title: "Introduction", icon: "📘" },
    { key: "adult_doses", title: "Adult Doses", icon: "🧑" },
    { key: "pediatrics_doses", title: "Pediatrics Doses", icon: "🧒" },
    { key: "dose_adjustment", title: "Dose Adjustment", icon: "⚖️" },
    { key: "pregnancy_lactation", title: "Pregnancy & Lactation", icon: "🤰" },
    { key: "mode_of_action", title: "Mode of Action", icon: "⚙️" },
    { key: "adverse_drug_reactions", title: "Adverse Drug Reactions", icon: "⚠️" },
    { key: "contraindications_warnings", title: "Contraindications & Warnings", icon: "⛔" },
    { key: "general_considerations", title: "General Considerations", icon: "📋" },
    { key: "monitoring_parameters", title: "Monitoring Parameters", icon: "🩺" }
  ],

  _escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  },

  _cleanText(val, maxLen = 900) {
    const raw = Array.isArray(val) ? val.join(" ") : String(val || "");
    const cleaned = raw
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) return "";
    if (cleaned.length <= maxLen) return cleaned;
    const cut = cleaned.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(" ");
    return (lastSpace > maxLen * 0.7 ? cut.slice(0, lastSpace) : cut).trim() + " ...";
  },

  _extractSentences(text, regex, maxLen = 700) {
    const clean = this._cleanText(text, 8000);
    if (!clean) return "";
    const parts = clean.split(/(?<=[.!?])\s+/);
    const matched = parts.filter(s => regex.test(s));
    if (!matched.length) return "";
    return this._cleanText(matched.join(" "), maxLen);
  },

  _normalizeToken(raw) {
    if (!raw) return "";
    return String(raw)
      .replace(/\([^)]*\)/g, " ")
      .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|gm|ml|iu|%|w\/v|w\/w|tab|tabs|cap|caps)?\b/gi, " ")
      .replace(/\b(?:tab|tabs|tablet|tablets|cap|caps|capsule|capsules|syp|syrup|susp|suspension|inj|injection|drop|drops|oint|ointment|gel|cream|lotion|spray|inhaler|powder|solution|dsr|sr|xr|er|cr|mr|dt|md|od|bd|duo|plus|forte|extra|kid|jr|junior|max|pro|sodium|potassium|calcium|hydrochloride|hcl|maleate|tartrate|sulfate|sulphate|besylate|mesylate|succinate|fumarate|phosphate|citrate|acetate|monohydrate|trihydrate|dihydrate|oral|iv|im)\b/gi, " ")
      .replace(/[^a-zA-Z\s-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  },

  extractSearchCandidates(med, overrideQuery = "") {
    const out = [];
    const seen = new Set();
    const push = (val) => {
      const cleaned = this._normalizeToken(val);
      if (!cleaned || cleaned.length < 3) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(cleaned);
    };

    const splitAndPush = (rawStr) => {
      const raw = String(rawStr || "").trim();
      if (!raw) return;
      push(raw);
      raw.split(/[+/,&]|\s+\b(?:and|with|plus)\b\s+/i).forEach(part => {
        push(part);
        const firstWord = this._normalizeToken(part).split(" ")[0];
        if (firstWord && firstWord.length >= 4) push(firstWord);
      });
    };

    if (overrideQuery && String(overrideQuery).trim()) {
      splitAndPush(overrideQuery);
      return out.slice(0, 6);
    }

    const sources = [med?.salt_composition, med?.generic_name, med?.name].filter(Boolean);
    for (const src of sources) {
      splitAndPush(src);
    }
    return out.slice(0, 6);
  },

  _cacheKey(term) {
    return this.CACHE_PREFIX + String(term || "").trim().toLowerCase();
  },

  getCached(term) {
    if (!term || typeof localStorage === "undefined") return null;
    try {
      const raw = localStorage.getItem(this._cacheKey(term));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.sections && parsed.source) return parsed;
    } catch (e) {}
    return null;
  },

  saveCache(term, data) {
    if (!term || !data || typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(this._cacheKey(term), JSON.stringify({ ...data, cachedAt: Date.now() }));
    } catch (e) {}
  },

  parseOpenFdaLabel(label, queriedTerm) {
    const dosageText = [label.dosage_and_administration].flat().filter(Boolean).join(" ");
    const warningsText = [label.boxed_warning, label.contraindications, label.warnings_and_precautions, label.warnings].flat().filter(Boolean).join(" ");
    const specPopText = [label.use_in_specific_populations, label.geriatric_use, label.renal_impairment, label.hepatic_impairment].flat().filter(Boolean).join(" ");
    const pregLactText = [label.pregnancy, label.pregnancy_or_breast_feeding, label.lactation, label.nursing_mothers].flat().filter(Boolean).join(" ");
    const mechText = [label.mechanism_of_action, label.clinical_pharmacology].flat().filter(Boolean).join(" ");
    const genConsText = [label.precautions, label.general_precautions, label.information_for_patients, specPopText].flat().filter(Boolean).join(" ");

    const intro = this._cleanText(label.indications_and_usage || label.description || label.purpose, 850);
    const adultDoses = this._cleanText(dosageText, 850) || "Refer to approved prescribing label for adult dosage.";
    const pedDoses = this._cleanText(label.pediatric_use, 800)
      || this._extractSentences(dosageText, /\b(?:pediatric|paediatric|child|children|infant|neonate|adolescent|mg\/kg)\b/i, 700)
      || "Not established in pediatric patients — verify age/weight-based dosing before dispensing.";
    const doseAdj = this._extractSentences(
      `${dosageText} ${specPopText}`,
      /\b(?:renal|kidney|creatinine|egfr|hepatic|liver|cirrhosis|elderly|geriatric|adjust|adjustment|impairment|dialysis|reduce\s+dose)\b/i,
      800
    ) || "Check renal, hepatic, and geriatric dose adjustments in official prescribing information.";
    const pregLact = this._cleanText(pregLactText, 850) || "Consult physician before use during pregnancy or breastfeeding.";
    const modeOfAction = this._cleanText(mechText, 850) || "Mechanism details not listed in this label excerpt.";
    const adr = this._cleanText(label.adverse_reactions, 850) || "Refer to prescribing information for reported adverse reactions.";
    const contraWarn = this._cleanText(warningsText, 950) || "Check hypersensitivity and major warnings before dispensing.";
    const generalCons = this._cleanText(genConsText, 850) || "Verify patient allergies, duplicate therapy, and concurrent medications.";
    const monitoring = this._cleanText(label.laboratory_tests, 750)
      || this._extractSentences(
        `${warningsText} ${genConsText} ${dosageText}`,
        /\b(?:monitor|monitoring|blood pressure|heart rate|ecg|cbc|liver function|lft|renal function|creatinine|serum|electrolyte|potassium|sodium|glucose|inr|pt\/inr|lab|laboratory|assess)\b/i,
        750
      )
      || "Monitor clinical response, vital signs, and relevant lab values based on patient risk factors.";

    const openfda = label.openfda || {};
    const titleName = (openfda.brand_name && openfda.brand_name[0])
      || (openfda.generic_name && openfda.generic_name[0])
      || queriedTerm;

    return {
      source: "openFDA Drug Label",
      matchedTerm: queriedTerm,
      title: String(titleName || queriedTerm).toUpperCase(),
      sourceUrl: `https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=${encodeURIComponent(queriedTerm)}`,
      sections: {
        introduction: intro || "Drug indication details not listed in this label excerpt.",
        adult_doses: adultDoses,
        pediatrics_doses: pedDoses,
        dose_adjustment: doseAdj,
        pregnancy_lactation: pregLact,
        mode_of_action: modeOfAction,
        adverse_drug_reactions: adr,
        contraindications_warnings: contraWarn,
        general_considerations: generalCons,
        monitoring_parameters: monitoring
      }
    };
  },

  async _fetchJsonWithTimeout(url, timeoutMs = 8000) {
    if (typeof fetch !== "function") return null;
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!res || !res.ok) return null;
      return await res.json();
    } catch (e) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  },

  async fetchClinicalDetails(med, options = {}) {
    const overrideQuery = String(options.query || "").trim();
    const forceFresh = Boolean(options.forceFresh);
    const candidates = this.extractSearchCandidates(med, overrideQuery);
    if (!candidates.length) {
      return { error: "No searchable medicine or salt name available." };
    }

    const primaryKey = overrideQuery || candidates[0];
    if (!forceFresh) {
      const cached = this.getCached(primaryKey);
      if (cached) return cached;
    }

    // 1. Try openFDA Drug Label API across normalized salt/generic/brand candidates
    for (const term of candidates) {
      const qEnc = encodeURIComponent(`"${term}"`);
      const urls = [
        `https://api.fda.gov/drug/label.json?search=openfda.generic_name:${qEnc}&limit=1`,
        `https://api.fda.gov/drug/label.json?search=openfda.substance_name:${qEnc}&limit=1`,
        `https://api.fda.gov/drug/label.json?search=openfda.brand_name:${qEnc}&limit=1`
      ];
      for (const url of urls) {
        const json = await this._fetchJsonWithTimeout(url, 6000);
        const label = json && Array.isArray(json.results) ? json.results[0] : null;
        if (label) {
          const parsed = this.parseOpenFdaLabel(label, term);
          this.saveCache(primaryKey, parsed);
          return parsed;
        }
      }
    }

    // 1b. Loose openFDA active_ingredient / general text search (handles supplements & multi-word salts)
    for (const term of candidates) {
      if (term.split(" ").length > 2) continue;
      const looseUrl = `https://api.fda.gov/drug/label.json?search=active_ingredient:${encodeURIComponent(term)}&limit=1`;
      const json = await this._fetchJsonWithTimeout(looseUrl, 6000);
      const label = json && Array.isArray(json.results) ? json.results[0] : null;
      if (label) {
        const parsed = this.parseOpenFdaLabel(label, term);
        this.saveCache(primaryKey, parsed);
        return parsed;
      }
    }

    const buildWikiResult = (wiki, matchedTerm) => ({
      source: "Wikipedia Summary",
      matchedTerm,
      title: String(wiki.title || matchedTerm).toUpperCase(),
      sourceUrl: wiki.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(wiki.title || matchedTerm)}`,
      sections: {
        introduction: this._cleanText(wiki.extract, 900),
        adult_doses: "Detailed adult dose not available in summary — verify via DailyMed or official package insert.",
        pediatrics_doses: "Detailed pediatric dose not available in summary — verify weight/age-based dosing before dispensing.",
        dose_adjustment: "Verify renal and hepatic dose adjustments via official prescribing information.",
        pregnancy_lactation: "Verify pregnancy & lactation safety category before dispensing.",
        mode_of_action: "Refer to full pharmacology reference link below for mechanism details.",
        adverse_drug_reactions: "Refer to official package insert for complete adverse drug reaction profile.",
        contraindications_warnings: "Check allergies, drug interactions, and warnings before dispensing.",
        general_considerations: "Confirm dose, frequency, duration, and patient history before dispensing.",
        monitoring_parameters: "Monitor efficacy and side effects according to clinical indication."
      }
    });

    // 2. Fallback: Wikipedia REST Summary API (direct match for Indian-specific salts & supplements)
    for (const term of candidates) {
      const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(term)}`;
      const wiki = await this._fetchJsonWithTimeout(url, 6000);
      if (wiki && wiki.extract && !/may refer to/i.test(wiki.extract)) {
        const fallback = buildWikiResult(wiki, term);
        this.saveCache(primaryKey, fallback);
        return fallback;
      }
    }

    // 3. Fallback: Wikipedia OpenSearch API (resolves phrases like "Multivitamin and multimineral" -> "Multivitamin")
    for (const term of candidates) {
      const osUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(term)}&limit=3&namespace=0&format=json&origin=*`;
      const osJson = await this._fetchJsonWithTimeout(osUrl, 6000);
      const titles = Array.isArray(osJson) && Array.isArray(osJson[1]) ? osJson[1] : [];
      for (const hitTitle of titles) {
        if (!hitTitle) continue;
        const wiki = await this._fetchJsonWithTimeout(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hitTitle)}`,
          6000
        );
        if (wiki && wiki.extract && !/may refer to/i.test(wiki.extract)) {
          const fallback = buildWikiResult(wiki, hitTitle);
          this.saveCache(primaryKey, fallback);
          return fallback;
        }
      }
    }

    return {
      error: `No online monograph found for "${primaryKey}". Try searching by generic salt name (e.g. Pantoprazole, Metformin, Paracetamol).`,
      tried: candidates
    };
  },

  renderResultHtml(data) {
    if (!data) return "";
    if (data.error) {
      return `
        <div class="druginfo-error-box">
          <strong>Unable to fetch details:</strong> ${this._escapeHtml(data.error)}
        </div>
      `;
    }
    const esc = (v) => this._escapeHtml(v);
    const cardsHtml = this.SECTIONS.map(sec => `
      <div class="druginfo-sec-card">
        <div class="druginfo-sec-title">
          <span>${sec.icon}</span>
          <strong>${esc(sec.title)}</strong>
        </div>
        <div class="druginfo-sec-body">${esc(data.sections?.[sec.key] || "Not available in source label.")}</div>
      </div>
    `).join("");

    return `
      <div class="druginfo-meta-bar">
        <span>Matched: <strong>${esc(data.title || data.matchedTerm)}</strong></span>
        <span>Source: <strong>${esc(data.source)}</strong></span>
        ${data.sourceUrl ? `<a href="${esc(data.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="druginfo-ext-link">Open Full Reference ↗</a>` : ""}
      </div>
      <div class="druginfo-sections-grid">
        ${cardsHtml}
      </div>
      <div class="druginfo-disclaimer">
        Reference summary fetched from public medical data. Always verify exact dosing, interactions, and patient contraindications against official prescribing information before dispensing.
      </div>
    `;
  },

  mountIntoModal(med, hostEl) {
    if (!hostEl || !med) return;
    const candidates = this.extractSearchCandidates(med);
    const defaultQuery = candidates[0] || med.name || "";
    const cached = this.getCached(defaultQuery);

    hostEl.innerHTML = `
      <div class="druginfo-panel">
        <div class="druginfo-header">
          <div>
            <h4 class="druginfo-heading">Clinical Drug Information (Pharmacist Reference)</h4>
            <p class="druginfo-sub">Live internet lookup via openFDA &amp; Wikipedia — covers all 10 clinical sections</p>
          </div>
          <div class="druginfo-controls">
            <input type="text" id="inv-clinical-query-input" class="input-field druginfo-query-input"
              value="${this._escapeHtml(defaultQuery)}"
              placeholder="Search generic / salt name..." />
            <button type="button" id="btn-fetch-clinical-info" class="btn-primary-sm">
              ${cached ? "↻ Refresh" : "Fetch Details"}
            </button>
          </div>
        </div>
        <div id="inv-clinical-info-body" class="druginfo-body">
          ${cached
            ? this.renderResultHtml(cached)
            : `<div class="druginfo-empty-state">Click <strong>Fetch Details</strong> to load Introduction, Adult &amp; Pediatrics Doses, Dose Adjustment, Pregnancy &amp; Lactation, Mode of Action, Adverse Drug Reactions, Contraindications &amp; Warnings, General Considerations, and Monitoring Parameters from the internet.</div>`}
        </div>
      </div>
    `;

    const queryInput = hostEl.querySelector("#inv-clinical-query-input");
    const fetchBtn = hostEl.querySelector("#btn-fetch-clinical-info");
    const bodyEl = hostEl.querySelector("#inv-clinical-info-body");

    const runFetch = async (forceFresh = false) => {
      if (!bodyEl) return;
      const q = String(queryInput?.value || "").trim() || defaultQuery;
      if (fetchBtn) {
        fetchBtn.disabled = true;
        fetchBtn.textContent = "Fetching...";
      }
      bodyEl.innerHTML = `<div class="druginfo-loading"><div class="spinner"></div><span>Fetching clinical monograph for "${this._escapeHtml(q)}" from internet...</span></div>`;
      const res = await this.fetchClinicalDetails(med, { query: q, forceFresh });
      bodyEl.innerHTML = this.renderResultHtml(res);
      if (fetchBtn) {
        fetchBtn.disabled = false;
        fetchBtn.textContent = res.error ? "Retry Fetch" : "↻ Refresh";
      }
    };

    fetchBtn?.addEventListener("click", () => runFetch(Boolean(cached || bodyEl.querySelector(".druginfo-sections-grid"))));
    queryInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        runFetch(true);
      }
    });

    // Auto-fetch live clinical details immediately when opening any uncached medicine
    if (!cached && defaultQuery) {
      runFetch(false);
    }
  }
};
