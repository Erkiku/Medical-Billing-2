// ============================================================================
// MedEduHub - Pharmacist Clinical Drug Monograph Fetcher (js/druginfo.js)
// Fetches live non-key data from openFDA Drug Label API & Wikipedia REST API
// Covers all 10 clinical reference sections with localStorage caching
// ============================================================================

window.MedHub = window.MedHub || {};

MedHub.drugInfo = {
  CACHE_PREFIX: "medhub_drug_info_v2:",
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

  parseWikipediaFullExtract(title, fullText, pageUrl, matchedTerm) {
    const raw = String(fullText || "").trim();
    const sectionsMap = {};
    const parts = raw.split(/\n(?===\s*[^=]+?\s*==\n)/);
    sectionsMap._intro = this._cleanText(parts[0] || "", 900);
    for (let i = 1; i < parts.length; i++) {
      const m = parts[i].match(/^==\s*([^=]+?)\s*==\s*\n([\s\S]*)$/);
      if (!m) continue;
      const key = m[1].trim().toLowerCase();
      // Strip sub-headings markup (=== ... ===) while keeping readable text
      const body = m[2].replace(/===+\s*([^=]+?)\s*===+/g, "$1: ").trim();
      sectionsMap[key] = body;
    }

    const pick = (...patterns) => {
      const chunks = [];
      for (const [k, v] of Object.entries(sectionsMap)) {
        if (k === "_intro" || !v) continue;
        if (patterns.some(rx => rx.test(k))) chunks.push(v);
      }
      return chunks.join(" ");
    };

    const medUses = pick(/medical use|indication|clinical use|therapeutic use|uses?/i);
    const dosageTxt = pick(/dosage|dosing|administration|route/i);
    const sideEffects = pick(/adverse|side effect|toxicity/i);
    const contraTxt = pick(/contraindication|warning|caution|interaction|overdose/i);
    const pregTxt = pick(/pregnancy|breastfeed|lactation|special population|nursing|pediatric|paediatric/i);
    const pharmTxt = pick(/mechanism|pharmacolog|pharmacodynamic|action|how it works|composition/i);
    const allClinical = [medUses, dosageTxt, sideEffects, contraTxt, pregTxt, pharmTxt, sectionsMap._intro].filter(Boolean).join(" ");

    const intro = this._cleanText(sectionsMap._intro || medUses, 900);
    const adultDoses = this._cleanText(dosageTxt, 850)
      || this._extractSentences(allClinical, /\b(?:adult|daily|dose|dosage|tablet|capsule|mg|mcg|oral|administered|recommended)\b/i, 750)
      || "Refer to DailyMed / official prescribing information below for exact adult dosing.";
    const pedDoses = this._extractSentences(`${pregTxt} ${dosageTxt} ${medUses}`, /\b(?:pediatric|paediatric|child|children|infant|neonate|adolescent|mg\/kg|under\s+\d+\s+years)\b/i, 750)
      || "Verify pediatric age/weight-based dosing with official prescribing information before dispensing.";
    const doseAdj = this._extractSentences(allClinical, /\b(?:renal|kidney|creatinine|hepatic|liver|cirrhosis|elderly|geriatric|adjust|adjustment|impairment|dialysis|reduce\s+dose)\b/i, 750)
      || "Check renal, hepatic, and geriatric dose adjustments against official prescribing guidelines.";
    const pregLact = this._cleanText(pregTxt, 800)
      || this._extractSentences(allClinical, /\b(?:pregnan|breastfeed|lactat|fetus|foetus|teratogen|trimester|nursing)\b/i, 750)
      || "Confirm pregnancy & lactation safety classification before dispensing.";
    const modeOfAction = this._cleanText(pharmTxt, 850)
      || this._extractSentences(allClinical, /\b(?:inhibit|block|bind|receptor|enzyme|agonist|antagonist|mechanism|acts by|works by|suppress)\b/i, 750)
      || "Refer to official pharmacology reference link below for mechanism details.";
    const adr = this._cleanText(sideEffects, 850)
      || this._extractSentences(allClinical, /\b(?:side effect|adverse|nausea|vomit|diarrh|headache|dizz|rash|allerg|fatigue|bleed|constipat|drows)\b/i, 750)
      || "Monitor for hypersensitivity and common GI/CNS adverse effects; verify full ADR list in package insert.";
    const contraWarn = this._cleanText(contraTxt, 900)
      || this._extractSentences(allClinical, /\b(?:contraindicat|avoid|warning|hypersensitiv|interaction|severe|caution|risk)\b/i, 800)
      || "Check allergies, drug interactions, and major warnings before dispensing.";
    const generalCons = this._extractSentences(`${medUses} ${contraTxt} ${dosageTxt} ${sectionsMap._intro}`, /\b(?:food|meal|empty stomach|alcohol|storage|swallow|crush|chew|complete the course|allergy|history|doctor|physician|counsel)\b/i, 750)
      || this._cleanText(medUses, 700)
      || "Verify patient allergies, duplicate therapy, and concurrent medications before dispensing.";
    const monitoring = this._extractSentences(allClinical, /\b(?:monitor|blood pressure|heart rate|ecg|cbc|liver|renal|creatinine|serum|electrolyte|potassium|sodium|glucose|inr|vitamin|test|level|symptom)\b/i, 750)
      || "Monitor therapeutic response, symptom resolution, and signs of adverse reactions.";

    return {
      source: "Wikipedia Full Monograph (CC BY-SA)",
      matchedTerm: matchedTerm || title,
      title: String(title || matchedTerm).toUpperCase(),
      sourceUrl: pageUrl || `https://en.wikipedia.org/wiki/${encodeURIComponent(title || matchedTerm)}`,
      dailyMedUrl: `https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=${encodeURIComponent(title || matchedTerm)}`,
      medlineUrl: `https://medlineplus.gov/druginfo/meds/search.html?query=${encodeURIComponent(title || matchedTerm)}`,
      sections: {
        introduction: intro || "Drug overview not available.",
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

  async _fetchWikiFullArticle(title) {
    const url = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(title)}&format=json&origin=*`;
    const json = await this._fetchJsonWithTimeout(url, 6500);
    const pages = json?.query?.pages;
    if (!pages || typeof pages !== "object") return null;
    const page = Object.values(pages)[0];
    if (!page || page.missing !== undefined || !page.extract || /may refer to/i.test(page.extract)) return null;
    const pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title || title)}`;
    return this.parseWikipediaFullExtract(page.title || title, page.extract, pageUrl, title);
  },

  async _fetchRxNormCorrection(term) {
    const url = `https://rxnav.nlm.nih.gov/REST/approximateTerm.json?term=${encodeURIComponent(term)}&maxEntries=2`;
    const json = await this._fetchJsonWithTimeout(url, 5500);
    const candidates = json?.approximateGroup?.candidate;
    if (!Array.isArray(candidates) || !candidates.length) return [];
    return candidates
      .map(c => String(c.name || "").trim())
      .filter(n => n && n.length >= 3)
      .slice(0, 2);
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

    // 2. Fallback: Wikipedia Full Monograph (real structured clinical sections)
    for (const term of candidates) {
      const fullArt = await this._fetchWikiFullArticle(term);
      if (fullArt) {
        this.saveCache(primaryKey, fullArt);
        return fullArt;
      }
    }

    // 3. Fallback: Wikipedia OpenSearch API -> Full Monograph (handles "Multivitamin and multimineral" -> "Multivitamin")
    for (const term of candidates) {
      const osUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(term)}&limit=3&namespace=0&format=json&origin=*`;
      const osJson = await this._fetchJsonWithTimeout(osUrl, 6000);
      const titles = Array.isArray(osJson) && Array.isArray(osJson[1]) ? osJson[1] : [];
      for (const hitTitle of titles) {
        if (!hitTitle) continue;
        const fullArt = await this._fetchWikiFullArticle(hitTitle);
        if (fullArt) {
          this.saveCache(primaryKey, fullArt);
          return fullArt;
        }
      }
    }

    // 4. Fallback: NLM RxNorm spelling/ingredient resolver -> openFDA / Wikipedia
    for (const term of candidates.slice(0, 2)) {
      const rxNames = await this._fetchRxNormCorrection(term);
      for (const rxName of rxNames) {
        const cleanRx = this._normalizeToken(rxName).split(" ")[0] || rxName;
        if (!cleanRx || cleanRx.length < 3) continue;
        const fdaJson = await this._fetchJsonWithTimeout(
          `https://api.fda.gov/drug/label.json?search=openfda.generic_name:${encodeURIComponent(`"${cleanRx}"`)}&limit=1`,
          6000
        );
        const label = fdaJson && Array.isArray(fdaJson.results) ? fdaJson.results[0] : null;
        if (label) {
          const parsed = this.parseOpenFdaLabel(label, cleanRx);
          this.saveCache(primaryKey, parsed);
          return parsed;
        }
        const fullArt = await this._fetchWikiFullArticle(cleanRx);
        if (fullArt) {
          this.saveCache(primaryKey, fullArt);
          return fullArt;
        }
      }
    }

    return {
      error: `No online monograph found for "${primaryKey}". Try searching by generic salt name (e.g. Pantoprazole, Metformin, Paracetamol).`,
      tried: candidates
    };
  },

  _toBullets(text, maxBullets = 5, maxBulletLen = 190) {
    let raw = Array.isArray(text) ? text.join(" ") : String(text || "");
    raw = raw
      .replace(/<[^>]+>/g, " ")
      .replace(/^\s*(?:\d+(?:\.\d+)?\s*)?(?:INDICATIONS AND USAGE|DOSAGE AND ADMINISTRATION|PEDIATRIC USE|GERIATRIC USE|USE IN SPECIFIC POPULATIONS|PREGNANCY(?: OR BREAST[- ]FEEDING)?|LACTATION|NURSING MOTHERS|MECHANISM OF ACTION|CLINICAL PHARMACOLOGY|ADVERSE REACTIONS|CONTRAINDICATIONS|WARNINGS AND PRECAUTIONS|WARNINGS|PRECAUTIONS|INFORMATION FOR PATIENTS|LABORATORY TESTS|BOXED WARNING|DESCRIPTION|PURPOSE)\s*:?\s*/i, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!raw) return [];
    const parts = raw
      .split(/(?<=[.!?])\s+|\s*[•;]\s+/)
      .map(s => s.replace(/^\s*(?:[-–•*]|\(\w+\))\s*/, "").trim())
      .filter(s => s.length >= 12 && !/^\(?\s*See\s+[A-Z\s.]+\)?\.?$/i.test(s));
    const bullets = [];
    for (const part of parts) {
      if (bullets.length >= maxBullets) break;
      if (part.length <= maxBulletLen) {
        bullets.push(part);
      } else {
        const cut = part.slice(0, maxBulletLen);
        const lastSpace = cut.lastIndexOf(" ");
        bullets.push((lastSpace > maxBulletLen * 0.65 ? cut.slice(0, lastSpace) : cut).trim() + " ...");
      }
    }
    if (!bullets.length && raw) {
      bullets.push(raw.length > maxBulletLen ? raw.slice(0, maxBulletLen).trim() + " ..." : raw);
    }
    return bullets;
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
    const fullRefUrl = data.dailyMedUrl
      || data.sourceUrl
      || `https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=${encodeURIComponent(data.matchedTerm || data.title || "")}`;
    const medlineUrl = data.medlineUrl
      || `https://medlineplus.gov/druginfo/meds/search.html?query=${encodeURIComponent(data.matchedTerm || data.title || "")}`;
    const cardsHtml = this.SECTIONS.map(sec => {
      const bullets = this._toBullets(data.sections?.[sec.key] || "", 5, 190);
      const listHtml = bullets.length
        ? `<ul class="druginfo-bullets">${bullets.map(b => `<li>${esc(b)}</li>`).join("")}</ul>`
        : `<div class="druginfo-sec-body">Not available in source label.</div>`;
      return `
        <div class="druginfo-sec-card">
          <div class="druginfo-sec-title">
            <span>${sec.icon}</span>
            <strong>${esc(sec.title)}</strong>
          </div>
          ${listHtml}
          <div class="druginfo-card-foot">
            <a href="${esc(fullRefUrl)}" target="_blank" rel="noopener noreferrer" class="druginfo-ext-link">Read full details ↗</a>
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="druginfo-meta-bar">
        <span>Matched: <strong>${esc(data.title || data.matchedTerm)}</strong></span>
        <span>Source: <strong>${esc(data.source)}</strong></span>
        <span style="display:flex;gap:10px;flex-wrap:wrap;">
          ${data.sourceUrl ? `<a href="${esc(data.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="druginfo-ext-link">Source ↗</a>` : ""}
          <a href="${esc(fullRefUrl)}" target="_blank" rel="noopener noreferrer" class="druginfo-ext-link">DailyMed (NIH) ↗</a>
          <a href="${esc(medlineUrl)}" target="_blank" rel="noopener noreferrer" class="druginfo-ext-link">MedlinePlus ↗</a>
        </span>
      </div>
      <div class="druginfo-sections-grid">
        ${cardsHtml}
      </div>
      <div class="druginfo-disclaimer">
        Summary points fetched from public medical data. Always verify exact dosing, interactions, and patient contraindications via the external official reference links above before dispensing.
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
