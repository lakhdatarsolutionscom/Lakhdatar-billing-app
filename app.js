/* =========================================================
   Smart Bill Pro — Main Multi-Shop SaaS Module (app.js)
   Pure Vanilla JS | Zero Build Tools | Dual Isolated Workspaces
   ========================================================= */
(function () {
  "use strict";

  function $(id) {
    return document.getElementById(id);
  }
  function $$(sel, root) {
    return Array.from((root || document).querySelectorAll(sel));
  }

  const API_URL =
    "https://script.google.com/macros/s/AKfycbxia696Sx02aLRveOqcSHHCCIxDCPmS8tfpzaRDIqAtL7zNNBF950b2XQzuRRoAJIvJAg/exec";

  const LS_TOKEN = "authToken";
  const LS_USER = "authUser";
  const LS_SUB = "authSub";
  const LS_CONFIG = "platformConfig";
  const CACHE_PREFIX = "sbp_ws_cache_v1_";

  const DEFAULT_PLATFORM_CONFIG = {
    PlatformName: "Smart Bill Pro",
    AppShortName: "Smart Bill",
    AppThemeColor: "#1D4ED8",
    PlatformLogoDataURL: "",
    UseAdminBrandingForPWA: "Yes",
    BrandingUpdatedAt: "",
    OwnerUPI: "",
    OwnerPayeeName: "Smart Bill Pro",
    OwnerWhatsApp: "",
    TrialDays: 7,
    MonthlyPrice: 149,
    YearlyPrice: 999,
    PoweredByText: "Powered by Smart Bill Pro",
    WebsiteURL: "",
    ShowBrandingOnPDF: "Yes"
  };

  const UNIT_PRESETS = [
    "NOS", "PCS", "MTR", "CM", "KG", "GM", "QTL", "TON",
    "LTR", "ML", "BOX", "PKT", "SET", "PAIR", "DZ", "BAG",
    "ROLL", "BTL", "SQFT", "SQM", "HRS", "JOB"
  ];

  const SHOP_CATEGORIES = {
    GENERAL: {
      code: "GENERAL",
      label: "General / Trading Shop",
      defaultUnit: "NOS",
      defaultGst: 5,
      units: ["NOS", "PCS", "KG", "BOX", "PKT", "MTR", "SET", "LTR"],
      challanPkgLabel: "Packages / Boxes",
      defaultLossType: "DAMAGE",
      features: { sqftCalc: false, sareeMeta: false, batchExpiry: false, serialWarranty: false }
    },
    SAREE_TEXTILE: {
      code: "SAREE_TEXTILE",
      label: "Saree / Textile & Garments",
      defaultUnit: "PCS",
      defaultGst: 5,
      units: ["PCS", "MTR", "SET", "PAIR", "BOX", "BAG", "ROLL", "NOS"],
      challanPkgLabel: "Bales / Parcels",
      defaultLossType: "DAMAGE",
      features: { sqftCalc: false, sareeMeta: true, batchExpiry: false, serialWarranty: false }
    },
    GRANITE_TILES: {
      code: "GRANITE_TILES",
      label: "Granite / Marble / Tiles",
      defaultUnit: "SQFT",
      defaultGst: 18,
      units: ["SQFT", "BOX", "PCS", "SQM", "NOS", "SET", "TON"],
      challanPkgLabel: "Slabs / Boxes / Crates",
      defaultLossType: "WASTAGE",
      features: { sqftCalc: true, sareeMeta: false, batchExpiry: false, serialWarranty: false }
    },
    KIRANA_GROCERY: {
      code: "KIRANA_GROCERY",
      label: "Kirana / Grocery / FMCG",
      defaultUnit: "KG",
      defaultGst: 5,
      units: ["KG", "GM", "PKT", "LTR", "ML", "BOX", "BAG", "PCS", "BTL", "DZ"],
      challanPkgLabel: "Bags / Cartons",
      defaultLossType: "EXPIRED",
      features: { sqftCalc: false, sareeMeta: false, batchExpiry: true, serialWarranty: false }
    },
    ELECTRONICS_MOBILE: {
      code: "ELECTRONICS_MOBILE",
      label: "Mobile / Electronics",
      defaultUnit: "NOS",
      defaultGst: 18,
      units: ["NOS", "PCS", "SET", "BOX"],
      challanPkgLabel: "Boxes / Units",
      defaultLossType: "DAMAGE",
      features: { sqftCalc: false, sareeMeta: false, batchExpiry: false, serialWarranty: true }
    },
    HARDWARE_ELECTRICAL: {
      code: "HARDWARE_ELECTRICAL",
      label: "Hardware / Sanitary / Electrical",
      defaultUnit: "NOS",
      defaultGst: 18,
      units: ["NOS", "MTR", "KG", "BOX", "ROLL", "PCS", "SET", "SQFT"],
      challanPkgLabel: "Bundles / Boxes",
      defaultLossType: "DAMAGE",
      features: { sqftCalc: false, sareeMeta: false, batchExpiry: false, serialWarranty: false }
    }
  };

  const LOSS_TYPES = [
    { code: "DAMAGE", label: "Damage / Breakage", short: "Damage" },
    { code: "WASTAGE", label: "Wastage / Cutting Loss", short: "Wastage" },
    { code: "EXPIRED", label: "Expired / Spoiled", short: "Expired" },
    { code: "THEFT_LOSS", label: "Missing / Theft / Shortage", short: "Shortage" },
    { code: "SAMPLE_FREE", label: "Free Sample / Self Use", short: "Sample" }
  ];

  function getActiveCategoryProfile(settingsOverride) {
    let s = {};
    if (settingsOverride && typeof settingsOverride === "object") {
      s = settingsOverride;
    } else {
      try {
        s = (typeof ws !== "undefined" && ws && ws.settings) || {};
      } catch (_e) {
        s = {};
      }
    }
    let u = {};
    try {
      u = typeof getAuthUser === "function" ? getAuthUser() || {} : {};
    } catch (_e) {
      u = {};
    }
    const rawCode = String(s.BusinessCategory || u.businessCategory || "GENERAL").trim().toUpperCase();
    const base = SHOP_CATEGORIES[rawCode] || SHOP_CATEGORIES.GENERAL;
    let overrides = {};
    const rawCfg = s.CategoryConfigJSON;
    if (typeof rawCfg === "string" && rawCfg.trim()) {
      try {
        const p = JSON.parse(rawCfg);
        if (p && typeof p === "object") overrides = p;
      } catch (_e) {}
    } else if (rawCfg && typeof rawCfg === "object") {
      overrides = rawCfg;
    }
    const ovFeat = overrides.features && typeof overrides.features === "object" ? overrides.features : overrides;
    return {
      ...base,
      features: {
        sqftCalc: ovFeat.sqftCalc !== undefined ? Boolean(ovFeat.sqftCalc) : base.features.sqftCalc,
        sareeMeta: ovFeat.sareeMeta !== undefined ? Boolean(ovFeat.sareeMeta) : base.features.sareeMeta,
        batchExpiry: ovFeat.batchExpiry !== undefined ? Boolean(ovFeat.batchExpiry) : base.features.batchExpiry,
        serialWarranty: ovFeat.serialWarranty !== undefined ? Boolean(ovFeat.serialWarranty) : base.features.serialWarranty
      }
    };
  }

  function getOrderedUnitPresets(profile) {
    const p = profile || getActiveCategoryProfile();
    const preferred = Array.isArray(p.units) ? p.units : [];
    const rest = UNIT_PRESETS.filter((u) => !preferred.includes(u));
    return [...preferred, ...rest];
  }

  function parseItemMeta(raw) {
    if (!raw) return {};
    if (typeof raw === "object") return { ...raw };
    if (typeof raw === "string" && raw.trim()) {
      try {
        const p = JSON.parse(raw);
        return p && typeof p === "object" ? p : {};
      } catch (_e) { return {}; }
    }
    return {};
  }

  function getExpiryStatus(expiryDateStr) {
    const iso = parseDateISO(expiryDateStr);
    if (!iso) return null;
    const [y, m, d] = iso.split("-").map(Number);
    const exp = new Date(y, m - 1, d);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((exp.getTime() - today.getTime()) / 86400000);
    if (diffDays < 0) return { state: "expired", days: diffDays, iso };
    if (diffDays <= 30) return { state: "soon", days: diffDays, iso };
    return { state: "ok", days: diffDays, iso };
  }

  function isLossMovement(m) {
    if (!m) return false;
    const rt = String(m.RefType || "").toUpperCase();
    const mt = String(m.MovementType || "").toUpperCase();
    return rt === "LOSS" || LOSS_TYPES.some((lt) => lt.code === mt);
  }

  function getLossTypeMeta(code) {
    const up = String(code || "DAMAGE").toUpperCase();
    return LOSS_TYPES.find((x) => x.code === up) || LOSS_TYPES[0];
  }

  function getMonthLossSummary(monthISO) {
    const target = monthISO || getTodayISO().slice(0, 7);
    let count = 0;
    let qty = 0;
    let value = 0;
    (ws.stockMovements || []).forEach((m) => {
      if (!isLossMovement(m)) return;
      if (target !== "all" && String(m.MovementDate || "").slice(0, 7) !== target) return;
      count += 1;
      const q = Math.abs(toNum(m.QtyChange));
      qty = round2(qty + q);
      const lossAmt = toNum(m.LossAmount) > 0 ? toNum(m.LossAmount) : round2(q * Math.max(0, toNum(m.UnitCost)));
      value = round2(value + lossAmt);
    });
    return { count, qty, value };
  }

  function pickLineItemMetaPayload(it, profile) {
    const p = profile || getActiveCategoryProfile();
    const f = p.features || {};
    const m = it && it.meta && typeof it.meta === "object" ? it.meta : {};
    const out = {};
    if (it && it.metaNote) out.metaNote = String(it.metaNote).trim();
    if (f.sareeMeta) {
      if (it.designNo || m.designNo) out.designNo = String(it.designNo ?? m.designNo).trim();
      if (it.color || m.color) out.color = String(it.color ?? m.color).trim();
      if (it.cut || m.cut) out.cut = String(it.cut ?? m.cut).trim();
    }
    if (f.sqftCalc) {
      if (it.size || m.size) out.size = String(it.size ?? m.size).trim();
      if (it.finish || m.finish) out.finish = String(it.finish ?? m.finish).trim();
      if (it.lotNo || m.lotNo) out.lotNo = String(it.lotNo ?? m.lotNo).trim();
    }
    if (f.batchExpiry) {
      const mrp = toNum(it.mrp ?? m.mrp ?? 0);
      if (mrp > 0) out.mrp = round2(mrp);
      if (it.batchNo || m.batchNo) out.batchNo = String(it.batchNo ?? m.batchNo).trim();
      if (it.expiryDate || m.expiryDate) out.expiryDate = String(it.expiryDate ?? m.expiryDate).trim();
    }
    if (f.serialWarranty) {
      if (it.brandModel || m.brandModel) out.brandModel = String(it.brandModel ?? m.brandModel).trim();
      if (it.serialNo || m.serialNo) out.serialNo = String(it.serialNo ?? m.serialNo).trim();
      const war = toNum(it.warrantyMonths ?? m.warrantyMonths ?? 0);
      if (war > 0) out.warrantyMonths = Math.floor(war);
    }
    return out;
  }

  function renderCategoryItemStripsHtml(it, idx, fieldAttr, profile) {
    const p = profile || getActiveCategoryProfile();
    const f = p.features || {};
    const m = it && it.meta && typeof it.meta === "object" ? it.meta : {};
    const parts = [];
    if (f.sqftCalc) {
      const lVal = it.sqftL ?? "";
      const wVal = it.sqftW ?? "";
      const uVal = it.sqftUnit === "in" ? "in" : "ft";
      const pcsVal = it.sqftPcs ?? "1";
      parts.push(`
        <details class="bi-sqft-acc" ${lVal || wVal ? "open" : ""}>
          <summary>L &times; W Calc (Auto SQFT)${it.metaNote ? ` · ${esc(it.metaNote)}` : ""}</summary>
          <div class="bi-sqft-grid">
            <div class="bi-field"><label>Length</label><input type="number" step="any" min="0" inputmode="decimal" ${fieldAttr}="sqftL" data-idx="${idx}" value="${esc(lVal)}" placeholder="e.g. 8" /></div>
            <div class="bi-field"><label>Width</label><input type="number" step="any" min="0" inputmode="decimal" ${fieldAttr}="sqftW" data-idx="${idx}" value="${esc(wVal)}" placeholder="e.g. 4" /></div>
            <div class="bi-field"><label>Unit</label><select ${fieldAttr}="sqftUnit" data-idx="${idx}"><option value="ft" ${uVal === "ft" ? "selected" : ""}>Feet (ft)</option><option value="in" ${uVal === "in" ? "selected" : ""}>Inches (in)</option></select></div>
            <div class="bi-field"><label>Pcs / Slabs</label><input type="number" step="any" min="1" inputmode="decimal" ${fieldAttr}="sqftPcs" data-idx="${idx}" value="${esc(pcsVal)}" placeholder="1" /></div>
          </div>
          <div class="bi-sqft-note" data-sqft-note="${idx}">${esc(it.metaNote || "Enter Length & Width to auto-fill Qty in SQFT")}</div>
        </details>
      `);
    }
    if (f.sareeMeta) {
      parts.push(`
        <div class="bi-meta-strip">
          <div class="bi-field"><label>Design No.</label><input type="text" ${fieldAttr}="designNo" data-idx="${idx}" value="${esc(it.designNo ?? m.designNo ?? "")}" placeholder="e.g. D-104" /></div>
          <div class="bi-field"><label>Color / Cut</label><input type="text" ${fieldAttr}="color" data-idx="${idx}" value="${esc(it.color ?? m.color ?? "")}" placeholder="e.g. Red · 6.3m" /></div>
        </div>
      `);
    }
    if (f.batchExpiry) {
      parts.push(`
        <div class="bi-meta-strip">
          <div class="bi-field"><label>MRP (₹)</label><input type="number" step="any" min="0" inputmode="decimal" ${fieldAttr}="mrp" data-idx="${idx}" value="${esc(it.mrp ?? m.mrp ?? "")}" placeholder="0.00" /></div>
          <div class="bi-field"><label>Batch / Exp</label><input type="text" ${fieldAttr}="batchNo" data-idx="${idx}" value="${esc(it.batchNo ?? m.batchNo ?? "")}" placeholder="Batch / DD-MM-YY" /></div>
        </div>
      `);
    }
    if (f.serialWarranty) {
      parts.push(`
        <div class="bi-meta-strip">
          <div class="bi-field"><label>IMEI / Serial No.</label><input type="text" ${fieldAttr}="serialNo" data-idx="${idx}" value="${esc(it.serialNo ?? m.serialNo ?? "")}" placeholder="Optional" /></div>
          <div class="bi-field"><label>Warranty (Mo.)</label><input type="number" step="1" min="0" inputmode="numeric" ${fieldAttr}="warrantyMonths" data-idx="${idx}" value="${esc(it.warrantyMonths ?? m.warrantyMonths ?? "")}" placeholder="e.g. 12" /></div>
        </div>
      `);
    }
    return parts.join("");
  }

  function handleSqftCalcField(item, field, value, cardEl, idx) {
    if (!["sqftL", "sqftW", "sqftUnit", "sqftPcs"].includes(field)) return false;
    item[field] = value;
    const L = Math.max(0, toNum(item.sqftL));
    const W = Math.max(0, toNum(item.sqftW));
    const pcs = Math.max(1, toNum(item.sqftPcs || 1));
    const u = item.sqftUnit === "in" ? "in" : "ft";
    if (L > 0 && W > 0) {
      const sqft = u === "in" ? round2(((L * W) / 144) * pcs) : round2(L * W * pcs);
      item.qty = String(sqft);
      item.unit = "SQFT";
      item.unitMode = "";
      item.customUnit = "";
      item.metaNote = `(${L}×${W} ${u} × ${pcs} pcs)`;
      if (cardEl) {
        const qInp = cardEl.querySelector(`[data-idx="${idx}"][data-it-field="qty"], [data-idx="${idx}"][data-pb-field="qty"]`);
        if (qInp) qInp.value = item.qty;
        const uSel = cardEl.querySelector(`.item-unit[data-idx="${idx}"]`);
        if (uSel) uSel.value = "SQFT";
        const noteEl = cardEl.querySelector(`[data-sqft-note="${idx}"]`);
        if (noteEl) noteEl.textContent = `${sqft} SQFT ${item.metaNote}`;
      }
    } else if (cardEl) {
      const noteEl = cardEl.querySelector(`[data-sqft-note="${idx}"]`);
      if (noteEl) noteEl.textContent = "Enter Length & Width to auto-fill Qty in SQFT";
    }
    return true;
  }

  const GST_RATES = [0, 5, 12, 18, 28];

  // Official 36 Indian States & Union Territories GST Codes
  const INDIAN_STATES = [
    { code: "01", name: "Jammu and Kashmir" },
    { code: "02", name: "Himachal Pradesh" },
    { code: "03", name: "Punjab" },
    { code: "04", name: "Chandigarh" },
    { code: "05", name: "Uttarakhand" },
    { code: "06", name: "Haryana" },
    { code: "07", name: "Delhi" },
    { code: "08", name: "Rajasthan" },
    { code: "09", name: "Uttar Pradesh" },
    { code: "10", name: "Bihar" },
    { code: "11", name: "Sikkim" },
    { code: "12", name: "Arunachal Pradesh" },
    { code: "13", name: "Nagaland" },
    { code: "14", name: "Manipur" },
    { code: "15", name: "Mizoram" },
    { code: "16", name: "Tripura" },
    { code: "17", name: "Meghalaya" },
    { code: "18", name: "Assam" },
    { code: "19", name: "West Bengal" },
    { code: "20", name: "Jharkhand" },
    { code: "21", name: "Odisha" },
    { code: "22", name: "Chhattisgarh" },
    { code: "23", name: "Madhya Pradesh" },
    { code: "24", name: "Gujarat" },
    { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu" },
    { code: "27", name: "Maharashtra" },
    { code: "29", name: "Karnataka" },
    { code: "30", name: "Goa" },
    { code: "31", name: "Lakshadweep" },
    { code: "32", name: "Kerala" },
    { code: "33", name: "Tamil Nadu" },
    { code: "34", name: "Puducherry" },
    { code: "35", name: "Andaman and Nicobar Islands" },
    { code: "36", name: "Telangana" },
    { code: "37", name: "Andhra Pradesh" },
    { code: "38", name: "Ladakh" }
  ];

  const EYE_OPEN_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const EYE_OFF_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;

  /* ---------------------------------------------------------
     RUNTIME STATE & TOP-LEVEL PWA INSTALL / SW REGISTRATION
     --------------------------------------------------------- */
  let uidSeq = 1;
  let sessionEpoch = 0;
  let syncSeq = 0;
  const inFlightDeletes = new Set();
  let deferredInstallPrompt = null;
  let modalLocked = false;
  let modalOnClose = null;

  // Capture beforeinstallprompt & appinstalled immediately before any async API calls
  if (typeof window !== "undefined") {
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      try {
        localStorage.removeItem("pwa_installed");
      } catch (_e) {}
      if (typeof updateInstallButtonVisibility === "function") {
        updateInstallButtonVisibility();
      }
    });
    window.addEventListener("appinstalled", () => {
      try {
        localStorage.setItem("pwa_installed", "true");
      } catch (_e) {}
      deferredInstallPrompt = null;
      if (typeof updateInstallButtonVisibility === "function") {
        updateInstallButtonVisibility();
      }
    });
    window.addEventListener("load", () => {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
      }
    });
  }
  let renewalState = {
    selectedPlan: "yearly", // "monthly" | "yearly"
    isLocked: false,
    previousScreen: "launcher-screen"
  };
  let signupPlanChoice = "Trial"; // "Trial" | "Monthly" | "Yearly"

  function uid() {
    uidSeq += 1;
    return `id_${Date.now()}_${uidSeq}`;
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function createEmptyItem(mode, profileOverride) {
    let profile;
    try {
      profile = profileOverride || getActiveCategoryProfile();
    } catch (_e) {
      profile = SHOP_CATEGORIES.GENERAL;
    }
    const defUnit = String((profile && profile.defaultUnit) || "NOS").toUpperCase();
    const defGst = String(profile && profile.defaultGst !== undefined ? profile.defaultGst : 5);
    return mode === "GST"
      ? { id: uid(), itemId: "", name: "", hsn: "", qty: "1", unit: defUnit, unitMode: "", customUnit: "", rate: "", discountValue: "", discountType: "%", gstRate: defGst, metaNote: "", meta: {}, sqftL: "", sqftW: "", sqftUnit: "ft", sqftPcs: "1", designNo: "", color: "", mrp: "", batchNo: "", serialNo: "", warrantyMonths: "" }
      : { id: uid(), itemId: "", name: "", qty: "1", unit: defUnit, unitMode: "", customUnit: "", rate: "", discountValue: "", discountType: "%", metaNote: "", meta: {}, sqftL: "", sqftW: "", sqftUnit: "ft", sqftPcs: "1", designNo: "", color: "", mrp: "", batchNo: "", serialNo: "", warrantyMonths: "" };
  }

  function resolveItemUnit(it) {
    const raw = String((it && it.unit) || "").trim().toUpperCase();
    const effective = raw || "NOS";
    if (it && it.unitMode === "OTHER") {
      return { selectVal: "OTHER", customVal: String(it.customUnit ?? raw).toUpperCase(), isCustom: true };
    }
    if (UNIT_PRESETS.includes(effective)) {
      return { selectVal: effective, customVal: "", isCustom: false };
    }
    return { selectVal: "OTHER", customVal: effective, isCustom: true };
  }

  function renderItemUnitHtml(it, idx, fieldAttr) {
    const u = resolveItemUnit(it);
    const ordered = getOrderedUnitPresets();
    return `
      <div class="bi-field">
        <label>Unit</label>
        <select class="item-unit" ${fieldAttr}="unitSelect" data-idx="${idx}" aria-label="Unit">
          ${ordered.map((opt) => `<option value="${opt}" ${u.selectVal === opt ? "selected" : ""}>${opt}</option>`).join("")}
          <option value="OTHER" ${u.selectVal === "OTHER" ? "selected" : ""}>Other (Custom)</option>
        </select>
        <input type="text" class="item-unit-custom ${u.isCustom ? "" : "hidden"}" ${fieldAttr}="unitCustom" data-idx="${idx}" placeholder="Enter custom unit" value="${esc(u.customVal)}" maxlength="16" style="text-transform:uppercase;margin-top:4px;" aria-label="Custom unit" />
      </div>
    `;
  }

  function handleItemUnitField(item, field, value, cardEl) {
    if (field === "unitSelect") {
      const customInp = cardEl ? cardEl.querySelector(".item-unit-custom") : null;
      if (value === "OTHER") {
        item.unitMode = "OTHER";
        const fallbackCustom = String(
          item.customUnit ||
            (!UNIT_PRESETS.includes(String(item.unit || "").trim().toUpperCase()) ? item.unit : "")
        )
          .trim()
          .toUpperCase();
        item.customUnit = fallbackCustom;
        item.unit = fallbackCustom;
        if (customInp) {
          customInp.classList.remove("hidden");
          customInp.value = fallbackCustom;
          customInp.focus();
        }
      } else {
        item.unitMode = "";
        item.customUnit = "";
        item.unit = value;
        if (customInp) {
          customInp.classList.add("hidden");
          customInp.value = "";
        }
      }
      return true;
    }
    if (field === "unitCustom") {
      const clean = String(value || "").toUpperCase();
      item.unitMode = "OTHER";
      item.customUnit = clean;
      item.unit = clean.trim();
      return true;
    }
    return false;
  }

  function createEmptyDraft(mode) {
    return {
      editingBillId: null,
      editingBillNo: "",
      partyId: "",
      partyQuery: "",
      billDate: getTodayISO(),
      items: [createEmptyItem(mode)],
      discount: "",
      paymentType: "unpaid", // "unpaid" | "partial" | "full"
      partialAmount: "",
      paymentMode: "Cash",
      notes: "",
      transportOpen: false,
      adjustments: [],
      extraRaw: {},
      extra: {
        ChallanNo: "",
        ChallanDate: "",
        EWayBillNo: "",
        Transport: "",
        TransportID: ""
      }
    };
  }

  /* ---- SHARED BILL / PURCHASE ADJUSTMENT HELPERS (+ Add / - Less, Optional GST) ---- */
  const ADJ_GST_RATES = ["0", "5", "12", "18", "28"];

  function getDefaultAdjGstRate(items, isGst) {
    if (!isGst) return "none";
    if (!Array.isArray(items) || items.length === 0) return "5";
    let maxRate = -1;
    items.forEach((it) => {
      if (!it) return;
      const r = toNum(it.gstRate);
      if (Number.isFinite(r) && r > maxRate) maxRate = r;
    });
    if (maxRate < 0) return "5";
    const match = ADJ_GST_RATES.find((opt) => Number(opt) === maxRate);
    return match !== undefined ? match : "5";
  }

  function parseAdjustments(rawOrExtraJson) {
    let obj = {};
    if (typeof rawOrExtraJson === "string" && rawOrExtraJson.trim()) {
      try {
        const p = JSON.parse(rawOrExtraJson);
        if (p && typeof p === "object") obj = p;
      } catch (_e) { return []; }
    } else if (Array.isArray(rawOrExtraJson)) {
      obj = { adjustments: rawOrExtraJson };
    } else if (rawOrExtraJson && typeof rawOrExtraJson === "object") {
      obj = rawOrExtraJson;
    }
    const arr = Array.isArray(obj.adjustments) ? obj.adjustments : [];
    return arr
      .filter((a) => a && typeof a === "object")
      .map((a) => {
        // Backward compatibility: legacy rows without applyGst / taxMode default to No GST (post-tax)
        const hasTaxFlag = a.applyGst !== undefined || a.taxMode !== undefined;
        const applyGst = hasTaxFlag
          ? Boolean(
              a.applyGst === true ||
              String(a.applyGst).toLowerCase() === "true" ||
              String(a.taxMode || "").toLowerCase() === "taxable"
            )
          : false;
        const rawPct = a.gstPct ?? a.gstRate;
        const gstRate = applyGst && rawPct !== undefined && rawPct !== null && rawPct !== ""
          ? String(Math.max(0, toNum(rawPct)))
          : applyGst
          ? "5"
          : "none";
        return {
          id: uid(),
          remark: String(a.remark || a.label || "").trim(),
          type: String(a.type || "add").toLowerCase() === "less" ? "less" : "add",
          amount: a.amount !== undefined && a.amount !== null && a.amount !== "" ? String(Math.max(0, toNum(a.amount))) : "",
          applyGst,
          gstRate,
          hsn: String(a.hsn || a.sac || "").trim()
        };
      });
  }

  function computeAdjustmentsBreakdown(list, isGst, isIgst) {
    if (!Array.isArray(list)) {
      return {
        rowCalcs: [],
        validAdjustments: [],
        adjTaxableTotal: 0,
        adjCgstTotal: 0,
        adjSgstTotal: 0,
        adjIgstTotal: 0,
        adjPostTaxTotal: 0,
        adjustmentNet: 0,
        hasTaxableAdj: false,
        hasPostTaxAdj: false
      };
    }
    let adjTaxableTotal = 0;
    let adjCgstTotal = 0;
    let adjSgstTotal = 0;
    let adjIgstTotal = 0;
    let adjPostTaxTotal = 0;
    let hasTaxableAdj = false;
    let hasPostTaxAdj = false;
    const validAdjustments = [];

    const rowCalcs = list.map((r) => {
      const type = String((r && r.type) || "add").toLowerCase() === "less" ? "less" : "add";
      const sign = type === "less" ? -1 : 1;
      const amount = Math.max(0, round2(toNum(r && r.amount)));
      const remark = String((r && r.remark) || "").trim() || (type === "add" ? "Extra Charge" : "Adjustment Less");
      const rawRate = r && r.gstRate !== undefined ? String(r.gstRate) : (r && r.applyGst ? String(r.gstPct ?? "5") : "none");
      const applyGst = Boolean(isGst && rawRate !== "none" && rawRate !== "");
      const gstPct = applyGst ? Math.max(0, toNum(rawRate)) : 0;
      const hsn = applyGst ? String((r && (r.hsn || r.sac)) || "").trim().toUpperCase() : "";

      let cgst = 0;
      let sgst = 0;
      let igst = 0;
      if (amount > 0.004) {
        if (applyGst) {
          hasTaxableAdj = true;
          const taxTotal = round2((Math.abs(amount) * gstPct) / 100);
          if (isIgst) {
            igst = sign * taxTotal;
            adjIgstTotal = round2(adjIgstTotal + igst);
          } else {
            const half = round2(taxTotal / 2);
            cgst = sign * half;
            sgst = sign * round2(taxTotal - half);
            adjCgstTotal = round2(adjCgstTotal + cgst);
            adjSgstTotal = round2(adjSgstTotal + sgst);
          }
          adjTaxableTotal = round2(adjTaxableTotal + sign * amount);
          validAdjustments.push({
            remark,
            type,
            amount,
            applyGst: true,
            gstPct,
            hsn,
            cgst: cleanZero(cgst),
            sgst: cleanZero(sgst),
            igst: cleanZero(igst)
          });
        } else {
          hasPostTaxAdj = true;
          adjPostTaxTotal = round2(adjPostTaxTotal + sign * amount);
          if (isGst) {
            validAdjustments.push({
              remark,
              type,
              amount,
              applyGst: false,
              gstPct: 0,
              hsn: "",
              cgst: 0,
              sgst: 0,
              igst: 0
            });
          } else {
            validAdjustments.push({ remark, type, amount });
          }
        }
      }
      return {
        type,
        sign,
        amount,
        remark,
        applyGst,
        gstRate: applyGst ? String(gstPct) : "none",
        gstPct,
        hsn,
        cgst: cleanZero(cgst),
        sgst: cleanZero(sgst),
        igst: cleanZero(igst)
      };
    });

    const adjustmentNet = round2(adjTaxableTotal + adjPostTaxTotal);
    return {
      rowCalcs,
      validAdjustments,
      adjTaxableTotal,
      adjCgstTotal,
      adjSgstTotal,
      adjIgstTotal,
      adjPostTaxTotal,
      adjustmentNet,
      hasTaxableAdj,
      hasPostTaxAdj
    };
  }

  function getValidAdjustments(list, isGst = false, isIgst = false) {
    return computeAdjustmentsBreakdown(list, isGst, isIgst).validAdjustments;
  }

  function computeAdjustmentNet(list) {
    return computeAdjustmentsBreakdown(list, false, false).adjustmentNet;
  }

  function formatAdjTaxPillText(rc, isIgst) {
    if (!rc || !rc.applyGst) return "";
    const signStr = rc.sign < 0 ? "-" : "+";
    if (isIgst) {
      return `IGST: ${signStr}${fmtINR(Math.abs(rc.igst || 0))}`;
    }
    const cStr = `${rc.sign < 0 ? "-" : ""}${fmtINR(Math.abs(rc.cgst || 0))}`;
    const sStr = `${rc.sign < 0 ? "-" : ""}${fmtINR(Math.abs(rc.sgst || 0))}`;
    return `CGST ${cStr} + SGST ${sStr}`;
  }

  function renderAdjPillHtml(extraJson) {
    const parsed = parseAdjustments(extraJson);
    const hasTax = parsed.some((a) => a.applyGst);
    const net = computeAdjustmentNet(parsed);
    if (Math.abs(net) < 0.005) return "";
    return `<span class="adj-mini-badge ${net < 0 ? "less" : "add"}">Adj${hasTax ? " +GST" : ""}: ${net >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(net)))}</span>`;
  }

  function renderAdjustmentsEditorHtml(list, prefix, isGst, adjTooHigh, adjCalc = null, isIgst = false, adjWarnMsg = "") {
    const rows = Array.isArray(list) ? list : [];
    const rowCalcs = (adjCalc && Array.isArray(adjCalc.rowCalcs)) ? adjCalc.rowCalcs : [];
    const gstOpts = [
      { v: "none", l: "No GST" },
      { v: "0", l: "0%" },
      { v: "5", l: "5%" },
      { v: "12", l: "12%" },
      { v: "18", l: "18%" },
      { v: "28", l: "28%" }
    ];
    return `
      <div class="adj-section" id="${prefix}-adj-section">
        <div class="adj-head">
          <span class="adj-head-lbl">Other Charges / Adjustments</span>
          <button type="button" class="btn btn-secondary btn-xs" id="${prefix}-add-adj">+ Add / Less Amount</button>
        </div>
        <div class="adj-rows-stack" id="${prefix}-adj-rows">
          ${rows.map((r, idx) => {
            const curGst = isGst ? (r.gstRate !== undefined ? String(r.gstRate) : (r.applyGst ? String(r.gstPct ?? "5") : "none")) : "none";
            const showTaxMeta = Boolean(isGst && curGst !== "none" && curGst !== "");
            const rc = rowCalcs[idx] || { applyGst: showTaxMeta, sign: r.type === "less" ? -1 : 1, cgst: 0, sgst: 0, igst: 0 };
            return `
              <div class="adj-row" data-${prefix}-adj-idx="${idx}">
                <div class="adj-top">
                  <input type="text" class="input" data-${prefix}-adj-f="remark" data-idx="${idx}" placeholder="e.g. Bhada, Packing, Special Less" value="${esc(r.remark || "")}" />
                  <button type="button" class="btn btn-danger-soft adj-rm-btn" data-${prefix}-adj-rm="${idx}" aria-label="Remove adjustment">&times;</button>
                </div>
                ${isGst ? `
                  <div class="adj-grid-gst">
                    <div class="adj-cell">
                      <label>Type</label>
                      <select class="select" data-${prefix}-adj-f="type" data-idx="${idx}" aria-label="Adjustment type">
                        <option value="add" ${r.type !== "less" ? "selected" : ""}>+ Add</option>
                        <option value="less" ${r.type === "less" ? "selected" : ""}>- Less</option>
                      </select>
                    </div>
                    <div class="adj-cell">
                      <label>Amount (₹)</label>
                      <input type="number" step="0.01" min="0" inputmode="decimal" class="input" data-${prefix}-adj-f="amount" data-idx="${idx}" placeholder="0.00" value="${esc(r.amount ?? "")}" />
                    </div>
                    <div class="adj-cell">
                      <label>GST %</label>
                      <select class="select" data-${prefix}-adj-f="gstRate" data-idx="${idx}" aria-label="Adjustment GST percent">
                        ${gstOpts.map((o) => `<option value="${o.v}" ${curGst === o.v ? "selected" : ""}>${o.l}</option>`).join("")}
                      </select>
                    </div>
                  </div>
                  ${showTaxMeta ? `
                    <div class="adj-tax-meta">
                      <input type="text" class="input" data-${prefix}-adj-f="hsn" data-idx="${idx}" placeholder="SAC/HSN (opt)" maxlength="12" value="${esc(r.hsn || "")}" aria-label="SAC or HSN code" />
                      <span class="adj-tax-pill ${rc.sign < 0 ? "less" : ""}" data-${prefix}-adj-tax="${idx}">${esc(formatAdjTaxPillText(rc, isIgst))}</span>
                    </div>
                  ` : ""}
                ` : `
                  <div class="adj-grid-nongst">
                    <div class="adj-cell">
                      <label>Type</label>
                      <select class="select" data-${prefix}-adj-f="type" data-idx="${idx}" aria-label="Adjustment type">
                        <option value="add" ${r.type !== "less" ? "selected" : ""}>+ Add</option>
                        <option value="less" ${r.type === "less" ? "selected" : ""}>- Less</option>
                      </select>
                    </div>
                    <div class="adj-cell">
                      <label>Amount (₹)</label>
                      <input type="number" step="0.01" min="0" inputmode="decimal" class="input" data-${prefix}-adj-f="amount" data-idx="${idx}" placeholder="0.00" value="${esc(r.amount ?? "")}" />
                    </div>
                  </div>
                `}
              </div>
            `;
          }).join("")}
        </div>
        <div class="adj-warn ${adjTooHigh ? "" : "hidden"}" id="${prefix}-adj-warn">${esc(adjWarnMsg || "Less amount bill total se zyada hai")}</div>
        ${isGst ? `<div class="adj-hint">Select GST % for taxable Bhada/Packing/Pre-tax Less. Select 'No GST' for post-tax adjustments.</div>` : ""}
      </div>
    `;
  }

  function bindAdjustmentsEditor(container, list, prefix, onStructChange, onValueChange, getItemsFn = null, isGstFlag = false) {
    const addBtn = container.querySelector(`#${prefix}-add-adj`);
    if (addBtn) {
      addBtn.addEventListener("click", () => {
        const defaultRate = getDefaultAdjGstRate(typeof getItemsFn === "function" ? getItemsFn() : [], Boolean(isGstFlag));
        list.push({
          id: uid(),
          remark: "",
          type: "add",
          amount: "",
          applyGst: Boolean(isGstFlag && defaultRate !== "none"),
          gstRate: defaultRate,
          hsn: ""
        });
        onStructChange();
      });
    }
    container.querySelectorAll(`[data-${prefix}-adj-rm]`).forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute(`data-${prefix}-adj-rm`));
        list.splice(idx, 1);
        onStructChange();
      });
    });
    container.querySelectorAll(`[data-${prefix}-adj-f]`).forEach((el) => {
      const evName = el.tagName === "SELECT" ? "change" : "input";
      el.addEventListener(evName, (e) => {
        const idx = Number(el.dataset.idx);
        const field = el.getAttribute(`data-${prefix}-adj-f`);
        if (!list[idx]) return;
        list[idx][field] = e.target.value;
        if (field === "gstRate") {
          list[idx].applyGst = Boolean(isGstFlag && e.target.value !== "none" && e.target.value !== "");
          onStructChange();
          return;
        }
        onValueChange();
      });
    });
  }

  const NOTE_REASONS = [
    "Sales Return",
    "Post-Sale Discount",
    "Rate Difference",
    "Damaged / Defective Goods",
    "Short Supply",
    "Freight / Extra Charge",
    "Other"
  ];

  const PURCHASE_NOTE_REASONS = [
    "Purchase Return",
    "Damaged / Defective Goods",
    "Short Supply",
    "Rate Difference",
    "Post-Purchase Discount",
    "Freight / Extra Charge",
    "Other"
  ];

  const EXPENSE_CATEGORIES = [
    "Rent",
    "Electricity",
    "Staff Salary",
    "Transport / Fuel",
    "Tea / Office",
    "Packaging",
    "Internet / Phone",
    "Repair & Maintenance",
    "Marketing",
    "Bank Charges",
    "Other"
  ];

  const JV_TYPES = [
    "Party Transfer",
    "Discount / Write-off",
    "Expense Adjustment",
    "Opening / Manual",
    "Contra (Cash/Bank)",
    "Adjustment"
  ];

  const JV_ACCOUNT_TYPES = [
    "Customer",
    "Supplier",
    "Expense",
    "Cash",
    "Bank",
    "Capital",
    "Other"
  ];

  const JV_PRESETS = [
    { id: "party_transfer", label: "Party Transfer (Dr Supplier / Cr Customer)", jvType: "Party Transfer", lines: [
      { side: "Dr", accountType: "Supplier", accountId: "", accountName: "", amount: "", lineNote: "Transfer from customer" },
      { side: "Cr", accountType: "Customer", accountId: "", accountName: "", amount: "", lineNote: "Transfer to supplier" }
    ]},
    { id: "settlement_discount", label: "Settlement Discount (Dr Expense / Cr Customer)", jvType: "Discount / Write-off", lines: [
      { side: "Dr", accountType: "Expense", accountId: "Other", accountName: "Other", amount: "", lineNote: "Discount Allowed" },
      { side: "Cr", accountType: "Customer", accountId: "", accountName: "", amount: "", lineNote: "Settlement discount" }
    ]},
    { id: "supplier_discount", label: "Supplier Discount (Dr Supplier / Cr Expense)", jvType: "Discount / Write-off", lines: [
      { side: "Dr", accountType: "Supplier", accountId: "", accountName: "", amount: "", lineNote: "Discount received" },
      { side: "Cr", accountType: "Expense", accountId: "Other", accountName: "Other", amount: "", lineNote: "Discount Received" }
    ]},
    { id: "expense_accrued", label: "Expense Due / Accrued (Dr Expense / Cr Cash or Bank)", jvType: "Expense Adjustment", lines: [
      { side: "Dr", accountType: "Expense", accountId: "Rent", accountName: "Rent", amount: "", lineNote: "" },
      { side: "Cr", accountType: "Cash", accountId: "", accountName: "Cash", amount: "", lineNote: "" }
    ]},
    { id: "custom", label: "Custom Multi-Line JV", jvType: "Adjustment", lines: null }
  ];

  function createEmptyPurchaseDraft(mode) {
    return {
      editingPurchaseId: null,
      editingPurchaseNo: "",
      supplierId: "",
      supplierQuery: "",
      purchaseDate: getTodayISO(),
      supplierBillNo: "",
      items: [createEmptyItem(mode)],
      discount: "",
      paymentType: "unpaid", // "unpaid" | "partial" | "full"
      partialAmount: "",
      paymentMode: "Cash",
      notes: "",
      transportOpen: false,
      adjustments: [],
      extraRaw: {},
      extra: { ChallanNo: "", Transport: "", VehicleNo: "", LRNo: "" }
    };
  }

  const ws = {
    activeMode: null, // strictly "GST" | "NonGST" | null
    currentTab: "dashboard", // "dashboard" | "new-bill" | "note-editor" | "purchase-note-editor" | "parties" | "ledger" | "supplier-ledger" | "bills"
    selectedPartyId: null,
    selectedSupplierId: null,
    isLoading: false,
    hasLoadedOnce: false,
    syncError: null,
    settings: {},
    parties: [],
    bills: [],
    payments: [],
    notes: [],
    suppliers: [],
    purchases: [],
    purchasePayments: [],
    purchaseNotes: [],
    expenses: [],
    journalVouchers: [],
    items: [],
    stockMovements: [],
    stockSearch: "",
    stockFilter: "all",
    stockSubTab: "items", // "items" | "loss"
    lossMonthFilter: "",
    lossTypeFilter: "all",
    expenseSearch: "",
    expenseCategoryFilter: "all",
    expenseMonthFilter: "",
    jvSearch: "",
    jvTypeFilter: "all",
    newBillTab: "sale", // "sale" | "purchase"
    partiesViewTab: "customers", // "customers" | "suppliers"
    notesSubTab: "sales", // "sales" | "purchase"
    supplierSearch: "",
    supplierFilter: "all", // "all" | "payable" | "settled"
    purchaseSearch: "",
    purchaseDateFilter: "all",
    purchaseCustomDate: "",
    purchaseNoteSearch: "",
    purchaseNoteFilter: "all", // "all" | "Debit" | "Credit"
    partySearch: "",
    partyFilter: "all", // "all" | "pending" | "settled"
    billSearch: "",
    billDateFilter: "all", // "all" | "today" | "month" | "custom"
    billCustomDate: "",
    billsViewTab: "invoices", // "invoices" | "notes"
    noteFilter: "all", // "all" | "Credit" | "Debit"
    noteSearch: "",
    draft: null,
    purchaseDraft: null,
    noteDraft: null
  };

  // Initialize drafts strictly after `ws` finishes initializing (prevents TDZ)
  ws.draft = createEmptyDraft("GST");
  ws.purchaseDraft = createEmptyPurchaseDraft("GST");

  /* ---------------------------------------------------------
     UTILITIES
     --------------------------------------------------------- */
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toNum(v) {
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    const cleaned = String(v == null ? "" : v).replace(/,/g, "").trim();
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }

  function round2(n) {
    return Math.round((toNum(n) + Number.EPSILON) * 100) / 100;
  }

  function cleanZero(n) {
    const r = round2(n);
    return Math.abs(r) < 0.005 ? 0 : r;
  }

  function fmtINR(amount, decimals = 2) {
    const val = cleanZero(amount);
    return (
      "₹" +
      Math.abs(val).toLocaleString("en-IN", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      })
    );
  }

  function fmtDate(val) {
    if (!val) return "-";
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const [y, m, d] = s.slice(0, 10).split("-");
      return `${d}/${m}/${y}`;
    }
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      const d = String(dt.getDate()).padStart(2, "0");
      const m = String(dt.getMonth() + 1).padStart(2, "0");
      const y = dt.getFullYear();
      return `${d}/${m}/${y}`;
    }
    return s;
  }

  function parseDateISO(val) {
    if (!val) return "";
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const dt = new Date(s);
    if (Number.isNaN(dt.getTime())) return "";
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  }

  function normalizeWhatsAppPhone(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.length === 10) return "91" + digits;
    if (digits.length === 11 && digits.startsWith("0")) return "91" + digits.slice(1);
    return digits;
  }

  function buildWhatsAppUrl(phone, text) {
    const wa = normalizeWhatsAppPhone(phone);
    return wa
      ? `https://wa.me/${wa}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  function normId(v) {
    return String(v == null ? "" : v).trim();
  }

  function resolveStateCode(code, name) {
    const c = String(code || "").trim();
    if (/^\d{1,2}$/.test(c)) {
      const padded = c.padStart(2, "0");
      if (INDIAN_STATES.some((s) => s.code === padded)) return padded;
    }
    const n = String(name || "").trim().toLowerCase();
    if (n) {
      const found = INDIAN_STATES.find((s) => s.name.toLowerCase() === n);
      if (found) return found.code;
    }
    return "";
  }

  function getStateNameByCode(code) {
    const found = INDIAN_STATES.find((s) => s.code === String(code || "").padStart(2, "0"));
    return found ? found.name : "";
  }

  function getEyeIconHtml(isOpen) {
    return isOpen ? EYE_OFF_SVG : EYE_OPEN_SVG;
  }

  function showToast(msg, type = "info") {
    const container = $("toast-container");
    if (!container) return;
    const el = document.createElement("div");
    el.className = `toast ${type === "success" ? "toast-success" : type === "error" ? "toast-error" : type === "warning" ? "toast-warning" : ""}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function setPdfOverlay(visible, text) {
    const ov = $("pdf-progress-overlay");
    if (!ov) return;
    const txt = $("pdf-progress-text");
    if (txt && text) txt.textContent = text;
    ov.classList.toggle("hidden", !visible);
  }

  /* ---------------------------------------------------------
     LOCAL STORAGE SESSION & CONFIG
     --------------------------------------------------------- */
  function readJsonLS(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_e) {
      return fallback;
    }
  }

  function writeJsonLS(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (_e) {}
  }

  function getAuthToken() {
    try {
      return String(localStorage.getItem(LS_TOKEN) || "").trim();
    } catch (_e) {
      return "";
    }
  }

  function getAuthUser() {
    const raw = readJsonLS(LS_USER, null);
    if (!raw) return null;
    if (typeof raw === "string") {
      return { username: raw, ownerName: raw, shopName: "", shopId: "", role: "Owner" };
    }
    return raw;
  }

  function getAuthSub() {
    return readJsonLS(LS_SUB, null);
  }

  function getPlatformConfig() {
    const saved = readJsonLS(LS_CONFIG, null);
    return { ...DEFAULT_PLATFORM_CONFIG, ...(saved || {}) };
  }

  function sanitizeThemeColor(val) {
    const s = String(val || "").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
    if (/^[0-9a-fA-F]{6}$/.test(s)) return `#${s.toUpperCase()}`;
    return "#1D4ED8";
  }

  function normalizePlatformConfig(raw) {
    if (!raw || typeof raw !== "object") return getPlatformConfig();
    const rawShow = raw.ShowBrandingOnPDF ?? raw.showBrandingOnPDF ?? raw.showBrandingOnPdf;
    let showBrand = "Yes";
    if (rawShow === false || String(rawShow || "").trim().toLowerCase() === "no" || String(rawShow || "").trim().toLowerCase() === "false") {
      showBrand = "No";
    }
    const rawUseAdminPwa = raw.UseAdminBrandingForPWA ?? raw.useAdminBrandingForPWA ?? raw.useAdminBrandingForPwa;
    let useAdminPwa = "Yes";
    if (
      rawUseAdminPwa === false ||
      String(rawUseAdminPwa || "").trim().toLowerCase() === "no" ||
      String(rawUseAdminPwa || "").trim().toLowerCase() === "false"
    ) {
      useAdminPwa = "No";
    }
    const platformName = String(raw.PlatformName || raw.platformName || DEFAULT_PLATFORM_CONFIG.PlatformName).trim();
    const shortNameRaw = String(raw.AppShortName ?? raw.appShortName ?? "").trim();
    const appShortName = (shortNameRaw || platformName).slice(0, 12);
    const appThemeColor = sanitizeThemeColor(raw.AppThemeColor ?? raw.appThemeColor ?? DEFAULT_PLATFORM_CONFIG.AppThemeColor);
    const platformLogo = String(raw.PlatformLogoDataURL ?? raw.platformLogoDataURL ?? raw.platformLogoDataUrl ?? "").trim();
    return {
      PlatformName: platformName,
      AppShortName: appShortName,
      AppThemeColor: appThemeColor,
      PlatformLogoDataURL: platformLogo,
      UseAdminBrandingForPWA: useAdminPwa,
      BrandingUpdatedAt: String(raw.BrandingUpdatedAt ?? raw.brandingUpdatedAt ?? "").trim(),
      OwnerUPI: String(raw.OwnerUPI || raw.ownerUPI || raw.ownerUpi || "").trim(),
      OwnerPayeeName: String(raw.OwnerPayeeName || raw.ownerPayeeName || platformName || DEFAULT_PLATFORM_CONFIG.OwnerPayeeName).trim(),
      OwnerWhatsApp: String(raw.OwnerWhatsApp || raw.ownerWhatsApp || "").replace(/\D/g, ""),
      TrialDays: Math.max(0, Math.floor(Number(raw.TrialDays ?? raw.trialDays ?? DEFAULT_PLATFORM_CONFIG.TrialDays))),
      MonthlyPrice: Math.max(1, Math.round(Number(raw.MonthlyPrice ?? raw.monthlyPrice ?? DEFAULT_PLATFORM_CONFIG.MonthlyPrice))),
      YearlyPrice: Math.max(1, Math.round(Number(raw.YearlyPrice ?? raw.yearlyPrice ?? DEFAULT_PLATFORM_CONFIG.YearlyPrice))),
      PoweredByText: String(
        raw.PoweredByText ?? raw.poweredByText ?? `Powered by ${platformName}`
      ).trim(),
      WebsiteURL: String(raw.WebsiteURL ?? raw.websiteURL ?? raw.websiteUrl ?? "").trim(),
      ShowBrandingOnPDF: showBrand
    };
  }

  function setPlatformConfig(raw) {
    const cfg = normalizePlatformConfig(raw);
    writeJsonLS(LS_CONFIG, cfg);
    applyPlatformConfigToUI(cfg);
    applyGlobalAppBranding(cfg, getAuthUser());
    try {
      if (window.LbaChatbot && typeof window.LbaChatbot.syncContext === "function") {
        window.LbaChatbot.syncContext();
      }
    } catch (_e) {}
    return cfg;
  }

  function normalizeAuthUser(raw, fallbackUsername = "") {
    if (!raw || typeof raw !== "object") {
      return {
        username: String(raw || fallbackUsername || "").trim(),
        ownerName: String(raw || fallbackUsername || "").trim(),
        shopName: "",
        shopId: "",
        phone: "",
        role: "Owner",
        shopLogo: ""
      };
    }
    return {
      username: String(raw.username || raw.Username || fallbackUsername || "").trim(),
      ownerName: String(raw.ownerName || raw.OwnerName || raw.name || raw.Name || raw.username || fallbackUsername || "").trim(),
      shopName: String(raw.shopName || raw.ShopName || "").trim(),
      shopId: String(raw.shopId || raw.ShopID || raw.id || "").trim(),
      phone: String(raw.phone || raw.Phone || raw.mobile || "").trim(),
      role: String(raw.role || raw.Role || "Owner").trim(),
      shopLogo: String(raw.shopLogo || raw.ShopLogo || raw.LogoDataURL || raw.logoDataURL || "").trim()
    };
  }

  /* ---------------------------------------------------------
     GLOBAL ADMIN & SHOP PWA BRANDING ENGINE
     --------------------------------------------------------- */
  let lastBrandingSig = "";
  const pwaIconCache = new Map();

  function isValidLogoUrl(url) {
    const s = String(url || "").trim();
    return Boolean(s && (s.startsWith("data:image/") || /^https?:\/\//i.test(s)));
  }

  function applyLogoImages(cfg, authUser) {
    const adminLogo = isValidLogoUrl(cfg.PlatformLogoDataURL)
      ? String(cfg.PlatformLogoDataURL).trim()
      : "./icon-192.png";
    document.querySelectorAll("[data-platform-logo]").forEach((el) => {
      el.src = adminLogo;
    });

    const shopLogo =
      authUser && isValidLogoUrl(authUser.shopLogo)
        ? String(authUser.shopLogo).trim()
        : adminLogo;
    ["launcher-shop-logo", "sidebar-shop-logo", "topbar-shop-logo"].forEach((id) => {
      const el = $(id);
      if (el) el.src = shopLogo;
    });
  }

  function drawSquarePaddedIcon(img, size) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    // Crisp white square background with padding so icons look great as both "any" and "maskable"
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, size, size);

    const pad = Math.round(size * 0.1);
    const maxBox = size - pad * 2;
    const w = Math.max(1, img.naturalWidth || img.width || size);
    const h = Math.max(1, img.naturalHeight || img.height || size);
    const ratio = Math.min(maxBox / w, maxBox / h);
    const dw = Math.max(1, Math.round(w * ratio));
    const dh = Math.max(1, Math.round(h * ratio));
    const dx = Math.round((size - dw) / 2);
    const dy = Math.round((size - dh) / 2);
    ctx.drawImage(img, dx, dy, dw, dh);
    return canvas.toDataURL("image/png");
  }

  function renderSquareIconDataUrl(logoSrc, size) {
    const src = isValidLogoUrl(logoSrc) ? String(logoSrc).trim() : "./icon-192.png";
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (/^https?:\/\//i.test(src)) img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          resolve(drawSquarePaddedIcon(img, size));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error("Could not load logo image for icon generation."));
      img.src = src;
    });
  }

  function compressPlatformLogoFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !String(file.type || "").startsWith("image/")) {
        reject(new Error("Please select a valid PNG, JPG, or WebP image."));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid or corrupted image file."));
        img.onload = () => {
          try {
            const size = 220;
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, size, size);
            const pad = 14;
            const maxBox = size - pad * 2;
            const ratio = Math.min(maxBox / Math.max(1, img.width), maxBox / Math.max(1, img.height));
            const dw = Math.max(1, Math.round(img.width * ratio));
            const dh = Math.max(1, Math.round(img.height * ratio));
            const dx = Math.round((size - dw) / 2);
            const dy = Math.round((size - dh) / 2);
            ctx.drawImage(img, dx, dy, dw, dh);

            // Try crisp PNG first; fall back to JPEG qualities so Base64 stays strictly under 35KB
            let out = canvas.toDataURL("image/png");
            if (out.length >= 35000) {
              for (const q of [0.86, 0.72, 0.58, 0.45, 0.35]) {
                out = canvas.toDataURL("image/jpeg", q);
                if (out.length < 35000) break;
              }
            }
            if (out.length >= 35000) {
              reject(new Error("Compressed logo is still over 35KB. Please pick a simpler logo."));
              return;
            }
            resolve(out);
          } catch (_e) {
            reject(new Error("Failed to compress logo image."));
          }
        };
        img.src = String(reader.result || "");
      };
      reader.readAsDataURL(file);
    });
  }

  // Update ONLY favicon & apple-touch-icon — NEVER replace <link rel="manifest" href="./manifest.json"> with blob: URLs
  function applyFaviconIcons(icon192) {
    const favLink = $("app-favicon");
    const appleLink = $("app-apple-icon");
    if (favLink) favLink.setAttribute("href", icon192);
    if (appleLink) appleLink.setAttribute("href", icon192);
  }

  function applyGlobalAppBranding(platformConfig = getPlatformConfig(), authUser = getAuthUser()) {
    try {
      const cfg = normalizePlatformConfig(platformConfig || getPlatformConfig());
      const user = authUser || getAuthUser();
      const useShopForPwa =
        String(cfg.UseAdminBrandingForPWA || "Yes").trim().toLowerCase() === "no" &&
        Boolean(user && isValidLogoUrl(user.shopLogo));

      const appName = useShopForPwa
        ? String(user.shopName || cfg.PlatformName).trim()
        : String(cfg.PlatformName || DEFAULT_PLATFORM_CONFIG.PlatformName).trim();
      const appShortName = useShopForPwa
        ? appName.slice(0, 12)
        : String(cfg.AppShortName || cfg.PlatformName).trim().slice(0, 12);
      const appThemeColor = sanitizeThemeColor(cfg.AppThemeColor);
      const activeLogoSrc = useShopForPwa
        ? String(user.shopLogo).trim()
        : isValidLogoUrl(cfg.PlatformLogoDataURL)
        ? String(cfg.PlatformLogoDataURL).trim()
        : "";

      // 1. Update visible logo & text slots across Landing, Admin, Lock/Renewal & Launcher
      document.querySelectorAll("[data-platform-name]").forEach((el) => {
        el.textContent = cfg.PlatformName;
      });
      applyLogoImages(cfg, user);

      // 2. Update Document Head metadata (keep static ./manifest.json untouched for native WebAPK installability)
      document.title = appName;
      const themeMeta = $("meta-theme-color");
      if (themeMeta) themeMeta.setAttribute("content", appThemeColor);
      const appleTitle = $("meta-app-title");
      if (appleTitle) appleTitle.setAttribute("content", appShortName);

      // 3. Cache-keyed favicon / apple-touch-icon update only
      const logoKey = activeLogoSrc
        ? `${activeLogoSrc.length}:${activeLogoSrc.slice(-24)}`
        : "default";
      const iconCacheKey = `${cfg.BrandingUpdatedAt || ""}::${logoKey}`;
      const fullSig = `${iconCacheKey}::${appName}::${appShortName}::${appThemeColor}`;
      if (fullSig === lastBrandingSig) return;
      lastBrandingSig = fullSig;

      if (!activeLogoSrc) {
        applyFaviconIcons("./icon-192.png");
        return;
      }

      const cached = pwaIconCache.get(iconCacheKey);
      if (cached && cached.icon192) {
        applyFaviconIcons(cached.icon192);
        return;
      }

      const img = new Image();
      if (/^https?:\/\//i.test(activeLogoSrc)) img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const icon192 = drawSquarePaddedIcon(img, 192);
          pwaIconCache.set(iconCacheKey, { icon192 });
          if (lastBrandingSig === fullSig) {
            applyFaviconIcons(icon192);
          }
        } catch (_e) {
          if (lastBrandingSig === fullSig) {
            applyFaviconIcons("./icon-192.png");
          }
        }
      };
      img.onerror = () => {
        if (lastBrandingSig === fullSig) {
          applyFaviconIcons("./icon-192.png");
        }
      };
      img.src = activeLogoSrc;
    } catch (err) {
      if (typeof console !== "undefined" && console.warn) {
        console.warn("applyGlobalAppBranding skipped due to error:", err);
      }
    }
  }

  function applyShopAppBranding(shopName, logoDataURL) {
    const u = getAuthUser();
    const mergedUser = u
      ? {
          ...u,
          ...(shopName ? { shopName: String(shopName).trim() } : {}),
          ...(logoDataURL !== undefined ? { shopLogo: String(logoDataURL || "").trim() } : {})
        }
      : u;
    applyGlobalAppBranding(getPlatformConfig(), mergedUser);
  }

  function persistUserShopLogo(logoDataURL, shopName) {
    const u = getAuthUser();
    if (!u) return;
    const updated = {
      ...u,
      shopLogo: isValidLogoUrl(logoDataURL) ? String(logoDataURL).trim() : "",
      ...(shopName ? { shopName: String(shopName).trim() } : {})
    };
    writeJsonLS(LS_USER, updated);
    applyGlobalAppBranding(getPlatformConfig(), updated);
  }

  function computeDaysLeft(expiryISO, serverDaysLeft) {
    if (serverDaysLeft !== undefined && serverDaysLeft !== null && serverDaysLeft !== "") {
      const n = Number(serverDaysLeft);
      if (Number.isFinite(n)) return Math.floor(n);
    }
    if (!expiryISO) return null;
    const parts = expiryISO.split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
    const exp = new Date(parts[0], parts[1] - 1, parts[2]);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((exp.getTime() - today.getTime()) / 86400000);
  }

  function normalizeAuthSub(raw, userFallback) {
    const existing = getAuthSub() || {};
    const src = raw && typeof raw === "object" ? raw : existing;
    const expiryDate = parseDateISO(src.expiryDate || src.ExpiryDate || src.validTill || src.ValidTill || "");
    const daysLeft = computeDaysLeft(expiryDate, src.daysLeft ?? src.DaysLeft);
    const planName = String(src.planName || src.PlanName || "Free Trial").trim();
    const status = String(src.status || src.Status || (daysLeft !== null && daysLeft < 0 ? "Expired" : "Active")).trim();
    const isPendingPayment = Boolean(
      src.isPendingPayment === true || /pending\s*payment/i.test(planName)
    );
    return {
      shopId: String(src.shopId || src.ShopID || (userFallback && userFallback.shopId) || "").trim(),
      shopName: String(src.shopName || src.ShopName || (userFallback && userFallback.shopName) || "").trim(),
      planName,
      expiryDate,
      daysLeft,
      status,
      isPendingPayment,
      isExpired: isPendingPayment || status.toLowerCase() === "expired" || (daysLeft !== null && daysLeft < 0),
      isBlocked: status.toLowerCase() === "blocked" || status.toLowerCase() === "suspended"
    };
  }

  function isAdminUser(user) {
    const u = user || getAuthUser();
    return Boolean(u && String(u.role || "").toLowerCase() === "admin");
  }

  function saveAuthSession({ token, user, sub, platformConfig }) {
    const prevToken = getAuthToken();
    const nextToken = token ? String(token).trim() : prevToken;
    if (token && prevToken && nextToken !== prevToken) {
      sessionEpoch += 1;
    }
    if (token) localStorage.setItem(LS_TOKEN, nextToken);
    const normUser = user ? normalizeAuthUser(user, (getAuthUser() || {}).username) : getAuthUser();
    if (normUser) writeJsonLS(LS_USER, normUser);
    if (sub) writeJsonLS(LS_SUB, normalizeAuthSub(sub, normUser));
    if (platformConfig) setPlatformConfig(platformConfig);
  }

  function clearAuthSession() {
    sessionEpoch += 1;
    syncSeq += 1;
    inFlightDeletes.clear();
    localStorage.removeItem(LS_TOKEN);
    localStorage.removeItem(LS_USER);
    localStorage.removeItem(LS_SUB);
    ws.activeMode = null;
    ws.currentTab = "dashboard";
    ws.selectedPartyId = null;
    ws.selectedSupplierId = null;
    ws.parties = [];
    ws.bills = [];
    ws.payments = [];
    ws.notes = [];
    ws.suppliers = [];
    ws.purchases = [];
    ws.purchasePayments = [];
    ws.purchaseNotes = [];
    ws.expenses = [];
    ws.journalVouchers = [];
    ws.items = [];
    ws.stockMovements = [];
    ws.settings = {};
    ws.hasLoadedOnce = false;
    ws.isLoading = false;
    ws.syncError = null;
    ws.draft = createEmptyDraft("GST");
    ws.noteDraft = null;
    ws.purchaseDraft = createEmptyPurchaseDraft("GST");
    ws.purchaseNoteDraft = null;
    ws.partySearch = "";
    ws.partyFilter = "all";
    ws.billSearch = "";
    ws.billDateFilter = "all";
    ws.billCustomDate = "";
    ws.noteSearch = "";
    ws.noteFilter = "all";
    ws.supplierSearch = "";
    ws.supplierFilter = "all";
    ws.purchaseSearch = "";
    ws.purchaseDateFilter = "all";
    ws.purchaseCustomDate = "";
    ws.purchaseNoteSearch = "";
    ws.purchaseNoteFilter = "all";
    ws.stockSearch = "";
    ws.stockFilter = "all";
    ws.stockSubTab = "items";
    ws.lossMonthFilter = "";
    ws.lossTypeFilter = "all";
    ws.expenseSearch = "";
    ws.expenseCategoryFilter = "all";
    ws.expenseMonthFilter = "";
    ws.jvSearch = "";
    ws.jvTypeFilter = "all";
    try {
      if (window.AdminPanel && typeof window.AdminPanel.reset === "function") {
        window.AdminPanel.reset();
      }
    } catch (_e) {}
  }

  function applyPlatformConfigToUI(cfg = getPlatformConfig()) {
    document.querySelectorAll("[data-platform-name]").forEach((el) => {
      el.textContent = cfg.PlatformName;
    });
    document.querySelectorAll("[data-trial-days]").forEach((el) => {
      el.textContent = String(cfg.TrialDays);
    });
    document.querySelectorAll("[data-monthly-price]").forEach((el) => {
      el.textContent = Number(cfg.MonthlyPrice).toLocaleString("en-IN");
    });
    document.querySelectorAll("[data-yearly-price]").forEach((el) => {
      el.textContent = Number(cfg.YearlyPrice).toLocaleString("en-IN");
    });

    const pageTitle = $("page-title");
    if (pageTitle) pageTitle.textContent = `${cfg.PlatformName} — GST & Non-GST Cloud Billing`;
    const metaTitle = $("meta-app-title");
    if (metaTitle) metaTitle.setAttribute("content", cfg.PlatformName);
    const fy = $("footer-year");
    if (fy) fy.textContent = String(new Date().getFullYear());

    const savings = Math.max(0, Number(cfg.MonthlyPrice) * 12 - Number(cfg.YearlyPrice));
    const savingsEl = $("landing-yearly-savings");
    if (savingsEl) {
      savingsEl.textContent =
        savings > 0 ? `Save ₹${savings.toLocaleString("en-IN")}/yr vs Monthly` : "12 Months Best Value Plan";
    }
    const renewHint = $("renewal-yearly-hint");
    if (renewHint) {
      renewHint.textContent =
        savings > 0 ? `365 days · Save ₹${savings.toLocaleString("en-IN")}/yr` : "365 days full access";
    }

    const supportLink = $("landing-support-link");
    if (supportLink) {
      if (cfg.OwnerWhatsApp) {
        supportLink.href = buildWhatsAppUrl(
          cfg.OwnerWhatsApp,
          `Hello, I have a question about ${cfg.PlatformName}.`
        );
        supportLink.classList.remove("hidden");
      } else {
        supportLink.classList.add("hidden");
      }
    }
    updateSignupPlanUI();
  }

  function updateSignupPlanUI() {
    const cfg = getPlatformConfig();
    const choice = signupPlanChoice === "Monthly" || signupPlanChoice === "Yearly" ? signupPlanChoice : "Trial";
    signupPlanChoice = choice;

    document.querySelectorAll("[data-signup-plan]").forEach((pill) => {
      const active = pill.dataset.signupPlan === choice;
      pill.classList.toggle("active", active);
      pill.setAttribute("aria-pressed", String(active));
    });

    const submitBtn = $("signup-submit");
    const noteEl = $("signup-direct-note");
    if (submitBtn) {
      if (choice === "Monthly") {
        submitBtn.className = "btn btn-primary btn-block btn-lg";
        submitBtn.textContent = `Create Account & Pay ₹${Number(cfg.MonthlyPrice).toLocaleString("en-IN")}`;
      } else if (choice === "Yearly") {
        submitBtn.className = "btn btn-primary btn-block btn-lg";
        submitBtn.textContent = `Create Account & Pay ₹${Number(cfg.YearlyPrice).toLocaleString("en-IN")}`;
      } else {
        submitBtn.className = "btn btn-emerald btn-block btn-lg";
        submitBtn.textContent = `Start ${cfg.TrialDays}-Day Free Trial`;
      }
    }
    if (noteEl) {
      noteEl.classList.toggle("hidden", choice === "Trial");
    }
  }

  function setSignupPlanChoice(choice) {
    signupPlanChoice = choice === "Monthly" || choice === "Yearly" ? choice : "Trial";
    updateSignupPlanUI();
  }

  /* ---------------------------------------------------------
     SCREEN SWITCHER
     --------------------------------------------------------- */
  const SCREEN_IDS = [
    "landing-screen",
    "blocked-screen",
    "sheet-missing-screen",
    "renewal-screen",
    "launcher-screen",
    "admin-screen",
    "app-shell"
  ];

  function getActiveScreenId() {
    for (const id of SCREEN_IDS) {
      const el = $(id);
      if (el && !el.classList.contains("hidden")) return id;
    }
    return "landing-screen";
  }

  function showScreen(targetId) {
    SCREEN_IDS.forEach((id) => {
      const el = $(id);
      if (el) el.classList.toggle("hidden", id !== targetId);
    });

    const themeMeta = $("meta-theme-color");
    const appTheme = sanitizeThemeColor(getPlatformConfig().AppThemeColor);
    if (targetId === "app-shell" && ws.activeMode === "GST") {
      document.body.setAttribute("data-mode", "GST");
      if (themeMeta) themeMeta.setAttribute("content", appTheme);
    } else if (targetId === "app-shell" && ws.activeMode === "NonGST") {
      document.body.setAttribute("data-mode", "NonGST");
      if (themeMeta) themeMeta.setAttribute("content", "#047857");
    } else {
      document.body.setAttribute("data-mode", "");
      if (themeMeta) themeMeta.setAttribute("content", appTheme);
    }
    document.body.classList.toggle("has-bottom-nav", targetId === "app-shell");
    document.body.classList.toggle("is-admin-screen", targetId === "admin-screen");
    updateInstallButtonVisibility();
    try {
      if (window.LbaChatbot && typeof window.LbaChatbot.syncContext === "function") {
        window.LbaChatbot.syncContext();
      }
    } catch (_e) {}
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  /* ---------------------------------------------------------
     GLOBAL API CLIENT & 3-STATE LOCK HANDLER
     --------------------------------------------------------- */
  function makeLockError(kind, msg) {
    const err = new Error(msg || kind);
    err.isAuthLock = true;
    err.isUnauthorized = kind === "unauthorized";
    err.lockKind = kind;
    return err;
  }

  function handleAuthLock(json) {
    if (!json || typeof json !== "object") return false;
    const status = String(json.status || "").toLowerCase();

    if (status === "unauthorized") {
      setModalLocked(false);
      closeModal(true);
      clearAuthSession();
      showScreen("landing-screen");
      showToast(json.message || "Session expired. Please login again.", "warning");
      return true;
    }

    if (status === "blocked") {
      setModalLocked(false);
      closeModal(true);
      const sub = json.subscription || json.sub || json.authSub;
      if (sub) writeJsonLS(LS_SUB, normalizeAuthSub(sub, getAuthUser()));
      showBlockedScreen(json.message);
      return true;
    }

    if (status === "expired") {
      if (isAdminUser()) return false;
      setModalLocked(false);
      closeModal(true);
      const sub = json.subscription || json.sub || json.authSub || { status: "Expired" };
      writeJsonLS(LS_SUB, normalizeAuthSub({ ...sub, status: "Expired" }, getAuthUser()));
      openRenewalScreen({ isLocked: true, message: json.message });
      return true;
    }

    if (status === "sheet_missing") {
      if (isAdminUser()) return false;
      setModalLocked(false);
      closeModal(true);
      showSheetMissingScreen(json.message);
      return true;
    }

    return false;
  }

  const FETCH_TIMEOUT_MS = 25000;
  const SERVER_BUSY_MSG =
    "Server abhi busy hai (ek sath bahut users kaam kar rahe hain). Kripya 5-10 second baad dobara try karein — aapka typed data safe hai.";

  function isServerBusyText(msg) {
    return /server\s*busy|lock\s*(?:timeout|error|busy)|too many requests|could not obtain lock|please try again in a moment/i.test(
      String(msg || "")
    );
  }

  function makeStaleError() {
    const err = new Error("Stale request ignored.");
    err.isStale = true;
    err.isAuthLock = true;
    return err;
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      return await fetch(url, ctrl ? { ...options, signal: ctrl.signal } : options);
    } catch (err) {
      if (err && err.name === "AbortError") {
        const te = new Error(
          "Server response me zyada samay lag raha hai. Internet check karke dubara try karein — aapka data safe hai."
        );
        te.isTimeout = true;
        throw te;
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function parseApiResponse(res) {
    if (res.status === 401) {
      return { status: "unauthorized", message: "Session expired. Please login again." };
    }
    if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
      const busyErr = new Error(SERVER_BUSY_MSG);
      busyErr.isRetryable = true;
      busyErr.httpStatus = res.status;
      throw busyErr;
    }
    if (!res.ok) {
      throw new Error(`Server error (HTTP ${res.status}).`);
    }
    const text = await res.text();
    try {
      const parsed = JSON.parse(text);
      if (parsed && parsed.status !== "success" && isServerBusyText(parsed.message || parsed.error)) {
        parsed.message = SERVER_BUSY_MSG;
        parsed.isServerBusy = true;
      }
      return parsed;
    } catch (_e) {
      if (isServerBusyText(text)) {
        const busyErr = new Error(SERVER_BUSY_MSG);
        busyErr.isRetryable = true;
        throw busyErr;
      }
      throw new Error("Unexpected response from Google Sheets backend.");
    }
  }

  async function rawPost(payload) {
    const res = await fetchWithTimeout(API_URL, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    return parseApiResponse(res);
  }

  function waitJitter(msBase, msSpread) {
    return new Promise((resolve) => setTimeout(resolve, msBase + Math.floor(Math.random() * msSpread)));
  }

  async function apiGet(params = {}, { requiresAuth = true, retries = 2 } = {}) {
    const token = getAuthToken();
    if (requiresAuth && !token) {
      handleAuthLock({ status: "unauthorized", message: "Please login to continue." });
      throw makeLockError("unauthorized");
    }
    const myEpoch = sessionEpoch;
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    if (requiresAuth && token) qs.set("token", token);
    const url = `${API_URL}?${qs.toString()}`;

    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (requiresAuth && myEpoch !== sessionEpoch) throw makeStaleError();
      try {
        const res = await fetchWithTimeout(url, { redirect: "follow" });
        const json = await parseApiResponse(res);
        if (requiresAuth && myEpoch !== sessionEpoch) throw makeStaleError();
        if (json && json.isServerBusy && attempt < retries) {
          await waitJitter(450 * (attempt + 1), 450);
          continue;
        }
        if (requiresAuth && handleAuthLock(json)) {
          throw makeLockError(json.status, json.message);
        }
        if (!json || json.status !== "success") {
          const err = new Error((json && (json.message || json.error)) || "Request failed.");
          if (json && json.code) err.code = json.code;
          err.payload = json;
          throw err;
        }
        return json;
      } catch (err) {
        if (err && (err.isAuthLock || err.isStale)) throw err;
        lastErr = err;
        const canRetry =
          attempt < retries &&
          Boolean(err && (err.isRetryable || err.isTimeout || err instanceof TypeError || isServerBusyText(err.message)));
        if (canRetry) {
          await waitJitter(450 * (attempt + 1), 450);
          continue;
        }
        throw err;
      }
    }
    throw lastErr || new Error("Request failed.");
  }

  async function apiPost(action, data = {}, extra = {}) {
    const token = getAuthToken();
    if (!token) {
      handleAuthLock({ status: "unauthorized", message: "Please login to continue." });
      throw makeLockError("unauthorized");
    }
    const myEpoch = sessionEpoch;
    const isDeleteAction = /^delete[A-Z]/.test(String(action || ""));
    const targetId =
      isDeleteAction && data && typeof data === "object"
        ? String(data.BillID || data.PurchaseID || data.NoteID || data.PartyID || data.SupplierID || data.PaymentID || data.ItemID || data.MovementID || data.ExpenseID || data.VoucherID || "")
        : "";
    const delKey = isDeleteAction ? `${action}:${extra.mode || ""}:${targetId}` : "";
    if (delKey && inFlightDeletes.has(delKey)) {
      const dupErr = new Error("Delete request already processing...");
      dupErr.isDuplicate = true;
      throw dupErr;
    }
    if (delKey) inFlightDeletes.add(delKey);

    try {
      const payload = { token, action, data, ...extra };
      const json = await rawPost(payload);
      if (myEpoch !== sessionEpoch) throw makeStaleError();
      if (handleAuthLock(json)) {
        throw makeLockError(json.status, json.message);
      }
      if (!json || json.status !== "success") {
        const msg = (json && (json.message || json.error)) || "Operation failed.";
        const err = new Error(isServerBusyText(msg) ? SERVER_BUSY_MSG : msg);
        if (json && json.code) err.code = json.code;
        err.payload = json;
        throw err;
      }
      return json;
    } finally {
      if (delKey) inFlightDeletes.delete(delKey);
    }
  }

  async function fetchPublicConfig() {
    try {
      const json = await apiGet({ action: "publicConfig" }, { requiresAuth: false });
      if (json && json.platformConfig) {
        setPlatformConfig(json.platformConfig);
      }
    } catch (_err) {
      // Keep cached or default config silently when offline
      applyPlatformConfigToUI(getPlatformConfig());
    }
  }

  /* ---------------------------------------------------------
     MODAL SYSTEM
     --------------------------------------------------------- */
  function openModal({ title, bodyHtml, onClose = null }) {
    modalOnClose = onClose;
    $("modal-title").textContent = title || "";
    const body = $("modal-body");
    body.innerHTML = bodyHtml || "";
    $("modal-overlay").classList.remove("hidden");
    document.body.style.overflow = "hidden";
    return body;
  }

  function setModalLocked(locked) {
    modalLocked = Boolean(locked);
    const closeBtn = $("modal-close");
    if (closeBtn) closeBtn.disabled = modalLocked;
  }

  function closeModal(force = false) {
    if (modalLocked && !force) return;
    modalLocked = false;
    const closeBtn = $("modal-close");
    if (closeBtn) closeBtn.disabled = false;
    $("modal-overlay").classList.add("hidden");
    $("modal-body").innerHTML = "";
    document.body.style.overflow = "";
    if (typeof modalOnClose === "function") {
      const cb = modalOnClose;
      modalOnClose = null;
      cb();
    }
  }

  function confirmDialog({ title, message, confirmLabel = "Confirm", danger = false }) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      const body = openModal({
        title,
        bodyHtml: `
          <p style="margin:0 0 16px;color:#334155;font-size:14.5px;">${esc(message)}</p>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="cd-cancel">Cancel</button>
            <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" id="cd-ok">${esc(confirmLabel)}</button>
          </div>
        `,
        onClose: () => done(false)
      });
      body.querySelector("#cd-cancel").addEventListener("click", () => {
        done(false);
        closeModal(true);
      });
      body.querySelector("#cd-ok").addEventListener("click", () => {
        done(true);
        closeModal(true);
      });
    });
  }

  /* ---------------------------------------------------------
     PWA INSTALL HANDLER (LOGIN PAGE ONLY + HIDE WHEN INSTALLED)
     --------------------------------------------------------- */
  function isAppInstalled() {
    const hasMM = typeof window.matchMedia === "function";
    const isStandalone =
      (hasMM &&
        (window.matchMedia("(display-mode: standalone)").matches ||
          window.matchMedia("(display-mode: fullscreen)").matches ||
          window.matchMedia("(display-mode: minimal-ui)").matches)) ||
      window.navigator.standalone === true;
    return isStandalone || localStorage.getItem("pwa_installed") === "true";
  }

  function updateInstallButtonVisibility() {
    if (typeof document === "undefined" || document.readyState === "loading") return;
    const wrap = $("login-install-wrap");
    if (!wrap) return;
    const landing = $("landing-screen");
    const loginForm = $("login-form");
    const onLoginPage = Boolean(
      landing &&
        !landing.classList.contains("hidden") &&
        loginForm &&
        !loginForm.classList.contains("hidden")
    );
    const shouldShow = onLoginPage && !isAppInstalled();
    wrap.classList.toggle("hidden", !shouldShow);
  }

  function openInstallAppModal() {
    if (isAppInstalled()) {
      updateInstallButtonVisibility();
      return;
    }
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice
        .then((choice) => {
          if (choice && choice.outcome === "accepted") {
            try {
              localStorage.setItem("pwa_installed", "true");
            } catch (_e) {}
            showToast("App installed on your device!", "success");
          }
          deferredInstallPrompt = null;
          updateInstallButtonVisibility();
        })
        .catch(() => {
          updateInstallButtonVisibility();
        });
      return;
    }

    const cfg = getPlatformConfig();
    const logoSrc = isValidLogoUrl(cfg.PlatformLogoDataURL)
      ? cfg.PlatformLogoDataURL
      : "./icon-192.png";
    const body = openModal({
      title: `Install ${cfg.PlatformName}`,
      bodyHtml: `
        <div class="install-steps">
          <div class="install-brand-hero">
            <img src="${esc(logoSrc)}" alt="${esc(cfg.PlatformName)}" class="platform-logo-img" />
            <div>
              <strong>${esc(cfg.PlatformName)}</strong>
              <small>Install on your phone home screen for 1-tap access</small>
            </div>
          </div>
          <div class="install-step-box">
            <strong>Android (Chrome / Edge)</strong>
            1. Tap the <strong>3-dot menu (⋮)</strong> in the top-right corner.<br/>
            2. Tap <strong>"Install app"</strong> or <strong>"Add to Home screen"</strong>.
          </div>
          <div class="install-step-box">
            <strong>iPhone / iPad (Safari)</strong>
            1. Tap the <strong>Share icon</strong> at the bottom of Safari.<br/>
            2. Scroll down and tap <strong>"Add to Home Screen"</strong> &rarr; <strong>Add</strong>.
          </div>
          <div class="install-step-box" style="background:#EFF6FF;border-color:#BFDBFE;color:#1E3A8A;">
            <strong>Tip:</strong> Open this link in <strong>Google Chrome on Android</strong> or <strong>Safari on iPhone</strong> — avoid WhatsApp/Instagram in-app browsers.
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-primary" id="inst-ok">Got it</button>
          </div>
        </div>
      `
    });
    body.querySelector("#inst-ok").addEventListener("click", () => closeModal(true));
  }

  /* ---------------------------------------------------------
     ACCOUNT BLOCKED & RENEWAL LOCK SCREENS
     --------------------------------------------------------- */
  function showBlockedScreen(customMsg) {
    const user = getAuthUser() || {};
    const sub = getAuthSub() || {};
    const cfg = getPlatformConfig();

    const msgEl = $("blocked-message");
    if (msgEl) {
      msgEl.textContent =
        customMsg ||
        "Your shop account has been blocked by the platform administrator. Please contact support to restore access.";
    }

    const meta = $("blocked-shop-meta");
    if (meta) {
      meta.innerHTML = `
        <div><strong>Shop:</strong> ${esc(sub.shopName || user.shopName || "—")}</div>
        <div><strong>Shop ID:</strong> ${esc(sub.shopId || user.shopId || "—")}</div>
        <div><strong>Username:</strong> ${esc(user.username || "—")}</div>
      `;
    }

    const waBtn = $("blocked-whatsapp-btn");
    if (waBtn) {
      const text = `Hello ${cfg.PlatformName} Support, my shop account is blocked. Please help reactivate it.\nShop: ${sub.shopName || user.shopName || "-"}\nShop ID: ${sub.shopId || user.shopId || "-"}\nUsername: ${user.username || "-"}`;
      waBtn.href = buildWhatsAppUrl(cfg.OwnerWhatsApp, text);
    }
    showScreen("blocked-screen");
  }

  function showSheetMissingScreen(customMsg) {
    const user = getAuthUser() || {};
    const sub = getAuthSub() || {};
    const cfg = getPlatformConfig();
    const shopName = sub.shopName || user.shopName || "My Shop";
    const shopId = sub.shopId || user.shopId || "—";

    const msgEl = $("sheet-missing-message");
    if (msgEl) {
      msgEl.textContent =
        customMsg ||
        "Your shop's Google Sheet appears to be deleted or moved to Trash. Upload your saved .json backup file below to recreate a fresh sheet and recover all your data.";
    }

    const meta = $("sheet-missing-shop-meta");
    if (meta) {
      meta.innerHTML = `
        <div><strong>Shop:</strong> ${esc(shopName)}</div>
        <div><strong>Shop ID:</strong> ${esc(shopId)}</div>
        <div><strong>Username:</strong> ${esc(user.username || "—")}</div>
      `;
    }

    const waBtn = $("sheet-missing-whatsapp-btn");
    if (waBtn) {
      const text = `Hello ${cfg.PlatformName} Support, my shop's Google Sheet appears to be missing or deleted. Please help recover it.\nShop: ${shopName}\nShop ID: ${shopId}\nUsername: ${user.username || "-"}`;
      waBtn.href = buildWhatsAppUrl(cfg.OwnerWhatsApp, text);
    }
    showScreen("sheet-missing-screen");
  }

  function renderRenewalQrAndLinks() {
    const cfg = getPlatformConfig();
    const user = getAuthUser() || {};
    const sub = getAuthSub() || {};
    const isYearly = renewalState.selectedPlan === "yearly";
    const selectedPrice = isYearly ? cfg.YearlyPrice : cfg.MonthlyPrice;
    const selectedLabel = isYearly ? "Yearly Plan (365 Days)" : "Monthly Plan (30 Days)";
    const shopId = sub.shopId || user.shopId || "SHOP";
    const shopName = sub.shopName || user.shopName || "My Shop";

    $("plan-card-monthly").classList.toggle("selected", !isYearly);
    $("plan-card-yearly").classList.toggle("selected", isYearly);
    $("renewal-qr-amount").textContent = `₹${Number(selectedPrice).toLocaleString("en-IN")}`;
    $("renewal-payee-name").textContent = cfg.OwnerPayeeName || cfg.PlatformName;
    $("renewal-upi-id").textContent = cfg.OwnerUPI || "Not configured";

    const txNotePrefix = sub.isPendingPayment ? "NewPlan" : "Renewal";
    const upiUri = window.BillingPDF
      ? window.BillingPDF.buildUpiUri(cfg.OwnerUPI, cfg.OwnerPayeeName || cfg.PlatformName, selectedPrice, `${txNotePrefix}-${shopId}`)
      : `upi://pay?pa=${encodeURIComponent(cfg.OwnerUPI)}&pn=${encodeURIComponent(cfg.OwnerPayeeName || cfg.PlatformName)}&am=${selectedPrice}&cu=INR&tn=${txNotePrefix}-${encodeURIComponent(shopId)}`;

    const openUpiBtn = $("renewal-open-upi-btn");
    if (openUpiBtn) {
      openUpiBtn.href = upiUri || "#";
      openUpiBtn.classList.toggle("hidden", !cfg.OwnerUPI);
    }

    const qrBox = $("renewal-qr-box");
    if (qrBox) {
      qrBox.innerHTML = "";
      if (!cfg.OwnerUPI) {
        qrBox.innerHTML = `<div class="qr-loading">Owner UPI ID not set yet. Contact support on WhatsApp.</div>`;
      } else if (typeof window.QRCode === "function") {
        try {
          new window.QRCode(qrBox, {
            text: upiUri,
            width: 190,
            height: 190,
            colorDark: "#0F172A",
            colorLight: "#FFFFFF",
            correctLevel: window.QRCode.CorrectLevel.M
          });
        } catch (_e) {
          qrBox.innerHTML = `<div class="qr-loading">Unable to render QR. Use Copy UPI ID below.</div>`;
        }
      } else {
        qrBox.innerHTML = `<div class="qr-loading">QR library loading... Tap Copy UPI ID.</div>`;
      }
    }

    const actionLabel = sub.isPendingPayment ? "new plan activation" : "renewal";
    const waText =
      `Hello ${cfg.PlatformName}! I have paid ₹${selectedPrice} for ${actionLabel}.\n\n` +
      `Shop Name: ${shopName}\n` +
      `Shop ID: ${shopId}\n` +
      `Username: ${user.username || "-"}\n` +
      `Selected Plan: ${selectedLabel}\n` +
      `Amount Paid: ₹${selectedPrice}\n` +
      (sub.expiryDate && !sub.isPendingPayment ? `Current Expiry: ${fmtDate(sub.expiryDate)}\n` : "") +
      `\nAttaching payment screenshot below. Please activate my shop!`;
    $("renewal-whatsapp-btn").href = buildWhatsAppUrl(cfg.OwnerWhatsApp, waText);
  }

  function openRenewalScreen({ isLocked = false, message = "", preferredPlan = "" } = {}) {
    const user = getAuthUser() || {};
    const sub = getAuthSub() || {};
    const currentScreen = getActiveScreenId();
    if (currentScreen !== "renewal-screen" && currentScreen !== "blocked-screen" && currentScreen !== "landing-screen") {
      renewalState.previousScreen = currentScreen;
    }
    renewalState.isLocked = Boolean(isLocked);

    // Pre-select Monthly / Yearly from explicit choice or Pending Payment planName
    const planLower = String(preferredPlan || sub.planName || "").toLowerCase();
    if (planLower.includes("monthly")) {
      renewalState.selectedPlan = "monthly";
    } else if (planLower.includes("yearly")) {
      renewalState.selectedPlan = "yearly";
    }

    $("renewal-back-btn").classList.toggle("hidden", renewalState.isLocked);

    const badge = $("renewal-status-badge");
    const iconWrap = $("renewal-icon-wrap");
    const shopName = sub.shopName || user.shopName || "My Shop";
    const shopId = sub.shopId || user.shopId || "—";

    if (sub.isPendingPayment) {
      badge.className = "badge badge-pending-step";
      badge.textContent = "Final Step: Complete Payment";
      iconWrap.className = "lock-icon-circle lock-icon-blue";
      $("renewal-title").textContent = "Activate Your Shop Account";
      $("renewal-subtitle").textContent = `Your shop (${shopName} • ${shopId}) is ready! Complete the UPI payment below to unlock billing.`;
    } else if (renewalState.isLocked || sub.isExpired) {
      badge.className = "badge badge-expired";
      badge.textContent = "Subscription Expired";
      iconWrap.className = "lock-icon-circle lock-icon-red";
      $("renewal-title").textContent = "Renew to Unlock Billing";
      $("renewal-subtitle").textContent =
        message ||
        "Your trial or subscription plan has ended. Complete renewal below to restore GST & Non-GST billing access instantly.";
    } else {
      badge.className = sub.daysLeft !== null && sub.daysLeft <= 5 ? "badge badge-warning" : "badge badge-active";
      badge.textContent =
        sub.daysLeft !== null ? `${Math.max(0, sub.daysLeft)} days remaining` : sub.planName || "Active";
      iconWrap.className = "lock-icon-circle lock-icon-amber";
      $("renewal-title").textContent = "Renew or Upgrade Your Plan";
      $("renewal-subtitle").textContent =
        "Extend your subscription early so your shop billing never pauses. Extra days are added on top of your current plan.";
    }

    $("renewal-shop-name").textContent = shopName;
    $("renewal-shop-id").textContent = shopId;
    $("renewal-plan-name").textContent = sub.planName || "Free Trial";
    $("renewal-expiry-date").textContent = sub.isPendingPayment
      ? "Pending Activation"
      : sub.expiryDate
      ? fmtDate(sub.expiryDate)
      : "—";

    renderRenewalQrAndLinks();
    showScreen("renewal-screen");
  }

  function updateSubscriptionBanners() {
    const user = getAuthUser();
    const sub = getAuthSub();
    const launcherBanner = $("launcher-sub-banner");
    const appBanner = $("app-sub-banner");
    const launcherBadge = $("launcher-sub-badge");

    if (!user || isAdminUser(user) || !sub) {
      if (launcherBanner) launcherBanner.classList.add("hidden");
      if (appBanner) appBanner.classList.add("hidden");
      if (launcherBadge) {
        if (isAdminUser(user)) {
          launcherBadge.textContent = "Admin";
          launcherBadge.className = "sub-pill";
          launcherBadge.classList.remove("hidden");
        } else {
          launcherBadge.classList.add("hidden");
        }
      }
      return;
    }

    const days = sub.daysLeft;
    if (launcherBadge) {
      launcherBadge.classList.remove("hidden");
      if (sub.isExpired || (days !== null && days < 0)) {
        launcherBadge.textContent = "Expired · Renew";
        launcherBadge.className = "sub-pill danger";
      } else if (days !== null && days === 0) {
        launcherBadge.textContent = "Expires today";
        launcherBadge.className = "sub-pill danger";
      } else if (days !== null && days <= 5) {
        launcherBadge.textContent = `${days} day${days === 1 ? "" : "s"} left`;
        launcherBadge.className = "sub-pill warn";
      } else if (days !== null) {
        launcherBadge.textContent = `${days} days left`;
        launcherBadge.className = "sub-pill";
      } else {
        launcherBadge.textContent = sub.planName || "Active";
        launcherBadge.className = "sub-pill";
      }
    }

    const shouldWarn = days !== null && days >= 0 && days <= 5;
    const isUrgent = days !== null && days <= 1;
    const text =
      days === 0
        ? `Your ${sub.planName || "plan"} expires today! Renew now to avoid interruption.`
        : `${sub.planName || "Trial/Plan"} ends in ${days} day${days === 1 ? "" : "s"} — Renew Now`;

    [launcherBanner, appBanner].forEach((bar) => {
      if (!bar) return;
      if (!shouldWarn) {
        bar.classList.add("hidden");
        bar.innerHTML = "";
        return;
      }
      bar.className = `sub-banner${isUrgent ? " urgent" : ""}`;
      bar.innerHTML = `
        <span>${esc(text)}</span>
        <button type="button" class="sub-banner-btn" data-open-renew>Renew Now</button>
      `;
      const btn = bar.querySelector("[data-open-renew]");
      if (btn) btn.addEventListener("click", () => openRenewalScreen({ isLocked: false }));
    });
  }

  /* ---------------------------------------------------------
     LAUNCHER & AUTH FLOW
     --------------------------------------------------------- */
  function showLauncher() {
    const user = getAuthUser();
    const sub = getAuthSub();
    if (!user || !getAuthToken()) {
      showScreen("landing-screen");
      return;
    }

    // Completely bypass GST/Non-GST launcher for Master Admin account
    if (isAdminUser(user)) {
      ws.activeMode = null;
      if (window.AdminPanel) {
        if (getActiveScreenId() !== "admin-screen") {
          window.AdminPanel.open();
        }
      }
      return;
    }

    if (sub) {
      if (sub.isBlocked) {
        showBlockedScreen();
        return;
      }
      if (sub.isExpired) {
        openRenewalScreen({ isLocked: true });
        return;
      }
    }

    ws.activeMode = null;
    const shopName = (sub && sub.shopName) || user.shopName || "My Shop";
    $("launcher-shop-name").textContent = shopName;
    $("launcher-user-meta").textContent = `${user.ownerName || user.username || "Owner"}${user.role ? ` · ${user.role}` : ""}`;
    $("launcher-shop-id-pill").textContent = (sub && sub.shopId) || user.shopId ? `Shop ID: ${(sub && sub.shopId) || user.shopId}` : "";
    $("btn-open-admin").classList.add("hidden");
    applyShopAppBranding(shopName, user.shopLogo || "");
    updateSubscriptionBanners();
    showScreen("launcher-screen");
  }

  function routeAfterAuth(json, fallbackUsername = "") {
    const token = String(json.token || (json.data && json.data.token) || getAuthToken() || "").trim();
    const userObj = json.user || (json.data && json.data.user) || { username: fallbackUsername };
    const subObj = json.subscription || json.sub || json.authSub || (json.data && (json.data.subscription || json.data.sub)) || null;
    const pCfg = json.platformConfig || (json.data && json.data.platformConfig) || null;

    saveAuthSession({
      token,
      user: userObj,
      sub: subObj,
      platformConfig: pCfg
    });

    const user = getAuthUser();
    const sub = getAuthSub();
    applyGlobalAppBranding(getPlatformConfig(), user);

    if (sub && sub.isBlocked && !isAdminUser(user)) {
      showBlockedScreen(json.message);
      return;
    }
    if (sub && sub.isExpired && !isAdminUser(user)) {
      openRenewalScreen({ isLocked: true, message: json.message });
      return;
    }

    showLauncher();
  }

  async function verifySession({ showFeedback = false, triggerBtn = null } = {}) {
    const token = getAuthToken();
    if (!token) {
      showScreen("landing-screen");
      return;
    }

    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.dataset.origText = triggerBtn.textContent;
      triggerBtn.innerHTML = `<span class="spinner"></span> Checking status...`;
    }

    try {
      const json = await rawPost({ action: "verifySession", token });
      if (handleAuthLock(json)) return;

      if (json && json.status === "success") {
        routeAfterAuth(json);
        if (showFeedback) {
          const sub = getAuthSub();
          if (sub && sub.isExpired && !isAdminUser()) {
            showToast("Subscription is still expired. Please contact owner on WhatsApp after paying.", "warning");
          } else {
            showToast("Account verified & active!", "success");
          }
        }
      } else if (showFeedback) {
        showToast((json && (json.message || json.error)) || "Unable to verify session.", "error");
      }
    } catch (_err) {
      // Offline/network hiccup: preserve local session unless explicitly locked
      if (showFeedback) {
        showToast("Network error. Please check internet connection and try again.", "error");
      }
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = triggerBtn.dataset.origText || "Refresh Status";
      }
    }
  }

  function switchAuthTab(tab) {
    const isSignup = tab === "signup";
    $("tab-btn-login").classList.toggle("active", !isSignup);
    $("tab-btn-login").setAttribute("aria-selected", String(!isSignup));
    $("tab-btn-signup").classList.toggle("active", isSignup);
    $("tab-btn-signup").setAttribute("aria-selected", String(isSignup));
    $("login-form").classList.toggle("hidden", isSignup);
    $("signup-form").classList.toggle("hidden", !isSignup);
    updateInstallButtonVisibility();
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    const errEl = $("login-error");
    errEl.classList.add("hidden");

    const username = $("login-username").value.trim();
    const password = $("login-password").value;
    if (!username || !password) {
      errEl.textContent = "Please enter your username/mobile number and password.";
      errEl.classList.remove("hidden");
      return;
    }

    const btn = $("login-submit");
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Signing in...`;

    try {
      const json = await rawPost({
        action: "login",
        data: { username, password }
      });

      if (!json) throw new Error("Empty response from server.");

      if (json.status === "blocked") {
        const sub = json.subscription || json.sub || { shopName: username };
        const user = json.user || { username };
        saveAuthSession({ token: json.token || "", user, sub, platformConfig: json.platformConfig });
        showBlockedScreen(json.message);
        return;
      }

      if (json.status === "expired") {
        if (!json.token) {
          errEl.textContent = json.message || "Subscription expired. Please contact owner.";
          errEl.classList.remove("hidden");
          return;
        }
        routeAfterAuth({ ...json, subscription: { ...(json.subscription || json.sub || {}), status: "Expired" } }, username);
        return;
      }

      if (json.status !== "success") {
        errEl.textContent = json.message || json.error || "Invalid username or password.";
        errEl.classList.remove("hidden");
        return;
      }

      const token = String(json.token || (json.data && json.data.token) || "").trim();
      if (!token) {
        errEl.textContent = "Login succeeded but no session token was returned.";
        errEl.classList.remove("hidden");
        return;
      }

      $("login-password").value = "";
      routeAfterAuth(json, username);
      showToast(`Welcome, ${(getAuthUser() || {}).ownerName || username}!`, "success");
    } catch (err) {
      errEl.textContent = (err && err.message) || "Unable to connect. Please try again.";
      errEl.classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = "Sign In to Workspace";
    }
  }

  async function handleSignupSubmit(e) {
    e.preventDefault();
    const errEl = $("signup-error");
    const progEl = $("signup-progress");
    errEl.classList.add("hidden");

    const shopName = $("su-shop-name").value.trim();
    const ownerName = $("su-owner-name").value.trim();
    const phone = $("su-phone").value.replace(/\D/g, "");
    const username = $("su-username").value.toLowerCase().replace(/\s+/g, "").trim();
    const password = $("su-password").value;
    const catSelEl = $("su-category");
    const businessCategory = catSelEl ? (catSelEl.value || "GENERAL") : "GENERAL";

    $("su-phone").value = phone;
    $("su-username").value = username;

    if (!shopName || !ownerName) {
      errEl.textContent = "Shop Name and Owner Name are required.";
      errEl.classList.remove("hidden");
      return;
    }
    if (!/^\d{10}$/.test(phone)) {
      errEl.textContent = "Please enter a valid 10-digit mobile number.";
      errEl.classList.remove("hidden");
      return;
    }
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
      errEl.textContent = "Username must be 3–30 lowercase letters, numbers, dot, dash, or underscore (no spaces).";
      errEl.classList.remove("hidden");
      return;
    }
    if (password.length < 6) {
      errEl.textContent = "Password must be at least 6 characters.";
      errEl.classList.remove("hidden");
      return;
    }

    const btn = $("signup-submit");
    const chosenPlan = signupPlanChoice;
    btn.disabled = true;
    progEl.classList.remove("hidden");
    btn.innerHTML = `<span class="spinner"></span> Creating Your Shop...`;

    try {
      const json = await rawPost({
        action: "signup",
        data: { shopName, ownerName, phone, username, password, planChoice: chosenPlan, businessCategory }
      });

      if (!json) {
        errEl.textContent = "Empty response from server. Please try again.";
        errEl.classList.remove("hidden");
        return;
      }

      // Direct Monthly/Yearly signup returns status === "expired" with authToken + pending subscription
      if (json.status === "expired") {
        const token = String(json.token || (json.data && json.data.token) || "").trim();
        const userObj = json.user || (json.data && json.data.user) || { username, ownerName, shopName, phone };
        const rawSub =
          json.subscription ||
          json.sub ||
          json.authSub ||
          (json.data && (json.data.subscription || json.data.sub)) ||
          {};
        const planFallback =
          chosenPlan === "Monthly"
            ? "Monthly Plan (Pending Payment)"
            : chosenPlan === "Yearly"
            ? "Yearly Plan (Pending Payment)"
            : rawSub.planName || "Pending Payment";

        saveAuthSession({
          token,
          user: userObj,
          sub: {
            ...rawSub,
            shopName: rawSub.shopName || userObj.shopName || shopName,
            planName: rawSub.planName || planFallback,
            status: rawSub.status || "Expired",
            isPendingPayment: true
          },
          platformConfig: json.platformConfig || (json.data && json.data.platformConfig) || null
        });

        $("signup-form").reset();
        setSignupPlanChoice("Trial");
        openRenewalScreen({
          isLocked: true,
          message: json.message || "",
          preferredPlan: chosenPlan
        });
        showToast("Shop created! Complete UPI payment to activate.", "success");
        return;
      }

      if (json.status !== "success") {
        errEl.textContent = (json.message || json.error) || "Could not create shop. Please try again.";
        errEl.classList.remove("hidden");
        return;
      }

      const token = String(json.token || (json.data && json.data.token) || "").trim();
      if (!token) {
        errEl.textContent = "Shop created! Please switch to Login tab to sign in.";
        errEl.classList.remove("hidden");
        return;
      }

      $("signup-form").reset();
      setSignupPlanChoice("Trial");
      routeAfterAuth(json, username);
      showToast(`🎉 Welcome! ${shopName} workspace is ready.`, "success");
    } catch (err) {
      errEl.textContent = (err && err.message) || "Network error during signup. Please try again.";
      errEl.classList.remove("hidden");
    } finally {
      progEl.classList.add("hidden");
      btn.disabled = false;
      updateSignupPlanUI();
    }
  }

  function handleLogout() {
    setModalLocked(false);
    closeModal(true);
    clearAuthSession();
    applyShopAppBranding("", "");
    applyPlatformConfigToUI(getPlatformConfig());
    showScreen("landing-screen");
    showToast("Logged out successfully.", "info");
  }

  function openChangePasswordModal() {
    const body = openModal({
      title: "Change Password",
      bodyHtml: `
        <form id="chg-pwd-form" class="form-grid" novalidate>
          <div class="form-field">
            <label for="cp-old">Current Password *</label>
            <div class="pwd-wrap">
              <input id="cp-old" type="password" class="input input-pwd" autocomplete="current-password" required />
              <button type="button" class="pwd-toggle" data-toggle-pwd="cp-old" aria-label="Show password" aria-pressed="false">${getEyeIconHtml(false)}</button>
            </div>
          </div>
          <div class="form-field">
            <label for="cp-new">New Password * <span class="label-hint">(min 6 chars)</span></label>
            <div class="pwd-wrap">
              <input id="cp-new" type="password" class="input input-pwd" autocomplete="new-password" required />
              <button type="button" class="pwd-toggle" data-toggle-pwd="cp-new" aria-label="Show password" aria-pressed="false">${getEyeIconHtml(false)}</button>
            </div>
          </div>
          <div class="form-field">
            <label for="cp-confirm">Confirm New Password *</label>
            <div class="pwd-wrap">
              <input id="cp-confirm" type="password" class="input input-pwd" autocomplete="new-password" required />
              <button type="button" class="pwd-toggle" data-toggle-pwd="cp-confirm" aria-label="Show password" aria-pressed="false">${getEyeIconHtml(false)}</button>
            </div>
          </div>
          <div id="cp-err" class="form-alert form-alert-error hidden"></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="cp-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="cp-save">Update Password</button>
          </div>
        </form>
      `
    });

    body.querySelector("#cp-cancel").addEventListener("click", () => closeModal(false));
    body.querySelector("#chg-pwd-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = body.querySelector("#cp-err");
      errEl.classList.add("hidden");

      const oldPassword = body.querySelector("#cp-old").value;
      const newPassword = body.querySelector("#cp-new").value;
      const confirmPassword = body.querySelector("#cp-confirm").value;

      if (!oldPassword || !newPassword) {
        errEl.textContent = "Please fill in all password fields.";
        errEl.classList.remove("hidden");
        return;
      }
      if (newPassword.length < 6) {
        errEl.textContent = "New password must be at least 6 characters.";
        errEl.classList.remove("hidden");
        return;
      }
      if (newPassword !== confirmPassword) {
        errEl.textContent = "New passwords do not match.";
        errEl.classList.remove("hidden");
        return;
      }

      const btn = body.querySelector("#cp-save");
      btn.disabled = true;
      setModalLocked(true);
      btn.innerHTML = `<span class="spinner"></span> Updating...`;

      try {
        const res = await apiPost("changePassword", { oldPassword, newPassword });
        if (res.token) localStorage.setItem(LS_TOKEN, String(res.token).trim());
        setModalLocked(false);
        closeModal(true);
        showToast("Password updated successfully!", "success");
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        errEl.textContent = (err && err.message) || "Failed to update password.";
        errEl.classList.remove("hidden");
        btn.disabled = false;
        btn.textContent = "Update Password";
      }
    });
  }

  /* ---------------------------------------------------------
     WORKSPACE DATA SYNC & NORMALIZATION (ISOLATED PER SHOP + MODE)
     --------------------------------------------------------- */
  function isGSTMode() {
    return ws.activeMode === "GST";
  }

  function getCacheKey(mode) {
    const user = getAuthUser() || {};
    const sub = getAuthSub() || {};
    const shopId = sub.shopId || user.shopId || user.username || "default";
    return `${CACHE_PREFIX}${shopId}_${mode}`;
  }

  function normalizeParty(raw) {
    const gst = isGSTMode();
    return {
      PartyID: normId(raw.PartyID || raw.partyId || raw.id),
      Name: String(raw.Name || raw.name || "").trim(),
      Phone: String(raw.Phone || raw.phone || "").trim(),
      Address: String(raw.Address || raw.address || "").trim(),
      OpeningBalance: cleanZero(raw.OpeningBalance ?? raw.openingBalance ?? 0),
      GSTIN: gst ? String(raw.GSTIN || raw.gstin || "").trim().toUpperCase() : "",
      State: gst ? String(raw.State || raw.state || "").trim() : "",
      StateCode: gst ? resolveStateCode(raw.StateCode || raw.stateCode, raw.State || raw.state) : ""
    };
  }

  function normalizeBill(raw) {
    let items = [];
    if (Array.isArray(raw.ItemsJSON)) {
      items = raw.ItemsJSON;
    } else if (typeof raw.ItemsJSON === "string" && raw.ItemsJSON.trim()) {
      try {
        const parsed = JSON.parse(raw.ItemsJSON);
        if (Array.isArray(parsed)) items = parsed;
      } catch (_e) {}
    } else if (Array.isArray(raw.items)) {
      items = raw.items;
    }
    return {
      BillID: normId(raw.BillID || raw.billId || raw.BillNo),
      BillNo: String(raw.BillNo || raw.billNo || "").trim(),
      BillDate: parseDateISO(raw.BillDate || raw.billDate) || getTodayISO(),
      PartyID: normId(raw.PartyID || raw.partyId),
      PartyName: String(raw.PartyName || raw.partyName || "").trim(),
      PartyPhone: String(raw.PartyPhone || raw.partyPhone || "").trim(),
      PartyGSTIN: isGSTMode() ? String(raw.PartyGSTIN || raw.partyGstin || "").trim() : "",
      PartyState: isGSTMode() ? String(raw.PartyState || raw.partyState || "").trim() : "",
      ItemsJSON: items,
      ExtraJSON:
        typeof raw.ExtraJSON === "string"
          ? raw.ExtraJSON
          : raw.ExtraJSON && typeof raw.ExtraJSON === "object"
          ? JSON.stringify(raw.ExtraJSON)
          : typeof raw.extraJSON === "string"
          ? raw.extraJSON
          : "",
      TotalDiscount: cleanZero(raw.TotalDiscount ?? raw.totalDiscount ?? raw.Discount ?? raw.discount ?? 0),
      SubTotal: cleanZero(raw.SubTotal ?? raw.subTotal ?? 0),
      Discount: cleanZero(raw.Discount ?? raw.discount ?? 0),
      TaxableAmount: cleanZero(raw.TaxableAmount ?? raw.taxableAmount ?? 0),
      CGST: cleanZero(raw.CGST ?? raw.cgst ?? 0),
      SGST: cleanZero(raw.SGST ?? raw.sgst ?? 0),
      IGST: cleanZero(raw.IGST ?? raw.igst ?? 0),
      RoundOff: cleanZero(raw.RoundOff ?? raw.roundOff ?? 0),
      GrandTotal: cleanZero(raw.GrandTotal ?? raw.grandTotal ?? 0),
      PaidAtCreation: cleanZero(raw.PaidAtCreation ?? raw.paidAtCreation ?? 0),
      PaymentMode: String(raw.PaymentMode || raw.paymentMode || "").trim(),
      Status: String(raw.Status || raw.status || "Unpaid").trim(),
      Notes: String(raw.Notes || raw.notes || "").trim()
    };
  }

  function normalizePayment(raw) {
    let allocJson = "";
    if (typeof raw.AllocationsJSON === "string" && raw.AllocationsJSON.trim() !== "") {
      allocJson = raw.AllocationsJSON.trim();
    } else if (Array.isArray(raw.AllocationsJSON)) {
      allocJson = JSON.stringify(raw.AllocationsJSON);
    } else if (Array.isArray(raw.Allocations)) {
      allocJson = JSON.stringify(raw.Allocations);
    } else if (typeof raw.allocationsJSON === "string" && raw.allocationsJSON.trim() !== "") {
      allocJson = raw.allocationsJSON.trim();
    }
    return {
      PaymentID: normId(raw.PaymentID || raw.paymentId || raw.id),
      PaymentDate: parseDateISO(raw.PaymentDate || raw.paymentDate) || getTodayISO(),
      PartyID: normId(raw.PartyID || raw.partyId),
      PartyName: String(raw.PartyName || raw.partyName || "").trim(),
      Amount: cleanZero(raw.Amount ?? raw.amount ?? 0),
      Mode: String(raw.Mode || raw.mode || "Cash").trim(),
      ReferenceBillNo: String(raw.ReferenceBillNo || raw.referenceBillNo || "").trim(),
      Note: String(raw.Note || raw.note || "").trim(),
      AllocationsJSON: allocJson
    };
  }

  function upsertPaymentInState(raw) {
    if (!raw || typeof raw !== "object") return;
    const p = normalizePayment(raw);
    if (!p.PaymentID) return;
    const idx = ws.payments.findIndex((x) => x.PaymentID === p.PaymentID);
    if (idx >= 0) ws.payments[idx] = p;
    else ws.payments.push(p);
  }

  function upsertBillInState(raw) {
    if (!raw || typeof raw !== "object") return;
    const b = normalizeBill(raw);
    if (!b.BillID && !b.BillNo) return;
    const idx = ws.bills.findIndex(
      (x) => (b.BillID && x.BillID === b.BillID) || (b.BillNo && x.BillNo === b.BillNo)
    );
    if (idx >= 0) ws.bills[idx] = b;
    else ws.bills.push(b);
  }

  /* ---------------------------------------------------------
     ALLOCATION & BILL STATUS HELPERS (SINGLE SOURCE OF TRUTH)
     --------------------------------------------------------- */
  function getEffectiveAllocations(payment) {
    if (!payment || typeof payment !== "object") return [];
    const rawJson = payment.AllocationsJSON;
    if (typeof rawJson === "string" && rawJson.trim() !== "") {
      try {
        let parsed = JSON.parse(rawJson);
        if (typeof parsed === "string" && parsed.trim() !== "") {
          parsed = JSON.parse(parsed);
        }
        if (Array.isArray(parsed)) {
          return parsed
            .map((a) => ({
              billId: normId(a && (a.billId || a.BillID)),
              billNo: String((a && (a.billNo || a.BillNo)) || "").trim(),
              amount: cleanZero(a && (a.amount ?? a.Amount ?? 0))
            }))
            .filter((a) => (a.billId || a.billNo) && a.amount > 0.004);
        }
      } catch (_e) {
        return [];
      }
      // Explicit empty array "[]" means unadjusted advance — do NOT fall back to ReferenceBillNo
      return [];
    }

    // Legacy row fallback (pre-AllocationsJSON): match ReferenceBillNo for the same PartyID
    const refNo = String(payment.ReferenceBillNo || "").trim().toLowerCase();
    if (!refNo) return [];
    const matchedBill = ws.bills.find(
      (b) =>
        normId(b.PartyID) === normId(payment.PartyID) &&
        String(b.BillNo || "").trim().toLowerCase() === refNo
    );
    if (!matchedBill) return [];
    const amt = Math.min(round2(toNum(payment.Amount)), round2(toNum(matchedBill.GrandTotal)));
    if (amt <= 0.004) return [];
    return [{ billId: matchedBill.BillID, billNo: matchedBill.BillNo, amount: amt }];
  }

  function getPaymentUnadjusted(payment) {
    const allocs = getEffectiveAllocations(payment);
    const allocatedSum = allocs.reduce((s, a) => s + toNum(a.amount), 0);
    return Math.max(0, round2(toNum(payment && payment.Amount) - allocatedSum));
  }

  function normalizeNote(raw) {
    let items = [];
    if (Array.isArray(raw.ItemsJSON)) {
      items = raw.ItemsJSON;
    } else if (typeof raw.ItemsJSON === "string" && raw.ItemsJSON.trim()) {
      try {
        const parsed = JSON.parse(raw.ItemsJSON);
        if (Array.isArray(parsed)) items = parsed;
      } catch (_e) {}
    } else if (Array.isArray(raw.items)) {
      items = raw.items;
    }
    const rawType = String(raw.NoteType || raw.noteType || "Credit").trim().toLowerCase();
    const noteType = rawType === "debit" ? "Debit" : "Credit";
    return {
      NoteID: normId(raw.NoteID || raw.noteId || raw.id || raw.NoteNo),
      NoteNo: String(raw.NoteNo || raw.noteNo || "").trim(),
      NoteType: noteType,
      NoteDate: parseDateISO(raw.NoteDate || raw.noteDate) || getTodayISO(),
      OriginalBillID: normId(raw.OriginalBillID || raw.originalBillId),
      OriginalBillNo: String(raw.OriginalBillNo || raw.originalBillNo || "").trim(),
      OriginalBillDate: parseDateISO(raw.OriginalBillDate || raw.originalBillDate) || "",
      PartyID: normId(raw.PartyID || raw.partyId),
      PartyName: String(raw.PartyName || raw.partyName || "").trim(),
      PartyPhone: String(raw.PartyPhone || raw.partyPhone || "").trim(),
      PartyGSTIN: isGSTMode() ? String(raw.PartyGSTIN || raw.partyGstin || "").trim() : "",
      PartyState: isGSTMode() ? String(raw.PartyState || raw.partyState || "").trim() : "",
      Reason: String(raw.Reason || raw.reason || "").trim(),
      ItemsJSON: items,
      TotalDiscount: cleanZero(raw.TotalDiscount ?? raw.totalDiscount ?? raw.Discount ?? raw.discount ?? 0),
      SubTotal: cleanZero(raw.SubTotal ?? raw.subTotal ?? 0),
      Discount: cleanZero(raw.Discount ?? raw.discount ?? 0),
      TaxableAmount: cleanZero(raw.TaxableAmount ?? raw.taxableAmount ?? 0),
      CGST: cleanZero(raw.CGST ?? raw.cgst ?? 0),
      SGST: cleanZero(raw.SGST ?? raw.sgst ?? 0),
      IGST: cleanZero(raw.IGST ?? raw.igst ?? 0),
      RoundOff: cleanZero(raw.RoundOff ?? raw.roundOff ?? 0),
      GrandTotal: cleanZero(raw.GrandTotal ?? raw.grandTotal ?? 0),
      AffectsStock: raw.AffectsStock !== undefined ? (raw.AffectsStock === true || String(raw.AffectsStock).toLowerCase() === "true" || String(raw.AffectsStock).toLowerCase() === "yes") : undefined,
      Notes: String(raw.Notes || raw.notes || "").trim()
    };
  }

  function upsertNoteInState(raw) {
    if (!raw || typeof raw !== "object") return;
    const n = normalizeNote(raw);
    if (!n.NoteID && !n.NoteNo) return;
    const idx = ws.notes.findIndex(
      (x) => (n.NoteID && x.NoteID === n.NoteID) || (n.NoteNo && x.NoteNo === n.NoteNo)
    );
    if (idx >= 0) ws.notes[idx] = n;
    else ws.notes.push(n);
  }

  function getCreditNoteTotalForBill(bill) {
    if (!bill || typeof bill !== "object") return 0;
    const bid = normId(bill.BillID);
    const bno = String(bill.BillNo || "").trim().toLowerCase();
    let total = 0;
    ws.notes.forEach((n) => {
      if (String(n.NoteType || "").toLowerCase() !== "credit") return;
      const matchId = bid && n.OriginalBillID && n.OriginalBillID === bid;
      const matchNo = !n.OriginalBillID && bno && String(n.OriginalBillNo || "").trim().toLowerCase() === bno;
      if (matchId || matchNo) total += toNum(n.GrandTotal);
    });
    return round2(total);
  }

  function getBillPaymentSummary(bill, excludePaymentId = null) {
    if (!bill || typeof bill !== "object") {
      return { paidAmount: 0, creditNoteAmount: 0, settledTotal: 0, balanceDue: 0, status: "Unpaid" };
    }
    const targetId = normId(bill.BillID);
    const targetNo = String(bill.BillNo || "").trim().toLowerCase();
    const excludeId = excludePaymentId ? normId(excludePaymentId) : "";

    let paidFromPayments = 0;
    ws.payments.forEach((pay) => {
      if (excludeId && normId(pay.PaymentID) === excludeId) return;
      const allocs = getEffectiveAllocations(pay);
      allocs.forEach((a) => {
        const matchById = targetId && a.billId && a.billId === targetId;
        const matchByNo = !a.billId && targetNo && String(a.billNo || "").trim().toLowerCase() === targetNo;
        if (matchById || matchByNo) {
          paidFromPayments += toNum(a.amount);
        }
      });
    });

    const grandTotal = round2(toNum(bill.GrandTotal));
    const paidAmount = round2(paidFromPayments);
    const creditNoteAmount = getCreditNoteTotalForBill(bill);
    const settledTotal = round2(paidAmount + creditNoteAmount);
    const balanceDue = Math.max(0, round2(grandTotal - settledTotal));
    const status =
      grandTotal > 0 && balanceDue <= 0.01
        ? "Paid"
        : settledTotal > 0.01
        ? "Partial"
        : "Unpaid";

    return { paidAmount, creditNoteAmount, settledTotal, balanceDue, status };
  }

  function setSyncBanner(msg, isError = false, isSuccess = false) {
    const el = $("sync-banner");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.className = `sync-banner${isError ? " error" : isSuccess ? " success" : ""}`;
    el.textContent = msg;
  }

  function hydrateWorkspaceFromCache(mode) {
    const cached = readJsonLS(getCacheKey(mode), null);
    if (!cached) return false;
    ws.settings = cached.settings || {};
    ws.parties = Array.isArray(cached.parties) ? cached.parties.map(normalizeParty) : [];
    ws.bills = Array.isArray(cached.bills) ? cached.bills.map(normalizeBill) : [];
    ws.payments = Array.isArray(cached.payments) ? cached.payments.map(normalizePayment) : [];
    ws.notes = Array.isArray(cached.notes) ? cached.notes.map(normalizeNote) : [];
    ws.suppliers = Array.isArray(cached.suppliers) ? cached.suppliers.map(normalizeSupplier) : [];
    ws.purchases = Array.isArray(cached.purchases) ? cached.purchases.map(normalizePurchase) : [];
    ws.purchasePayments = Array.isArray(cached.purchasePayments) ? cached.purchasePayments.map(normalizePurchasePayment) : [];
    ws.purchaseNotes = Array.isArray(cached.purchaseNotes) ? cached.purchaseNotes.map(normalizePurchaseNote) : [];
    ws.expenses = Array.isArray(cached.expenses) ? cached.expenses.map(normalizeExpense) : [];
    ws.journalVouchers = Array.isArray(cached.journalVouchers) ? cached.journalVouchers.map(normalizeJV) : [];
    ws.items = Array.isArray(cached.items) ? cached.items.map(normalizeItem) : [];
    ws.stockMovements = Array.isArray(cached.stockMovements) ? cached.stockMovements.map(normalizeStockMovement) : [];
    ws.hasLoadedOnce = true;
    return true;
  }

  function persistWorkspaceCache() {
    if (!ws.activeMode) return;
    writeJsonLS(getCacheKey(ws.activeMode), {
      settings: ws.settings,
      parties: ws.parties,
      bills: ws.bills,
      payments: ws.payments,
      notes: ws.notes,
      suppliers: ws.suppliers,
      purchases: ws.purchases,
      purchasePayments: ws.purchasePayments,
      purchaseNotes: ws.purchaseNotes,
      expenses: ws.expenses,
      journalVouchers: ws.journalVouchers,
      items: ws.items,
      stockMovements: ws.stockMovements,
      savedAt: Date.now()
    });
  }

  async function syncData({ silent = false } = {}) {
    const reqMode = ws.activeMode;
    if (!reqMode) return;
    const reqEpoch = sessionEpoch;
    const reqSeq = ++syncSeq;
    const reqShopId = String(((getAuthSub() || {}).shopId || (getAuthUser() || {}).shopId || "")).trim();
    const isStaleSync = () => {
      const curShopId = String(((getAuthSub() || {}).shopId || (getAuthUser() || {}).shopId || "")).trim();
      return reqEpoch !== sessionEpoch || reqSeq !== syncSeq || ws.activeMode !== reqMode || curShopId !== reqShopId;
    };

    ws.isLoading = true;
    ws.syncError = null;
    const syncBtn = $("btn-sync");
    if (syncBtn) {
      syncBtn.classList.add("spinning");
      syncBtn.disabled = true;
    }
    if (!ws.hasLoadedOnce) renderActiveView();
    else if (!silent) setSyncBanner("Syncing with cloud sheet...");

    try {
      const json = await apiGet({ mode: reqMode, action: "getAll" });
      if (isStaleSync()) return; // Switched shop/workspace or newer sync in flight

      const data = json.data && typeof json.data === "object" ? json.data : json;
      ws.settings = data.settings || json.settings || {};
      ws.parties = (Array.isArray(data.parties) ? data.parties : []).map(normalizeParty);
      ws.bills = (Array.isArray(data.bills) ? data.bills : []).map(normalizeBill);
      ws.payments = (Array.isArray(data.payments) ? data.payments : []).map(normalizePayment);
      ws.notes = (Array.isArray(data.notes) ? data.notes : Array.isArray(json.notes) ? json.notes : []).map(normalizeNote);
      ws.suppliers = (Array.isArray(data.suppliers) ? data.suppliers : Array.isArray(json.suppliers) ? json.suppliers : []).map(normalizeSupplier);
      ws.purchases = (Array.isArray(data.purchases) ? data.purchases : Array.isArray(json.purchases) ? json.purchases : []).map(normalizePurchase);
      ws.purchasePayments = (Array.isArray(data.purchasePayments) ? data.purchasePayments : Array.isArray(json.purchasePayments) ? json.purchasePayments : []).map(normalizePurchasePayment);
      ws.purchaseNotes = (Array.isArray(data.purchaseNotes) ? data.purchaseNotes : Array.isArray(json.purchaseNotes) ? json.purchaseNotes : []).map(normalizePurchaseNote);
      ws.expenses = (Array.isArray(data.expenses) ? data.expenses : Array.isArray(json.expenses) ? json.expenses : []).map(normalizeExpense);
      ws.journalVouchers = (Array.isArray(data.journalVouchers) ? data.journalVouchers : Array.isArray(json.journalVouchers) ? json.journalVouchers : []).map(normalizeJV);
      ws.items = (Array.isArray(data.items) ? data.items : Array.isArray(json.items) ? json.items : []).map(normalizeItem);
      ws.stockMovements = (Array.isArray(data.stockMovements) ? data.stockMovements : Array.isArray(json.stockMovements) ? json.stockMovements : []).map(normalizeStockMovement);
      ws.hasLoadedOnce = true;

      if (json.subscription || json.sub) {
        writeJsonLS(LS_SUB, normalizeAuthSub(json.subscription || json.sub, getAuthUser()));
        updateSubscriptionBanners();
      }
      if (json.platformConfig || (data && data.platformConfig)) {
        setPlatformConfig(json.platformConfig || data.platformConfig);
      }

      // Sync Shop Logo from settings into authUser & dynamic PWA branding
      if (ws.settings && ws.settings.LogoDataURL !== undefined) {
        persistUserShopLogo(ws.settings.LogoDataURL, ws.settings.BusinessName || "");
      } else {
        const u = getAuthUser();
        applyShopAppBranding(
          (ws.settings && ws.settings.BusinessName) || (u && u.shopName) || "",
          (u && u.shopLogo) || ""
        );
      }

      persistWorkspaceCache();
      setSyncBanner("", false, false);
      renderActiveView();
      if (!silent) {
        showToast("Synced successfully!", "success");
      }
    } catch (err) {
      if (isStaleSync() || (err && (err.isAuthLock || err.isStale))) return;
      ws.syncError = (err && err.message) || "Sync failed.";
      setSyncBanner(`Offline / Sync error: ${ws.syncError}`, true, false);
      if (!ws.hasLoadedOnce) renderActiveView();
    } finally {
      if (!isStaleSync()) {
        ws.isLoading = false;
        if (syncBtn) {
          syncBtn.classList.remove("spinning");
          syncBtn.disabled = false;
        }
      }
    }
  }

  async function wsPost(action, data) {
    if (!ws.activeMode) throw new Error("No workspace selected.");
    return apiPost(action, data, { mode: ws.activeMode });
  }

  function enterWorkspace(mode) {
    try {
      const user = getAuthUser();
      const sub = getAuthSub();
      if (isAdminUser(user)) {
        if (window.AdminPanel) window.AdminPanel.open();
        return;
      }
      if (sub) {
        if (sub.isBlocked) {
          showBlockedScreen();
          return;
        }
        if (sub.isExpired) {
          openRenewalScreen({ isLocked: true });
          return;
        }
      }

      // Complete isolation on switch
      ws.activeMode = mode === "GST" ? "GST" : "NonGST";
      ws.currentTab = "dashboard";
      ws.selectedPartyId = null;
      ws.selectedSupplierId = null;
      ws.settings = {};
      ws.parties = [];
      ws.bills = [];
      ws.payments = [];
      ws.notes = [];
      ws.suppliers = [];
      ws.purchases = [];
      ws.purchasePayments = [];
      ws.purchaseNotes = [];
      ws.expenses = [];
      ws.journalVouchers = [];
      ws.items = [];
      ws.stockMovements = [];
      ws.stockSearch = "";
      ws.stockFilter = "all";
      ws.stockSubTab = "items";
      ws.lossMonthFilter = "";
      ws.lossTypeFilter = "all";
      ws.expenseSearch = "";
      ws.expenseCategoryFilter = "all";
      ws.expenseMonthFilter = "";
      ws.jvSearch = "";
      ws.jvTypeFilter = "all";
      ws.hasLoadedOnce = false;
      ws.syncError = null;
      ws.newBillTab = "sale";
      ws.partiesViewTab = "customers";
      ws.notesSubTab = "sales";
      ws.supplierSearch = "";
      ws.supplierFilter = "all";
      ws.purchaseSearch = "";
      ws.purchaseDateFilter = "all";
      ws.purchaseCustomDate = "";
      ws.purchaseNoteSearch = "";
      ws.purchaseNoteFilter = "all";
      ws.partySearch = "";
      ws.partyFilter = "all";
      ws.billSearch = "";
      ws.billDateFilter = "all";
      ws.billCustomDate = "";
      ws.billsViewTab = "invoices";
      ws.noteFilter = "all";
      ws.noteSearch = "";
      ws.draft = createEmptyDraft(ws.activeMode);
      ws.noteDraft = null;
      ws.purchaseDraft = createEmptyPurchaseDraft(ws.activeMode);
      ws.purchaseNoteDraft = null;

      const shopName = (sub && sub.shopName) || (user && user.shopName) || "My Shop";
      const gst = isGSTMode();
      $("sidebar-shop-name").textContent = shopName;
      $("sidebar-mode-badge").textContent = gst ? "TAX INVOICE" : "ESTIMATE / BILL";
      $("topbar-title").textContent = gst ? "GST Billing" : "Non-GST Billing";
      $("topbar-subtitle").textContent = gst ? "TAX INVOICE SOFTWARE" : "ESTIMATE / BILL SOFTWARE";

      updateNavActiveState();
      updateSubscriptionBanners();
      hydrateWorkspaceFromCache(ws.activeMode);

      // Update logo safely so a branding/icon issue can never block workspace launch
      try {
        const effectiveUser =
          ws.settings && ws.settings.LogoDataURL
            ? { ...(user || {}), shopLogo: ws.settings.LogoDataURL }
            : user;
        applyLogoImages(getPlatformConfig(), effectiveUser);
      } catch (_brandErr) {}

      showScreen("app-shell");
      renderActiveView();
      syncData({ silent: true });
    } catch (err) {
      if (typeof console !== "undefined" && console.error) {
        console.error("Failed to open workspace:", err);
      }
      showToast(`Unable to open ${mode} Billing: ${(err && err.message) || err}`, "error");
    }
  }

  function updateNavActiveState() {
    const navTab =
      ws.currentTab === "ledger" || ws.currentTab === "supplier-ledger"
        ? "parties"
        : ws.currentTab === "note-editor" || ws.currentTab === "purchase-note-editor"
        ? "bills"
        : ws.currentTab;
    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === navTab);
    });
  }

  function switchTab(tab) {
    ws.currentTab = tab;
    if (tab !== "ledger") ws.selectedPartyId = null;
    if (tab !== "supplier-ledger") ws.selectedSupplierId = null;
    updateNavActiveState();
    renderActiveView();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  /* ---------------------------------------------------------
     PURCHASE MODULE: NORMALIZATION & SINGLE-SOURCE-OF-TRUTH MATH
     --------------------------------------------------------- */
  function normalizeSupplier(raw) {
    const gst = isGSTMode();
    return {
      SupplierID: normId(raw.SupplierID || raw.supplierId || raw.id),
      Name: String(raw.Name || raw.name || "").trim(),
      Phone: String(raw.Phone || raw.phone || "").trim(),
      Address: String(raw.Address || raw.address || "").trim(),
      OpeningBalance: cleanZero(raw.OpeningBalance ?? raw.openingBalance ?? 0),
      GSTIN: gst ? String(raw.GSTIN || raw.gstin || "").trim().toUpperCase() : "",
      State: gst ? String(raw.State || raw.state || "").trim() : "",
      StateCode: gst ? resolveStateCode(raw.StateCode || raw.stateCode, raw.State || raw.state) : ""
    };
  }

  function normalizePurchase(raw) {
    let items = [];
    if (Array.isArray(raw.ItemsJSON)) items = raw.ItemsJSON;
    else if (typeof raw.ItemsJSON === "string" && raw.ItemsJSON.trim()) {
      try { const p = JSON.parse(raw.ItemsJSON); if (Array.isArray(p)) items = p; } catch (_e) {}
    } else if (Array.isArray(raw.items)) items = raw.items;
    return {
      PurchaseID: normId(raw.PurchaseID || raw.purchaseId || raw.PurchaseNo),
      PurchaseNo: String(raw.PurchaseNo || raw.purchaseNo || "").trim(),
      PurchaseDate: parseDateISO(raw.PurchaseDate || raw.purchaseDate) || getTodayISO(),
      SupplierBillNo: String(raw.SupplierBillNo || raw.supplierBillNo || "").trim(),
      SupplierID: normId(raw.SupplierID || raw.supplierId),
      SupplierName: String(raw.SupplierName || raw.supplierName || "").trim(),
      SupplierPhone: String(raw.SupplierPhone || raw.supplierPhone || "").trim(),
      SupplierGSTIN: isGSTMode() ? String(raw.SupplierGSTIN || raw.supplierGstin || "").trim() : "",
      SupplierState: isGSTMode() ? String(raw.SupplierState || raw.supplierState || "").trim() : "",
      ItemsJSON: items,
      ExtraJSON: typeof raw.ExtraJSON === "string" ? raw.ExtraJSON : raw.ExtraJSON && typeof raw.ExtraJSON === "object" ? JSON.stringify(raw.ExtraJSON) : "",
      TotalDiscount: cleanZero(raw.TotalDiscount ?? raw.totalDiscount ?? raw.Discount ?? 0),
      SubTotal: cleanZero(raw.SubTotal ?? raw.subTotal ?? 0),
      Discount: cleanZero(raw.Discount ?? raw.discount ?? 0),
      TaxableAmount: cleanZero(raw.TaxableAmount ?? raw.taxableAmount ?? 0),
      CGST: cleanZero(raw.CGST ?? raw.cgst ?? 0),
      SGST: cleanZero(raw.SGST ?? raw.sgst ?? 0),
      IGST: cleanZero(raw.IGST ?? raw.igst ?? 0),
      RoundOff: cleanZero(raw.RoundOff ?? raw.roundOff ?? 0),
      GrandTotal: cleanZero(raw.GrandTotal ?? raw.grandTotal ?? 0),
      PaidAtCreation: cleanZero(raw.PaidAtCreation ?? raw.paidAtCreation ?? 0),
      PaymentMode: String(raw.PaymentMode || raw.paymentMode || "").trim(),
      Status: String(raw.Status || raw.status || "Unpaid").trim(),
      Notes: String(raw.Notes || raw.notes || "").trim()
    };
  }

  function normalizePurchasePayment(raw) {
    let allocJson = "";
    if (typeof raw.AllocationsJSON === "string" && raw.AllocationsJSON.trim() !== "") {
      allocJson = raw.AllocationsJSON.trim();
    } else if (Array.isArray(raw.AllocationsJSON)) {
      allocJson = JSON.stringify(raw.AllocationsJSON);
    } else if (Array.isArray(raw.Allocations)) {
      allocJson = JSON.stringify(raw.Allocations);
    }
    return {
      PaymentID: normId(raw.PaymentID || raw.paymentId || raw.id),
      PaymentDate: parseDateISO(raw.PaymentDate || raw.paymentDate) || getTodayISO(),
      SupplierID: normId(raw.SupplierID || raw.supplierId),
      SupplierName: String(raw.SupplierName || raw.supplierName || "").trim(),
      Amount: cleanZero(raw.Amount ?? raw.amount ?? 0),
      Mode: String(raw.Mode || raw.mode || "Cash").trim(),
      Note: String(raw.Note || raw.note || "").trim(),
      ReferenceBillNo: String(raw.ReferenceBillNo || raw.referenceBillNo || "").trim(),
      AllocationsJSON: allocJson
    };
  }

  function normalizePurchaseNote(raw) {
    let items = [];
    if (Array.isArray(raw.ItemsJSON)) items = raw.ItemsJSON;
    else if (typeof raw.ItemsJSON === "string" && raw.ItemsJSON.trim()) {
      try { const p = JSON.parse(raw.ItemsJSON); if (Array.isArray(p)) items = p; } catch (_e) {}
    } else if (Array.isArray(raw.items)) items = raw.items;
    const ntRaw = String(raw.NoteType || raw.noteType || "Debit").trim().toLowerCase();
    return {
      NoteID: normId(raw.NoteID || raw.noteId || raw.NoteNo),
      NoteNo: String(raw.NoteNo || raw.noteNo || "").trim(),
      NoteType: ntRaw === "credit" ? "Credit" : "Debit", // Debit = Return (-), Credit = Extra Charge (+)
      NoteDate: parseDateISO(raw.NoteDate || raw.noteDate) || getTodayISO(),
      OriginalPurchaseID: normId(raw.OriginalPurchaseID || raw.originalPurchaseId),
      OriginalPurchaseNo: String(raw.OriginalPurchaseNo || raw.originalPurchaseNo || "").trim(),
      SupplierBillNo: String(raw.SupplierBillNo || raw.supplierBillNo || "").trim(),
      SupplierID: normId(raw.SupplierID || raw.supplierId),
      SupplierName: String(raw.SupplierName || raw.supplierName || "").trim(),
      SupplierPhone: String(raw.SupplierPhone || raw.supplierPhone || "").trim(),
      SupplierGSTIN: isGSTMode() ? String(raw.SupplierGSTIN || raw.supplierGstin || "").trim() : "",
      SupplierState: isGSTMode() ? String(raw.SupplierState || raw.supplierState || "").trim() : "",
      Reason: String(raw.Reason || raw.reason || "").trim(),
      ItemsJSON: items,
      TotalDiscount: cleanZero(raw.TotalDiscount ?? raw.totalDiscount ?? raw.Discount ?? 0),
      SubTotal: cleanZero(raw.SubTotal ?? raw.subTotal ?? 0),
      Discount: cleanZero(raw.Discount ?? raw.discount ?? 0),
      TaxableAmount: cleanZero(raw.TaxableAmount ?? raw.taxableAmount ?? 0),
      CGST: cleanZero(raw.CGST ?? raw.cgst ?? 0),
      SGST: cleanZero(raw.SGST ?? raw.sgst ?? 0),
      IGST: cleanZero(raw.IGST ?? raw.igst ?? 0),
      RoundOff: cleanZero(raw.RoundOff ?? raw.roundOff ?? 0),
      GrandTotal: cleanZero(raw.GrandTotal ?? raw.grandTotal ?? 0),
      AffectsStock: raw.AffectsStock !== undefined ? (raw.AffectsStock === true || String(raw.AffectsStock).toLowerCase() === "true" || String(raw.AffectsStock).toLowerCase() === "yes") : undefined,
      Notes: String(raw.Notes || raw.notes || "").trim()
    };
  }

  /* ---- INVENTORY / STOCK NORMALIZATION & stockSync HELPER ---- */
  function isStockReturnReason(reason) {
    const r = String(reason || "").toLowerCase();
    return r.includes("return") || r.includes("damaged") || r.includes("defective") || r.includes("short supply");
  }

  function isInventoryEnabled() {
    return String((ws.settings && ws.settings.TrackInventory) || "Yes").trim().toLowerCase() !== "no";
  }

  function isItemStockTracked(it) {
    if (!it || it.ItemType === "Service" || !isInventoryEnabled()) return false;
    return String(it.TrackStock || "Yes").trim().toLowerCase() !== "no";
  }

  function normalizeItem(raw) {
    if (!raw || typeof raw !== "object") raw = {};
    const gst = isGSTMode();
    const typeRaw = String(raw.ItemType || raw.itemType || "Goods").trim().toLowerCase();
    const isService = typeRaw === "service";
    const tsRaw = raw.TrackStock ?? raw.trackStock;
    const trackStock = isService
      ? "No"
      : (tsRaw === false || String(tsRaw || "").trim().toLowerCase() === "no" || String(tsRaw || "").trim().toLowerCase() === "false")
      ? "No"
      : "Yes";
    const opening = isService ? 0 : round2(toNum(raw.OpeningStock ?? raw.openingStock ?? 0));
    const current = isService ? 0 : round2(toNum(raw.CurrentStock ?? raw.currentStock ?? opening));
    const metaObj = parseItemMeta(raw.ItemMetaJSON ?? raw.itemMetaJSON ?? raw.ItemMeta ?? raw.meta);
    return {
      ItemID: normId(raw.ItemID || raw.itemId || raw.id),
      Name: String(raw.Name || raw.name || "").trim(),
      SKU: String(raw.SKU || raw.sku || raw.Code || raw.Barcode || "").trim(),
      Category: String(raw.Category || raw.category || "").trim(),
      ItemType: isService ? "Service" : "Goods",
      TrackStock: trackStock,
      Unit: String(raw.Unit || raw.unit || "NOS").trim().toUpperCase() || "NOS",
      SaleRate: Math.max(0, round2(toNum(raw.SaleRate ?? raw.saleRate ?? 0))),
      PurchaseRate: Math.max(0, round2(toNum(raw.PurchaseRate ?? raw.purchaseRate ?? 0))),
      HSN: gst ? String(raw.HSN || raw.hsn || "").trim() : "",
      GSTRate: gst ? Math.max(0, toNum(raw.GSTRate ?? raw.gstRate ?? 5)) : 0,
      OpeningStock: opening,
      CurrentStock: current,
      MinStockAlert: isService ? 0 : Math.max(0, round2(toNum(raw.MinStockAlert ?? raw.minStockAlert ?? 5))),
      ItemMeta: metaObj,
      ItemMetaJSON: Object.keys(metaObj).length ? JSON.stringify(metaObj) : ""
    };
  }

  function normalizeStockMovement(raw) {
    if (!raw || typeof raw !== "object") raw = {};
    const qty = round2(toNum(raw.QtyChange ?? raw.qtyChange ?? raw.Qty ?? raw.qty ?? 0));
    const unitCost = Math.max(0, round2(toNum(raw.UnitCost ?? raw.unitCost ?? 0)));
    const rawLossAmt = raw.LossAmount ?? raw.lossAmount;
    const lossAmount = rawLossAmt !== undefined && rawLossAmt !== null && rawLossAmt !== ""
      ? Math.max(0, round2(toNum(rawLossAmt)))
      : (isLossMovement({ RefType: raw.RefType || raw.refType, MovementType: raw.MovementType || raw.movementType }) ? round2(Math.abs(qty) * unitCost) : 0);
    return {
      MovementID: normId(raw.MovementID || raw.movementId || raw.id),
      ItemID: normId(raw.ItemID || raw.itemId),
      ItemName: String(raw.ItemName || raw.itemName || "").trim(),
      Unit: String(raw.Unit || raw.unit || "").trim().toUpperCase(),
      MovementDate: parseDateISO(raw.MovementDate || raw.movementDate) || getTodayISO(),
      MovementType: String(raw.MovementType || raw.movementType || "ADJUST_IN").trim().toUpperCase(),
      QtyChange: qty,
      UnitCost: unitCost,
      LossAmount: lossAmount,
      RefType: String(raw.RefType || raw.refType || "MANUAL").trim().toUpperCase(),
      RefID: normId(raw.RefID || raw.refId || ""),
      RefNo: String(raw.RefNo || raw.refNo || "").trim(),
      Note: String(raw.Note || raw.note || "").trim(),
      CreatedAt: String(raw.CreatedAt || raw.createdAt || "").trim()
    };
  }

  function findCatalogItemById(id) {
    const nid = normId(id);
    if (!nid) return null;
    return ws.items.find((it) => it.ItemID === nid) || null;
  }

  function upsertItemInState(raw) {
    const it = normalizeItem(raw);
    if (!it.ItemID) return it;
    const idx = ws.items.findIndex((x) => x.ItemID === it.ItemID);
    if (idx >= 0) ws.items[idx] = { ...ws.items[idx], ...it };
    else ws.items.push(it);
    return it;
  }

  function getStockStats() {
    let goodsCount = 0;
    let serviceCount = 0;
    let trackedCount = 0;
    let lowCount = 0;
    let outCount = 0;
    let stockValue = 0;
    ws.items.forEach((it) => {
      if (it.ItemType === "Service") { serviceCount += 1; return; }
      goodsCount += 1;
      if (String(it.TrackStock || "Yes").toLowerCase() === "no") return;
      trackedCount += 1;
      if (it.CurrentStock <= 0) outCount += 1;
      else if (it.CurrentStock <= it.MinStockAlert) lowCount += 1;
      const valRate = it.PurchaseRate > 0 ? it.PurchaseRate : it.SaleRate;
      stockValue = round2(stockValue + Math.max(0, it.CurrentStock) * valRate);
    });
    return { total: ws.items.length, goodsCount, trackedCount, serviceCount, lowCount, outCount, stockValue };
  }

  function getStockPillHtml(it) {
    if (!it) return "";
    if (it.ItemType === "Service") return `<span class="stock-pill svc">Service</span>`;
    if (!isInventoryEnabled()) return "";
    if (String(it.TrackStock || "Yes").toLowerCase() === "no") return `<span class="stock-pill cat">Catalog Only</span>`;
    const qtyStr = Number.isInteger(it.CurrentStock) ? String(it.CurrentStock) : it.CurrentStock.toFixed(2);
    if (it.CurrentStock <= 0) return `<span class="stock-pill out">${esc(qtyStr)} ${esc(it.Unit)} &bull; Out</span>`;
    if (it.CurrentStock <= it.MinStockAlert) return `<span class="stock-pill low">${esc(qtyStr)} ${esc(it.Unit)} &bull; Low</span>`;
    return `<span class="stock-pill ok">${esc(qtyStr)} ${esc(it.Unit)}</span>`;
  }

  function applyStockSync(stockSync) {
    if (!stockSync || typeof stockSync !== "object") return;
    if (Array.isArray(stockSync.updatedItems)) {
      stockSync.updatedItems.forEach(upsertItemInState);
    }
    if (Array.isArray(stockSync.removedMovementIds) && stockSync.removedMovementIds.length) {
      const remSet = new Set(stockSync.removedMovementIds.map(normId));
      ws.stockMovements = ws.stockMovements.filter((m) => !remSet.has(normId(m.MovementID)));
    }
    if (Array.isArray(stockSync.addedMovements)) {
      stockSync.addedMovements.forEach((rawM) => {
        const m = normalizeStockMovement(rawM);
        if (!m.MovementID) { ws.stockMovements.push(m); return; }
        const idx = ws.stockMovements.findIndex((x) => x.MovementID === m.MovementID);
        if (idx >= 0) ws.stockMovements[idx] = m;
        else ws.stockMovements.push(m);
      });
    }
    persistWorkspaceCache();
    if (ws.currentTab === "dashboard" || (ws.currentTab === "bills" && ws.billsViewTab === "stock")) {
      renderActiveView();
    }
  }

  function renderSaleQtyStockHint(it, idx) {
    const cat = it && it.itemId ? findCatalogItemById(it.itemId) : null;
    if (!cat || !isItemStockTracked(cat)) return `<div class="qty-stock-hint hidden" data-qty-stock-hint="${idx}"></div>`;
    const qty = Math.max(0, toNum(it.qty));
    const avail = round2(cat.CurrentStock);
    const availTxt = Number.isInteger(avail) ? String(avail) : avail.toFixed(2);
    if (avail <= 0 || qty > avail) {
      return `<div class="qty-stock-hint ${avail <= 0 ? "out" : "warn"}" data-qty-stock-hint="${idx}">Avail: ${esc(availTxt)} ${esc(cat.Unit)} · Low/Negative stock warning (Bill save ho jayega)</div>`;
    }
    return `<div class="qty-stock-hint" data-qty-stock-hint="${idx}">Available: ${esc(availTxt)} ${esc(cat.Unit)}</div>`;
  }

  function attachCatalogPickers(container, itemsArr, fieldAttr, opts = {}) {
    const rateMode = opts.rateMode === "purchase" ? "purchase" : "sale";
    const gst = isGSTMode();
    container.querySelectorAll(`[${fieldAttr}="name"]`).forEach((inp) => {
      const idx = Number(inp.dataset.idx);
      const card = inp.closest(".bi-card");
      if (!card || inp.parentElement.classList.contains("cat-combo")) return;

      const wrap = document.createElement("div");
      wrap.className = "cat-combo";
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(inp);
      const drop = document.createElement("div");
      drop.className = "cat-dropdown hidden";
      wrap.appendChild(drop);

      const renderDrop = (qRaw) => {
        if (!ws.items.length) { drop.classList.add("hidden"); return; }
        const q = String(qRaw || "").trim().toLowerCase();
        const hits = ws.items.filter((ci) => {
          if (!q) return true;
          return (
            ci.Name.toLowerCase().includes(q) ||
            ci.SKU.toLowerCase().includes(q) ||
            ci.Category.toLowerCase().includes(q) ||
            ci.HSN.toLowerCase().includes(q)
          );
        }).slice(0, 25);
        if (!hits.length) { drop.classList.add("hidden"); return; }
        drop.innerHTML = hits.map((ci) => {
          const dispRate = rateMode === "purchase" ? ci.PurchaseRate : ci.SaleRate;
          const invOn = isInventoryEnabled();
          let badgeHtml = "";
          if (ci.ItemType === "Service") {
            badgeHtml = `<span class="stock-pill svc" style="font-size:10px;padding:1px 6px;">Service</span>`;
          } else if (invOn && String(ci.TrackStock || "Yes").toLowerCase() === "no") {
            badgeHtml = `<span class="stock-pill cat" style="font-size:10px;padding:1px 6px;">Catalog Only</span>`;
          } else if (invOn) {
            const badgeCls = ci.CurrentStock <= 0 ? "out" : ci.CurrentStock <= ci.MinStockAlert ? "low" : "ok";
            const stockLbl = `Stock: ${Number.isInteger(ci.CurrentStock) ? ci.CurrentStock : ci.CurrentStock.toFixed(2)} ${ci.Unit}`;
            badgeHtml = `<span class="stock-pill ${badgeCls}" style="font-size:10px;padding:1px 6px;">${esc(stockLbl)}</span>`;
          }
          return `
            <button type="button" class="cat-opt" data-cat-pick="${esc(ci.ItemID)}">
              <div style="min-width:0;flex:1;">
                <strong>${esc(ci.Name)}</strong>
                <small>${[ci.SKU, ci.Category, gst && ci.HSN ? `HSN ${ci.HSN}` : ""].filter(Boolean).join(" · ") || "&nbsp;"}</small>
              </div>
              <div style="text-align:right;flex:0 0 auto;">
                ${badgeHtml}
                <div style="font-size:12px;font-weight:800;color:#0F172A;margin-top:2px;">${esc(fmtINR(dispRate))}</div>
              </div>
            </button>`;
        }).join("");
        drop.querySelectorAll("[data-cat-pick]").forEach((btn) => {
          btn.addEventListener("mousedown", (ev) => ev.preventDefault());
          btn.addEventListener("click", () => {
            const ci = findCatalogItemById(btn.dataset.catPick);
            const target = itemsArr[idx];
            if (!ci || !target) return;
            target.itemId = ci.ItemID;
            target.name = ci.Name;
            const upperU = String(ci.Unit || "NOS").toUpperCase();
            if (UNIT_PRESETS.includes(upperU)) {
              target.unit = upperU; target.unitMode = ""; target.customUnit = "";
            } else {
              target.unit = upperU; target.unitMode = "OTHER"; target.customUnit = upperU;
            }
            if (gst) {
              if (ci.HSN) target.hsn = ci.HSN;
              target.gstRate = String(ci.GSTRate ?? 5);
            }
            const pickRate = rateMode === "purchase" ? ci.PurchaseRate : ci.SaleRate;
            if (pickRate > 0) target.rate = String(pickRate);
            const cm = parseItemMeta(ci.ItemMeta || ci.ItemMetaJSON);
            target.meta = { ...cm };
            if (cm.designNo) target.designNo = cm.designNo;
            if (cm.color || cm.cut) target.color = [cm.color, cm.cut].filter(Boolean).join(" · ");
            if (cm.mrp) target.mrp = String(cm.mrp);
            if (cm.batchNo || cm.expiryDate) target.batchNo = [cm.batchNo, cm.expiryDate ? fmtDate(cm.expiryDate) : ""].filter(Boolean).join(" / ");
            if (cm.warrantyMonths) target.warrantyMonths = String(cm.warrantyMonths);
            if (cm.size || cm.finish || cm.lotNo) {
              target.metaNote = [cm.size, cm.finish, cm.lotNo ? `Lot ${cm.lotNo}` : ""].filter(Boolean).join(" · ");
            }
            card.dataset.itemId = ci.ItemID;
            drop.classList.add("hidden");
            if (typeof opts.onSelect === "function") opts.onSelect(idx, ci);
          });
        });
        drop.classList.remove("hidden");
      };

      inp.setAttribute("autocomplete", "off");
      inp.addEventListener("focus", () => renderDrop(inp.value));
      inp.addEventListener("input", () => {
        const target = itemsArr[idx];
        if (target && target.itemId) {
          const prev = findCatalogItemById(target.itemId);
          if (!prev || prev.Name.toLowerCase() !== inp.value.trim().toLowerCase()) {
            target.itemId = "";
            card.dataset.itemId = "";
            const hint = card.querySelector(`[data-qty-stock-hint="${idx}"]`);
            if (hint) { hint.className = "qty-stock-hint hidden"; hint.textContent = ""; }
          }
        }
        renderDrop(inp.value);
      });
      inp.addEventListener("blur", () => {
        setTimeout(() => drop.classList.add("hidden"), 180);
      });
    });
  }

  function normalizeExpense(raw) {
    if (!raw || typeof raw !== "object") raw = {};
    const gst = isGSTMode();
    const taxable = cleanZero(raw.TaxableAmount ?? raw.taxableAmount ?? raw.Amount ?? raw.amount ?? raw.GrandTotal ?? 0);
    const gstRate = gst ? Math.max(0, toNum(raw.GSTRate ?? raw.gstRate ?? 0)) : 0;
    const gstAmt = gst ? cleanZero(raw.GSTAmount ?? raw.gstAmount ?? round2((taxable * gstRate) / 100)) : 0;
    const rawGrand = cleanZero(raw.GrandTotal ?? raw.grandTotal ?? 0);
    const grandTotal = rawGrand > 0 ? rawGrand : round2(taxable + gstAmt);
    return {
      ExpenseID: normId(raw.ExpenseID || raw.expenseId || raw.ExpenseNo || raw.id),
      ExpenseNo: String(raw.ExpenseNo || raw.expenseNo || "").trim(),
      ExpenseDate: parseDateISO(raw.ExpenseDate || raw.expenseDate) || getTodayISO(),
      Category: String(raw.Category || raw.category || "Other").trim() || "Other",
      Title: String(raw.Title || raw.title || "").trim(),
      PaidTo: String(raw.PaidTo || raw.paidTo || "").trim(),
      PaymentMode: String(raw.PaymentMode || raw.paymentMode || "Cash").trim() || "Cash",
      Amount: gst ? taxable : grandTotal,
      TaxableAmount: taxable,
      GSTRate: gstRate,
      GSTAmount: gstAmt,
      GrandTotal: grandTotal,
      VendorGSTIN: gst ? String(raw.VendorGSTIN || raw.vendorGstin || "").trim().toUpperCase() : "",
      ReferenceNo: String(raw.ReferenceNo || raw.referenceNo || "").trim(),
      Notes: String(raw.Notes || raw.notes || "").trim()
    };
  }

  function parseJVEntries(jv) {
    if (!jv) return [];
    let rawArr = [];
    if (Array.isArray(jv)) {
      rawArr = jv;
    } else if (typeof jv === "string") {
      try { const p = JSON.parse(jv); if (Array.isArray(p)) rawArr = p; } catch (_e) { return []; }
    } else if (typeof jv === "object") {
      const src = jv.EntriesJSON ?? jv.entriesJSON ?? jv.entries ?? [];
      if (Array.isArray(src)) rawArr = src;
      else if (typeof src === "string" && src.trim()) {
        try { const p = JSON.parse(src); if (Array.isArray(p)) rawArr = p; } catch (_e) { return []; }
      }
    }
    return rawArr
      .filter((e) => e && typeof e === "object")
      .map((e) => {
        const sideRaw = String(e.side || e.Side || "Dr").trim().toLowerCase();
        const atRaw = String(e.accountType || e.AccountType || "Other").trim();
        const matchedType = JV_ACCOUNT_TYPES.find((t) => t.toLowerCase() === atRaw.toLowerCase()) || atRaw || "Other";
        return {
          side: sideRaw === "cr" || sideRaw === "credit" ? "Cr" : "Dr",
          accountType: matchedType,
          accountId: normId(e.accountId || e.AccountID || ""),
          accountName: String(e.accountName || e.AccountName || "").trim(),
          amount: Math.max(0, round2(toNum(e.amount ?? e.Amount ?? 0))),
          lineNote: String(e.lineNote || e.LineNote || "").trim()
        };
      });
  }

  function normalizeJV(raw) {
    if (!raw || typeof raw !== "object") raw = {};
    const entries = parseJVEntries(raw);
    const drSum = round2(entries.filter((e) => e.side === "Dr").reduce((s, e) => s + toNum(e.amount), 0));
    const crSum = round2(entries.filter((e) => e.side === "Cr").reduce((s, e) => s + toNum(e.amount), 0));
    const totalAmt = cleanZero(raw.TotalAmount ?? raw.totalAmount ?? Math.max(drSum, crSum));
    return {
      VoucherID: normId(raw.VoucherID || raw.voucherId || raw.VoucherNo || raw.id),
      VoucherNo: String(raw.VoucherNo || raw.voucherNo || "").trim(),
      VoucherDate: parseDateISO(raw.VoucherDate || raw.voucherDate) || getTodayISO(),
      JVType: String(raw.JVType || raw.jvType || "Adjustment").trim() || "Adjustment",
      ReferenceBillNo: String(raw.ReferenceBillNo || raw.referenceBillNo || "").trim(),
      Narration: String(raw.Narration || raw.narration || "").trim(),
      TotalAmount: totalAmt,
      EntriesJSON: entries
    };
  }

  function upsertExpenseInState(raw) {
    const e = normalizeExpense(raw);
    if (!e.ExpenseID) return e;
    const idx = ws.expenses.findIndex((x) => x.ExpenseID === e.ExpenseID);
    if (idx >= 0) ws.expenses[idx] = { ...ws.expenses[idx], ...e };
    else ws.expenses.push(e);
    return e;
  }

  function upsertJVInState(raw) {
    const jv = normalizeJV(raw);
    if (!jv.VoucherID) return jv;
    const idx = ws.journalVouchers.findIndex((x) => x.VoucherID === jv.VoucherID);
    if (idx >= 0) ws.journalVouchers[idx] = { ...ws.journalVouchers[idx], ...jv };
    else ws.journalVouchers.push(jv);
    return jv;
  }

  function getNextExpensePreview() {
    const gst = isGSTMode();
    const yr = String(new Date().getFullYear()).slice(-2);
    const prefix = String(ws.settings.ExpensePrefix || (gst ? `EXP${yr}-` : "EXP-"));
    const nextNo = Math.max(1, Math.floor(toNum(ws.settings.NextExpenseNo) || 1));
    return `${prefix}${String(nextNo).padStart(3, "0")}`;
  }

  function getNextJVPreview() {
    const gst = isGSTMode();
    const yr = String(new Date().getFullYear()).slice(-2);
    const prefix = String(ws.settings.JVPrefix || (gst ? `JV${yr}-` : "JV-"));
    const nextNo = Math.max(1, Math.floor(toNum(ws.settings.NextJVNo) || 1));
    return `${prefix}${String(nextNo).padStart(3, "0")}`;
  }

  function describeOppositeJVAccounts(entries, selfIdx) {
    const self = entries[selfIdx];
    const opp = entries.filter((e, i) => i !== selfIdx && e.side !== self.side);
    const list = opp.length ? opp : entries.filter((_e, i) => i !== selfIdx);
    return list.map((e) => `${e.side}: ${e.accountName || e.accountType}`).join(", ");
  }

  function computeProfitSummary() {
    const directExpenses = round2(ws.expenses.reduce((s, e) => s + toNum(e.GrandTotal), 0));
    let jvExpDr = 0;
    let jvExpCr = 0;
    ws.journalVouchers.forEach((jv) => {
      parseJVEntries(jv).forEach((e) => {
        if (e.accountType === "Expense" && e.amount > 0.004) {
          if (e.side === "Dr") jvExpDr = round2(jvExpDr + e.amount);
          else jvExpCr = round2(jvExpCr + e.amount);
        }
      });
    });
    const jvExpenses = round2(jvExpDr - jvExpCr);
    const totalExpenses = round2(directExpenses + jvExpenses);

    const grossSales = round2(ws.bills.reduce((s, b) => s + toNum(b.GrandTotal), 0));
    const salesCN = round2(ws.notes.filter((n) => n.NoteType === "Credit").reduce((s, n) => s + toNum(n.GrandTotal), 0));
    const salesDN = round2(ws.notes.filter((n) => n.NoteType === "Debit").reduce((s, n) => s + toNum(n.GrandTotal), 0));
    const netSales = round2(grossSales - salesCN + salesDN);

    const grossPur = round2(ws.purchases.reduce((s, p) => s + toNum(p.GrandTotal), 0));
    const purRetDN = round2(ws.purchaseNotes.filter((n) => n.NoteType === "Debit").reduce((s, n) => s + toNum(n.GrandTotal), 0));
    const purChgCN = round2(ws.purchaseNotes.filter((n) => n.NoteType === "Credit").reduce((s, n) => s + toNum(n.GrandTotal), 0));
    const netPurchases = round2(grossPur - purRetDN + purChgCN);

    const roughProfit = round2(netSales - netPurchases - totalExpenses);
    return { directExpenses, jvExpenses, totalExpenses, netSales, netPurchases, roughProfit };
  }

  function findSupplierById(id) {
    const nid = normId(id);
    return ws.suppliers.find((s) => s.SupplierID === nid) || null;
  }

  function upsertSupplierInState(raw) {
    const s = normalizeSupplier(raw);
    if (!s.SupplierID) return s;
    const idx = ws.suppliers.findIndex((x) => x.SupplierID === s.SupplierID);
    if (idx >= 0) ws.suppliers[idx] = { ...ws.suppliers[idx], ...s };
    else ws.suppliers.push(s);
    return s;
  }

  function upsertPurchaseInState(raw) {
    const p = normalizePurchase(raw);
    if (!p.PurchaseID) return p;
    const idx = ws.purchases.findIndex((x) => x.PurchaseID === p.PurchaseID);
    if (idx >= 0) ws.purchases[idx] = { ...ws.purchases[idx], ...p };
    else ws.purchases.push(p);
    return p;
  }

  function upsertPurchasePaymentInState(raw) {
    const pay = normalizePurchasePayment(raw);
    if (!pay.PaymentID) return pay;
    const idx = ws.purchasePayments.findIndex((x) => x.PaymentID === pay.PaymentID);
    if (idx >= 0) ws.purchasePayments[idx] = { ...ws.purchasePayments[idx], ...pay };
    else ws.purchasePayments.push(pay);
    return pay;
  }

  function upsertPurchaseNoteInState(raw) {
    const n = normalizePurchaseNote(raw);
    if (!n.NoteID) return n;
    const idx = ws.purchaseNotes.findIndex((x) => x.NoteID === n.NoteID);
    if (idx >= 0) ws.purchaseNotes[idx] = { ...ws.purchaseNotes[idx], ...n };
    else ws.purchaseNotes.push(n);
    return n;
  }

  function getEffectivePurchaseAllocations(payment) {
    if (!payment) return [];
    const rawStr = typeof payment.AllocationsJSON === "string" ? payment.AllocationsJSON.trim() : "";
    if (rawStr !== "") {
      try {
        const arr = JSON.parse(rawStr);
        if (Array.isArray(arr)) {
          return arr
            .map((a) => ({
              purchaseId: normId(a.purchaseId || a.PurchaseID || ""),
              purchaseNo: String(a.purchaseNo || a.PurchaseNo || "").trim(),
              amount: cleanZero(a.amount ?? a.Amount ?? 0)
            }))
            .filter((a) => a.amount > 0.004 && (a.purchaseId || a.purchaseNo));
        }
      } catch (_e) {}
      return [];
    }
    // Legacy fallback ONLY when AllocationsJSON is completely empty
    const ref = String(payment.ReferenceBillNo || "").trim().toLowerCase();
    if (!ref) return [];
    const matchPur = ws.purchases.find(
      (p) =>
        p.SupplierID === payment.SupplierID &&
        (String(p.PurchaseNo || "").trim().toLowerCase() === ref ||
          String(p.SupplierBillNo || "").trim().toLowerCase() === ref)
    );
    if (!matchPur) return [];
    return [
      {
        purchaseId: matchPur.PurchaseID,
        purchaseNo: matchPur.PurchaseNo,
        amount: Math.min(cleanZero(payment.Amount), cleanZero(matchPur.GrandTotal))
      }
    ];
  }

  function getPurchasePaymentUnadjusted(payment) {
    if (!payment) return 0;
    const allocSum = getEffectivePurchaseAllocations(payment).reduce((s, a) => s + toNum(a.amount), 0);
    return Math.max(0, round2(toNum(payment.Amount) - allocSum));
  }

  function getReturnNoteTotalForPurchase(purchase) {
    if (!purchase || !purchase.PurchaseID) return 0;
    const targetId = normId(purchase.PurchaseID);
    return round2(
      ws.purchaseNotes
        .filter((n) => n.NoteType === "Debit" && normId(n.OriginalPurchaseID) === targetId)
        .reduce((s, n) => s + toNum(n.GrandTotal), 0)
    );
  }

  function getPurchasePaymentSummary(purchase, excludePaymentId = null) {
    if (!purchase) return { paidAmount: 0, returnNoteAmount: 0, settledTotal: 0, balanceDue: 0, status: "Unpaid" };
    const targetId = normId(purchase.PurchaseID);
    const targetNo = String(purchase.PurchaseNo || "").trim().toLowerCase();
    const excludeId = excludePaymentId ? normId(excludePaymentId) : "";

    let paidFromPayments = 0;
    ws.purchasePayments.forEach((pay) => {
      if (excludeId && normId(pay.PaymentID) === excludeId) return;
      getEffectivePurchaseAllocations(pay).forEach((a) => {
        const matchById = targetId && a.purchaseId && a.purchaseId === targetId;
        const matchByNo = !a.purchaseId && targetNo && String(a.purchaseNo || "").trim().toLowerCase() === targetNo;
        if (matchById || matchByNo) paidFromPayments += toNum(a.amount);
      });
    });

    const grandTotal = round2(toNum(purchase.GrandTotal));
    const paidAmount = round2(paidFromPayments);
    const returnNoteAmount = getReturnNoteTotalForPurchase(purchase);
    const settledTotal = round2(paidAmount + returnNoteAmount);
    const balanceDue = Math.max(0, round2(grandTotal - settledTotal));
    const status = grandTotal > 0 && balanceDue <= 0.01 ? "Paid" : settledTotal > 0.01 ? "Partial" : "Unpaid";
    return { paidAmount, returnNoteAmount, settledTotal, balanceDue, status };
  }

  function getSupplierPayableMap() {
    const map = new Map();
    ws.suppliers.forEach((s) => {
      map.set(s.SupplierID, {
        opening: cleanZero(s.OpeningBalance),
        purchased: 0,
        charges: 0,
        returns: 0,
        paidOut: 0,
        jvCr: 0,
        jvDr: 0,
        payable: cleanZero(s.OpeningBalance)
      });
    });
    ws.purchases.forEach((p) => {
      const rec = map.get(p.SupplierID);
      if (rec) rec.purchased = round2(rec.purchased + toNum(p.GrandTotal));
    });
    ws.purchaseNotes.forEach((n) => {
      const rec = map.get(n.SupplierID);
      if (!rec) return;
      if (n.NoteType === "Debit") rec.returns = round2(rec.returns + toNum(n.GrandTotal));
      else rec.charges = round2(rec.charges + toNum(n.GrandTotal));
    });
    ws.purchasePayments.forEach((pay) => {
      const rec = map.get(pay.SupplierID);
      if (rec) rec.paidOut = round2(rec.paidOut + toNum(pay.Amount));
    });
    ws.journalVouchers.forEach((jv) => {
      parseJVEntries(jv).forEach((e) => {
        if (e.accountType !== "Supplier" || e.amount <= 0.004) return;
        const rec = map.get(normId(e.accountId));
        if (!rec) return;
        if (e.side === "Cr") rec.jvCr = round2(rec.jvCr + e.amount);
        else rec.jvDr = round2(rec.jvDr + e.amount);
      });
    });
    map.forEach((rec) => {
      rec.payable = round2(rec.opening + rec.purchased + rec.charges + rec.jvCr - rec.returns - rec.paidOut - rec.jvDr);
    });
    return map;
  }

  function buildSupplierLedger(supplierId) {
    const supplier = findSupplierById(supplierId);
    if (!supplier) return null;
    const purchases = ws.purchases.filter((p) => p.SupplierID === supplier.SupplierID);
    const payments = ws.purchasePayments.filter((p) => p.SupplierID === supplier.SupplierID);
    const notes = ws.purchaseNotes.filter((n) => n.SupplierID === supplier.SupplierID);

    const openingBalance = cleanZero(supplier.OpeningBalance);
    const totalPurchased = round2(purchases.reduce((s, p) => s + toNum(p.GrandTotal), 0));
    const totalPurchaseReturns = round2(notes.filter((n) => n.NoteType === "Debit").reduce((s, n) => s + toNum(n.GrandTotal), 0));
    const totalExtraCharges = round2(notes.filter((n) => n.NoteType === "Credit").reduce((s, n) => s + toNum(n.GrandTotal), 0));
    const totalPaidOut = round2(payments.reduce((s, p) => s + toNum(p.Amount), 0));
    let jvSupplierCr = 0;
    let jvSupplierDr = 0;

    const events = [];
    purchases.forEach((p) => {
      const sum = getPurchasePaymentSummary(p);
      events.push({
        type: "purchase",
        date: p.PurchaseDate,
        sortKey: `${p.PurchaseDate}_1_${p.PurchaseNo}`,
        title: `Purchase: ${p.PurchaseNo}${p.SupplierBillNo ? ` (Sup Bill: ${p.SupplierBillNo})` : ""}`,
        subtitle: `Status: ${sum.status}${sum.returnNoteAmount > 0.01 ? ` · Ret: -${fmtINR(sum.returnNoteAmount)}` : ""}`,
        debit: toNum(p.GrandTotal), // Payable +
        credit: 0,
        ref: p
      });
    });
    notes.forEach((n) => {
      const isRet = n.NoteType === "Debit";
      events.push({
        type: isRet ? "purchase-return" : "purchase-charge",
        date: n.NoteDate,
        sortKey: `${n.NoteDate}_2_${n.NoteNo}`,
        title: `${isRet ? "DN / Return" : "CN / Charge"}: ${n.NoteNo}`,
        subtitle: `${n.OriginalPurchaseNo ? `Against ${n.OriginalPurchaseNo}` : "General"}${n.Reason ? ` · ${n.Reason}` : ""}`,
        debit: isRet ? 0 : toNum(n.GrandTotal),
        credit: isRet ? toNum(n.GrandTotal) : 0,
        ref: n
      });
    });
    payments.forEach((pay) => {
      const allocs = getEffectivePurchaseAllocations(pay);
      const unadj = getPurchasePaymentUnadjusted(pay);
      const adjTxt = allocs.length ? `Adjusted: ${allocs.map((a) => `${a.purchaseNo || a.purchaseId} (${fmtINR(a.amount)})`).join(", ")}` : "";
      events.push({
        type: "purchase-payment",
        date: pay.PaymentDate,
        sortKey: `${pay.PaymentDate}_3_${pay.PaymentID}`,
        title: `Paid Out (${pay.Mode || "Cash"})`,
        subtitle: [adjTxt, pay.Note].filter(Boolean).join(" · ") || (unadj > 0.01 ? "Advance Paid" : ""),
        debit: 0,
        credit: toNum(pay.Amount),
        ref: pay
      });
    });
    ws.journalVouchers.forEach((jv) => {
      const entries = parseJVEntries(jv);
      entries.forEach((e, idx) => {
        if (e.accountType !== "Supplier" || normId(e.accountId) !== supplier.SupplierID || e.amount <= 0.004) return;
        const isCr = e.side === "Cr"; // Cr increases payable, Dr reduces payable
        if (isCr) jvSupplierCr = round2(jvSupplierCr + e.amount);
        else jvSupplierDr = round2(jvSupplierDr + e.amount);
        const oppTxt = describeOppositeJVAccounts(entries, idx);
        events.push({
          type: "jv",
          jvSide: e.side,
          date: jv.VoucherDate,
          sortKey: `${jv.VoucherDate}_4_${jv.VoucherNo || jv.VoucherID}_${idx}`,
          title: `JV ${jv.VoucherNo || ""} (${isCr ? "Cr +" : "Dr -"})`,
          subtitle: [oppTxt, e.lineNote, jv.Narration].filter(Boolean).join(" · "),
          debit: isCr ? e.amount : 0,
          credit: isCr ? 0 : e.amount,
          ref: jv
        });
      });
    });

    const netPayable = round2(openingBalance + totalPurchased + totalExtraCharges + jvSupplierCr - totalPurchaseReturns - totalPaidOut - jvSupplierDr);

    events.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    let running = openingBalance;
    const timeline = [];
    if (Math.abs(openingBalance) >= 0.005) {
      timeline.push({ type: "opening", date: "", title: "Opening Balance", subtitle: openingBalance > 0 ? "Payable brought forward" : "Advance brought forward", debit: openingBalance > 0 ? openingBalance : 0, credit: openingBalance < 0 ? Math.abs(openingBalance) : 0, runningBalance: running });
    }
    events.forEach((ev) => {
      running = round2(running + ev.debit - ev.credit);
      timeline.push({ ...ev, runningBalance: running });
    });

    return { supplier, openingBalance, totalPurchased, totalExtraCharges, totalPurchaseReturns, totalPaidOut, jvSupplierCr, jvSupplierDr, netPayable, timeline };
  }

  function getNextPurchasePreview() {
    const gst = isGSTMode();
    const yr = String(new Date().getFullYear()).slice(-2);
    const prefix = String(ws.settings.PurchasePrefix || (gst ? `PUR${yr}-` : "PUR-"));
    const nextNo = Math.max(1, Math.floor(toNum(ws.settings.NextPurchaseNo) || 1));
    return `${prefix}${String(nextNo).padStart(3, "0")}`;
  }

  function getNextPurchaseNotePreview(noteType) {
    const gst = isGSTMode();
    const yr = String(new Date().getFullYear()).slice(-2);
    const isCharge = noteType === "Credit";
    const prefix = isCharge
      ? String(ws.settings.PurchaseCNPrefix || (gst ? `PCN${yr}-` : "PCN-"))
      : String(ws.settings.PurchaseDNPrefix || (gst ? `PRN${yr}-` : "PRN-"));
    const nextNo = Math.max(1, Math.floor(toNum(isCharge ? ws.settings.NextPurchaseCNNo : ws.settings.NextPurchaseDNNo) || 1));
    return `${prefix}${String(nextNo).padStart(3, "0")}`;
  }

  function computeGstTaxSummary(monthPrefix) {
    const sumTax = (arr) => arr.reduce((s, r) => s + toNum(r.CGST) + toNum(r.SGST) + toNum(r.IGST), 0);
    const salesTax = sumTax(ws.bills.filter((b) => String(b.BillDate).startsWith(monthPrefix)));
    const salesCnTax = sumTax(ws.notes.filter((n) => n.NoteType === "Credit" && String(n.NoteDate).startsWith(monthPrefix)));
    const salesDnTax = sumTax(ws.notes.filter((n) => n.NoteType === "Debit" && String(n.NoteDate).startsWith(monthPrefix)));
    const outputGst = round2(salesTax - salesCnTax + salesDnTax);

    const purTax = sumTax(ws.purchases.filter((p) => String(p.PurchaseDate).startsWith(monthPrefix)));
    const purRetTax = sumTax(ws.purchaseNotes.filter((n) => n.NoteType === "Debit" && String(n.NoteDate).startsWith(monthPrefix)));
    const purChgTax = sumTax(ws.purchaseNotes.filter((n) => n.NoteType === "Credit" && String(n.NoteDate).startsWith(monthPrefix)));
    const expensesGst = round2(
      ws.expenses
        .filter((e) => String(e.ExpenseDate).startsWith(monthPrefix))
        .reduce((s, e) => s + toNum(e.GSTAmount), 0)
    );
    const inputGst = round2(purTax - purRetTax + purChgTax + expensesGst);
    const netPayable = round2(outputGst - inputGst);
    return { outputGst, inputGst, expensesGst, netPayable };
  }

  function sortPurchasesNewestFirst(list) {
    return [...list].sort((a, b) => {
      const d = String(b.PurchaseDate).localeCompare(String(a.PurchaseDate));
      if (d !== 0) return d;
      return String(b.PurchaseNo || b.PurchaseID).localeCompare(String(a.PurchaseNo || a.PurchaseID));
    });
  }

  /* ---------------------------------------------------------
     LEDGER & OUTSTANDING CALCULATIONS (NO DOUBLE COUNTING!)
     Formula:
     Net Outstanding = OpeningBalance + Sum(bills.GrandTotal) - Sum(payments.Amount)
     --------------------------------------------------------- */
  function findPartyById(id) {
    const nid = normId(id);
    return ws.parties.find((p) => p.PartyID === nid) || null;
  }

  function getPartyOutstandingMap() {
    const map = new Map();
    ws.parties.forEach((p) => {
      map.set(p.PartyID, {
        opening: cleanZero(p.OpeningBalance),
        billed: 0,
        debitNotes: 0,
        creditNotes: 0,
        paid: 0,
        jvDr: 0,
        jvCr: 0,
        outstanding: 0
      });
    });
    ws.bills.forEach((b) => {
      const rec = map.get(b.PartyID);
      if (rec) rec.billed = round2(rec.billed + toNum(b.GrandTotal));
    });
    ws.notes.forEach((n) => {
      const rec = map.get(n.PartyID);
      if (!rec) return;
      if (n.NoteType === "Debit") rec.debitNotes = round2(rec.debitNotes + toNum(n.GrandTotal));
      else rec.creditNotes = round2(rec.creditNotes + toNum(n.GrandTotal));
    });
    ws.payments.forEach((pay) => {
      const rec = map.get(pay.PartyID);
      if (rec) rec.paid = round2(rec.paid + toNum(pay.Amount));
    });
    ws.journalVouchers.forEach((jv) => {
      parseJVEntries(jv).forEach((e) => {
        if (e.accountType !== "Customer" || e.amount <= 0.004) return;
        const rec = map.get(normId(e.accountId));
        if (!rec) return;
        if (e.side === "Dr") rec.jvDr = round2(rec.jvDr + e.amount);
        else rec.jvCr = round2(rec.jvCr + e.amount);
      });
    });
    map.forEach((rec) => {
      rec.outstanding = cleanZero(rec.opening + rec.billed + rec.debitNotes + rec.jvDr - rec.creditNotes - rec.paid - rec.jvCr);
    });
    return map;
  }

  function buildPartyLedger(partyId) {
    const party = findPartyById(partyId);
    if (!party) return null;
    const openingBalance = cleanZero(party.OpeningBalance);
    const partyBills = ws.bills.filter((b) => b.PartyID === party.PartyID);
    const partyPayments = ws.payments.filter((pay) => pay.PartyID === party.PartyID);
    const partyNotes = ws.notes.filter((n) => n.PartyID === party.PartyID);

    const totalBilled = round2(partyBills.reduce((s, b) => s + toNum(b.GrandTotal), 0));
    const totalDebitNotes = round2(
      partyNotes.filter((n) => n.NoteType === "Debit").reduce((s, n) => s + toNum(n.GrandTotal), 0)
    );
    const totalCreditNotes = round2(
      partyNotes.filter((n) => n.NoteType === "Credit").reduce((s, n) => s + toNum(n.GrandTotal), 0)
    );
    const totalPaid = round2(partyPayments.reduce((s, p) => s + toNum(p.Amount), 0));
    let jvCustomerDr = 0;
    let jvCustomerCr = 0;

    const events = [];
    partyBills.forEach((bill, idx) => {
      events.push({
        type: "bill",
        date: bill.BillDate || "1970-01-01",
        sortOrder: 1,
        tieBreak: bill.BillNo || bill.BillID || String(idx),
        title: `Bill ${bill.BillNo || ""}`,
        subtitle: [getBillPaymentSummary(bill).status, bill.Notes].filter(Boolean).join(" · "),
        debit: round2(bill.GrandTotal),
        credit: 0,
        raw: bill
      });
    });
    partyNotes.forEach((note, idx) => {
      const isDebit = note.NoteType === "Debit";
      const subParts = [
        note.OriginalBillNo ? `Against ${note.OriginalBillNo}` : "",
        note.Reason || "",
        note.Notes || ""
      ].filter(Boolean);
      events.push({
        type: isDebit ? "debit-note" : "credit-note",
        date: note.NoteDate || "1970-01-01",
        sortOrder: isDebit ? 1.5 : 2.5,
        tieBreak: note.NoteNo || note.NoteID || String(idx),
        title: `${isDebit ? "Debit Note" : "Credit Note"} ${note.NoteNo || ""}`,
        subtitle: subParts.join(" · "),
        debit: isDebit ? round2(note.GrandTotal) : 0,
        credit: isDebit ? 0 : round2(note.GrandTotal),
        raw: note
      });
    });
    partyPayments.forEach((pay, idx) => {
      events.push({
        type: "payment",
        date: pay.PaymentDate || "1970-01-01",
        sortOrder: 2,
        tieBreak: pay.PaymentID || String(idx),
        title: "Payment Received",
        subtitle: [pay.Mode, pay.ReferenceBillNo ? `Ref: ${pay.ReferenceBillNo}` : "", pay.Note]
          .filter(Boolean)
          .join(" · "),
        debit: 0,
        credit: round2(pay.Amount),
        raw: pay
      });
    });
    ws.journalVouchers.forEach((jv, jIdx) => {
      const entries = parseJVEntries(jv);
      entries.forEach((e, idx) => {
        if (e.accountType !== "Customer" || normId(e.accountId) !== party.PartyID || e.amount <= 0.004) return;
        const isDr = e.side === "Dr"; // Dr increases udhaar, Cr reduces udhaar
        if (isDr) jvCustomerDr = round2(jvCustomerDr + e.amount);
        else jvCustomerCr = round2(jvCustomerCr + e.amount);
        const oppTxt = describeOppositeJVAccounts(entries, idx);
        events.push({
          type: "jv",
          jvSide: e.side,
          date: jv.VoucherDate || "1970-01-01",
          sortOrder: 2.8,
          tieBreak: `${jv.VoucherNo || jv.VoucherID || jIdx}_${idx}`,
          title: `JV ${jv.VoucherNo || ""} (${isDr ? "Dr +" : "Cr -"})`,
          subtitle: [oppTxt, e.lineNote, jv.Narration].filter(Boolean).join(" · "),
          debit: isDr ? e.amount : 0,
          credit: isDr ? 0 : e.amount,
          raw: jv
        });
      });
    });

    const outstanding = cleanZero(
      openingBalance + totalBilled + totalDebitNotes + jvCustomerDr - totalCreditNotes - totalPaid - jvCustomerCr
    );
    events.sort((a, b) => {
      const d = String(a.date).localeCompare(String(b.date));
      if (d !== 0) return d;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return String(a.tieBreak).localeCompare(String(b.tieBreak));
    });

    const timeline = [];
    let running = openingBalance;
    if (Math.abs(openingBalance) >= 0.005) {
      timeline.push({
        type: "opening",
        date: "",
        title: "Opening Balance",
        subtitle: "Brought forward balance",
        debit: openingBalance > 0 ? openingBalance : 0,
        credit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
        runningBalance: running,
        raw: null
      });
    }
    events.forEach((ev) => {
      running = cleanZero(running + ev.debit - ev.credit);
      timeline.push({ ...ev, runningBalance: running });
    });

    return {
      party,
      openingBalance,
      totalBilled,
      totalDebitNotes,
      totalCreditNotes,
      totalPaid,
      jvCustomerDr,
      jvCustomerCr,
      outstanding,
      bills: partyBills,
      payments: partyPayments,
      notes: partyNotes,
      timeline
    };
  }

  function getNextNotePreview(noteType) {
    const gst = isGSTMode();
    const yr = String(new Date().getFullYear()).slice(-2);
    const isDebit = noteType === "Debit";
    const prefix = isDebit
      ? String(ws.settings.DebitNotePrefix || (gst ? `DN${yr}-` : "DN-"))
      : String(ws.settings.CreditNotePrefix || (gst ? `CN${yr}-` : "CN-"));
    const nextNo = Math.max(
      1,
      Math.floor(toNum(isDebit ? ws.settings.NextDebitNoteNo : ws.settings.NextCreditNoteNo) || 1)
    );
    return `${prefix}${String(nextNo).padStart(3, "0")}`;
  }

  function getNextBillPreview() {
    const gst = isGSTMode();
    const defaultPrefix = gst ? `GST-${new Date().getFullYear()}-` : "BILL-";
    const prefix = String(ws.settings.InvoicePrefix || defaultPrefix);
    const nextNo = Math.max(1, Math.floor(toNum(ws.settings.NextInvoiceNo) || 1));
    return `${prefix}${String(nextNo).padStart(3, "0")}`;
  }

  function sortBillsNewestFirst(bills) {
    return [...bills].sort((a, b) => {
      const dCmp = String(b.BillDate).localeCompare(String(a.BillDate));
      if (dCmp !== 0) return dCmp;
      return String(b.BillNo || b.BillID).localeCompare(String(a.BillNo || a.BillID));
    });
  }

  function getStatusBadgeHtml(status) {
    const s = String(status || "Unpaid").toLowerCase();
    if (s === "paid") return `<span class="badge badge-paid">Paid</span>`;
    if (s === "partial") return `<span class="badge badge-partial">Partial</span>`;
    return `<span class="badge badge-unpaid">Unpaid</span>`;
  }

  /* ---------------------------------------------------------
     WHATSAPP & PDF HELPERS
     --------------------------------------------------------- */
  function shareBillWhatsApp(bill) {
    const party = findPartyById(bill.PartyID);
    const shopName = ws.settings.BusinessName || (getAuthSub() || {}).shopName || "Our Shop";
    const upi = ws.settings.UPI_ID || "";
    const paySum = getBillPaymentSummary(bill);
    const due = paySum.balanceDue;
    const label = isGSTMode() ? "Tax Invoice" : "Bill / Estimate";

    let msg =
      `Hello ${bill.PartyName || (party && party.Name) || "Customer"},\n` +
      `Thank you for shopping with *${shopName}*!\n\n` +
      `${label}: *${bill.BillNo}*\n` +
      `Date: ${fmtDate(bill.BillDate)}\n` +
      `Bill Amount: *${fmtINR(bill.GrandTotal)}*\n`;
    if (paySum.paidAmount > 0.01) {
      msg += `Paid: ${fmtINR(paySum.paidAmount)}\n`;
    }
    if (paySum.creditNoteAmount > 0.01) {
      msg += `Credit Note: -${fmtINR(paySum.creditNoteAmount)}\n`;
    }
    msg += `Balance Due: *${fmtINR(due)}*\n`;
    if (due > 0.01 && upi) {
      msg += `\nPay easily via UPI: ${upi}\n`;
    }
    msg += `\nPlease download/request the PDF invoice if needed. Thank you!`;

    const phone = (party && party.Phone) || bill.PartyPhone || "";
    window.open(buildWhatsAppUrl(phone, msg), "_blank", "noopener,noreferrer");
  }

  function sharePartyReminderWhatsApp(party, outstanding) {
    const shopName = ws.settings.BusinessName || (getAuthSub() || {}).shopName || "Our Shop";
    const upi = ws.settings.UPI_ID || "";
    const due = cleanZero(outstanding);
    let msg =
      `Hello ${party.Name || "Sir/Madam"},\n` +
      `Friendly payment reminder from *${shopName}*.\n\n` +
      `Your pending balance due is *${fmtINR(Math.max(0, due))}*.\n`;
    if (due > 0 && upi) {
      msg += `\nYou can pay directly via UPI ID:\n*${upi}*\n`;
    }
    msg += `\nKindly clear the due at your earliest convenience. Thank you!`;
    window.open(buildWhatsAppUrl(party.Phone || "", msg), "_blank", "noopener,noreferrer");
  }

  function enrichBillForPdf(bill) {
    const party = findPartyById(bill.PartyID);
    const items = Array.isArray(bill.ItemsJSON)
      ? bill.ItemsJSON.map((it) => ({ ...it }))
      : bill.ItemsJSON;
    const paySum = getBillPaymentSummary(bill);
    return {
      ...bill,
      PartyName: bill.PartyName || (party && party.Name) || "Customer",
      PartyPhone: bill.PartyPhone || (party && party.Phone) || "",
      PartyAddress: bill.PartyAddress || (party && party.Address) || "",
      PartyGSTIN: isGSTMode() ? bill.PartyGSTIN || (party && party.GSTIN) || "" : "",
      PartyState: isGSTMode()
        ? bill.PartyState ||
          (party && party.State
            ? `${party.State}${party.StateCode ? ` (${party.StateCode})` : ""}`
            : "")
        : "",
      ItemsJSON: items,
      ExtraJSON: bill.ExtraJSON || "",
      TotalDiscount: cleanZero(bill.TotalDiscount ?? bill.Discount ?? 0),
      PaidAmount: paySum.paidAmount,
      BalanceDue: paySum.balanceDue,
      Status: paySum.status
    };
  }

  async function triggerBillPdf(bill) {
    if (!bill) return;
    const enrichedBill = enrichBillForPdf(bill);
    setPdfOverlay(true, "Generating Corporate A4 PDF...");
    try {
      await window.BillingPDF.downloadBillPDF(
        enrichedBill,
        ws.settings,
        ws.activeMode,
        getPlatformConfig()
      );
      showToast(`PDF downloaded: ${enrichedBill.BillNo || "Bill"}`, "success");
    } catch (err) {
      showToast((err && err.message) || "Failed to generate PDF.", "error");
    } finally {
      setPdfOverlay(false);
    }
  }

  function enrichNoteForPdf(note) {
    const party = findPartyById(note.PartyID);
    const items = Array.isArray(note.ItemsJSON)
      ? note.ItemsJSON.map((it) => ({ ...it }))
      : note.ItemsJSON;
    return {
      ...note,
      PartyName: note.PartyName || (party && party.Name) || "Customer",
      PartyPhone: note.PartyPhone || (party && party.Phone) || "",
      PartyAddress: note.PartyAddress || (party && party.Address) || "",
      PartyGSTIN: isGSTMode() ? note.PartyGSTIN || (party && party.GSTIN) || "" : "",
      PartyState: isGSTMode()
        ? note.PartyState ||
          (party && party.State
            ? `${party.State}${party.StateCode ? ` (${party.StateCode})` : ""}`
            : "")
        : "",
      ItemsJSON: items,
      TotalDiscount: cleanZero(note.TotalDiscount ?? note.Discount ?? 0)
    };
  }

  async function triggerNotePdf(note) {
    if (!note) return;
    const enriched = enrichNoteForPdf(note);
    setPdfOverlay(true, `Generating ${enriched.NoteType} Note PDF...`);
    try {
      await window.BillingPDF.downloadNotePDF(
        enriched,
        ws.settings,
        ws.activeMode,
        getPlatformConfig()
      );
      showToast(`PDF downloaded: ${enriched.NoteNo || "Note"}`, "success");
    } catch (err) {
      showToast((err && err.message) || "Failed to generate Note PDF.", "error");
    } finally {
      setPdfOverlay(false);
    }
  }

  function shareNoteWhatsApp(note) {
    const party = findPartyById(note.PartyID);
    const shopName = ws.settings.BusinessName || (getAuthSub() || {}).shopName || "Our Shop";
    const isDebit = note.NoteType === "Debit";
    const impact = isDebit
      ? "Added to your payable balance"
      : "Credited / reduced from your payable balance";
    let msg =
      `Hello ${note.PartyName || (party && party.Name) || "Customer"},\n` +
      `*${isDebit ? "Debit Note" : "Credit Note"}* issued by *${shopName}*.\n\n` +
      `Note No: *${note.NoteNo}*\n` +
      `Date: ${fmtDate(note.NoteDate)}\n` +
      (note.OriginalBillNo ? `Against Bill: ${note.OriginalBillNo}\n` : "") +
      (note.Reason ? `Reason: ${note.Reason}\n` : "") +
      `Amount: *${fmtINR(note.GrandTotal)}*\n` +
      `(${impact})\n`;
    if (isDebit && ws.settings.UPI_ID) {
      msg += `\nPay easily via UPI: ${ws.settings.UPI_ID}\n`;
    }
    msg += `\nThank you!`;
    window.open(buildWhatsAppUrl((party && party.Phone) || note.PartyPhone || "", msg), "_blank", "noopener,noreferrer");
  }

  async function triggerStatementPdf(ledger) {
    if (!ledger) return;
    const summary = {
      openingBalance: ledger.openingBalance,
      totalBilled: ledger.totalBilled,
      totalDebitNotes: ledger.totalDebitNotes || 0,
      totalCreditNotes: ledger.totalCreditNotes || 0,
      totalPaid: ledger.totalPaid,
      jvCustomerDr: ledger.jvCustomerDr || 0,
      jvCustomerCr: ledger.jvCustomerCr || 0,
      outstanding: ledger.outstanding
    };
    setPdfOverlay(true, "Generating Party Statement PDF...");
    try {
      await window.BillingPDF.downloadPartyStatementPDF(
        ledger.party,
        ledger.timeline || [],
        summary,
        ws.settings,
        ws.activeMode,
        getPlatformConfig()
      );
      showToast(`Statement downloaded for ${ledger.party.Name}`, "success");
    } catch (err) {
      showToast((err && err.message) || "Failed to generate Statement PDF.", "error");
    } finally {
      setPdfOverlay(false);
    }
  }

  /* ---------------------------------------------------------
     RENDER VIEWS
     --------------------------------------------------------- */
  function renderActiveView() {
    const container = $("view-container");
    if (!container) return;

    if (!ws.hasLoadedOnce && ws.isLoading) {
      container.innerHTML = `<div class="loading-state"><span class="spinner spinner-lg"></span><strong>Loading ${isGSTMode() ? "GST" : "Non-GST"} Workspace...</strong></div>`;
      return;
    }

    switch (ws.currentTab) {
      case "new-bill":
        renderNewBillSwitcher(container);
        break;
      case "note-editor":
        renderNoteEditorView(container);
        break;
      case "purchase-note-editor":
        renderPurchaseNoteEditorView(container);
        break;
      case "parties":
        renderPartiesSwitcher(container);
        break;
      case "ledger":
        renderLedgerView(container);
        break;
      case "supplier-ledger":
        renderSupplierLedgerView(container);
        break;
      case "bills":
        renderBillsView(container);
        break;
      default:
        renderDashboardView(container);
        break;
    }
  }

  function getNormalizedBillExtra(bill) {
    let raw = {};
    if (bill && typeof bill.ExtraJSON === "string" && bill.ExtraJSON.trim()) {
      try {
        const p = JSON.parse(bill.ExtraJSON);
        if (p && typeof p === "object") raw = p;
      } catch (_e) {}
    } else if (bill && bill.ExtraJSON && typeof bill.ExtraJSON === "object") {
      raw = bill.ExtraJSON;
    }
    const pick = (a, b) => String((raw[a] !== undefined && raw[a] !== "" ? raw[a] : raw[b]) ?? "").trim();
    return {
      raw,
      challanNo: pick("challanNo", "ChallanNo"),
      challanDate: parseDateISO(pick("challanDate", "ChallanDate")) || "",
      transport: pick("transport", "Transport"),
      vehicleNo: pick("vehicleNo", "VehicleNo") || pick("transportId", "TransportID"),
      lrNo: pick("lrNo", "LRNo"),
      ewayBillNo: pick("ewayBillNo", "EWayBillNo"),
      packages: pick("packages", "Packages"),
      deliveryAddress: pick("deliveryAddress", "DeliveryAddress"),
      challanNotes: pick("challanNotes", "ChallanNotes"),
      challanShowPrices: raw.challanShowPrices === true || String(raw.challanShowPrices || "").toLowerCase() === "true"
    };
  }

  function getNextChallanPreview() {
    const gst = isGSTMode();
    const yr = String(new Date().getFullYear()).slice(-2);
    const prefix = String(ws.settings.ChallanPrefix || (gst ? `CH${yr}-` : "CH-"));
    const nextNo = Math.max(1, Math.floor(toNum(ws.settings.NextChallanNo) || 1));
    return `${prefix}${String(nextNo).padStart(3, "0")}`;
  }

  async function triggerChallanPdf(bill, extraObj, options = {}) {
    if (!bill) return;
    setPdfOverlay(true, "Generating Delivery Challan PDF...");
    try {
      await window.BillingPDF.downloadChallanPDF(
        enrichBillForPdf(bill),
        extraObj,
        ws.settings,
        ws.activeMode,
        getPlatformConfig(),
        options
      );
      showToast(`Challan PDF downloaded: ${(extraObj && extraObj.challanNo) || bill.BillNo || "Challan"}`, "success");
    } catch (err) {
      showToast((err && err.message) || "Failed to generate Challan PDF.", "error");
    } finally {
      setPdfOverlay(false);
    }
  }

  function shareChallanWhatsApp(bill, extra, showPrices) {
    const party = findPartyById(bill.PartyID);
    const biz = ws.settings.BusinessName || (getAuthSub() || {}).shopName || "Our Shop";
    let items = [];
    if (Array.isArray(bill.ItemsJSON)) items = bill.ItemsJSON;
    else if (typeof bill.ItemsJSON === "string" && bill.ItemsJSON.trim()) {
      try { const p = JSON.parse(bill.ItemsJSON); if (Array.isArray(p)) items = p; } catch (_e) {}
    }
    const unitMap = new Map();
    let totalQty = 0;
    items.forEach((it) => {
      const q = Math.max(0, toNum(it.qty));
      const u = String(it.unit || "NOS").trim().toUpperCase() || "NOS";
      totalQty = round2(totalQty + q);
      unitMap.set(u, round2((unitMap.get(u) || 0) + q));
    });
    const qtyStr = [...unitMap.entries()]
      .map(([u, q]) => `${Number.isInteger(q) ? q : q.toFixed(2)} ${u}`)
      .join(", ") || String(totalQty);

    let msg = `*Delivery Challan / Dispatch Notice*\nFrom: ${biz}\n\n`;
    msg += `Challan No: ${extra.challanNo || "-"}\n`;
    msg += `Against Bill No: ${bill.BillNo || "-"}\n`;
    msg += `Date: ${fmtDate(extra.challanDate || getTodayISO())}\n`;
    msg += `Party Name: ${bill.PartyName || (party && party.Name) || "-"}\n`;
    msg += `Total Qty: ${qtyStr}\n`;
    if (extra.packages) msg += `Packages: ${extra.packages}\n`;
    if (extra.transport) msg += `Transport: ${extra.transport}\n`;
    if (extra.vehicleNo) msg += `Vehicle No: ${extra.vehicleNo}\n`;
    if (extra.lrNo) msg += `LR / Bilty No: ${extra.lrNo}\n`;
    if (isGSTMode() && extra.ewayBillNo) msg += `E-Way Bill No: ${extra.ewayBillNo}\n`;
    if (showPrices) msg += `Bill Value: ${fmtINR(bill.GrandTotal)}\n`;
    if (extra.deliveryAddress) msg += `Deliver To: ${extra.deliveryAddress}\n`;
    if (extra.challanNotes) msg += `Note: ${extra.challanNotes}\n`;
    msg += `\nThank you!`;
    window.open(buildWhatsAppUrl((party && party.Phone) || bill.PartyPhone || "", msg), "_blank", "noopener,noreferrer");
  }

  function openDeliveryChallanModal(bill, onSaved = null) {
    if (!bill) return;
    const gst = isGSTMode();
    const party = findPartyById(bill.PartyID);
    const existingEx = getNormalizedBillExtra(bill);
    const defaultChallanNo = existingEx.challanNo || getNextChallanPreview();
    const defaultDate = existingEx.challanDate || getTodayISO();
    const defaultAddr = existingEx.deliveryAddress || (party && party.Address) || bill.PartyAddress || "";
    const defaultShowPrices = existingEx.challanShowPrices === true;

    const body = openModal({
      title: "Delivery Challan",
      bodyHtml: `
        <form id="dc-form" class="form-grid" novalidate>
          <div class="ch-info-chip">
            Against Bill: <strong>${esc(bill.BillNo || "-")}</strong> &bull; ${esc(fmtDate(bill.BillDate))} &bull; <strong>${esc(bill.PartyName || "Customer")}</strong>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="dc-no">Challan No. *</label>
              <input id="dc-no" type="text" class="input" value="${esc(defaultChallanNo)}" required />
            </div>
            <div class="form-field">
              <label for="dc-date">Challan Date *</label>
              <input id="dc-date" type="date" class="input" value="${esc(defaultDate)}" required />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="dc-transport">Transport / Courier</label>
              <input id="dc-transport" type="text" class="input" value="${esc(existingEx.transport)}" placeholder="e.g. VRL Logistics" />
            </div>
            <div class="form-field">
              <label for="dc-lr">LR / Bilty No.</label>
              <input id="dc-lr" type="text" class="input" value="${esc(existingEx.lrNo)}" placeholder="Optional" />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="dc-vehicle">Vehicle No.</label>
              <input id="dc-vehicle" type="text" class="input" value="${esc(existingEx.vehicleNo)}" placeholder="e.g. RJ14 AB 1234" style="text-transform:uppercase;" />
            </div>
            <div class="form-field">
              <label for="dc-packages">${esc(getActiveCategoryProfile().challanPkgLabel)}</label>
              <input id="dc-packages" type="text" class="input" value="${esc(existingEx.packages)}" placeholder="e.g. 5 ${esc(getActiveCategoryProfile().challanPkgLabel)}" />
            </div>
          </div>
          ${
            gst
              ? `
            <div class="form-field">
              <label for="dc-eway">E-Way Bill No. <span class="label-hint">(Optional)</span></label>
              <input id="dc-eway" type="text" class="input" value="${esc(existingEx.ewayBillNo)}" placeholder="12-digit E-Way Bill No" />
            </div>`
              : ""
          }
          <div class="form-field">
            <label for="dc-addr">Delivery Address</label>
            <textarea id="dc-addr" class="textarea" rows="2" placeholder="Consignee delivery address">${esc(defaultAddr)}</textarea>
          </div>
          <div class="form-field">
            <label for="dc-notes">Dispatch Remarks / Note</label>
            <textarea id="dc-notes" class="textarea" rows="2" placeholder="Optional handling or dispatch note">${esc(existingEx.challanNotes)}</textarea>
          </div>

          <div class="ch-toggle-card">
            <label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;margin:0;">
              <input id="dc-show-prices" type="checkbox" ${defaultShowPrices ? "checked" : ""} style="width:18px;height:18px;margin-top:2px;flex:0 0 auto;" />
              <span>
                <strong style="display:block;font-size:13.5px;">Show Prices / Amounts on Challan?</strong>
                <small id="dc-price-hint" style="color:#475569;font-size:12px;">${defaultShowPrices ? "With Prices — Item Rate & Value" : "Without Prices — Quantity Only (standard for dispatch/tempo copies)"}</small>
              </span>
            </label>
            <div class="form-field" style="margin-top:10px;">
              <label for="dc-copy">Copy Label</label>
              <select id="dc-copy" class="select">
                <option value="ORIGINAL FOR CONSIGNEE" selected>ORIGINAL FOR CONSIGNEE</option>
                <option value="DUPLICATE FOR TRANSPORTER">DUPLICATE FOR TRANSPORTER</option>
                <option value="TRIPLICATE FOR CONSIGNOR">TRIPLICATE FOR CONSIGNOR</option>
                <option value="ALL 3 COPIES (3 Pages PDF)">ALL 3 COPIES (3 Pages PDF)</option>
              </select>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px;">
            <button type="submit" class="btn btn-primary btn-block" id="dc-save">Save &amp; Download Challan PDF</button>
            <button type="button" class="btn btn-whatsapp btn-block" id="dc-wa">Share Dispatch on WhatsApp</button>
            <button type="button" class="btn btn-secondary btn-block" id="dc-cancel">Cancel</button>
          </div>
        </form>
      `
    });

    const priceChk = body.querySelector("#dc-show-prices");
    const priceHint = body.querySelector("#dc-price-hint");
    priceChk.addEventListener("change", () => {
      priceHint.textContent = priceChk.checked
        ? "With Prices — Item Rate & Value"
        : "Without Prices — Quantity Only (standard for dispatch/tempo copies)";
    });

    const readForm = () => ({
      challanNo: body.querySelector("#dc-no").value.trim(),
      challanDate: body.querySelector("#dc-date").value || getTodayISO(),
      transport: body.querySelector("#dc-transport").value.trim(),
      lrNo: body.querySelector("#dc-lr").value.trim(),
      vehicleNo: body.querySelector("#dc-vehicle").value.trim().toUpperCase(),
      ewayBillNo: gst ? body.querySelector("#dc-eway").value.trim() : "",
      packages: body.querySelector("#dc-packages").value.trim(),
      deliveryAddress: body.querySelector("#dc-addr").value.trim(),
      challanNotes: body.querySelector("#dc-notes").value.trim(),
      challanShowPrices: Boolean(priceChk.checked),
      copyType: body.querySelector("#dc-copy").value || "ORIGINAL FOR CONSIGNEE"
    });

    body.querySelector("#dc-wa").addEventListener("click", () => {
      const f = readForm();
      shareChallanWhatsApp(bill, f, f.challanShowPrices);
    });
    body.querySelector("#dc-cancel").addEventListener("click", () => closeModal(false));

    body.querySelector("#dc-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = readForm();
      if (!f.challanNo) {
        showToast("Challan No. is required.", "error");
        return;
      }
      const payload = {
        BillID: bill.BillID,
        challanNo: f.challanNo,
        challanDate: f.challanDate,
        transport: f.transport,
        vehicleNo: f.vehicleNo,
        lrNo: f.lrNo,
        ewayBillNo: f.ewayBillNo,
        packages: f.packages,
        deliveryAddress: f.deliveryAddress,
        challanNotes: f.challanNotes,
        challanShowPrices: f.challanShowPrices
      };

      const btn = body.querySelector("#dc-save");
      btn.disabled = true;
      setModalLocked(true);
      btn.innerHTML = `<span class="spinner"></span> Saving Challan...`;

      try {
        const res = await wsPost("saveBillChallan", payload);
        const mergedExtra = {
          ...existingEx.raw,
          ...payload,
          ChallanNo: f.challanNo,
          ChallanDate: f.challanDate,
          Transport: f.transport,
          EWayBillNo: f.ewayBillNo
        };
        delete mergedExtra.BillID;
        const extraJsonStr = JSON.stringify(mergedExtra);

        // Update matching bill WITHOUT modifying GrandTotal, PaidAtCreation, Status, or Payments
        const idx = ws.bills.findIndex((x) => x.BillID === bill.BillID);
        let updatedBill;
        if (idx >= 0) {
          updatedBill = { ...ws.bills[idx], ExtraJSON: extraJsonStr };
          ws.bills[idx] = updatedBill;
        } else {
          updatedBill = { ...bill, ExtraJSON: extraJsonStr };
        }
        bill.ExtraJSON = extraJsonStr;

        const retSettings = (res && res.settings) || (res && res.data && res.data.settings);
        if (retSettings && typeof retSettings === "object") {
          ws.settings = { ...(ws.settings || {}), ...retSettings };
        } else if (!existingEx.challanNo && f.challanNo === defaultChallanNo) {
          ws.settings.NextChallanNo = Math.max(1, Math.floor(toNum(ws.settings.NextChallanNo) || 1)) + 1;
        }
        persistWorkspaceCache();

        setModalLocked(false);
        closeModal(true);
        if (typeof onSaved === "function") onSaved(updatedBill, mergedExtra);
        else renderActiveView();
        await triggerChallanPdf(updatedBill, mergedExtra, {
          showPrices: f.challanShowPrices,
          copyType: f.copyType
        });
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        btn.disabled = false;
        btn.textContent = "Save & Download Challan PDF";
        showToast((err && err.message) || "Failed to save Delivery Challan.", "error");
      }
    });
  }

  function renderBillRowCard(bill) {
    const paySum = getBillPaymentSummary(bill);
    const chExtra = getNormalizedBillExtra(bill);
    return `
      <div class="bill-row-card">
        <div class="row-main">
          <div>
            <div class="row-title">
              <span>${esc(bill.BillNo || "Bill")}</span>
              ${getStatusBadgeHtml(paySum.status)}
              ${paySum.creditNoteAmount > 0.01 ? `<span class="cn-mini-badge">CN: -${esc(fmtINR(paySum.creditNoteAmount))}</span>` : ""}
              ${chExtra.challanNo ? `<span class="ch-mini-badge">Challan: ${esc(chExtra.challanNo)}</span>` : ""}
              ${renderAdjPillHtml(bill.ExtraJSON)}
            </div>
            <div class="row-sub">
              <strong>${esc(bill.PartyName || "Customer")}</strong> &bull; ${esc(fmtDate(bill.BillDate))}
              ${
                paySum.status === "Partial"
                  ? ` &bull; <span class="text-green">Paid ${esc(fmtINR(paySum.settledTotal))}</span> &bull; <span class="text-red">Due ${esc(fmtINR(paySum.balanceDue))}</span>`
                  : ""
              }
            </div>
          </div>
          <div class="row-amount">
            <strong>${esc(fmtINR(bill.GrandTotal))}</strong>
            <small>${esc(bill.PaymentMode || "")}</small>
          </div>
        </div>
        <div class="row-actions">
          <button type="button" class="btn btn-outline-blue btn-sm" data-bill-edit="${esc(bill.BillID)}">Edit</button>
          <button type="button" class="btn btn-secondary btn-sm" data-bill-note="${esc(bill.BillID)}">CN / DN</button>
          <button type="button" class="btn btn-outline-teal btn-sm" data-bill-challan="${esc(bill.BillID)}">Challan</button>
          <button type="button" class="btn btn-secondary btn-sm" data-bill-pdf="${esc(bill.BillID)}">PDF</button>
          <button type="button" class="btn btn-whatsapp-soft btn-sm" data-bill-wa="${esc(bill.BillID)}">WhatsApp</button>
          <button type="button" class="btn btn-danger-soft btn-sm" data-bill-del="${esc(bill.BillID)}">Delete</button>
        </div>
      </div>
    `;
  }

  function startEditBill(bill) {
    if (!bill) return;
    const gst = isGSTMode();
    let extraObj = {};
    if (typeof bill.ExtraJSON === "string" && bill.ExtraJSON.trim()) {
      try {
        const p = JSON.parse(bill.ExtraJSON);
        if (p && typeof p === "object") extraObj = p;
      } catch (_e) {}
    } else if (bill.ExtraJSON && typeof bill.ExtraJSON === "object") {
      extraObj = bill.ExtraJSON;
    }

    const extraFilled = {
      ChallanNo: String(extraObj.ChallanNo || ""),
      ChallanDate: parseDateISO(extraObj.ChallanDate) || "",
      EWayBillNo: String(extraObj.EWayBillNo || ""),
      Transport: String(extraObj.Transport || ""),
      TransportID: String(extraObj.TransportID || "")
    };
    const hasTransport = Object.values(extraFilled).some((v) => String(v).trim() !== "");

    let rawItems = [];
    if (Array.isArray(bill.ItemsJSON)) {
      rawItems = bill.ItemsJSON;
    } else if (typeof bill.ItemsJSON === "string" && bill.ItemsJSON.trim()) {
      try {
        const parsed = JSON.parse(bill.ItemsJSON);
        if (Array.isArray(parsed)) rawItems = parsed;
      } catch (_e) {}
    }

    const mappedItems =
      rawItems.length > 0
        ? rawItems.map((it) => {
            const hasExplicitType = it.discountType === "%" || it.discountType === "Rs";
            const dVal =
              it.discountValue !== undefined && it.discountValue !== null && it.discountValue !== ""
                ? String(it.discountValue)
                : toNum(it.discount) > 0
                ? String(it.discount)
                : "";
            const dType = hasExplicitType
              ? it.discountType
              : toNum(it.discount) > 0
              ? "Rs"
              : "%";
            return gst
              ? {
                  id: uid(),
                  itemId: String(it.itemId || ""),
                  name: String(it.name || ""),
                  hsn: String(it.hsn || ""),
                  qty: String(it.qty ?? "1"),
                  unit: String(it.unit || "NOS").toUpperCase(),
                  rate: String(it.rate ?? ""),
                  discountValue: dVal,
                  discountType: dType,
                  gstRate: String(it.gstRate ?? "5"),
                  metaNote: String(it.metaNote || ""),
                  designNo: String(it.designNo || ""),
                  color: String(it.color || ""),
                  mrp: it.mrp !== undefined ? String(it.mrp) : "",
                  batchNo: String(it.batchNo || ""),
                  serialNo: String(it.serialNo || ""),
                  warrantyMonths: it.warrantyMonths !== undefined ? String(it.warrantyMonths) : "",
                  meta: it.meta && typeof it.meta === "object" ? { ...it.meta } : {}
                }
              : {
                  id: uid(),
                  itemId: String(it.itemId || ""),
                  name: String(it.name || ""),
                  qty: String(it.qty ?? "1"),
                  unit: String(it.unit || "NOS").toUpperCase(),
                  rate: String(it.rate ?? ""),
                  metaNote: String(it.metaNote || ""),
                  designNo: String(it.designNo || ""),
                  color: String(it.color || ""),
                  mrp: it.mrp !== undefined ? String(it.mrp) : "",
                  batchNo: String(it.batchNo || ""),
                  serialNo: String(it.serialNo || ""),
                  warrantyMonths: it.warrantyMonths !== undefined ? String(it.warrantyMonths) : "",
                  meta: it.meta && typeof it.meta === "object" ? { ...it.meta } : {},
                  discountValue: dVal,
                  discountType: dType
                };
          })
        : [createEmptyItem(ws.activeMode)];

    const paid = cleanZero(bill.PaidAtCreation);
    const gt = cleanZero(bill.GrandTotal);
    let paymentType = "unpaid";
    let partialAmount = "";
    if (paid > 0 && (paid >= gt - 0.005 || String(bill.Status || "").toLowerCase() === "paid")) {
      paymentType = "full";
    } else if (paid > 0) {
      paymentType = "partial";
      partialAmount = String(paid);
    }

    const party = findPartyById(bill.PartyID);
    ws.draft = {
      editingBillId: bill.BillID || "",
      editingBillNo: bill.BillNo || "",
      partyId: bill.PartyID || "",
      partyQuery: bill.PartyName || (party && party.Name) || "",
      billDate: parseDateISO(bill.BillDate) || getTodayISO(),
      items: mappedItems,
      discount: !gst && toNum(bill.Discount) > 0 ? String(bill.Discount) : "",
      paymentType,
      partialAmount,
      paymentMode: bill.PaymentMode || "Cash",
      notes: String(bill.Notes || ""),
      transportOpen: hasTransport,
      adjustments: parseAdjustments(extraObj),
      extraRaw: { ...extraObj },
      extra: extraFilled
    };

    switchTab("new-bill");
  }

  function bindBillCardActions(root) {
    root.querySelectorAll("[data-bill-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.billEdit;
        const b = ws.bills.find((x) => x.BillID === key || x.BillNo === key);
        if (b) startEditBill(b);
      });
    });
    root.querySelectorAll("[data-bill-note]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.billNote;
        const b = ws.bills.find((x) => x.BillID === key || x.BillNo === key);
        if (b) startNewNote({ partyId: b.PartyID, originalBill: b, noteType: "Credit" });
      });
    });
    root.querySelectorAll("[data-bill-challan]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.billChallan;
        const b = ws.bills.find((x) => x.BillID === key || x.BillNo === key);
        if (b) openDeliveryChallanModal(b);
      });
    });
    root.querySelectorAll("[data-bill-pdf]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.billPdf;
        const b = ws.bills.find((x) => x.BillID === key || x.BillNo === key);
        if (b) triggerBillPdf(enrichBillForPdf(b));
      });
    });
    root.querySelectorAll("[data-bill-wa]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const b = ws.bills.find((x) => x.BillID === btn.dataset.billWa);
        if (b) shareBillWhatsApp(b);
      });
    });
    root.querySelectorAll("[data-bill-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const b = ws.bills.find((x) => x.BillID === btn.dataset.billDel);
        if (!b) return;
        const ok = await confirmDialog({
          title: "Delete Bill?",
          message: `Permanently delete Bill ${b.BillNo} (${fmtINR(b.GrandTotal)}) for ${b.PartyName}? Any linked creation payment may also be removed by the server.`,
          confirmLabel: "Delete Bill",
          danger: true
        });
        if (!ok) return;
        try {
          const delRes = await wsPost("deleteBill", { BillID: b.BillID, BillNo: b.BillNo });
          ws.bills = ws.bills.filter((x) => x.BillID !== b.BillID && x.BillNo !== b.BillNo);
          if (delRes && Array.isArray(delRes.updatedPayments)) {
            delRes.updatedPayments.forEach(upsertPaymentInState);
          } else if (delRes && delRes.data && Array.isArray(delRes.data.updatedPayments)) {
            delRes.data.updatedPayments.forEach(upsertPaymentInState);
          }
          applyStockSync((delRes && delRes.stockSync) || (delRes && delRes.data && delRes.data.stockSync));
          persistWorkspaceCache();
          showToast(`Bill ${b.BillNo} deleted.`, "success");
          await syncData({ silent: true });
        } catch (err) {
          if (err && err.isAuthLock) return;
          showToast((err && err.message) || "Failed to delete bill.", "error");
        }
      });
    });
  }

  /* ---- 1. DASHBOARD ---- */
  function renderDashboardView(container) {
    const monthPrefix = getTodayISO().slice(0, 7);
    const monthBills = ws.bills.filter((b) => String(b.BillDate).startsWith(monthPrefix));
    const monthSales = round2(monthBills.reduce((s, b) => s + toNum(b.GrandTotal), 0));
    const monthCreditNotes = round2(
      ws.notes
        .filter((n) => n.NoteType === "Credit" && String(n.NoteDate).startsWith(monthPrefix))
        .reduce((s, n) => s + toNum(n.GrandTotal), 0)
    );
    const monthDebitNotes = round2(
      ws.notes
        .filter((n) => n.NoteType === "Debit" && String(n.NoteDate).startsWith(monthPrefix))
        .reduce((s, n) => s + toNum(n.GrandTotal), 0)
    );

    const outMap = getPartyOutstandingMap();
    let totalOutstanding = 0;
    let pendingPartiesCount = 0;
    outMap.forEach((rec) => {
      if (rec.outstanding > 0.004) {
        totalOutstanding = round2(totalOutstanding + rec.outstanding);
        pendingPartiesCount += 1;
      }
    });
    const totalReceived = round2(ws.payments.reduce((s, p) => s + toNum(p.Amount), 0));
    const recentBills = sortBillsNewestFirst(ws.bills).slice(0, 5);

    const monthPurchases = ws.purchases.filter((p) => String(p.PurchaseDate).startsWith(monthPrefix));
    const monthPurTotal = round2(monthPurchases.reduce((s, p) => s + toNum(p.GrandTotal), 0));
    const monthPurReturns = round2(ws.purchaseNotes.filter((n) => n.NoteType === "Debit" && String(n.NoteDate).startsWith(monthPrefix)).reduce((s, n) => s + toNum(n.GrandTotal), 0));
    const monthPurCharges = round2(ws.purchaseNotes.filter((n) => n.NoteType === "Credit" && String(n.NoteDate).startsWith(monthPrefix)).reduce((s, n) => s + toNum(n.GrandTotal), 0));
    const supMap = getSupplierPayableMap();
    let totalPayable = 0;
    let payableSuppliersCount = 0;
    supMap.forEach((rec) => {
      if (rec.payable > 0.004) {
        totalPayable = round2(totalPayable + rec.payable);
        payableSuppliersCount += 1;
      }
    });
    const purSubParts = [`${monthPurchases.length} bills this month`];
    if (monthPurReturns > 0.004) purSubParts.push(`Less Returns: ${fmtINR(monthPurReturns)}`);
    if (monthPurCharges > 0.004) purSubParts.push(`+ Charges: ${fmtINR(monthPurCharges)}`);
    const gstSum = isGSTMode() ? computeGstTaxSummary(monthPrefix) : null;
    const profitSum = computeProfitSummary();
    const stockStats = getStockStats();
    const expSubText = Math.abs(profitSum.jvExpenses) > 0.004
      ? `Direct ${fmtINR(profitSum.directExpenses)} ${profitSum.jvExpenses >= 0 ? "+" : "−"} JV ${fmtINR(Math.abs(profitSum.jvExpenses))}`
      : `${ws.expenses.length} recorded ${ws.expenses.length === 1 ? "expense" : "expenses"}`;

    const salesSubParts = [`${monthBills.length} bills this month`];
    if (monthCreditNotes > 0.004) salesSubParts.push(`Less Credit Notes: ${fmtINR(monthCreditNotes)}`);
    if (monthDebitNotes > 0.004) salesSubParts.push(`+ Debit Notes: ${fmtINR(monthDebitNotes)}`);

    container.innerHTML = `
      <div class="ov-dash-wrap">
      <div class="page-head">
        <div>
          <h2>${esc(ws.settings.BusinessName || (getAuthSub() || {}).shopName || "Dashboard")}</h2>
          <small>${isGSTMode() ? "GST Billing Overview" : "Non-GST Billing Overview"}</small>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="dash-new-bill-top">+ Sale Bill</button>
      </div>

      <div class="ov-kpi-grid">
        <div class="ov-kpi-card ov-accent-blue">
          <div class="ov-kpi-label">This Month Gross Sales</div>
          <div class="ov-kpi-value">${esc(fmtINR(monthSales))}</div>
          <div class="ov-kpi-sub">${esc(salesSubParts.join(" · "))}</div>
        </div>
        <div class="ov-kpi-card ov-accent-red">
          <div class="ov-kpi-label">Total Market Receivable</div>
          <div class="ov-kpi-value text-red">${esc(fmtINR(totalOutstanding))}</div>
          <div class="ov-kpi-sub">${pendingPartiesCount} pending ${pendingPartiesCount === 1 ? "party" : "parties"}</div>
        </div>
        <div class="ov-kpi-card ov-accent-green">
          <div class="ov-kpi-label">Total Received</div>
          <div class="ov-kpi-value text-green">${esc(fmtINR(totalReceived))}</div>
          <div class="ov-kpi-sub">${ws.payments.length} recorded payments</div>
        </div>
        <div class="ov-kpi-card ov-accent-purple">
          <div class="ov-kpi-label">Total Purchases (Month)</div>
          <div class="ov-kpi-value" style="color:#5B21B6;">${esc(fmtINR(monthPurTotal))}</div>
          <div class="ov-kpi-sub">${esc(purSubParts.join(" · "))}</div>
        </div>
        <div class="ov-kpi-card ov-accent-amber">
          <div class="ov-kpi-label">Supplier Payable</div>
          <div class="ov-kpi-value" style="color:#B45309;">${esc(fmtINR(totalPayable))}</div>
          <div class="ov-kpi-sub">${payableSuppliersCount} pending ${payableSuppliersCount === 1 ? "supplier" : "suppliers"}</div>
        </div>
        <div class="ov-kpi-card ov-accent-rose">
          <div class="ov-kpi-label">Total Expenses</div>
          <div class="ov-kpi-value" style="color:#BE123C;">${esc(fmtINR(profitSum.totalExpenses))}</div>
          <div class="ov-kpi-sub">${esc(expSubText)}</div>
        </div>
        <div class="ov-kpi-card ${profitSum.roughProfit >= 0 ? "ov-accent-green" : "ov-accent-red"}">
          <div class="ov-kpi-label">Est. Net Profit</div>
          <div class="ov-kpi-value ${profitSum.roughProfit >= 0 ? "text-green" : "text-red"}">${profitSum.roughProfit < 0 ? "−" : ""}${esc(fmtINR(Math.abs(profitSum.roughProfit)))}</div>
          <div class="ov-kpi-sub">Net Sales − Pur. − Exp.</div>
        </div>
        ${
          isInventoryEnabled()
            ? (() => {
                const mLoss = getMonthLossSummary();
                return `<div class="ov-kpi-card ov-accent-sky ov-clickable" id="dash-stock-kpi" role="button" tabindex="0">
                  <div class="ov-kpi-label">Inventory / Stock</div>
                  <div class="ov-kpi-value" style="color:#0369A1;">${esc(fmtINR(stockStats.stockValue))}</div>
                  <div class="ov-kpi-sub" style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                    <span>${stockStats.trackedCount} tracked</span>
                    ${stockStats.lowCount + stockStats.outCount > 0 ? `<span class="stock-pill ${stockStats.outCount > 0 ? "out" : "low"}" style="font-size:9.5px;padding:0 5px;">${stockStats.lowCount + stockStats.outCount} Low</span>` : ""}
                    ${mLoss.value > 0.004 ? `<span class="ov-loss-chip">&middot; Loss: ${esc(fmtINR(mLoss.value))}</span>` : ""}
                  </div>
                </div>`;
              })()
            : ""
        }
      </div>

      ${
        gstSum
          ? `
        <div class="gst-tax-strip">
          <div class="gst-tax-strip-head">GST Tax Summary (Estimate — This Month)</div>
          <div class="gst-tax-cols">
            <div class="gst-tax-cell">
              <span>Output GST</span>
              <strong>${esc(fmtINR(gstSum.outputGst))}</strong>
              <small>Sales &minus; CN + DN</small>
            </div>
            <div class="gst-tax-cell">
              <span>Input GST (ITC)</span>
              <strong class="text-green">${esc(fmtINR(gstSum.inputGst))}</strong>
              <small>Pur. &minus; Ret. + Chg.${gstSum.expensesGst > 0.004 ? ` + Exp. ${esc(fmtINR(gstSum.expensesGst))}` : ""}</small>
            </div>
            <div class="gst-tax-cell">
              <span>${gstSum.netPayable >= 0 ? "Net GST Payable" : "Excess ITC Credit"}</span>
              <strong class="${gstSum.netPayable >= 0 ? "text-red" : "text-green"}">${esc(fmtINR(Math.abs(gstSum.netPayable)))}</strong>
              <small>${gstSum.netPayable >= 0 ? "Output &gt; Input" : "Carry-forward ITC"}</small>
            </div>
          </div>
          <div class="est-note">Note: Est. Net Profit and Input GST figures are internal estimates only — keep separate from final CA / GSTR-3B tax filings.</div>
        </div>`
          : ""
      }

      <div class="qa-grid-2x2">
        <button type="button" class="qa-btn qa-primary" id="qa-new-bill">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          <span>+ Sale Bill</span>
        </button>
        <button type="button" class="qa-btn qa-purple" id="qa-new-purchase">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/></svg>
          <span>+ Purchase Bill</span>
        </button>
        <button type="button" class="qa-btn qa-green" id="qa-receive-pay">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          <span>Receive Payment</span>
        </button>
        <button type="button" class="qa-btn qa-teal" id="qa-pay-supplier">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
          <span>Pay Supplier</span>
        </button>
        <button type="button" class="qa-btn qa-rose" id="qa-new-expense">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-1"/><path d="M16 12h5"/></svg>
          <span>+ Expense</span>
        </button>
        <button type="button" class="qa-btn qa-indigo" id="qa-new-jv">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
          <span>+ Journal (JV)</span>
        </button>
        <button type="button" class="qa-btn qa-sky" id="qa-open-stock">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>
          <span>${isInventoryEnabled() ? "Stock / Items" : "Items"}</span>
        </button>
        ${
          isGSTMode()
            ? `<button type="button" class="qa-btn qa-ca" id="qa-send-ca">
                <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>
                <span>Send to CA</span>
              </button>`
            : ""
        }
      </div>

      <div class="card">
        <div class="card-head">
          <h3>Recent Bills</h3>
          <button type="button" class="btn-link" id="dash-view-all-bills">View All &rarr;</button>
        </div>
        ${
          recentBills.length === 0
            ? `<div class="empty-state"><h3>No bills yet</h3><p>Create your first ${isGSTMode() ? "Tax Invoice" : "Estimate / Bill"} in seconds.</p><button type="button" class="btn btn-primary" id="empty-create-bill">+ Create First Bill</button></div>`
            : `<div class="list-stack">${recentBills.map(renderBillRowCard).join("")}</div>`
        }
      </div>
      </div>
    `;

    $("dash-new-bill-top").addEventListener("click", () => { ws.newBillTab = "sale"; switchTab("new-bill"); });
    $("qa-new-bill").addEventListener("click", () => { ws.newBillTab = "sale"; switchTab("new-bill"); });
    $("qa-new-purchase").addEventListener("click", () => startNewPurchase());
    $("qa-receive-pay").addEventListener("click", () => openReceivePaymentModal(null));
    $("qa-pay-supplier").addEventListener("click", () => openPaySupplierModal(null));
    $("qa-new-expense").addEventListener("click", () => openExpenseModal(null));
    $("qa-new-jv").addEventListener("click", () => openJVModal(null));
    $("qa-open-stock").addEventListener("click", () => { ws.billsViewTab = "stock"; ws.stockFilter = "all"; switchTab("bills"); });
    const sendCaBtn = $("qa-send-ca");
    if (sendCaBtn) sendCaBtn.addEventListener("click", () => openSendToCAModal());
    const stockKpi = $("dash-stock-kpi");
    if (stockKpi) {
      stockKpi.addEventListener("click", () => {
        ws.billsViewTab = "stock";
        ws.stockFilter = (stockStats.lowCount + stockStats.outCount > 0) ? "low" : "all";
        switchTab("bills");
      });
    }
    $("dash-view-all-bills").addEventListener("click", () => {
      ws.billsViewTab = "invoices";
      switchTab("bills");
    });
    const emptyBtn = $("empty-create-bill");
    if (emptyBtn) emptyBtn.addEventListener("click", () => { ws.newBillTab = "sale"; switchTab("new-bill"); });
    bindBillCardActions(container);
  }

  /* ---- 2. NEW BILL ---- */
  function calculateDraft() {
    const gst = isGSTMode();
    const party = findPartyById(ws.draft.partyId);
    const bizStateCode = resolveStateCode(ws.settings.StateCode, ws.settings.State);
    const partyStateCode = party ? resolveStateCode(party.StateCode, party.State) : "";
    const isInterState = Boolean(gst && bizStateCode && partyStateCode && bizStateCode !== partyStateCode);

    let subTotal = 0;
    let grossTotal = 0;
    let itemsDiscountTotal = 0;
    let taxableAmount = 0;
    let totalTax = 0;

    const itemsCalc = ws.draft.items.map((it) => {
      const qty = Math.max(0, toNum(it.qty));
      const rate = Math.max(0, toNum(it.rate));
      const rawUnit = it.unitMode === "OTHER" ? (it.customUnit ?? it.unit) : it.unit;
      const unit = String(rawUnit || "NOS").trim().toUpperCase() || "NOS";
      const gross = round2(qty * rate);
      const discountType = it.discountType === "Rs" ? "Rs" : "%";
      const rawDiscVal = Math.max(0, toNum(it.discountValue !== undefined ? it.discountValue : it.discount));
      const discount =
        discountType === "%"
          ? Math.min(gross, round2((gross * rawDiscVal) / 100))
          : Math.min(gross, round2(rawDiscVal));
      const lineNet = Math.max(0, round2(gross - discount));

      grossTotal = round2(grossTotal + gross);
      itemsDiscountTotal = round2(itemsDiscountTotal + discount);

      if (gst) {
        const gRate = Math.max(0, toNum(it.gstRate));
        const taxAmt = round2((lineNet * gRate) / 100);
        const total = round2(lineNet + taxAmt);
        taxableAmount = round2(taxableAmount + lineNet);
        totalTax = round2(totalTax + taxAmt);
        return {
          ...it,
          qty,
          unit,
          rate,
          gross,
          discountValue: rawDiscVal,
          discountType,
          discount,
          taxable: lineNet,
          gstRate: gRate,
          taxAmount: taxAmt,
          total
        };
      }
      subTotal = round2(subTotal + lineNet);
      return { ...it, qty, unit, rate, gross, discountValue: rawDiscVal, discountType, discount, total: lineNet };
    });

    if (!Array.isArray(ws.draft.adjustments)) ws.draft.adjustments = [];
    const adjCalc = computeAdjustmentsBreakdown(ws.draft.adjustments, gst, isInterState);
    const { validAdjustments, adjTaxableTotal, adjCgstTotal, adjSgstTotal, adjIgstTotal, adjPostTaxTotal, adjustmentNet } = adjCalc;

    if (gst) {
      const itemsCgst = isInterState ? 0 : round2(totalTax / 2);
      const itemsSgst = isInterState ? 0 : round2(totalTax - itemsCgst);
      const itemsIgst = isInterState ? totalTax : 0;
      const itemsTaxable = taxableAmount;
      const totalTaxable = round2(itemsTaxable + adjTaxableTotal);
      const cgst = round2(itemsCgst + adjCgstTotal);
      const sgst = round2(itemsSgst + adjSgstTotal);
      const igst = round2(itemsIgst + adjIgstTotal);
      const baseTotalBeforeAdjustments = round2(itemsTaxable + itemsCgst + itemsSgst + itemsIgst);
      const rawPreRoundTotal = round2(totalTaxable + cgst + sgst + igst + adjPostTaxTotal);
      const taxableNeg = totalTaxable < -0.004;
      const adjTooHigh = taxableNeg || rawPreRoundTotal < -0.004;
      const adjWarnMsg = taxableNeg
        ? "Taxable amount negative ho raha hai — pre-tax Less kam karein."
        : rawPreRoundTotal < -0.004
        ? "Less amount bill total se zyada hai"
        : "";
      const preRoundTotal = Math.max(0, rawPreRoundTotal);
      const roundedTotal = Math.round(preRoundTotal);
      const roundOff = round2(roundedTotal - preRoundTotal);
      return {
        party,
        bizStateCode,
        partyStateCode,
        isInterState,
        itemsCalc,
        grossTotal,
        totalDiscount: itemsDiscountTotal,
        itemsTaxable,
        taxableAmount: totalTaxable,
        cgst,
        sgst,
        igst,
        adjCalc,
        adjTaxableTotal,
        adjCgstTotal,
        adjSgstTotal,
        adjIgstTotal,
        adjPostTaxTotal,
        baseTotalBeforeAdjustments,
        validAdjustments,
        adjustmentNet,
        adjTooHigh,
        adjWarnMsg,
        preRoundTotal,
        roundOff,
        grandTotal: roundedTotal
      };
    }

    const billDiscount = Math.min(subTotal, Math.max(0, round2(ws.draft.discount)));
    const baseTotalBeforeAdjustments = Math.max(0, round2(subTotal - billDiscount));
    const adjTooHigh = baseTotalBeforeAdjustments + adjustmentNet < -0.004;
    const adjWarnMsg = adjTooHigh ? "Less amount bill total se zyada hai" : "";
    const grandTotal = Math.max(0, round2(baseTotalBeforeAdjustments + adjustmentNet));
    const totalDiscount = round2(itemsDiscountTotal + billDiscount);
    return {
      party,
      itemsCalc,
      grossTotal,
      subTotal,
      discount: billDiscount,
      itemsDiscountTotal,
      totalDiscount,
      adjCalc,
      adjTaxableTotal: 0,
      adjPostTaxTotal: adjustmentNet,
      baseTotalBeforeAdjustments,
      validAdjustments,
      adjustmentNet,
      adjTooHigh,
      adjWarnMsg,
      roundOff: 0,
      grandTotal
    };
  }

  function renderNewBillView(container) {
    const gst = isGSTMode();
    const d = ws.draft;
    if (!d.extra) {
      d.extra = { ChallanNo: "", ChallanDate: "", EWayBillNo: "", Transport: "", TransportID: "" };
    }
    const calc = calculateDraft();
    const isEditing = Boolean(d.editingBillId);
    const billNoDisplay = isEditing ? d.editingBillNo || d.editingBillId : getNextBillPreview();

    const itemsHtml = d.items
      .map((it, idx) => {
        const lc = calc.itemsCalc[idx];
        const discType = it.discountType === "Rs" ? "Rs" : "%";
        const discHintText =
          discType === "%" && lc.discount > 0 ? `= ${fmtINR(lc.discount)} off` : "";
        return `
          <div class="bi-card" data-item-idx="${idx}" data-item-id="${esc(it.itemId || "")}">
            <div class="item-editor-head">
              <span>Item #${idx + 1}</span>
              ${d.items.length > 1 ? `<button type="button" class="btn btn-danger-soft btn-sm" data-rem-item="${idx}">Remove</button>` : ""}
            </div>
            <div class="bi-full">
              <div class="bi-field">
                <label>Item / Service Name *</label>
                <input type="text" data-it-field="name" data-idx="${idx}" placeholder="Type or tap to pick from catalog" value="${esc(it.name)}" />
              </div>
            </div>
            ${
              gst
                ? `
              <div class="bi-row-2">
                <div class="bi-field">
                  <label>HSN/SAC</label>
                  <input type="text" data-it-field="hsn" data-idx="${idx}" placeholder="e.g. 8471" value="${esc(it.hsn || "")}" />
                </div>
                ${renderItemUnitHtml(it, idx, "data-it-field")}
              </div>
              <div class="bi-row-2">
                <div class="bi-field">
                  <label>Qty</label>
                  <input type="number" step="any" min="0" inputmode="decimal" data-it-field="qty" data-idx="${idx}" value="${esc(it.qty)}" />
                  ${renderSaleQtyStockHint(it, idx)}
                </div>
                <div class="bi-field">
                  <label>Rate (₹)</label>
                  <input type="number" step="any" min="0" inputmode="decimal" data-it-field="rate" data-idx="${idx}" placeholder="0.00" value="${esc(it.rate)}" />
                </div>
              </div>
              <div class="bi-row-disc">
                <div class="bi-field">
                  <label>Discount</label>
                  <div class="bi-disc-group">
                    <input type="number" step="any" min="0" inputmode="decimal" data-it-field="discountValue" data-idx="${idx}" placeholder="0" value="${esc(it.discountValue ?? "")}" />
                    <select data-it-field="discountType" data-idx="${idx}" aria-label="Discount type">
                      <option value="%" ${discType === "%" ? "selected" : ""}>%</option>
                      <option value="Rs" ${discType === "Rs" ? "selected" : ""}>₹</option>
                    </select>
                  </div>
                  <span class="disc-hint" data-disc-hint="${idx}">${esc(discHintText)}</span>
                </div>
                <div class="bi-field">
                  <label>GST %</label>
                  <select data-it-field="gstRate" data-idx="${idx}" aria-label="GST rate">
                    ${GST_RATES.map((r) => `<option value="${r}" ${Number(it.gstRate) === r ? "selected" : ""}>${r}%</option>`).join("")}
                  </select>
                </div>
              </div>
              ${renderCategoryItemStripsHtml(it, idx, "data-it-field")}
              <div class="item-line-preview">
                <span>Taxable: ${esc(fmtINR(lc.taxable))}</span>
                <span>Tax: ${esc(fmtINR(lc.taxAmount))}</span>
                <strong>Total: ${esc(fmtINR(lc.total))}</strong>
              </div>
            `
                : `
              <div class="bi-row-2">
                <div class="bi-field">
                  <label>Qty</label>
                  <input type="number" step="any" min="0" inputmode="decimal" data-it-field="qty" data-idx="${idx}" value="${esc(it.qty)}" />
                  ${renderSaleQtyStockHint(it, idx)}
                </div>
                ${renderItemUnitHtml(it, idx, "data-it-field")}
              </div>
              <div class="bi-row-2">
                <div class="bi-field">
                  <label>Rate (₹)</label>
                  <input type="number" step="any" min="0" inputmode="decimal" data-it-field="rate" data-idx="${idx}" placeholder="0.00" value="${esc(it.rate)}" />
                </div>
                <div class="bi-field">
                  <label>Discount</label>
                  <div class="bi-disc-group">
                    <input type="number" step="any" min="0" inputmode="decimal" data-it-field="discountValue" data-idx="${idx}" placeholder="0" value="${esc(it.discountValue ?? "")}" />
                    <select data-it-field="discountType" data-idx="${idx}" aria-label="Discount type">
                      <option value="%" ${discType === "%" ? "selected" : ""}>%</option>
                      <option value="Rs" ${discType === "Rs" ? "selected" : ""}>₹</option>
                    </select>
                  </div>
                  <span class="disc-hint" data-disc-hint="${idx}">${esc(discHintText)}</span>
                </div>
              </div>
              ${renderCategoryItemStripsHtml(it, idx, "data-it-field")}
              <div class="item-line-preview">
                <span>${lc.discount > 0 ? `After Disc (-${esc(fmtINR(lc.discount))})` : "Line Amount"}</span>
                <strong>${esc(fmtINR(lc.total))}</strong>
              </div>
            `
            }
          </div>
        `;
      })
      .join("");

    const paidPreview =
      d.paymentType === "full"
        ? calc.grandTotal
        : d.paymentType === "partial"
        ? Math.min(calc.grandTotal, Math.max(0, round2(d.partialAmount)))
        : 0;

    container.innerHTML = `
      ${
        isEditing
          ? `<div class="edit-bill-banner" role="status">
              <span>Editing Bill: <strong>${esc(d.editingBillNo || d.editingBillId)}</strong></span>
              <button type="button" class="btn btn-sm" id="nb-cancel-edit">Cancel Edit</button>
            </div>`
          : ""
      }
      <div class="page-head">
        <div>
          <h2>${isEditing ? `Edit ${gst ? "Tax Invoice" : "Bill"}` : gst ? "New Tax Invoice" : "New Estimate / Bill"}</h2>
          <small>${isEditing ? `Bill No: <strong>${esc(billNoDisplay)}</strong>` : `Next Bill No Preview: <strong>${esc(billNoDisplay)}</strong>`}</small>
        </div>
      </div>

      <div class="nb-grid">
        <div style="display:flex;flex-direction:column;gap:14px;">
          <!-- Party & Date -->
          <div class="card">
            <div class="form-grid">
              <div class="form-field party-combo">
                <label>Select Party *</label>
                <div class="party-combo-row">
                  <input id="nb-party-search" type="text" class="input" placeholder="Search party name or phone..." value="${esc(d.partyQuery)}" autocomplete="off" />
                  <button type="button" class="btn btn-secondary" id="nb-quick-add-party">+ Add</button>
                </div>
                <div id="nb-party-dropdown" class="party-dropdown hidden"></div>
                ${
                  calc.party
                    ? `<div class="selected-party-chip">
                        <div>
                          <strong>${esc(calc.party.Name)}</strong>
                          <div class="text-muted" style="font-size:12px;">
                            ${esc(calc.party.Phone || "No phone")}
                            ${gst && calc.party.GSTIN ? ` · GSTIN: ${esc(calc.party.GSTIN)}` : ""}
                            ${gst && calc.party.State ? ` · ${esc(calc.party.State)} (${esc(calc.partyStateCode)})` : ""}
                          </div>
                        </div>
                        <button type="button" class="btn btn-ghost btn-sm" id="nb-clear-party">Change</button>
                      </div>`
                    : ""
                }
              </div>

              <div class="form-row-2">
                <div class="form-field">
                  <label for="nb-date">Bill Date</label>
                  <input id="nb-date" type="date" class="input" value="${esc(d.billDate)}" />
                </div>
                <div class="form-field">
                  <label>${isEditing ? "Bill No (Locked)" : "Bill No (Auto)"}</label>
                  <input type="text" class="input" value="${esc(billNoDisplay)}" readonly style="background:#F8FAFC;font-weight:700;" />
                </div>
              </div>
            </div>
          </div>

          <!-- Line Items -->
          <div class="card">
            <div class="card-head">
              <h3>Items</h3>
              <button type="button" class="btn btn-secondary btn-sm" id="nb-add-item">+ Add Item</button>
            </div>
            <div class="items-stack" id="nb-items-stack">${itemsHtml}</div>
          </div>

          ${
            gst
              ? `
          <!-- Optional Transport / Challan Details Accordion (GST Mode) -->
          <details class="transport-accordion" id="nb-transport-acc" ${d.transportOpen ? "open" : ""}>
            <summary>Transport / Challan Details (Optional)</summary>
            <div class="transport-accordion-body">
              <div class="form-row-2">
                <div class="form-field">
                  <label for="ex-challan-no">Challan No</label>
                  <input id="ex-challan-no" data-extra-field="ChallanNo" type="text" class="input" placeholder="e.g. CH-101" value="${esc(d.extra.ChallanNo || "")}" />
                </div>
                <div class="form-field">
                  <label for="ex-challan-date">Challan Date</label>
                  <input id="ex-challan-date" data-extra-field="ChallanDate" type="date" class="input" value="${esc(d.extra.ChallanDate || "")}" />
                </div>
              </div>
              <div class="form-field">
                <label for="ex-eway">E-Way Bill No.</label>
                <input id="ex-eway" data-extra-field="EWayBillNo" type="text" class="input" placeholder="12-digit E-Way Bill number" value="${esc(d.extra.EWayBillNo || "")}" />
              </div>
              <div class="form-row-2">
                <div class="form-field">
                  <label for="ex-transport">Transport Name</label>
                  <input id="ex-transport" data-extra-field="Transport" type="text" class="input" placeholder="e.g. VRL Logistics" value="${esc(d.extra.Transport || "")}" />
                </div>
                <div class="form-field">
                  <label for="ex-transport-id">Transport ID / Vehicle</label>
                  <input id="ex-transport-id" data-extra-field="TransportID" type="text" class="input" placeholder="GSTIN / RJ14AB1234" value="${esc(d.extra.TransportID || "")}" />
                </div>
              </div>
            </div>
          </details>`
              : ""
          }

          <!-- Notes -->
          <div class="card">
            <div class="form-field">
              <label for="nb-notes">Notes / Remarks <span class="label-hint">(optional)</span></label>
              <textarea id="nb-notes" class="textarea" placeholder="Delivery note, PO number, or remarks...">${esc(d.notes)}</textarea>
            </div>
          </div>
        </div>

        <!-- Summary & Payment Sticky Column -->
        <div class="nb-summary-sticky card">
          <div class="card-head">
            <h3>Bill Summary</h3>
          </div>
          ${gst ? renderAdjustmentsEditorHtml(d.adjustments, "nb", true, calc.adjTooHigh, calc.adjCalc, calc.isInterState, calc.adjWarnMsg) : ""}
          <div id="nb-summary-body">${renderDraftSummaryInner(calc, paidPreview)}</div>
          ${!gst ? renderAdjustmentsEditorHtml(d.adjustments, "nb", false, calc.adjTooHigh, calc.adjCalc, false, calc.adjWarnMsg) : ""}
          <div class="summary-rows" style="margin-top:8px;">
            ${gst ? `<div class="summary-row ${Math.abs(calc.adjPostTaxTotal) > 0.004 ? "" : "hidden"}" id="nb-posttax-row"><span class="text-muted">Post-Tax Adjustment</span><strong id="nb-posttax-val" class="${calc.adjPostTaxTotal < 0 ? "text-green" : ""}">${calc.adjPostTaxTotal >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(calc.adjPostTaxTotal)))}</strong></div>` : ""}
            ${gst ? `<div class="summary-row"><span class="text-muted">Round Off</span><span id="nb-roundoff-val">${calc.roundOff >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(calc.roundOff)))}</span></div>` : ""}
            <div class="summary-row total"><span>Grand Total</span><span id="nb-grand-total-val">${esc(fmtINR(calc.grandTotal))}</span></div>
            ${(() => { const { separateAdjusted, cnAmount } = getEditingBillOffsets(); const due = Math.max(0, round2(calc.grandTotal - separateAdjusted - cnAmount - paidPreview)); return `${cnAmount > 0.005 ? `<div class="summary-row"><span class="text-muted">Credit Notes Linked</span><strong class="text-green">- ${esc(fmtINR(cnAmount))}</strong></div>` : ""}${separateAdjusted > 0.005 ? `<div class="summary-row"><span class="text-muted">Adjusted via Payments</span><strong class="text-green">${esc(fmtINR(separateAdjusted))}</strong></div>` : ""}${paidPreview > 0 ? `<div class="summary-row"><span class="text-green">Paid at Creation</span><strong class="text-green" id="nb-paid-val">${esc(fmtINR(paidPreview))}</strong></div>` : ""}<div class="summary-row"><span class="text-muted">Balance Due</span><strong id="nb-due-val" class="${due > 0.01 ? "text-red" : "text-green"}">${esc(fmtINR(due))}</strong></div>`; })()}
          </div>

          <div class="form-field" style="margin-top:16px;">
            <label>Payment at Creation</label>
            <div class="segmented">
              <button type="button" class="seg-btn ${d.paymentType === "unpaid" ? "active" : ""}" data-pay-type="unpaid">Unpaid</button>
              <button type="button" class="seg-btn ${d.paymentType === "partial" ? "active" : ""}" data-pay-type="partial">Partial Paid</button>
              <button type="button" class="seg-btn ${d.paymentType === "full" ? "active" : ""}" data-pay-type="full">Full Paid</button>
            </div>
          </div>

          <div id="nb-pay-details" class="form-grid" style="margin-top:12px;">
            ${
              d.paymentType === "partial"
                ? `<div class="form-field">
                    <label for="nb-partial-amt">Amount Received Now (₹)</label>
                    <input id="nb-partial-amt" type="number" step="any" min="0" class="input" placeholder="0.00" value="${esc(d.partialAmount)}" />
                  </div>`
                : ""
            }
            ${
              d.paymentType !== "unpaid"
                ? `<div class="form-field">
                    <label for="nb-pay-mode">Payment Mode</label>
                    <select id="nb-pay-mode" class="select">
                      ${["Cash", "UPI", "Bank"].map((m) => `<option value="${m}" ${d.paymentMode === m ? "selected" : ""}>${m}</option>`).join("")}
                    </select>
                  </div>`
                : ""
            }
          </div>

          <button type="button" class="btn btn-primary btn-block btn-lg" id="nb-save-btn" style="margin-top:16px;" ${calc.adjTooHigh ? "disabled" : ""}>
            ${isEditing ? "Update Bill" : `Save ${gst ? "Tax Invoice" : "Bill"}`} (${esc(fmtINR(calc.grandTotal))})
          </button>
        </div>
      </div>
    `;

    bindNewBillEvents(container);
  }

  function getEditingBillOffsets() {
    if (!ws.draft || !ws.draft.editingBillId) return { separateAdjusted: 0, cnAmount: 0 };
    const origBill = ws.bills.find(
      (b) => b.BillID === ws.draft.editingBillId || b.BillNo === ws.draft.editingBillNo
    );
    if (!origBill) return { separateAdjusted: 0, cnAmount: 0 };
    const sum = getBillPaymentSummary(origBill);
    return {
      separateAdjusted: Math.max(0, round2(sum.paidAmount - cleanZero(origBill.PaidAtCreation))),
      cnAmount: sum.creditNoteAmount
    };
  }

  function renderDraftSummaryInner(calc, _paidPreview) {
    if (isGSTMode()) {
      const stateInfo =
        calc.bizStateCode && calc.partyStateCode
          ? calc.isInterState
            ? `Inter-State (${calc.bizStateCode} &rarr; ${calc.partyStateCode}) · IGST`
            : `Intra-State (${calc.bizStateCode} &rarr; ${calc.partyStateCode}) · CGST + SGST`
          : "Set Shop & Party State Code in Settings for auto IGST";
      return `
        <div class="tax-mode-pill">${stateInfo}</div>
        <div class="summary-rows">
          <div class="summary-row"><span class="text-muted">Total Discount</span><span class="text-green" id="nb-total-disc-val">${calc.totalDiscount > 0 ? "- " : ""}${esc(fmtINR(calc.totalDiscount))}</span></div>
          <div class="summary-row ${Math.abs(calc.adjTaxableTotal || 0) > 0.004 ? "" : "hidden"}" id="nb-items-tax-row"><span class="text-muted">Items Taxable</span><span id="nb-items-tax-val">${esc(fmtINR(calc.itemsTaxable ?? calc.taxableAmount))}</span></div>
          <div class="summary-row ${Math.abs(calc.adjTaxableTotal || 0) > 0.004 ? "" : "hidden"}" id="nb-adj-taxable-row"><span class="text-muted">Other Charges (Taxable)</span><span id="nb-adj-taxable-val" class="${(calc.adjTaxableTotal || 0) < 0 ? "text-green" : ""}">${(calc.adjTaxableTotal || 0) >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(calc.adjTaxableTotal || 0)))}</span></div>
          <div class="summary-row"><span class="text-muted"><strong>Taxable Amount</strong></span><strong id="nb-taxable-val">${esc(fmtINR(calc.taxableAmount))}</strong></div>
          ${
            calc.isInterState
              ? `<div class="summary-row"><span class="text-muted">IGST</span><span id="nb-igst-val">${esc(fmtINR(calc.igst))}</span></div>`
              : `<div class="summary-row"><span class="text-muted">CGST</span><span id="nb-cgst-val">${esc(fmtINR(calc.cgst))}</span></div>
                 <div class="summary-row"><span class="text-muted">SGST</span><span id="nb-sgst-val">${esc(fmtINR(calc.sgst))}</span></div>`
          }
        </div>
      `;
    }

    return `
      <div class="summary-rows">
        <div class="summary-row"><span class="text-muted">Sub Total (After Item Disc)</span><strong id="nb-subtotal-val">${esc(fmtINR(calc.subTotal))}</strong></div>
        <div class="summary-row">
          <label for="nb-discount" class="text-muted" style="font-size:13.5px;">Extra Bill Disc (₹)</label>
          <input id="nb-discount" type="number" step="any" min="0" class="input" style="width:120px;min-height:36px;padding:5px 9px;text-align:right;" value="${esc(ws.draft.discount)}" placeholder="0" />
        </div>
        <div class="summary-row"><span class="text-muted">Total Discount</span><span class="text-green" id="nb-total-disc-val">${calc.totalDiscount > 0 ? "- " : ""}${esc(fmtINR(calc.totalDiscount))}</span></div>
      </div>
    `;
  }

  function bindDiscountInput(container) {
    const discInp = container.querySelector("#nb-discount");
    if (!discInp || discInp.dataset.bound) return;
    discInp.dataset.bound = "1";
    discInp.addEventListener("input", (e) => {
      ws.draft.discount = e.target.value;
      const nextCalc = calculateDraft();
      const d = ws.draft;
      const nextPaid =
        d.paymentType === "full"
          ? nextCalc.grandTotal
          : d.paymentType === "partial"
          ? Math.min(nextCalc.grandTotal, Math.max(0, round2(d.partialAmount)))
          : 0;
      const { separateAdjusted, cnAmount } = getEditingBillOffsets();
      const due = Math.max(0, round2(nextCalc.grandTotal - separateAdjusted - cnAmount - nextPaid));
      const tdEl = container.querySelector("#nb-total-disc-val");
      if (tdEl) tdEl.textContent = `${nextCalc.totalDiscount > 0 ? "- " : ""}${fmtINR(nextCalc.totalDiscount)}`;
      const gtEl = container.querySelector("#nb-grand-total-val");
      if (gtEl) gtEl.textContent = fmtINR(nextCalc.grandTotal);
      const pvEl = container.querySelector("#nb-paid-val");
      if (pvEl) pvEl.textContent = fmtINR(nextPaid);
      const dueEl = container.querySelector("#nb-due-val");
      if (dueEl) {
        dueEl.textContent = fmtINR(due);
        dueEl.className = due > 0.01 ? "text-red" : "text-green";
      }
      const warnEl = container.querySelector("#nb-adj-warn");
      if (warnEl) {
        warnEl.textContent = nextCalc.adjWarnMsg || "Less amount bill total se zyada hai";
        warnEl.classList.toggle("hidden", !nextCalc.adjTooHigh);
      }
      const saveBtn = container.querySelector("#nb-save-btn");
      if (saveBtn) {
        saveBtn.textContent = `${ws.draft.editingBillId ? "Update Bill" : "Save Bill"} (${fmtINR(nextCalc.grandTotal)})`;
        saveBtn.disabled = Boolean(nextCalc.adjTooHigh);
      }
    });
  }

  function refreshNewBillTotalsOnly(container) {
    const calc = calculateDraft();
    const d = ws.draft;
    const paidPreview =
      d.paymentType === "full"
        ? calc.grandTotal
        : d.paymentType === "partial"
        ? Math.min(calc.grandTotal, Math.max(0, round2(d.partialAmount)))
        : 0;

    // Update each line preview & percentage discount hint
    container.querySelectorAll(".bi-card[data-item-idx]").forEach((card) => {
      const idx = Number(card.dataset.itemIdx);
      const lc = calc.itemsCalc[idx];
      if (!lc) return;
      const hint = card.querySelector(`[data-disc-hint="${idx}"]`);
      if (hint) {
        hint.textContent =
          lc.discountType === "%" && lc.discount > 0 ? `= ${fmtINR(lc.discount)} off` : "";
      }
      const stockHintEl = card.querySelector(`[data-qty-stock-hint="${idx}"]`);
      if (stockHintEl) {
        const tmp = document.createElement("div");
        tmp.innerHTML = renderSaleQtyStockHint(d.items[idx], idx);
        const fresh = tmp.firstElementChild;
        if (fresh) {
          stockHintEl.className = fresh.className;
          stockHintEl.textContent = fresh.textContent;
        }
      }
      const preview = card.querySelector(".item-line-preview");
      if (!preview) return;
      if (isGSTMode()) {
        preview.innerHTML = `<span>Taxable: ${esc(fmtINR(lc.taxable))}</span><span>Tax: ${esc(fmtINR(lc.taxAmount))}</span><strong>Total: ${esc(fmtINR(lc.total))}</strong>`;
      } else {
        preview.innerHTML = `<span>${lc.discount > 0 ? `After Disc (-${esc(fmtINR(lc.discount))})` : "Line Amount"}</span><strong>${esc(fmtINR(lc.total))}</strong>`;
      }
    });

    // Update live tax pill inside each adjustment row without touching input focus
    if (isGSTMode() && calc.adjCalc && Array.isArray(calc.adjCalc.rowCalcs)) {
      calc.adjCalc.rowCalcs.forEach((rc, idx) => {
        const pill = container.querySelector(`[data-nb-adj-tax="${idx}"]`);
        if (pill) {
          pill.textContent = formatAdjTaxPillText(rc, calc.isInterState);
          pill.className = `adj-tax-pill ${rc.sign < 0 ? "less" : ""}`;
        }
      });
    }
    // Update summary without losing focus on discount or adjustment inputs
    const activeEl = document.activeElement;
    const activeId = activeEl ? activeEl.id : "";
    const inAdj = Boolean(activeEl && activeEl.closest && activeEl.closest(".adj-section"));
    const sumBody = container.querySelector("#nb-summary-body");
    if (sumBody && activeId !== "nb-discount" && !inAdj) {
      sumBody.innerHTML = renderDraftSummaryInner(calc, paidPreview);
      bindDiscountInput(container);
    } else if (isGSTMode()) {
      const itRow = container.querySelector("#nb-items-tax-row");
      const adRow = container.querySelector("#nb-adj-taxable-row");
      const showAdjTax = Math.abs(calc.adjTaxableTotal || 0) > 0.004;
      if (itRow) itRow.classList.toggle("hidden", !showAdjTax);
      if (adRow) adRow.classList.toggle("hidden", !showAdjTax);
      const itVal = container.querySelector("#nb-items-tax-val");
      if (itVal) itVal.textContent = fmtINR(calc.itemsTaxable ?? calc.taxableAmount);
      const adVal = container.querySelector("#nb-adj-taxable-val");
      if (adVal) {
        adVal.textContent = `${calc.adjTaxableTotal >= 0 ? "+" : "-"}${fmtINR(Math.abs(calc.adjTaxableTotal || 0))}`;
        adVal.className = (calc.adjTaxableTotal || 0) < 0 ? "text-green" : "";
      }
      const taxVal = container.querySelector("#nb-taxable-val");
      if (taxVal) taxVal.textContent = fmtINR(calc.taxableAmount);
      const igVal = container.querySelector("#nb-igst-val");
      if (igVal) igVal.textContent = fmtINR(calc.igst);
      const cgVal = container.querySelector("#nb-cgst-val");
      if (cgVal) cgVal.textContent = fmtINR(calc.cgst);
      const sgVal = container.querySelector("#nb-sgst-val");
      if (sgVal) sgVal.textContent = fmtINR(calc.sgst);
    }
    const postRow = container.querySelector("#nb-posttax-row");
    if (postRow) postRow.classList.toggle("hidden", Math.abs(calc.adjPostTaxTotal || 0) <= 0.004);
    const postVal = container.querySelector("#nb-posttax-val");
    if (postVal) {
      postVal.textContent = `${(calc.adjPostTaxTotal || 0) >= 0 ? "+" : "-"}${fmtINR(Math.abs(calc.adjPostTaxTotal || 0))}`;
      postVal.className = (calc.adjPostTaxTotal || 0) < 0 ? "text-green" : "";
    }
    const { separateAdjusted, cnAmount } = getEditingBillOffsets();
    const due = Math.max(0, round2(calc.grandTotal - separateAdjusted - cnAmount - paidPreview));
    const roEl = container.querySelector("#nb-roundoff-val");
    if (roEl) roEl.textContent = `${calc.roundOff >= 0 ? "+" : "-"}${fmtINR(Math.abs(calc.roundOff))}`;
    const gtEl = container.querySelector("#nb-grand-total-val");
    if (gtEl) gtEl.textContent = fmtINR(calc.grandTotal);
    const pvEl = container.querySelector("#nb-paid-val");
    if (pvEl) pvEl.textContent = fmtINR(paidPreview);
    const dueEl = container.querySelector("#nb-due-val");
    if (dueEl) { dueEl.textContent = fmtINR(due); dueEl.className = due > 0.01 ? "text-red" : "text-green"; }
    const warnEl = container.querySelector("#nb-adj-warn");
    if (warnEl) {
      warnEl.textContent = calc.adjWarnMsg || "Less amount bill total se zyada hai";
      warnEl.classList.toggle("hidden", !calc.adjTooHigh);
    }
    const saveBtn = container.querySelector("#nb-save-btn");
    if (saveBtn) {
      saveBtn.textContent = `${d.editingBillId ? "Update Bill" : `Save ${isGSTMode() ? "Tax Invoice" : "Bill"}`} (${fmtINR(calc.grandTotal)})`;
      saveBtn.disabled = Boolean(calc.adjTooHigh);
    }
  }

  function bindNewBillEvents(container) {
    const cancelEditBtn = container.querySelector("#nb-cancel-edit");
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener("click", () => {
        ws.draft = createEmptyDraft(ws.activeMode);
        renderNewBillView(container);
        showToast("Edit cancelled.", "info");
      });
    }
    const pSearch = container.querySelector("#nb-party-search");
    const pDrop = container.querySelector("#nb-party-dropdown");

    function renderPartyDrop(query) {
      const q = String(query || "").trim().toLowerCase();
      const hits = ws.parties.filter(
        (p) =>
          !q ||
          p.Name.toLowerCase().includes(q) ||
          p.Phone.toLowerCase().includes(q) ||
          (isGSTMode() && p.GSTIN.toLowerCase().includes(q))
      );
      if (hits.length === 0) {
        pDrop.innerHTML = `<div style="padding:12px;font-size:13px;color:#64748B;">No matching party. Tap <strong>+ Add</strong> to create one.</div>`;
      } else {
        pDrop.innerHTML = hits
          .slice(0, 30)
          .map(
            (p) => `
            <button type="button" class="party-opt" data-pick-party="${esc(p.PartyID)}">
              <div>
                <strong>${esc(p.Name)}</strong>
                <small>${esc(p.Phone || "No phone")}${isGSTMode() && p.State ? ` · ${esc(p.State)}` : ""}</small>
              </div>
              <span style="font-size:12px;color:#1D4ED8;font-weight:700;">Select</span>
            </button>`
          )
          .join("");
        pDrop.querySelectorAll("[data-pick-party]").forEach((opt) => {
          opt.addEventListener("click", () => {
            const p = findPartyById(opt.dataset.pickParty);
            if (!p) return;
            ws.draft.partyId = p.PartyID;
            ws.draft.partyQuery = p.Name;
            pDrop.classList.add("hidden");
            renderNewBillView(container);
          });
        });
      }
      pDrop.classList.remove("hidden");
    }

    pSearch.addEventListener("focus", () => renderPartyDrop(pSearch.value));
    pSearch.addEventListener("input", (e) => {
      ws.draft.partyQuery = e.target.value;
      renderPartyDrop(e.target.value);
    });

    const clearParty = container.querySelector("#nb-clear-party");
    if (clearParty) {
      clearParty.addEventListener("click", () => {
        ws.draft.partyId = "";
        ws.draft.partyQuery = "";
        renderNewBillView(container);
      });
    }

    container.querySelector("#nb-quick-add-party").addEventListener("click", () => {
      openPartyFormModal(null, (savedParty) => {
        if (savedParty) {
          ws.draft.partyId = savedParty.PartyID;
          ws.draft.partyQuery = savedParty.Name;
        }
        renderNewBillView(container);
      });
    });

    container.querySelector("#nb-date").addEventListener("change", (e) => {
      ws.draft.billDate = e.target.value || getTodayISO();
    });

    container.querySelector("#nb-notes").addEventListener("input", (e) => {
      ws.draft.notes = e.target.value;
    });

    container.querySelector("#nb-add-item").addEventListener("click", () => {
      ws.draft.items.push(createEmptyItem(ws.activeMode));
      renderNewBillView(container);
    });

    container.querySelectorAll("[data-rem-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.remItem);
        if (ws.draft.items.length > 1) {
          ws.draft.items.splice(idx, 1);
          renderNewBillView(container);
        }
      });
    });

    container.querySelectorAll("[data-it-field]").forEach((inp) => {
      const evName = inp.tagName === "SELECT" ? "change" : "input";
      inp.addEventListener(evName, (e) => {
        const idx = Number(inp.dataset.idx);
        const field = inp.dataset.itField;
        const item = ws.draft.items[idx];
        if (!item) return;
        const cardEl = inp.closest(".bi-card");
        if (!handleItemUnitField(item, field, e.target.value, cardEl) && !handleSqftCalcField(item, field, e.target.value, cardEl, idx)) {
          item[field] = e.target.value;
        }
        refreshNewBillTotalsOnly(container);
      });
    });

    attachCatalogPickers(container, ws.draft.items, "data-it-field", {
      rateMode: "sale",
      onSelect: () => renderNewBillView(container)
    });

    bindDiscountInput(container);
    if (!Array.isArray(ws.draft.adjustments)) ws.draft.adjustments = [];
    bindAdjustmentsEditor(
      container,
      ws.draft.adjustments,
      "nb",
      () => renderNewBillView(container),
      () => refreshNewBillTotalsOnly(container),
      () => ws.draft.items,
      isGSTMode()
    );

    container.querySelectorAll("[data-pay-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ws.draft.paymentType = btn.dataset.payType;
        renderNewBillView(container);
      });
    });

    const partialInp = container.querySelector("#nb-partial-amt");
    if (partialInp) {
      partialInp.addEventListener("input", (e) => {
        ws.draft.partialAmount = e.target.value;
        refreshNewBillTotalsOnly(container);
      });
    }

    const modeSel = container.querySelector("#nb-pay-mode");
    if (modeSel) {
      modeSel.addEventListener("change", (e) => {
        ws.draft.paymentMode = e.target.value;
      });
    }

    const transportAcc = container.querySelector("#nb-transport-acc");
    if (transportAcc) {
      transportAcc.addEventListener("toggle", () => {
        ws.draft.transportOpen = transportAcc.open;
      });
    }
    container.querySelectorAll("[data-extra-field]").forEach((inp) => {
      const evName = inp.type === "date" ? "change" : "input";
      inp.addEventListener(evName, (e) => {
        if (!ws.draft.extra) ws.draft.extra = {};
        ws.draft.extra[inp.dataset.extraField] = e.target.value;
      });
    });

    container.querySelector("#nb-save-btn").addEventListener("click", () => handleSaveBill(container));
  }

  async function handleSaveBill(container) {
    const gst = isGSTMode();
    const d = ws.draft;
    const calc = calculateDraft();

    if (!calc.party) {
      showToast("Please select or add a party first.", "error");
      return;
    }

    const validItems = calc.itemsCalc.filter((it) => String(it.name || "").trim() && it.qty > 0 && it.rate >= 0);
    if (validItems.length === 0) {
      showToast("Please add at least one item with name and quantity.", "error");
      return;
    }

    if (calc.adjTooHigh) {
      showToast(calc.adjWarnMsg || "Less amount bill total se zyada hai.", "error");
      return;
    }

    let paidAtCreation = 0;
    let status = "Unpaid";
    if (d.paymentType === "full") {
      paidAtCreation = calc.grandTotal;
      status = "Paid";
    } else if (d.paymentType === "partial") {
      paidAtCreation = Math.min(calc.grandTotal, Math.max(0, round2(d.partialAmount)));
      if (paidAtCreation <= 0) {
        showToast("Enter the partial payment amount received, or switch to Unpaid.", "error");
        return;
      }
      status = paidAtCreation >= calc.grandTotal ? "Paid" : "Partial";
    }
    const paymentMode = paidAtCreation > 0 ? d.paymentMode || "Cash" : "";

    let payload;
    if (gst) {
      const partyStateDisplay = calc.party.State
        ? `${calc.party.State}${calc.partyStateCode ? ` (${calc.partyStateCode})` : ""}`
        : "";
      const extraObj = { ...(d.extraRaw && typeof d.extraRaw === "object" ? d.extraRaw : {}) };
      if (d.extra) {
        ["ChallanNo", "ChallanDate", "EWayBillNo", "Transport", "TransportID"].forEach((k) => {
          const val = String(d.extra[k] || "").trim();
          if (val) extraObj[k] = val;
          else delete extraObj[k];
        });
      }
      extraObj.adjustments = calc.validAdjustments;
      payload = {
        BillDate: d.billDate || getTodayISO(),
        PartyID: calc.party.PartyID,
        PartyName: calc.party.Name,
        PartyPhone: calc.party.Phone,
        PartyGSTIN: calc.party.GSTIN,
        PartyState: partyStateDisplay,
        ItemsJSON: validItems.map((it) => ({
          itemId: String(it.itemId || "").trim(),
          name: String(it.name).trim(),
          hsn: String(it.hsn || "").trim(),
          qty: it.qty,
          unit: it.unit || "NOS",
          rate: it.rate,
          discountValue: it.discountValue,
          discountType: it.discountType,
          discount: it.discount,
          gstRate: it.gstRate,
          taxable: it.taxable,
          taxAmount: it.taxAmount,
          total: it.total,
          ...pickLineItemMetaPayload(it)
        })),
        ExtraJSON: Object.keys(extraObj).length > 0 ? JSON.stringify(extraObj) : "",
        TotalDiscount: calc.totalDiscount,
        TaxableAmount: calc.taxableAmount,
        CGST: calc.cgst,
        SGST: calc.sgst,
        IGST: calc.igst,
        RoundOff: calc.roundOff,
        GrandTotal: calc.grandTotal,
        PaidAtCreation: paidAtCreation,
        PaymentMode: paymentMode,
        Status: status,
        Notes: String(d.notes || "").trim()
      };
    } else {
      const ngExtraObj = { ...(d.extraRaw && typeof d.extraRaw === "object" ? d.extraRaw : {}) };
      ngExtraObj.adjustments = calc.validAdjustments;
      payload = {
        BillDate: d.billDate || getTodayISO(),
        PartyID: calc.party.PartyID,
        PartyName: calc.party.Name,
        PartyPhone: calc.party.Phone,
        ItemsJSON: validItems.map((it) => ({
          itemId: String(it.itemId || "").trim(),
          name: String(it.name).trim(),
          qty: it.qty,
          unit: it.unit || "NOS",
          rate: it.rate,
          discountValue: it.discountValue,
          discountType: it.discountType,
          discount: it.discount,
          total: it.total,
          ...pickLineItemMetaPayload(it)
        })),
        ExtraJSON: JSON.stringify(ngExtraObj),
        SubTotal: calc.subTotal,
        Discount: calc.discount,
        TotalDiscount: calc.totalDiscount,
        GrandTotal: calc.grandTotal,
        PaidAtCreation: paidAtCreation,
        PaymentMode: paymentMode,
        Status: status,
        Notes: String(d.notes || "").trim()
      };
    }

    const isEditing = Boolean(d.editingBillId);
    if (isEditing) {
      payload.BillID = d.editingBillId;
      payload.BillNo = d.editingBillNo;
    }

    const saveBtn = container.querySelector("#nb-save-btn");
    saveBtn.disabled = true;
    saveBtn.innerHTML = `<span class="spinner"></span> ${isEditing ? "Updating Bill..." : `Saving ${gst ? "Tax Invoice" : "Bill"}...`}`;

    try {
      const prevIds = new Set(ws.bills.map((b) => b.BillID || b.BillNo));
      const postRes = await wsPost("saveBill", payload);
      applyStockSync((postRes && postRes.stockSync) || (postRes && postRes.data && postRes.data.stockSync));

      // Optimistically apply edited bill & payment sync if backend returned them
      if (isEditing) {
        const retBillObj = (postRes && (postRes.bill || (postRes.data && postRes.data.bill))) || null;
        const patchedBill = normalizeBill({ ...payload, ...(retBillObj || {}), BillID: d.editingBillId, BillNo: d.editingBillNo });
        const bIdx = ws.bills.findIndex((b) => b.BillID === d.editingBillId || b.BillNo === d.editingBillNo);
        if (bIdx >= 0) ws.bills[bIdx] = patchedBill;

        if (postRes && postRes.deletedPaymentId) {
          const delId = normId(postRes.deletedPaymentId);
          ws.payments = ws.payments.filter((p) => p.PaymentID !== delId);
        }
        if (postRes && (postRes.payment || (postRes.data && postRes.data.payment))) {
          const syncedPay = normalizePayment(postRes.payment || postRes.data.payment);
          const pIdx = ws.payments.findIndex((p) => p.PaymentID === syncedPay.PaymentID);
          if (pIdx >= 0) ws.payments[pIdx] = syncedPay;
          else ws.payments.push(syncedPay);
        }
        persistWorkspaceCache();
      }

      // Re-sync so backend-assigned BillNo, BillID, NextInvoiceNo & auto-logged Payment row arrive cleanly!
      await syncData({ silent: true });

      const retBillNo = String(
        (isEditing ? d.editingBillNo : "") ||
          postRes.BillNo ||
          (postRes.bill && postRes.bill.BillNo) ||
          (postRes.data && postRes.data.BillNo) ||
          ""
      );
      const matched =
        (isEditing && ws.bills.find((b) => b.BillID === d.editingBillId || b.BillNo === d.editingBillNo)) ||
        (retBillNo && ws.bills.find((b) => b.BillNo === retBillNo)) ||
        ws.bills.find((b) => !prevIds.has(b.BillID || b.BillNo) && b.PartyID === payload.PartyID) ||
        null;

      // Build immutable snapshot merging backend IDs/BillNo with guaranteed payload ItemsJSON, ExtraJSON, TotalDiscount & Party fields
      const matchedItems =
        matched && Array.isArray(matched.ItemsJSON) && matched.ItemsJSON.length > 0
          ? matched.ItemsJSON
          : payload.ItemsJSON;
      const savedBill = JSON.parse(
        JSON.stringify(
          enrichBillForPdf(
            normalizeBill({
              ...payload,
              ...(matched || {}),
              PartyAddress: (calc.party && calc.party.Address) || "",
              ItemsJSON: matchedItems,
              ExtraJSON: (matched && matched.ExtraJSON) || payload.ExtraJSON || "",
              TotalDiscount:
                matched && matched.TotalDiscount > 0
                  ? matched.TotalDiscount
                  : payload.TotalDiscount || 0,
              BillNo: (matched && matched.BillNo) || retBillNo || getNextBillPreview()
            })
          )
        )
      );

      ws.draft = createEmptyDraft(ws.activeMode);
      if (ws.currentTab === "new-bill") renderActiveView();
      openBillSuccessModal(savedBill, isEditing);
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || (isEditing ? "Failed to update bill." : "Failed to save bill."), "error");
      if (saveBtn && saveBtn.isConnected) {
        saveBtn.disabled = false;
        saveBtn.textContent = `${isEditing ? "Update Bill" : `Save ${gst ? "Tax Invoice" : "Bill"}`} (${fmtINR(calc.grandTotal)})`;
      }
    }
  }

  function openBillSuccessModal(bill, isUpdated = false) {
    const body = openModal({
      title: isUpdated ? "Bill Updated Successfully!" : "Bill Saved Successfully!",
      bodyHtml: `
        <div style="text-align:center;padding:8px 0 14px;">
          <div class="lock-icon-circle lock-icon-green" style="width:54px;height:54px;">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <div style="font-size:19px;font-weight:800;">${esc(bill.BillNo)}</div>
          <div class="text-muted" style="font-size:14px;">${esc(bill.PartyName)} &bull; <strong>${esc(fmtINR(bill.GrandTotal))}</strong></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:9px;">
          <button type="button" class="btn btn-primary btn-block" id="bs-pdf">Download A4 Bill PDF</button>
          <button type="button" class="btn btn-outline-teal btn-block" id="bs-challan">Download Delivery Challan</button>
          <button type="button" class="btn btn-whatsapp btn-block" id="bs-wa">Share on WhatsApp</button>
          <button type="button" class="btn btn-secondary btn-block" id="bs-new">Create Another Bill</button>
          <button type="button" class="btn btn-ghost btn-block" id="bs-history">Go to Bills History</button>
        </div>
      `
    });
    body.querySelector("#bs-pdf").addEventListener("click", () => triggerBillPdf(bill));
    body.querySelector("#bs-challan").addEventListener("click", () => openDeliveryChallanModal(bill));
    body.querySelector("#bs-wa").addEventListener("click", () => shareBillWhatsApp(bill));
    body.querySelector("#bs-new").addEventListener("click", () => closeModal(true));
    body.querySelector("#bs-history").addEventListener("click", () => {
      closeModal(true);
      switchTab("bills");
    });
  }

  /* ---- 3. PARTIES & OUTSTANDING ---- */
  function renderPartiesView(container) {
    const outMap = getPartyOutstandingMap();
    let totalDue = 0;
    let pendingCount = 0;
    let settledCount = 0;
    ws.parties.forEach((p) => {
      const rec = outMap.get(p.PartyID) || { outstanding: 0 };
      if (rec.outstanding > 0.004) {
        totalDue = round2(totalDue + rec.outstanding);
        pendingCount += 1;
      } else {
        settledCount += 1;
      }
    });

    const q = ws.partySearch.trim().toLowerCase();
    const filtered = ws.parties
      .filter((p) => {
        const out = (outMap.get(p.PartyID) || { outstanding: 0 }).outstanding;
        if (ws.partyFilter === "pending" && out <= 0.004) return false;
        if (ws.partyFilter === "settled" && out > 0.004) return false;
        if (!q) return true;
        return (
          p.Name.toLowerCase().includes(q) ||
          p.Phone.toLowerCase().includes(q) ||
          (isGSTMode() && p.GSTIN.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const oa = (outMap.get(a.PartyID) || { outstanding: 0 }).outstanding;
        const ob = (outMap.get(b.PartyID) || { outstanding: 0 }).outstanding;
        if (ob !== oa) return ob - oa;
        return a.Name.localeCompare(b.Name);
      });

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Parties &amp; Outstanding</h2>
          <small>Total Pending Receivable: <strong class="text-red">${esc(fmtINR(totalDue))}</strong></small>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="pt-add-btn">+ Add Party</button>
      </div>

      <div class="toolbar">
        <div class="search-wrap">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="pt-search" type="search" class="input" placeholder="Search party name or phone..." value="${esc(ws.partySearch)}" />
        </div>
        <div class="filter-pills">
          <button type="button" class="pill-btn ${ws.partyFilter === "all" ? "active" : ""}" data-pfilter="all">All (${ws.parties.length})</button>
          <button type="button" class="pill-btn ${ws.partyFilter === "pending" ? "active" : ""}" data-pfilter="pending">Pending Udhaar (${pendingCount})</button>
          <button type="button" class="pill-btn ${ws.partyFilter === "settled" ? "active" : ""}" data-pfilter="settled">Settled (${settledCount})</button>
        </div>
      </div>

      ${
        filtered.length === 0
          ? `<div class="empty-state"><h3>No parties found</h3><p>${ws.parties.length === 0 ? "Add your first customer/party to track bills and outstanding." : "Try clearing your search or switching filter."}</p><button type="button" class="btn btn-primary" id="pt-empty-add">+ Add Party</button></div>`
          : `<div class="list-stack">
              ${filtered
                .map((p) => {
                  const rec = outMap.get(p.PartyID) || { billed: 0, paid: 0, outstanding: 0 };
                  const dueClass = rec.outstanding > 0.004 ? "text-red" : "text-green";
                  return `
                    <div class="party-row-card" data-open-party="${esc(p.PartyID)}">
                      <div class="row-main">
                        <div>
                          <div class="row-title">${esc(p.Name)}</div>
                          <div class="row-sub">
                            ${esc(p.Phone || "No phone")}
                            ${isGSTMode() && p.State ? ` · ${esc(p.State)}` : ""}
                          </div>
                        </div>
                        <div class="row-amount">
                          <strong class="${dueClass}">${esc(fmtINR(Math.abs(rec.outstanding)))}${rec.outstanding < -0.004 ? " Cr" : ""}</strong>
                          <small>${rec.outstanding > 0.004 ? "Pending Due" : rec.outstanding < -0.004 ? "Advance" : "Settled"}</small>
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>`
      }
    `;

    $("pt-add-btn").addEventListener("click", () => openPartyFormModal(null, () => renderActiveView()));
    const emptyAdd = $("pt-empty-add");
    if (emptyAdd) emptyAdd.addEventListener("click", () => openPartyFormModal(null, () => renderActiveView()));

    const sInp = $("pt-search");
    sInp.addEventListener("input", (e) => {
      ws.partySearch = e.target.value;
      const pos = e.target.selectionStart;
      renderPartiesView(container);
      const n = $("pt-search");
      if (n) {
        n.focus();
        if (typeof pos === "number") n.setSelectionRange(pos, pos);
      }
    });

    container.querySelectorAll("[data-pfilter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ws.partyFilter = btn.dataset.pfilter;
        renderPartiesView(container);
      });
    });

    container.querySelectorAll("[data-open-party]").forEach((card) => {
      card.addEventListener("click", () => {
        ws.selectedPartyId = card.dataset.openParty;
        switchTab("ledger");
      });
    });
  }

  /* ---- 4. PARTY LEDGER TIMELINE ---- */
  function renderLedgerView(container) {
    const ledger = buildPartyLedger(ws.selectedPartyId);
    if (!ledger) {
      switchTab("parties");
      return;
    }
    const p = ledger.party;
    const dueClass = ledger.outstanding > 0.004 ? "text-red" : "text-green";

    container.innerHTML = `
      <div style="margin-bottom:12px;">
        <button type="button" class="btn btn-secondary btn-sm" id="lg-back">&larr; Back to Parties</button>
      </div>

      <div class="ledger-hero">
        <div class="row-main">
          <div>
            <h2 style="margin:0;font-size:20px;">${esc(p.Name)}</h2>
            <div class="row-sub">
              ${esc(p.Phone || "No phone")}${p.Address ? ` · ${esc(p.Address)}` : ""}
              ${isGSTMode() && p.GSTIN ? `<br/>GSTIN: <strong>${esc(p.GSTIN)}</strong>` : ""}
              ${isGSTMode() && p.State ? ` · ${esc(p.State)}${p.StateCode ? ` (${esc(p.StateCode)})` : ""}` : ""}
            </div>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-secondary btn-sm" id="lg-edit-party">Edit</button>
            <button type="button" class="btn btn-danger-soft btn-sm" id="lg-del-party">Delete</button>
          </div>
        </div>

        <div class="ledger-stats-row cols-7">
          <div class="mini-stat"><span>Opening Bal.</span><strong>${esc(fmtINR(ledger.openingBalance))}</strong></div>
          <div class="mini-stat"><span>Total Billed</span><strong>${esc(fmtINR(ledger.totalBilled))}</strong></div>
          <div class="mini-stat"><span>Debit Notes (+)</span><strong style="color:#B45309;">${esc(fmtINR(ledger.totalDebitNotes))}</strong></div>
          <div class="mini-stat"><span>Credit Notes (-)</span><strong class="text-green">${esc(fmtINR(ledger.totalCreditNotes))}</strong></div>
          <div class="mini-stat"><span>Total Paid</span><strong class="text-green">${esc(fmtINR(ledger.totalPaid))}</strong></div>
          <div class="mini-stat"><span>JV Adj (+/-)</span><strong style="color:#5B21B6;">${(ledger.jvCustomerDr - ledger.jvCustomerCr) >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(ledger.jvCustomerDr - ledger.jvCustomerCr)))}</strong></div>
          <div class="mini-stat"><span>Net Outstanding</span><strong class="${dueClass}">${esc(fmtINR(Math.abs(ledger.outstanding)))}${ledger.outstanding < -0.004 ? " Cr" : ""}</strong></div>
        </div>

        <div class="row-actions" style="border-top:none;padding-top:4px;">
          <button type="button" class="btn btn-emerald btn-sm" id="lg-receive-btn">+ Receive Payment</button>
          <button type="button" class="btn btn-outline-blue btn-sm" id="lg-new-note-btn">+ Credit / Debit Note</button>
          <button type="button" class="btn btn-primary btn-sm" id="lg-stmt-pdf">Statement PDF</button>
          <button type="button" class="btn btn-whatsapp btn-sm" id="lg-wa-rem">WhatsApp Reminder</button>
        </div>
      </div>

      <h3 style="margin:0 0 10px;font-size:15px;font-weight:800;">Ledger Timeline</h3>
      ${
        ledger.timeline.length === 0
          ? `<div class="empty-state"><h3>No entries yet</h3><p>Bills, Credit/Debit Notes, and payments for this party will appear chronologically here.</p></div>`
          : `<div class="list-stack">
              ${ledger.timeline
                .map((item) => {
                  const cls =
                    item.type === "bill"
                      ? "tl-bill"
                      : item.type === "payment"
                      ? "tl-payment"
                      : item.type === "credit-note"
                      ? "tl-cn"
                      : item.type === "debit-note"
                      ? "tl-dn"
                      : item.type === "jv"
                      ? "tl-jv"
                      : "tl-opening";
                  let extraHtml = "";
                  let actionsHtml = "";
                  let badgeHtml = "";

                  if (item.type === "payment") {
                    const pay = item.raw;
                    const allocs = getEffectiveAllocations(pay);
                    const unadj = getPaymentUnadjusted(pay);
                    if (allocs.length > 0) {
                      const adjText = allocs
                        .map((a) => `${a.billNo || a.billId} (${fmtINR(a.amount)})`)
                        .join(", ");
                      extraHtml += `<div class="pay-adj-note">Adjusted: ${esc(adjText)}</div>`;
                    }
                    if (unadj > 0.01) {
                      extraHtml += `<div class="pay-unadj-pill">${esc(fmtINR(unadj))} Unadjusted (Advance)</div>`;
                    }
                    actionsHtml = `
                      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:7px;">
                        ${unadj > 0.01 ? `<button type="button" class="btn btn-primary btn-xs" data-adjust-pay="${esc(pay.PaymentID)}">Adjust Bills</button>` : ""}
                        <button type="button" class="btn btn-outline-blue btn-xs" data-edit-pay="${esc(pay.PaymentID)}">Edit</button>
                        <button type="button" class="btn btn-danger-soft btn-xs" data-del-pay="${esc(pay.PaymentID)}">Delete</button>
                      </div>
                    `;
                  } else if (item.type === "bill") {
                    const bill = item.raw;
                    const paySum = getBillPaymentSummary(bill);
                    const chExtra = getNormalizedBillExtra(bill);
                    extraHtml = `
                      <div style="margin-top:4px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;">
                        ${getStatusBadgeHtml(paySum.status)}
                        ${paySum.creditNoteAmount > 0.01 ? `<span class="cn-mini-badge">CN: -${esc(fmtINR(paySum.creditNoteAmount))}</span>` : ""}
                        ${chExtra.challanNo ? `<span class="ch-mini-badge">Challan: ${esc(chExtra.challanNo)}</span>` : ""}
                        ${
                          paySum.status === "Partial"
                            ? `<span class="text-green">Paid ${esc(fmtINR(paySum.settledTotal))}</span> · <span class="text-red">Due ${esc(fmtINR(paySum.balanceDue))}</span>`
                            : ""
                        }
                      </div>
                    `;
                    actionsHtml = `
                      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:7px;">
                        <button type="button" class="btn btn-outline-blue btn-xs" data-edit-bill="${esc(bill.BillID)}">Edit</button>
                        <button type="button" class="btn btn-secondary btn-xs" data-note-bill="${esc(bill.BillID)}">CN / DN</button>
                        <button type="button" class="btn btn-outline-teal btn-xs" data-challan-bill="${esc(bill.BillID)}">Challan</button>
                        <button type="button" class="btn btn-secondary btn-xs" data-pdf-bill="${esc(bill.BillID)}">Bill PDF</button>
                      </div>
                    `;
                  } else if (item.type === "credit-note" || item.type === "debit-note") {
                    const note = item.raw;
                    const isDebit = note.NoteType === "Debit";
                    badgeHtml = `<span class="badge ${isDebit ? "badge-dn" : "badge-cn"}" style="margin-left:6px;font-size:10.5px;">${isDebit ? "DN" : "CN"}</span>`;
                    actionsHtml = `
                      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:7px;">
                        <button type="button" class="btn btn-secondary btn-xs" data-pdf-note="${esc(note.NoteID)}">PDF</button>
                        <button type="button" class="btn btn-whatsapp-soft btn-xs" data-wa-note="${esc(note.NoteID)}">WhatsApp</button>
                        <button type="button" class="btn btn-outline-blue btn-xs" data-edit-note="${esc(note.NoteID)}">Edit</button>
                        <button type="button" class="btn btn-danger-soft btn-xs" data-del-note="${esc(note.NoteID)}">Delete</button>
                      </div>
                    `;
                  } else if (item.type === "jv") {
                    const jv = item.raw;
                    badgeHtml = `<span class="badge badge-jv" style="margin-left:6px;font-size:10.5px;">JV</span>`;
                    actionsHtml = `
                      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:7px;">
                        <button type="button" class="btn btn-secondary btn-xs" data-pdf-jv="${esc(jv.VoucherID)}">PDF</button>
                        <button type="button" class="btn btn-outline-blue btn-xs" data-edit-jv="${esc(jv.VoucherID)}">Edit</button>
                      </div>
                    `;
                  }

                  return `
                    <div class="timeline-item ${cls}">
                      <div style="min-width:0;flex:1;">
                        <strong style="font-size:14.5px;">${esc(item.title)}</strong>${badgeHtml}
                        <div class="row-sub">
                          ${item.date ? esc(fmtDate(item.date)) : "Opening"}
                          ${item.subtitle ? ` · ${esc(item.subtitle)}` : ""}
                        </div>
                        ${extraHtml}
                        ${actionsHtml}
                      </div>
                      <div class="row-amount">
                        ${item.debit > 0 ? `<strong class="text-red">+ ${esc(fmtINR(item.debit))}</strong>` : `<strong class="text-green">- ${esc(fmtINR(item.credit))}</strong>`}
                        <small>Bal: ${esc(fmtINR(Math.abs(item.runningBalance)))}${item.runningBalance < -0.004 ? " Cr" : ""}</small>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>`
      }
    `;

    $("lg-back").addEventListener("click", () => switchTab("parties"));
    $("lg-edit-party").addEventListener("click", () => openPartyFormModal(p, () => renderActiveView()));
    $("lg-receive-btn").addEventListener("click", () => openReceivePaymentModal(p, () => renderActiveView()));
    $("lg-new-note-btn").addEventListener("click", () => startNewNote({ partyId: p.PartyID, noteType: "Credit" }));
    $("lg-stmt-pdf").addEventListener("click", () => triggerStatementPdf(ledger));
    $("lg-wa-rem").addEventListener("click", () => sharePartyReminderWhatsApp(p, ledger.outstanding));

    container.querySelectorAll("[data-note-bill]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.noteBill;
        const b = ledger.bills.find((x) => x.BillID === key || x.BillNo === key);
        if (b) startNewNote({ partyId: p.PartyID, originalBill: b, noteType: "Credit" });
      });
    });
    container.querySelectorAll("[data-pdf-note]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const n = ledger.notes.find((x) => x.NoteID === btn.dataset.pdfNote);
        if (n) triggerNotePdf(n);
      });
    });
    container.querySelectorAll("[data-wa-note]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const n = ledger.notes.find((x) => x.NoteID === btn.dataset.waNote);
        if (n) shareNoteWhatsApp(n);
      });
    });
    container.querySelectorAll("[data-edit-note]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const n = ledger.notes.find((x) => x.NoteID === btn.dataset.editNote);
        if (n) startEditNote(n);
      });
    });
    container.querySelectorAll("[data-del-note]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const n = ledger.notes.find((x) => x.NoteID === btn.dataset.delNote);
        if (n) confirmAndDeleteNote(n);
      });
    });

    container.querySelectorAll("[data-adjust-pay]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pay = ledger.payments.find((x) => x.PaymentID === btn.dataset.adjustPay);
        if (pay) openReceivePaymentModal(p, () => renderActiveView(), { editingPayment: pay, scrollToBills: true });
      });
    });

    container.querySelectorAll("[data-edit-pay]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pay = ledger.payments.find((x) => x.PaymentID === btn.dataset.editPay);
        if (pay) openReceivePaymentModal(p, () => renderActiveView(), { editingPayment: pay, scrollToBills: false });
      });
    });

    $("lg-del-party").addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "Delete Party?",
        message: `Delete ${p.Name}? Existing bills and payments may still remain in the sheet.`,
        confirmLabel: "Delete Party",
        danger: true
      });
      if (!ok) return;
      try {
        await wsPost("deleteParty", { PartyID: p.PartyID });
        showToast("Party deleted.", "success");
        await syncData({ silent: true });
        switchTab("parties");
      } catch (err) {
        if (err && err.isAuthLock) return;
        showToast((err && err.message) || "Failed to delete party.", "error");
      }
    });

    container.querySelectorAll("[data-del-pay]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pay = ledger.payments.find((x) => x.PaymentID === btn.dataset.delPay);
        if (!pay) return;
        const ok = await confirmDialog({
          title: "Delete Payment?",
          message: `Remove payment of ${fmtINR(pay.Amount)} (${pay.Mode}) dated ${fmtDate(pay.PaymentDate)}?`,
          confirmLabel: "Delete Payment",
          danger: true
        });
        if (!ok) return;
        try {
          await wsPost("deletePayment", { PaymentID: pay.PaymentID });
          showToast("Payment deleted.", "success");
          await syncData({ silent: true });
        } catch (err) {
          if (err && err.isAuthLock) return;
          showToast((err && err.message) || "Failed to delete payment.", "error");
        }
      });
    });

    container.querySelectorAll("[data-edit-bill]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.editBill;
        const b = ledger.bills.find((x) => x.BillID === key || x.BillNo === key);
        if (b) startEditBill(b);
      });
    });

    container.querySelectorAll("[data-pdf-bill]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const b = ledger.bills.find((x) => x.BillID === btn.dataset.pdfBill);
        if (b) triggerBillPdf(b);
      });
    });

    container.querySelectorAll("[data-challan-bill]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.challanBill;
        const b = ledger.bills.find((x) => x.BillID === key || x.BillNo === key);
        if (b) openDeliveryChallanModal(b, () => renderActiveView());
      });
    });

    container.querySelectorAll("[data-pdf-jv]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const jv = ws.journalVouchers.find((x) => x.VoucherID === btn.dataset.pdfJv);
        if (jv) triggerJVPdf(jv);
      });
    });

    container.querySelectorAll("[data-edit-jv]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const jv = ws.journalVouchers.find((x) => x.VoucherID === btn.dataset.editJv);
        if (jv) openJVModal(jv, () => renderActiveView());
      });
    });
  }

  /* ---- 5. BILLS & CREDIT/DEBIT NOTES HISTORY ---- */
  async function confirmAndDeleteNote(note) {
    if (!note) return;
    const ok = await confirmDialog({
      title: `Delete ${note.NoteType} Note?`,
      message: `Permanently delete ${note.NoteType} Note ${note.NoteNo} (${fmtINR(note.GrandTotal)}) for ${note.PartyName}?`,
      confirmLabel: "Delete Note",
      danger: true
    });
    if (!ok) return;
    try {
      const delRes = await wsPost("deleteNote", { NoteID: note.NoteID, NoteNo: note.NoteNo });
      ws.notes = ws.notes.filter((x) => x.NoteID !== note.NoteID && x.NoteNo !== note.NoteNo);
      const updBills = (delRes && delRes.updatedBills) || (delRes && delRes.data && delRes.data.updatedBills);
      if (Array.isArray(updBills)) updBills.forEach(upsertBillInState);
      applyStockSync((delRes && delRes.stockSync) || (delRes && delRes.data && delRes.data.stockSync));
      persistWorkspaceCache();
      showToast(`${note.NoteType} Note ${note.NoteNo} deleted.`, "success");
      renderActiveView();
      await syncData({ silent: true });
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to delete note.", "error");
    }
  }

  function renderNoteRowCard(note) {
    const isDebit = note.NoteType === "Debit";
    return `
      <div class="bill-row-card" style="border-left:4px solid ${isDebit ? "#D97706" : "#059669"};">
        <div class="row-main">
          <div>
            <div class="row-title">
              <span>${esc(note.NoteNo || "Note")}</span>
              <span class="badge ${isDebit ? "badge-dn" : "badge-cn"}">${isDebit ? "Debit Note (+)" : "Credit Note (-)"}</span>
            </div>
            <div class="row-sub">
              <strong>${esc(note.PartyName || "Customer")}</strong> &bull; ${esc(fmtDate(note.NoteDate))}
              ${note.OriginalBillNo ? ` &bull; Against: <strong>${esc(note.OriginalBillNo)}</strong>` : ""}
              ${note.Reason ? ` &bull; ${esc(note.Reason)}` : ""}
            </div>
          </div>
          <div class="row-amount">
            <strong class="${isDebit ? "text-red" : "text-green"}">${isDebit ? "+" : "-"} ${esc(fmtINR(note.GrandTotal))}</strong>
            <small>${isDebit ? "Adds Udhaar" : "Reduces Udhaar"}</small>
          </div>
        </div>
        <div class="row-actions">
          <button type="button" class="btn btn-outline-blue btn-sm" data-note-edit="${esc(note.NoteID)}">Edit</button>
          <button type="button" class="btn btn-secondary btn-sm" data-note-pdf="${esc(note.NoteID)}">PDF</button>
          <button type="button" class="btn btn-whatsapp-soft btn-sm" data-note-wa="${esc(note.NoteID)}">WhatsApp</button>
          <button type="button" class="btn btn-danger-soft btn-sm" data-note-del="${esc(note.NoteID)}">Delete</button>
        </div>
      </div>
    `;
  }

  function renderNewBillSwitcher(container) {
    const isPur = ws.newBillTab === "purchase";
    const segHtml = `
      <div class="bills-seg-bar" role="tablist">
        <button type="button" class="bills-seg-btn ${!isPur ? "active" : ""}" data-nb-tab="sale">Sale Bill</button>
        <button type="button" class="bills-seg-btn ${isPur ? "active" : ""}" data-nb-tab="purchase">Purchase Bill</button>
      </div>
    `;
    const slot = document.createElement("div");
    container.innerHTML = segHtml;
    container.appendChild(slot);
    container.querySelectorAll("[data-nb-tab]").forEach((b) => {
      b.addEventListener("click", () => {
        ws.newBillTab = b.dataset.nbTab;
        renderNewBillSwitcher(container);
      });
    });
    if (isPur) renderPurchaseBillView(slot);
    else renderNewBillView(slot);
  }

  function renderPartiesSwitcher(container) {
    const isSup = ws.partiesViewTab === "suppliers";
    const segHtml = `
      <div class="bills-seg-bar" role="tablist">
        <button type="button" class="bills-seg-btn ${!isSup ? "active" : ""}" data-pt-tab="customers">Customers (Receive)</button>
        <button type="button" class="bills-seg-btn ${isSup ? "active" : ""}" data-pt-tab="suppliers">Suppliers (Pay)</button>
      </div>
    `;
    const slot = document.createElement("div");
    container.innerHTML = segHtml;
    container.appendChild(slot);
    container.querySelectorAll("[data-pt-tab]").forEach((b) => {
      b.addEventListener("click", () => {
        ws.partiesViewTab = b.dataset.ptTab;
        renderPartiesSwitcher(container);
      });
    });
    if (isSup) renderSuppliersView(slot);
    else renderPartiesView(slot);
  }

  function renderBillsView(container) {
    const allowedTabs = ["invoices", "purchases", "notes", "expenses", "jv", "stock"];
    const viewTab = allowedTabs.includes(ws.billsViewTab) ? ws.billsViewTab : "invoices";
    const segHeader = `
      <div class="bills-scroll-bar" role="tablist">
        <button type="button" class="bills-seg-btn ${viewTab === "invoices" ? "active" : ""}" data-bv-tab="invoices">Sales (${ws.bills.length})</button>
        <button type="button" class="bills-seg-btn ${viewTab === "purchases" ? "active" : ""}" data-bv-tab="purchases">Purchases (${ws.purchases.length})</button>
        <button type="button" class="bills-seg-btn ${viewTab === "notes" ? "active" : ""}" data-bv-tab="notes">Notes (${ws.notes.length + ws.purchaseNotes.length})</button>
        <button type="button" class="bills-seg-btn ${viewTab === "expenses" ? "active" : ""}" data-bv-tab="expenses">Expenses (${ws.expenses.length})</button>
        <button type="button" class="bills-seg-btn ${viewTab === "jv" ? "active" : ""}" data-bv-tab="jv">JV (${ws.journalVouchers.length})</button>
        <button type="button" class="bills-seg-btn ${viewTab === "stock" ? "active" : ""}" data-bv-tab="stock">${isInventoryEnabled() ? "Stock" : "Items"} (${ws.items.length})</button>
      </div>
    `;

    if (viewTab === "purchases") {
      renderPurchasesHistoryBranch(container, segHeader);
      return;
    }
    if (viewTab === "expenses") {
      renderExpensesBranch(container, segHeader);
      return;
    }
    if (viewTab === "jv") {
      renderJVBranch(container, segHeader);
      return;
    }
    if (viewTab === "stock") {
      renderStockBranch(container, segHeader);
      return;
    }

    const isNotesTab = viewTab === "notes";
    if (isNotesTab) {
      const isPurNotes = ws.notesSubTab === "purchase";
      const subBar = `
        <div class="seg-sub-bar">
          <button type="button" class="bills-seg-btn ${!isPurNotes ? "active" : ""}" data-ns-tab="sales">Sales Notes (${ws.notes.length})</button>
          <button type="button" class="bills-seg-btn ${isPurNotes ? "active" : ""}" data-ns-tab="purchase">Purchase Notes (${ws.purchaseNotes.length})</button>
        </div>
      `;
      if (isPurNotes) {
        renderPurchaseNotesBranch(container, segHeader + subBar);
        return;
      }
      const q = ws.noteSearch.trim().toLowerCase();
      const filteredNotes = [...ws.notes]
        .sort((a, b) => {
          const d = String(b.NoteDate).localeCompare(String(a.NoteDate));
          if (d !== 0) return d;
          return String(b.NoteNo || "").localeCompare(String(a.NoteNo || ""));
        })
        .filter((n) => {
          if (ws.noteFilter !== "all" && n.NoteType !== ws.noteFilter) return false;
          if (!q) return true;
          return (
            n.NoteNo.toLowerCase().includes(q) ||
            n.PartyName.toLowerCase().includes(q) ||
            n.OriginalBillNo.toLowerCase().includes(q) ||
            n.Reason.toLowerCase().includes(q)
          );
        });
      const cnSum = round2(filteredNotes.filter((n) => n.NoteType === "Credit").reduce((s, n) => s + toNum(n.GrandTotal), 0));
      const dnSum = round2(filteredNotes.filter((n) => n.NoteType === "Debit").reduce((s, n) => s + toNum(n.GrandTotal), 0));

      container.innerHTML = `
        ${segHeader}${subBar}
        <div class="page-head">
          <div>
            <h2>Sales Credit / Debit Notes</h2>
            <small>CN: <strong class="text-green">${esc(fmtINR(cnSum))}</strong> · DN: <strong style="color:#B45309;">${esc(fmtINR(dnSum))}</strong></small>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="nt-new-btn">+ Credit / Debit Note</button>
        </div>

        <div class="toolbar">
          <div class="search-wrap">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input id="nt-search" type="search" class="input" placeholder="Search Note No, Party, Bill No, Reason..." value="${esc(ws.noteSearch)}" />
          </div>
          <div class="filter-pills">
            <button type="button" class="pill-btn ${ws.noteFilter === "all" ? "active" : ""}" data-nfilter="all">All</button>
            <button type="button" class="pill-btn ${ws.noteFilter === "Credit" ? "active" : ""}" data-nfilter="Credit">Credit Note</button>
            <button type="button" class="pill-btn ${ws.noteFilter === "Debit" ? "active" : ""}" data-nfilter="Debit">Debit Note</button>
          </div>
        </div>

        ${
          filteredNotes.length === 0
            ? `<div class="empty-state"><h3>No notes found</h3><p>${ws.notes.length === 0 ? "Create a Credit Note (sales return/discount) or Debit Note (extra charge) anytime." : "Try clearing your search or filter."}</p><button type="button" class="btn btn-primary" id="nt-empty-add">+ Credit / Debit Note</button></div>`
            : `<div class="list-stack">${filteredNotes.map(renderNoteRowCard).join("")}</div>`
        }
      `;

      container.querySelectorAll("[data-bv-tab]").forEach((btn) => {
        btn.addEventListener("click", () => { ws.billsViewTab = btn.dataset.bvTab; renderBillsView(container); });
      });
      container.querySelectorAll("[data-ns-tab]").forEach((btn) => {
        btn.addEventListener("click", () => { ws.notesSubTab = btn.dataset.nsTab; renderBillsView(container); });
      });
      $("nt-new-btn").addEventListener("click", () => startNewNote());
      const emptyAdd = $("nt-empty-add");
      if (emptyAdd) emptyAdd.addEventListener("click", () => startNewNote());
      const nInp = $("nt-search");
      nInp.addEventListener("input", (e) => {
        ws.noteSearch = e.target.value;
        const pos = e.target.selectionStart;
        renderBillsView(container);
        const next = $("nt-search");
        if (next) {
          next.focus();
          if (typeof pos === "number") next.setSelectionRange(pos, pos);
        }
      });
      container.querySelectorAll("[data-nfilter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          ws.noteFilter = btn.dataset.nfilter;
          renderBillsView(container);
        });
      });
      container.querySelectorAll("[data-note-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const n = ws.notes.find((x) => x.NoteID === btn.dataset.noteEdit);
          if (n) startEditNote(n);
        });
      });
      container.querySelectorAll("[data-note-pdf]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const n = ws.notes.find((x) => x.NoteID === btn.dataset.notePdf);
          if (n) triggerNotePdf(n);
        });
      });
      container.querySelectorAll("[data-note-wa]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const n = ws.notes.find((x) => x.NoteID === btn.dataset.noteWa);
          if (n) shareNoteWhatsApp(n);
        });
      });
      container.querySelectorAll("[data-note-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const n = ws.notes.find((x) => x.NoteID === btn.dataset.noteDel);
          if (n) confirmAndDeleteNote(n);
        });
      });
      return;
    }

    const today = getTodayISO();
    const monthPrefix = today.slice(0, 7);
    const q = ws.billSearch.trim().toLowerCase();

    const filtered = sortBillsNewestFirst(ws.bills).filter((b) => {
      if (ws.billDateFilter === "today" && b.BillDate !== today) return false;
      if (ws.billDateFilter === "month" && !String(b.BillDate).startsWith(monthPrefix)) return false;
      if (ws.billDateFilter === "custom" && ws.billCustomDate && b.BillDate !== ws.billCustomDate) return false;
      if (!q) return true;
      return (
        b.BillNo.toLowerCase().includes(q) ||
        b.PartyName.toLowerCase().includes(q) ||
        b.PartyPhone.toLowerCase().includes(q) ||
        b.Notes.toLowerCase().includes(q)
      );
    });

    const filteredTotal = round2(filtered.reduce((s, b) => s + toNum(b.GrandTotal), 0));

    container.innerHTML = `
      ${segHeader}
      <div class="page-head">
        <div>
          <h2>Bills History</h2>
          <small>${filtered.length} ${filtered.length === 1 ? "bill" : "bills"} · Total: <strong>${esc(fmtINR(filteredTotal))}</strong></small>
        </div>
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline-blue btn-sm" id="bl-new-note-btn">+ Credit / Debit Note</button>
          <button type="button" class="btn btn-primary btn-sm" id="bl-new-btn">+ New Bill</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="search-wrap">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="bl-search" type="search" class="input" placeholder="Search Bill No, Party, Phone..." value="${esc(ws.billSearch)}" />
        </div>
        <div class="filter-pills">
          <button type="button" class="pill-btn ${ws.billDateFilter === "all" ? "active" : ""}" data-bfilter="all">All</button>
          <button type="button" class="pill-btn ${ws.billDateFilter === "today" ? "active" : ""}" data-bfilter="today">Today</button>
          <button type="button" class="pill-btn ${ws.billDateFilter === "month" ? "active" : ""}" data-bfilter="month">This Month</button>
          <button type="button" class="pill-btn ${ws.billDateFilter === "custom" ? "active" : ""}" data-bfilter="custom">Date</button>
          ${ws.billDateFilter === "custom" ? `<input type="date" id="bl-custom-date" class="input" style="min-height:36px;padding:4px 9px;width:auto;" value="${esc(ws.billCustomDate)}" />` : ""}
        </div>
      </div>

      ${
        filtered.length === 0
          ? `<div class="empty-state"><h3>No bills found</h3><p>${ws.bills.length === 0 ? "You haven't created any bills in this software yet." : "Try clearing your search or date filter."}</p></div>`
          : `<div class="list-stack">${filtered.map(renderBillRowCard).join("")}</div>`
      }
    `;

    container.querySelectorAll("[data-bv-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ws.billsViewTab = btn.dataset.bvTab;
        renderBillsView(container);
      });
    });
    $("bl-new-note-btn").addEventListener("click", () => startNewNote());
    $("bl-new-btn").addEventListener("click", () => switchTab("new-bill"));
    const sInp = $("bl-search");
    sInp.addEventListener("input", (e) => {
      ws.billSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderBillsView(container);
      const n = $("bl-search");
      if (n) {
        n.focus();
        if (typeof pos === "number") n.setSelectionRange(pos, pos);
      }
    });

    container.querySelectorAll("[data-bfilter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ws.billDateFilter = btn.dataset.bfilter;
        if (ws.billDateFilter === "custom" && !ws.billCustomDate) ws.billCustomDate = getTodayISO();
        renderBillsView(container);
      });
    });

    const cd = $("bl-custom-date");
    if (cd) {
      cd.addEventListener("change", (e) => {
        ws.billCustomDate = e.target.value;
        renderBillsView(container);
      });
    }

    bindBillCardActions(container);
  }

  /* ---- 6. CREATE / EDIT CREDIT NOTE & DEBIT NOTE ---- */
  function createEmptyNoteDraft(mode, noteType = "Credit") {
    return {
      editingNoteId: null,
      editingNoteNo: "",
      noteType: noteType === "Debit" ? "Debit" : "Credit",
      partyId: "",
      partyQuery: "",
      noteDate: getTodayISO(),
      originalBillId: "",
      originalBillNo: "",
      originalBillDate: "",
      reason: noteType === "Debit" ? "Rate Difference" : "Sales Return",
      customReason: "",
      affectsStock: noteType !== "Debit",
      items: [createEmptyItem(mode)],
      discount: "",
      notes: ""
    };
  }

  function startNewNote({ partyId = "", originalBill = null, noteType = "Credit" } = {}) {
    const nd = createEmptyNoteDraft(ws.activeMode, noteType);
    if (partyId) {
      const p = findPartyById(partyId);
      if (p) {
        nd.partyId = p.PartyID;
        nd.partyQuery = p.Name;
      }
    }
    if (originalBill) {
      nd.partyId = originalBill.PartyID || nd.partyId;
      nd.partyQuery = originalBill.PartyName || nd.partyQuery;
      nd.originalBillId = originalBill.BillID || "";
      nd.originalBillNo = originalBill.BillNo || "";
      nd.originalBillDate = parseDateISO(originalBill.BillDate) || "";
    }
    ws.noteDraft = nd;
    switchTab("note-editor");
  }

  function startEditNote(note) {
    if (!note) return;
    const gst = isGSTMode();
    const isCustomReason = note.Reason && !NOTE_REASONS.includes(note.Reason);
    let rawItems = [];
    if (Array.isArray(note.ItemsJSON)) rawItems = note.ItemsJSON;
    else if (typeof note.ItemsJSON === "string" && note.ItemsJSON.trim()) {
      try {
        const parsed = JSON.parse(note.ItemsJSON);
        if (Array.isArray(parsed)) rawItems = parsed;
      } catch (_e) {}
    }
    const items =
      rawItems.length > 0
        ? rawItems.map((it) => {
            const hasType = it.discountType === "%" || it.discountType === "Rs";
            const dVal =
              it.discountValue !== undefined && it.discountValue !== null && it.discountValue !== ""
                ? String(it.discountValue)
                : toNum(it.discount) > 0
                ? String(it.discount)
                : "";
            const dType = hasType ? it.discountType : toNum(it.discount) > 0 ? "Rs" : "%";
            return gst
              ? {
                  id: uid(),
                  itemId: String(it.itemId || ""),
                  name: String(it.name || ""),
                  hsn: String(it.hsn || ""),
                  qty: String(it.qty ?? "1"),
                  unit: String(it.unit || "NOS").toUpperCase(),
                  rate: String(it.rate ?? ""),
                  discountValue: dVal,
                  discountType: dType,
                  gstRate: String(it.gstRate ?? "5"),
                  metaNote: String(it.metaNote || ""),
                  designNo: String(it.designNo || ""),
                  color: String(it.color || ""),
                  mrp: it.mrp !== undefined ? String(it.mrp) : "",
                  batchNo: String(it.batchNo || ""),
                  serialNo: String(it.serialNo || ""),
                  warrantyMonths: it.warrantyMonths !== undefined ? String(it.warrantyMonths) : "",
                  meta: it.meta && typeof it.meta === "object" ? { ...it.meta } : {}
                }
              : {
                  id: uid(),
                  itemId: String(it.itemId || ""),
                  name: String(it.name || ""),
                  qty: String(it.qty ?? "1"),
                  unit: String(it.unit || "NOS").toUpperCase(),
                  rate: String(it.rate ?? ""),
                  metaNote: String(it.metaNote || ""),
                  designNo: String(it.designNo || ""),
                  color: String(it.color || ""),
                  mrp: it.mrp !== undefined ? String(it.mrp) : "",
                  batchNo: String(it.batchNo || ""),
                  serialNo: String(it.serialNo || ""),
                  warrantyMonths: it.warrantyMonths !== undefined ? String(it.warrantyMonths) : "",
                  meta: it.meta && typeof it.meta === "object" ? { ...it.meta } : {},
                  discountValue: dVal,
                  discountType: dType
                };
          })
        : [createEmptyItem(ws.activeMode)];

    ws.noteDraft = {
      editingNoteId: note.NoteID || "",
      editingNoteNo: note.NoteNo || "",
      noteType: note.NoteType === "Debit" ? "Debit" : "Credit",
      partyId: note.PartyID || "",
      partyQuery: note.PartyName || "",
      noteDate: parseDateISO(note.NoteDate) || getTodayISO(),
      originalBillId: note.OriginalBillID || "",
      originalBillNo: note.OriginalBillNo || "",
      originalBillDate: parseDateISO(note.OriginalBillDate) || "",
      reason: isCustomReason ? "Other" : note.Reason || (note.NoteType === "Debit" ? "Rate Difference" : "Sales Return"),
      customReason: isCustomReason ? note.Reason : "",
      affectsStock: note.AffectsStock !== undefined ? Boolean(note.AffectsStock) : (note.NoteType !== "Debit" && isStockReturnReason(note.Reason)),
      items,
      discount: !gst && toNum(note.Discount) > 0 ? String(note.Discount) : "",
      notes: String(note.Notes || "")
    };
    switchTab("note-editor");
  }

  function calculateNoteDraft() {
    const d = ws.noteDraft;
    const gst = isGSTMode();
    const party = findPartyById(d.partyId);
    const bizStateCode = resolveStateCode(ws.settings.StateCode, ws.settings.State);
    const partyStateCode = party ? resolveStateCode(party.StateCode, party.State) : "";
    const isInterState = Boolean(gst && bizStateCode && partyStateCode && bizStateCode !== partyStateCode);

    let subTotal = 0;
    let itemsDiscountTotal = 0;
    let taxableAmount = 0;
    let totalTax = 0;

    const itemsCalc = d.items.map((it) => {
      const qty = Math.max(0, toNum(it.qty));
      const rate = Math.max(0, toNum(it.rate));
      const rawUnit = it.unitMode === "OTHER" ? (it.customUnit ?? it.unit) : it.unit;
      const unit = String(rawUnit || "NOS").trim().toUpperCase() || "NOS";
      const gross = round2(qty * rate);
      const discountType = it.discountType === "Rs" ? "Rs" : "%";
      const rawDiscVal = Math.max(0, toNum(it.discountValue !== undefined ? it.discountValue : it.discount));
      const discount =
        discountType === "%"
          ? Math.min(gross, round2((gross * rawDiscVal) / 100))
          : Math.min(gross, round2(rawDiscVal));
      const lineNet = Math.max(0, round2(gross - discount));
      itemsDiscountTotal = round2(itemsDiscountTotal + discount);

      if (gst) {
        const gRate = Math.max(0, toNum(it.gstRate));
        const taxAmt = round2((lineNet * gRate) / 100);
        const total = round2(lineNet + taxAmt);
        taxableAmount = round2(taxableAmount + lineNet);
        totalTax = round2(totalTax + taxAmt);
        return { ...it, qty, unit, rate, discountValue: rawDiscVal, discountType, discount, taxable: lineNet, gstRate: gRate, taxAmount: taxAmt, total };
      }
      subTotal = round2(subTotal + lineNet);
      return { ...it, qty, unit, rate, discountValue: rawDiscVal, discountType, discount, total: lineNet };
    });

    if (gst) {
      const cgst = isInterState ? 0 : round2(totalTax / 2);
      const sgst = isInterState ? 0 : round2(totalTax - cgst);
      const igst = isInterState ? totalTax : 0;
      const exact = round2(taxableAmount + cgst + sgst + igst);
      const rounded = Math.round(exact);
      return {
        party,
        bizStateCode,
        partyStateCode,
        isInterState,
        itemsCalc,
        totalDiscount: itemsDiscountTotal,
        taxableAmount,
        cgst,
        sgst,
        igst,
        roundOff: round2(rounded - exact),
        grandTotal: rounded
      };
    }

    const billDisc = Math.min(subTotal, Math.max(0, round2(d.discount)));
    return {
      party,
      itemsCalc,
      subTotal,
      discount: billDisc,
      totalDiscount: round2(itemsDiscountTotal + billDisc),
      grandTotal: Math.max(0, round2(subTotal - billDisc))
    };
  }

  function renderNoteEditorView(container) {
    if (!ws.noteDraft) ws.noteDraft = createEmptyNoteDraft(ws.activeMode, "Credit");
    const d = ws.noteDraft;
    const gst = isGSTMode();
    const isEditing = Boolean(d.editingNoteId);
    const isDebit = d.noteType === "Debit";
    const calc = calculateNoteDraft();
    const noteNoDisplay = isEditing ? d.editingNoteNo || d.editingNoteId : getNextNotePreview(d.noteType);
    const partyBills = d.partyId
      ? sortBillsNewestFirst(ws.bills.filter((b) => b.PartyID === d.partyId))
      : [];

    const itemsHtml = d.items
      .map((it, idx) => {
        const lc = calc.itemsCalc[idx];
        const discType = it.discountType === "Rs" ? "Rs" : "%";
        const discHint = discType === "%" && lc.discount > 0 ? `= ${fmtINR(lc.discount)} off` : "";
        return `
          <div class="bi-card" data-nt-item-idx="${idx}" data-item-id="${esc(it.itemId || "")}">
            <div class="item-editor-head">
              <span>Item #${idx + 1}</span>
              ${d.items.length > 1 ? `<button type="button" class="btn btn-danger-soft btn-sm" data-nt-rem="${idx}">Remove</button>` : ""}
            </div>
            <div class="bi-full">
              <div class="bi-field">
                <label>Item / Service Name *</label>
                <input type="text" data-nt-field="name" data-idx="${idx}" placeholder="Type or tap to pick from catalog" value="${esc(it.name)}" />
              </div>
            </div>
            ${
              gst
                ? `
              <div class="bi-row-2">
                <div class="bi-field">
                  <label>HSN/SAC</label>
                  <input type="text" data-nt-field="hsn" data-idx="${idx}" placeholder="e.g. 8471" value="${esc(it.hsn || "")}" />
                </div>
                ${renderItemUnitHtml(it, idx, "data-nt-field")}
              </div>
              <div class="bi-row-2">
                <div class="bi-field">
                  <label>Qty</label>
                  <input type="number" step="any" min="0" inputmode="decimal" data-nt-field="qty" data-idx="${idx}" value="${esc(it.qty)}" />
                </div>
                <div class="bi-field">
                  <label>Rate (₹)</label>
                  <input type="number" step="any" min="0" inputmode="decimal" data-nt-field="rate" data-idx="${idx}" placeholder="0.00" value="${esc(it.rate)}" />
                </div>
              </div>
              <div class="bi-row-disc">
                <div class="bi-field">
                  <label>Discount</label>
                  <div class="bi-disc-group">
                    <input type="number" step="any" min="0" inputmode="decimal" data-nt-field="discountValue" data-idx="${idx}" placeholder="0" value="${esc(it.discountValue ?? "")}" />
                    <select data-nt-field="discountType" data-idx="${idx}" aria-label="Discount type">
                      <option value="%" ${discType === "%" ? "selected" : ""}>%</option>
                      <option value="Rs" ${discType === "Rs" ? "selected" : ""}>₹</option>
                    </select>
                  </div>
                  <span class="disc-hint" data-nt-disc-hint="${idx}">${esc(discHint)}</span>
                </div>
                <div class="bi-field">
                  <label>GST %</label>
                  <select data-nt-field="gstRate" data-idx="${idx}" aria-label="GST rate">${GST_RATES.map((r) => `<option value="${r}" ${Number(it.gstRate) === r ? "selected" : ""}>${r}%</option>`).join("")}</select>
                </div>
              </div>
              <div class="item-line-preview"><span>Taxable: ${esc(fmtINR(lc.taxable))}</span><span>Tax: ${esc(fmtINR(lc.taxAmount))}</span><strong>Total: ${esc(fmtINR(lc.total))}</strong></div>
            `
                : `
              <div class="bi-row-2">
                <div class="bi-field">
                  <label>Qty</label>
                  <input type="number" step="any" min="0" inputmode="decimal" data-nt-field="qty" data-idx="${idx}" value="${esc(it.qty)}" />
                </div>
                ${renderItemUnitHtml(it, idx, "data-nt-field")}
              </div>
              <div class="bi-row-2">
                <div class="bi-field">
                  <label>Rate (₹)</label>
                  <input type="number" step="any" min="0" inputmode="decimal" data-nt-field="rate" data-idx="${idx}" placeholder="0.00" value="${esc(it.rate)}" />
                </div>
                <div class="bi-field">
                  <label>Discount</label>
                  <div class="bi-disc-group">
                    <input type="number" step="any" min="0" inputmode="decimal" data-nt-field="discountValue" data-idx="${idx}" placeholder="0" value="${esc(it.discountValue ?? "")}" />
                    <select data-nt-field="discountType" data-idx="${idx}" aria-label="Discount type">
                      <option value="%" ${discType === "%" ? "selected" : ""}>%</option>
                      <option value="Rs" ${discType === "Rs" ? "selected" : ""}>₹</option>
                    </select>
                  </div>
                  <span class="disc-hint" data-nt-disc-hint="${idx}">${esc(discHint)}</span>
                </div>
              </div>
              <div class="item-line-preview"><span>${lc.discount > 0 ? `After Disc (-${esc(fmtINR(lc.discount))})` : "Line Amount"}</span><strong>${esc(fmtINR(lc.total))}</strong></div>
            `
            }
          </div>
        `;
      })
      .join("");

    const impactPartyName = (calc.party && calc.party.Name) || "Party";
    const summaryHtml = () => {
      const impactPill = `<div class="note-impact-pill ${isDebit ? "debit" : "credit"}" id="nt-impact-pill">${isDebit ? "Increases" : "Reduces"} ${esc(impactPartyName)} Outstanding by ${esc(fmtINR(calc.grandTotal))}</div>`;
      if (gst) {
        return `
          ${impactPill}
          <div class="summary-rows">
            <div class="summary-row"><span class="text-muted">Total Discount</span><span class="text-green">${calc.totalDiscount > 0 ? "- " : ""}${esc(fmtINR(calc.totalDiscount))}</span></div>
            <div class="summary-row"><span class="text-muted">Taxable Amount</span><strong>${esc(fmtINR(calc.taxableAmount))}</strong></div>
            ${
              calc.isInterState
                ? `<div class="summary-row"><span class="text-muted">IGST</span><span>${esc(fmtINR(calc.igst))}</span></div>`
                : `<div class="summary-row"><span class="text-muted">CGST</span><span>${esc(fmtINR(calc.cgst))}</span></div>
                   <div class="summary-row"><span class="text-muted">SGST</span><span>${esc(fmtINR(calc.sgst))}</span></div>`
            }
            <div class="summary-row"><span class="text-muted">Round Off</span><span>${calc.roundOff >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(calc.roundOff)))}</span></div>
            <div class="summary-row total"><span>Grand Total</span><span id="nt-grand-total-val">${esc(fmtINR(calc.grandTotal))}</span></div>
          </div>
        `;
      }
      return `
        ${impactPill}
        <div class="summary-rows">
          <div class="summary-row"><span class="text-muted">Sub Total</span><strong>${esc(fmtINR(calc.subTotal))}</strong></div>
          <div class="summary-row">
            <label for="nt-bill-disc" class="text-muted" style="font-size:13.5px;">Extra Discount (₹)</label>
            <input id="nt-bill-disc" type="number" step="any" min="0" class="input" style="width:120px;min-height:36px;padding:5px 9px;text-align:right;" value="${esc(d.discount)}" placeholder="0" />
          </div>
          <div class="summary-row"><span class="text-muted">Total Discount</span><span class="text-green">${calc.totalDiscount > 0 ? "- " : ""}${esc(fmtINR(calc.totalDiscount))}</span></div>
          <div class="summary-row total"><span>Grand Total</span><span id="nt-grand-total-val">${esc(fmtINR(calc.grandTotal))}</span></div>
        </div>
      `;
    };

    container.innerHTML = `
      <div style="margin-bottom:10px;">
        <button type="button" class="btn btn-secondary btn-sm" id="nt-back-btn">&larr; Back to Notes</button>
      </div>
      ${isEditing ? `<div class="edit-bill-banner"><span>Editing ${esc(d.noteType)} Note: <strong>${esc(noteNoDisplay)}</strong> (Type locked)</span><button type="button" class="btn btn-sm" id="nt-cancel-edit">Cancel</button></div>` : ""}
      <div class="page-head">
        <div>
          <h2>${isEditing ? `Edit ${d.noteType} Note` : `New ${d.noteType} Note`}</h2>
          <small>${isEditing ? "Note No" : "Next Note No Preview"}: <strong>${esc(noteNoDisplay)}</strong></small>
        </div>
      </div>

      <div class="note-type-switch">
        <button type="button" class="note-type-card credit ${!isDebit ? "active" : ""}" data-nt-type="Credit" ${isEditing ? "disabled" : ""}>
          <strong>Credit Note (-)</strong>
          <small>Sales Return / Discount — Reduces Udhaar</small>
        </button>
        <button type="button" class="note-type-card debit ${isDebit ? "active" : ""}" data-nt-type="Debit" ${isEditing ? "disabled" : ""}>
          <strong>Debit Note (+)</strong>
          <small>Extra Charge / Rate Diff — Increases Udhaar</small>
        </button>
      </div>

      <div class="nb-grid">
        <div style="display:flex;flex-direction:column;gap:14px;">
          <div class="card">
            <div class="form-grid">
              <div class="form-field party-combo">
                <label>Select Party *</label>
                <div class="party-combo-row">
                  <input id="nt-party-search" type="text" class="input" placeholder="Search party name or phone..." value="${esc(d.partyQuery)}" autocomplete="off" />
                </div>
                <div id="nt-party-dropdown" class="party-dropdown hidden"></div>
                ${
                  calc.party
                    ? `<div class="selected-party-chip">
                        <div><strong>${esc(calc.party.Name)}</strong><div class="text-muted" style="font-size:12px;">${esc(calc.party.Phone || "No phone")}${gst && calc.party.GSTIN ? ` · GSTIN: ${esc(calc.party.GSTIN)}` : ""}</div></div>
                        <button type="button" class="btn btn-ghost btn-sm" id="nt-clear-party">Change</button>
                      </div>`
                    : ""
                }
              </div>

              <div class="form-row-2">
                <div class="form-field">
                  <label for="nt-date">Note Date</label>
                  <input id="nt-date" type="date" class="input" value="${esc(d.noteDate)}" />
                </div>
                <div class="form-field">
                  <label>${isEditing ? "Note No (Locked)" : "Note No (Auto)"}</label>
                  <input type="text" class="input" value="${esc(noteNoDisplay)}" readonly style="background:#F8FAFC;font-weight:700;" />
                </div>
              </div>

              <div class="form-field">
                <label for="nt-orig-bill">Against Original Bill <span class="label-hint">(optional)</span></label>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <select id="nt-orig-bill" class="select" style="flex:1;min-width:190px;">
                    <option value="">None / General Note</option>
                    ${partyBills
                      .map(
                        (b) => `<option value="${esc(b.BillID)}" ${d.originalBillId === b.BillID ? "selected" : ""}>${esc(b.BillNo)} · ${esc(fmtDate(b.BillDate))} · ${esc(fmtINR(b.GrandTotal))}</option>`
                      )
                      .join("")}
                  </select>
                  <button type="button" class="btn btn-secondary btn-sm" id="nt-copy-items-btn" ${d.originalBillId ? "" : "disabled"}>Copy Items from Bill</button>
                </div>
              </div>

              <div class="form-row-2">
                <div class="form-field">
                  <label for="nt-reason">Reason</label>
                  <select id="nt-reason" class="select">
                    ${NOTE_REASONS.map((r) => `<option value="${esc(r)}" ${d.reason === r ? "selected" : ""}>${esc(r)}</option>`).join("")}
                  </select>
                </div>
                ${
                  d.reason === "Other"
                    ? `<div class="form-field">
                        <label for="nt-custom-reason">Specify Reason *</label>
                        <input id="nt-custom-reason" type="text" class="input" value="${esc(d.customReason)}" placeholder="Enter reason..." />
                      </div>`
                    : `<div></div>`
                }
              </div>
              ${
                !isDebit && isInventoryEnabled()
                  ? `<label class="affects-stock-row">
                      <input type="checkbox" id="nt-affects-stock" ${d.affectsStock ? "checked" : ""} />
                      <span>
                        <strong style="display:block;font-size:13px;">Add returned qty back to Stock</strong>
                        <small style="color:#475569;font-size:11.5px;">Auto-checked for Sales Return / Damaged / Short Supply. Uncheck for Discount or Rate Difference.</small>
                      </span>
                    </label>`
                  : ""
              }
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <h3>Items</h3>
              <button type="button" class="btn btn-secondary btn-sm" id="nt-add-item">+ Add Item</button>
            </div>
            <div class="items-stack">${itemsHtml}</div>
          </div>

          <div class="card">
            <div class="form-field">
              <label for="nt-notes">Remarks / Notes <span class="label-hint">(optional)</span></label>
              <textarea id="nt-notes" class="textarea" placeholder="Return challan details or remarks...">${esc(d.notes)}</textarea>
            </div>
          </div>
        </div>

        <div class="nb-summary-sticky card">
          <div class="card-head"><h3>${esc(d.noteType)} Note Summary</h3></div>
          <div id="nt-summary-body">${summaryHtml()}</div>
          <button type="button" class="btn ${isDebit ? "btn-primary" : "btn-emerald"} btn-block btn-lg" id="nt-save-btn" style="margin-top:16px;">
            ${isEditing ? `Update ${d.noteType} Note` : `Save ${d.noteType} Note`} (${esc(fmtINR(calc.grandTotal))})
          </button>
        </div>
      </div>
    `;

    bindNoteEditorEvents(container);
  }

  function refreshNoteTotalsOnly(container) {
    const d = ws.noteDraft;
    const calc = calculateNoteDraft();
    const isDebit = d.noteType === "Debit";
    container.querySelectorAll("[data-nt-item-idx]").forEach((card) => {
      const idx = Number(card.dataset.ntItemIdx);
      const lc = calc.itemsCalc[idx];
      if (!lc) return;
      const hint = card.querySelector(`[data-nt-disc-hint="${idx}"]`);
      if (hint) hint.textContent = lc.discountType === "%" && lc.discount > 0 ? `= ${fmtINR(lc.discount)} off` : "";
      const prev = card.querySelector(".item-line-preview");
      if (prev) {
        prev.innerHTML = isGSTMode()
          ? `<span>Taxable: ${esc(fmtINR(lc.taxable))}</span><span>Tax: ${esc(fmtINR(lc.taxAmount))}</span><strong>Total: ${esc(fmtINR(lc.total))}</strong>`
          : `<span>${lc.discount > 0 ? `After Disc (-${esc(fmtINR(lc.discount))})` : "Line Amount"}</span><strong>${esc(fmtINR(lc.total))}</strong>`;
      }
    });
    const activeId = document.activeElement ? document.activeElement.id : "";
    if (activeId !== "nt-bill-disc") {
      const sb = container.querySelector("#nt-summary-body");
      const impactParty = (calc.party && calc.party.Name) || "Party";
      if (sb) {
        const pill = `<div class="note-impact-pill ${isDebit ? "debit" : "credit"}" id="nt-impact-pill">${isDebit ? "Increases" : "Reduces"} ${esc(impactParty)} Outstanding by ${esc(fmtINR(calc.grandTotal))}</div>`;
        if (isGSTMode()) {
          sb.innerHTML = `${pill}<div class="summary-rows">
            <div class="summary-row"><span class="text-muted">Total Discount</span><span class="text-green">${calc.totalDiscount > 0 ? "- " : ""}${esc(fmtINR(calc.totalDiscount))}</span></div>
            <div class="summary-row"><span class="text-muted">Taxable Amount</span><strong>${esc(fmtINR(calc.taxableAmount))}</strong></div>
            ${calc.isInterState ? `<div class="summary-row"><span class="text-muted">IGST</span><span>${esc(fmtINR(calc.igst))}</span></div>` : `<div class="summary-row"><span class="text-muted">CGST</span><span>${esc(fmtINR(calc.cgst))}</span></div><div class="summary-row"><span class="text-muted">SGST</span><span>${esc(fmtINR(calc.sgst))}</span></div>`}
            <div class="summary-row"><span class="text-muted">Round Off</span><span>${calc.roundOff >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(calc.roundOff)))}</span></div>
            <div class="summary-row total"><span>Grand Total</span><span id="nt-grand-total-val">${esc(fmtINR(calc.grandTotal))}</span></div>
          </div>`;
        } else {
          sb.innerHTML = `${pill}<div class="summary-rows">
            <div class="summary-row"><span class="text-muted">Sub Total</span><strong>${esc(fmtINR(calc.subTotal))}</strong></div>
            <div class="summary-row"><label for="nt-bill-disc" class="text-muted" style="font-size:13.5px;">Extra Discount (₹)</label><input id="nt-bill-disc" type="number" step="any" min="0" class="input" style="width:120px;min-height:36px;padding:5px 9px;text-align:right;" value="${esc(d.discount)}" placeholder="0" /></div>
            <div class="summary-row"><span class="text-muted">Total Discount</span><span class="text-green">${calc.totalDiscount > 0 ? "- " : ""}${esc(fmtINR(calc.totalDiscount))}</span></div>
            <div class="summary-row total"><span>Grand Total</span><span id="nt-grand-total-val">${esc(fmtINR(calc.grandTotal))}</span></div>
          </div>`;
          const discInp = sb.querySelector("#nt-bill-disc");
          if (discInp) bindNoteBillDiscInput(container, discInp);
        }
      }
    }
    const saveBtn = container.querySelector("#nt-save-btn");
    if (saveBtn) {
      saveBtn.textContent = `${d.editingNoteId ? `Update ${d.noteType} Note` : `Save ${d.noteType} Note`} (${fmtINR(calc.grandTotal)})`;
    }
  }

  function bindNoteBillDiscInput(container, discInp) {
    if (!discInp || discInp.dataset.bound) return;
    discInp.dataset.bound = "1";
    discInp.addEventListener("input", (e) => {
      ws.noteDraft.discount = e.target.value;
      const calc = calculateNoteDraft();
      const gt = container.querySelector("#nt-grand-total-val");
      if (gt) gt.textContent = fmtINR(calc.grandTotal);
      const pill = container.querySelector("#nt-impact-pill");
      if (pill) {
        const nm = (calc.party && calc.party.Name) || "Party";
        pill.textContent = `${ws.noteDraft.noteType === "Debit" ? "Increases" : "Reduces"} ${nm} Outstanding by ${fmtINR(calc.grandTotal)}`;
      }
      const btn = container.querySelector("#nt-save-btn");
      if (btn) btn.textContent = `${ws.noteDraft.editingNoteId ? `Update ${ws.noteDraft.noteType} Note` : `Save ${ws.noteDraft.noteType} Note`} (${fmtINR(calc.grandTotal)})`;
    });
  }

  function bindNoteEditorEvents(container) {
    const d = ws.noteDraft;
    $("nt-back-btn").addEventListener("click", () => {
      ws.billsViewTab = "notes";
      switchTab("bills");
    });
    const cancelBtn = $("nt-cancel-edit");
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => {
        ws.noteDraft = null;
        ws.billsViewTab = "notes";
        switchTab("bills");
      });
    }

    container.querySelectorAll("[data-nt-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (d.editingNoteId) return;
        d.noteType = btn.dataset.ntType;
        if (!d.editingNoteId) {
          d.reason = d.noteType === "Debit" ? "Rate Difference" : "Sales Return";
        }
        renderNoteEditorView(container);
      });
    });

    const pSearch = $("nt-party-search");
    const pDrop = $("nt-party-dropdown");
    const renderDrop = (qStr) => {
      const q = String(qStr || "").trim().toLowerCase();
      const hits = ws.parties.filter(
        (p) => !q || p.Name.toLowerCase().includes(q) || p.Phone.toLowerCase().includes(q)
      );
      pDrop.innerHTML = hits.length
        ? hits
            .slice(0, 30)
            .map(
              (p) => `<button type="button" class="party-opt" data-nt-pick="${esc(p.PartyID)}"><div><strong>${esc(p.Name)}</strong><small>${esc(p.Phone || "No phone")}</small></div><span style="font-size:12px;color:#1D4ED8;font-weight:700;">Select</span></button>`
            )
            .join("")
        : `<div style="padding:12px;font-size:13px;color:#64748B;">No matching party.</div>`;
      pDrop.querySelectorAll("[data-nt-pick]").forEach((opt) => {
        opt.addEventListener("click", () => {
          const p = findPartyById(opt.dataset.ntPick);
          if (!p) return;
          d.partyId = p.PartyID;
          d.partyQuery = p.Name;
          d.originalBillId = "";
          d.originalBillNo = "";
          d.originalBillDate = "";
          pDrop.classList.add("hidden");
          renderNoteEditorView(container);
        });
      });
      pDrop.classList.remove("hidden");
    };
    pSearch.addEventListener("focus", () => renderDrop(pSearch.value));
    pSearch.addEventListener("input", (e) => {
      d.partyQuery = e.target.value;
      renderDrop(e.target.value);
    });
    const clr = $("nt-clear-party");
    if (clr) {
      clr.addEventListener("click", () => {
        d.partyId = "";
        d.partyQuery = "";
        d.originalBillId = "";
        d.originalBillNo = "";
        d.originalBillDate = "";
        renderNoteEditorView(container);
      });
    }

    $("nt-date").addEventListener("change", (e) => {
      d.noteDate = e.target.value || getTodayISO();
    });
    $("nt-orig-bill").addEventListener("change", (e) => {
      const b = ws.bills.find((x) => x.BillID === e.target.value);
      d.originalBillId = b ? b.BillID : "";
      d.originalBillNo = b ? b.BillNo : "";
      d.originalBillDate = b ? parseDateISO(b.BillDate) : "";
      $("nt-copy-items-btn").disabled = !b;
    });
    $("nt-copy-items-btn").addEventListener("click", () => {
      const b = ws.bills.find((x) => x.BillID === d.originalBillId);
      if (!b) return;
      const items = Array.isArray(b.ItemsJSON) ? b.ItemsJSON : [];
      if (items.length === 0) {
        showToast("Selected bill has no line items to copy.", "warning");
        return;
      }
      const gst = isGSTMode();
      d.items = items.map((it) => {
        const dType = it.discountType === "Rs" ? "Rs" : it.discountType === "%" ? "%" : toNum(it.discount) > 0 ? "Rs" : "%";
        const dVal = it.discountValue !== undefined && it.discountValue !== "" ? String(it.discountValue) : toNum(it.discount) > 0 ? String(it.discount) : "";
        return gst
          ? { id: uid(), itemId: String(it.itemId || ""), name: String(it.name || ""), hsn: String(it.hsn || ""), qty: String(it.qty ?? "1"), unit: String(it.unit || "NOS").toUpperCase(), rate: String(it.rate ?? ""), discountValue: dVal, discountType: dType, gstRate: String(it.gstRate ?? "5") }
          : { id: uid(), itemId: String(it.itemId || ""), name: String(it.name || ""), qty: String(it.qty ?? "1"), unit: String(it.unit || "NOS").toUpperCase(), rate: String(it.rate ?? ""), discountValue: dVal, discountType: dType };
      });
      renderNoteEditorView(container);
      showToast(`Copied ${d.items.length} item(s) from ${b.BillNo}.`, "success");
    });

    $("nt-reason").addEventListener("change", (e) => {
      d.reason = e.target.value;
      if (d.noteType !== "Debit") d.affectsStock = isStockReturnReason(d.reason);
      renderNoteEditorView(container);
    });
    const affStk = $("nt-affects-stock");
    if (affStk) affStk.addEventListener("change", (e) => { d.affectsStock = Boolean(e.target.checked); });
    const custR = $("nt-custom-reason");
    if (custR) {
      custR.addEventListener("input", (e) => {
        d.customReason = e.target.value;
      });
    }
    $("nt-notes").addEventListener("input", (e) => {
      d.notes = e.target.value;
    });
    $("nt-add-item").addEventListener("click", () => {
      d.items.push(createEmptyItem(ws.activeMode));
      renderNoteEditorView(container);
    });
    container.querySelectorAll("[data-nt-rem]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.ntRem);
        if (d.items.length > 1) {
          d.items.splice(idx, 1);
          renderNoteEditorView(container);
        }
      });
    });
    container.querySelectorAll("[data-nt-field]").forEach((inp) => {
      const ev = inp.tagName === "SELECT" ? "change" : "input";
      inp.addEventListener(ev, (e) => {
        const idx = Number(inp.dataset.idx);
        const field = inp.dataset.ntField;
        const item = d.items[idx];
        if (!item) return;
        const cardEl = inp.closest(".bi-card");
        if (!handleItemUnitField(item, field, e.target.value, cardEl)) {
          item[field] = e.target.value;
        }
        refreshNoteTotalsOnly(container);
      });
    });
    attachCatalogPickers(container, d.items, "data-nt-field", {
      rateMode: "sale",
      onSelect: () => renderNoteEditorView(container)
    });
    const discInp = container.querySelector("#nt-bill-disc");
    if (discInp) bindNoteBillDiscInput(container, discInp);

    $("nt-save-btn").addEventListener("click", () => handleSaveNote(container));
  }

  async function handleSaveNote(container) {
    const d = ws.noteDraft;
    const gst = isGSTMode();
    const isEditing = Boolean(d.editingNoteId);
    const calc = calculateNoteDraft();
    if (!calc.party) {
      showToast("Please select a party first.", "error");
      return;
    }
    const validItems = calc.itemsCalc.filter((it) => String(it.name || "").trim() && it.qty > 0 && it.rate >= 0);
    if (validItems.length === 0) {
      showToast("Please add at least one valid item.", "error");
      return;
    }
    const finalReason = d.reason === "Other" ? String(d.customReason || "").trim() || "Other" : d.reason;

    const payload = {
      NoteType: d.noteType,
      NoteDate: d.noteDate || getTodayISO(),
      OriginalBillID: d.originalBillId || "",
      OriginalBillNo: d.originalBillNo || "",
      OriginalBillDate: d.originalBillDate || "",
      PartyID: calc.party.PartyID,
      PartyName: calc.party.Name,
      PartyPhone: calc.party.Phone,
      Reason: finalReason,
      AffectsStock: d.noteType !== "Debit" && isInventoryEnabled() ? Boolean(d.affectsStock) : false,
      ItemsJSON: validItems.map((it) =>
        gst
          ? { itemId: String(it.itemId || "").trim(), name: String(it.name).trim(), hsn: String(it.hsn || "").trim(), qty: it.qty, unit: it.unit || "NOS", rate: it.rate, discountValue: it.discountValue, discountType: it.discountType, discount: it.discount, gstRate: it.gstRate, taxable: it.taxable, taxAmount: it.taxAmount, total: it.total }
          : { itemId: String(it.itemId || "").trim(), name: String(it.name).trim(), qty: it.qty, unit: it.unit || "NOS", rate: it.rate, discountValue: it.discountValue, discountType: it.discountType, discount: it.discount, total: it.total }
      ),
      TotalDiscount: calc.totalDiscount,
      GrandTotal: calc.grandTotal,
      Notes: String(d.notes || "").trim()
    };
    if (isEditing) {
      payload.NoteID = d.editingNoteId;
      payload.NoteNo = d.editingNoteNo;
    }
    if (gst) {
      payload.PartyGSTIN = calc.party.GSTIN;
      payload.PartyState = calc.party.State ? `${calc.party.State}${calc.partyStateCode ? ` (${calc.partyStateCode})` : ""}` : "";
      payload.TaxableAmount = calc.taxableAmount;
      payload.CGST = calc.cgst;
      payload.SGST = calc.sgst;
      payload.IGST = calc.igst;
      payload.RoundOff = calc.roundOff;
    } else {
      payload.SubTotal = calc.subTotal;
      payload.Discount = calc.discount;
    }

    const saveBtn = $("nt-save-btn");
    saveBtn.disabled = true;
    saveBtn.innerHTML = `<span class="spinner"></span> Saving ${d.noteType} Note...`;

    try {
      const res = await wsPost("saveNote", payload);
      const resData = res && res.data && typeof res.data === "object" ? res.data : res;
      const retNoteObj = (res && res.note) || (resData && resData.note) || null;
      const retNoteNo = String(
        (isEditing ? d.editingNoteNo : "") ||
          (retNoteObj && retNoteObj.NoteNo) ||
          (res && res.NoteNo) ||
          getNextNotePreview(d.noteType)
      );
      const savedNote = normalizeNote({
        ...payload,
        ...(retNoteObj || {}),
        PartyAddress: (calc.party && calc.party.Address) || "",
        NoteID: (retNoteObj && retNoteObj.NoteID) || payload.NoteID || retNoteNo,
        NoteNo: retNoteNo
      });
      upsertNoteInState(savedNote);

      const updBills = (res && res.updatedBills) || (resData && resData.updatedBills);
      if (Array.isArray(updBills)) updBills.forEach(upsertBillInState);
      applyStockSync((res && res.stockSync) || (resData && resData.stockSync));

      persistWorkspaceCache();
      ws.noteDraft = null;
      ws.billsViewTab = "notes";
      switchTab("bills");
      syncData({ silent: true });

      const modalBody = openModal({
        title: isEditing ? `${savedNote.NoteType} Note Updated!` : `${savedNote.NoteType} Note Saved!`,
        bodyHtml: `
          <div style="text-align:center;padding:8px 0 14px;">
            <div class="lock-icon-circle lock-icon-green" style="width:54px;height:54px;">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6"><polyline points="20 6 9 17 4 12"/></svg>
            </div>
            <div style="font-size:19px;font-weight:800;">${esc(savedNote.NoteNo)}</div>
            <div class="text-muted" style="font-size:14px;">${esc(savedNote.PartyName)} &bull; <strong>${esc(fmtINR(savedNote.GrandTotal))}</strong></div>
          </div>
          <div style="display:flex;flex-direction:column;gap:9px;">
            <button type="button" class="btn btn-primary btn-block" id="ns-pdf">Download A4 PDF</button>
            <button type="button" class="btn btn-whatsapp btn-block" id="ns-wa">Share on WhatsApp</button>
            <button type="button" class="btn btn-secondary btn-block" id="ns-close">Done</button>
          </div>
        `
      });
      modalBody.querySelector("#ns-pdf").addEventListener("click", () => triggerNotePdf(savedNote));
      modalBody.querySelector("#ns-wa").addEventListener("click", () => shareNoteWhatsApp(savedNote));
      modalBody.querySelector("#ns-close").addEventListener("click", () => closeModal(true));
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to save note.", "error");
      if (saveBtn && saveBtn.isConnected) {
        saveBtn.disabled = false;
        saveBtn.textContent = `${isEditing ? `Update ${d.noteType} Note` : `Save ${d.noteType} Note`} (${fmtINR(calc.grandTotal)})`;
      }
    }
  }

  /* ---------------------------------------------------------
     PURCHASE MODULE UI: SUPPLIERS, LEDGER, PAY SUPPLIER,
     PURCHASE BILLS & PURCHASE NOTES (DEBIT / CREDIT)
     --------------------------------------------------------- */
  async function triggerPurchasePdf(purchase) {
    if (!purchase) return;
    const sup = findSupplierById(purchase.SupplierID);
    const sum = getPurchasePaymentSummary(purchase);
    const enriched = {
      ...purchase,
      SupplierName: purchase.SupplierName || (sup && sup.Name) || "Supplier",
      SupplierPhone: purchase.SupplierPhone || (sup && sup.Phone) || "",
      SupplierAddress: (sup && sup.Address) || "",
      SupplierGSTIN: isGSTMode() ? purchase.SupplierGSTIN || (sup && sup.GSTIN) || "" : "",
      SupplierState: isGSTMode() ? purchase.SupplierState || (sup && sup.State ? `${sup.State}${sup.StateCode ? ` (${sup.StateCode})` : ""}` : "") : "",
      PaidAmount: sum.paidAmount,
      BalanceDue: sum.balanceDue
    };
    setPdfOverlay(true, "Generating Purchase Bill PDF...");
    try {
      await window.BillingPDF.downloadPurchasePDF(enriched, ws.settings, ws.activeMode, getPlatformConfig());
      showToast(`PDF downloaded: ${enriched.PurchaseNo || "Purchase"}`, "success");
    } catch (err) {
      showToast((err && err.message) || "Failed to generate Purchase PDF.", "error");
    } finally {
      setPdfOverlay(false);
    }
  }

  async function triggerPurchaseNotePdf(note) {
    if (!note) return;
    const sup = findSupplierById(note.SupplierID);
    const enriched = {
      ...note,
      SupplierName: note.SupplierName || (sup && sup.Name) || "Supplier",
      SupplierPhone: note.SupplierPhone || (sup && sup.Phone) || "",
      SupplierAddress: (sup && sup.Address) || "",
      SupplierGSTIN: isGSTMode() ? note.SupplierGSTIN || (sup && sup.GSTIN) || "" : "",
      SupplierState: isGSTMode() ? note.SupplierState || (sup && sup.State ? `${sup.State}${sup.StateCode ? ` (${sup.StateCode})` : ""}` : "") : ""
    };
    setPdfOverlay(true, "Generating Purchase Note PDF...");
    try {
      await window.BillingPDF.downloadPurchaseNotePDF(enriched, ws.settings, ws.activeMode, getPlatformConfig());
      showToast(`PDF downloaded: ${enriched.NoteNo || "Note"}`, "success");
    } catch (err) {
      showToast((err && err.message) || "Failed to generate Purchase Note PDF.", "error");
    } finally {
      setPdfOverlay(false);
    }
  }

  async function triggerSupplierStatementPdf(ledger) {
    if (!ledger) return;
    setPdfOverlay(true, "Generating Supplier Statement PDF...");
    try {
      await window.BillingPDF.downloadSupplierStatementPDF(ledger.supplier, ledger, ws.settings, ws.activeMode, getPlatformConfig());
      showToast(`Statement downloaded for ${ledger.supplier.Name}`, "success");
    } catch (err) {
      showToast((err && err.message) || "Failed to generate Supplier Statement PDF.", "error");
    } finally {
      setPdfOverlay(false);
    }
  }

  function openSupplierFormModal(existing = null, onSaved = null) {
    const gst = isGSTMode();
    const isEdit = Boolean(existing);
    const s = existing || {};
    const selState = gst ? resolveStateCode(s.StateCode, s.State) : "";

    const body = openModal({
      title: isEdit ? "Edit Supplier" : "Add New Supplier",
      bodyHtml: `
        <form id="sup-form" class="form-grid" novalidate>
          <div class="form-field">
            <label for="sup-name">Supplier / Vendor Name *</label>
            <input id="sup-name" type="text" class="input" value="${esc(s.Name || "")}" placeholder="e.g. Jaipur Textile Mills" required />
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="sup-phone">Phone Number</label>
              <input id="sup-phone" type="tel" class="input" value="${esc(s.Phone || "")}" placeholder="10-digit mobile" />
            </div>
            <div class="form-field">
              <label for="sup-opening">Opening Balance (₹ Payable)</label>
              <input id="sup-opening" type="number" step="any" class="input" value="${esc(s.OpeningBalance ?? 0)}" />
            </div>
          </div>
          <div class="form-field">
            <label for="sup-address">Address</label>
            <textarea id="sup-address" class="textarea" placeholder="Market / city">${esc(s.Address || "")}</textarea>
          </div>
          ${
            gst
              ? `
            <div class="form-row-2">
              <div class="form-field">
                <label for="sup-gstin">GSTIN</label>
                <input id="sup-gstin" type="text" class="input" maxlength="15" style="text-transform:uppercase;" value="${esc(s.GSTIN || "")}" placeholder="08ABCDE1234F1Z5" />
              </div>
              <div class="form-field">
                <label for="sup-state">State &amp; Code</label>
                <select id="sup-state" class="select">
                  <option value="">Select State</option>
                  ${INDIAN_STATES.map((st) => `<option value="${st.code}" data-state-name="${esc(st.name)}" ${selState === st.code ? "selected" : ""}>${st.code} - ${esc(st.name)}</option>`).join("")}
                </select>
              </div>
            </div>`
              : ""
          }
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="sup-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="sup-save">${isEdit ? "Update Supplier" : "Save Supplier"}</button>
          </div>
        </form>
      `
    });
    body.querySelector("#sup-cancel").addEventListener("click", () => closeModal(false));
    body.querySelector("#sup-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = body.querySelector("#sup-name").value.trim();
      if (!name) { showToast("Supplier Name is required.", "error"); return; }
      const stSel = gst ? body.querySelector("#sup-state") : null;
      const selOpt = stSel ? stSel.options[stSel.selectedIndex] : null;
      const payload = {
        Name: name,
        Phone: body.querySelector("#sup-phone").value.trim(),
        Address: body.querySelector("#sup-address").value.trim(),
        OpeningBalance: cleanZero(body.querySelector("#sup-opening").value),
        GSTIN: gst ? body.querySelector("#sup-gstin").value.trim().toUpperCase() : "",
        State: gst && selOpt && selOpt.dataset.stateName ? selOpt.dataset.stateName : "",
        StateCode: gst && stSel ? stSel.value || "" : ""
      };
      if (isEdit) payload.SupplierID = existing.SupplierID;

      const btn = body.querySelector("#sup-save");
      btn.disabled = true; setModalLocked(true); btn.innerHTML = `<span class="spinner"></span> Saving...`;
      try {
        const res = await wsPost("saveSupplier", payload);
        const retSup = (res && res.supplier) || (res && res.data && res.data.supplier) || null;
        const saved = upsertSupplierInState({ ...payload, ...(retSup || {}), SupplierID: (retSup && retSup.SupplierID) || payload.SupplierID || `SUP_${Date.now()}` });
        persistWorkspaceCache();
        setModalLocked(false); closeModal(true);
        showToast(isEdit ? "Supplier updated!" : "Supplier added!", "success");
        if (typeof onSaved === "function") onSaved(saved);
        else renderActiveView();
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        btn.disabled = false; btn.textContent = isEdit ? "Update Supplier" : "Save Supplier";
        showToast((err && err.message) || "Failed to save supplier.", "error");
      }
    });
  }

  async function confirmAndDeleteSupplier(sup) {
    const ok = await confirmDialog({
      title: `Delete Supplier ${sup.Name}?`,
      message: "This removes the supplier record. Existing purchases will remain stored.",
      confirmLabel: "Delete Supplier",
      danger: true
    });
    if (!ok) return;
    try {
      await wsPost("deleteSupplier", { SupplierID: sup.SupplierID });
      ws.suppliers = ws.suppliers.filter((s) => s.SupplierID !== sup.SupplierID);
      persistWorkspaceCache();
      showToast("Supplier deleted.", "success");
      if (ws.currentTab === "supplier-ledger") { ws.partiesViewTab = "suppliers"; switchTab("parties"); }
      else renderActiveView();
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to delete supplier.", "error");
    }
  }

  function renderSuppliersView(container) {
    const payMap = getSupplierPayableMap();
    let totalPayable = 0; let payableCount = 0; let settledCount = 0;
    ws.suppliers.forEach((s) => {
      const rec = payMap.get(s.SupplierID) || { payable: 0 };
      if (rec.payable > 0.004) { totalPayable = round2(totalPayable + rec.payable); payableCount += 1; }
      else settledCount += 1;
    });

    const q = ws.supplierSearch.trim().toLowerCase();
    const filtered = ws.suppliers
      .filter((s) => {
        const pay = (payMap.get(s.SupplierID) || { payable: 0 }).payable;
        if (ws.supplierFilter === "payable" && pay <= 0.004) return false;
        if (ws.supplierFilter === "settled" && pay > 0.004) return false;
        if (!q) return true;
        return s.Name.toLowerCase().includes(q) || s.Phone.toLowerCase().includes(q) || (isGSTMode() && s.GSTIN.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        const pa = (payMap.get(a.SupplierID) || { payable: 0 }).payable;
        const pb = (payMap.get(b.SupplierID) || { payable: 0 }).payable;
        if (pb !== pa) return pb - pa;
        return a.Name.localeCompare(b.Name);
      });

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h2>Suppliers (Payable)</h2>
          <small>Total Supplier Payable: <strong style="color:#B45309;">${esc(fmtINR(totalPayable))}</strong></small>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="sup-add-btn">+ Add Supplier</button>
      </div>

      <div class="toolbar">
        <div class="search-wrap">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="sup-search" type="search" class="input" placeholder="Search supplier name or phone..." value="${esc(ws.supplierSearch)}" />
        </div>
        <div class="filter-pills">
          <button type="button" class="pill-btn ${ws.supplierFilter === "all" ? "active" : ""}" data-sfilter="all">All (${ws.suppliers.length})</button>
          <button type="button" class="pill-btn ${ws.supplierFilter === "payable" ? "active" : ""}" data-sfilter="payable">Payable (${payableCount})</button>
          <button type="button" class="pill-btn ${ws.supplierFilter === "settled" ? "active" : ""}" data-sfilter="settled">Settled (${settledCount})</button>
        </div>
      </div>

      ${
        filtered.length === 0
          ? `<div class="empty-state"><h3>No suppliers found</h3><p>${ws.suppliers.length === 0 ? "Add your first supplier/vendor to record purchase bills and payouts." : "Try clearing your search or switching filter."}</p><button type="button" class="btn btn-primary" id="sup-empty-add">+ Add Supplier</button></div>`
          : `<div class="list-stack">
              ${filtered.map((s) => {
                const rec = payMap.get(s.SupplierID) || { payable: 0 };
                const pill = rec.payable > 0.004
                  ? `<span class="badge badge-payable">Payable: ${esc(fmtINR(rec.payable))}</span>`
                  : rec.payable < -0.004
                  ? `<span class="badge badge-advance">Advance: ${esc(fmtINR(Math.abs(rec.payable)))}</span>`
                  : `<span class="badge badge-paid">Settled</span>`;
                return `
                  <article class="supplier-card">
                    <div class="row-main">
                      <div>
                        <div class="row-title">${esc(s.Name)}</div>
                        <div class="row-sub">${esc(s.Phone || "No phone")}${isGSTMode() && s.State ? ` · ${esc(s.State)}` : ""}</div>
                      </div>
                      ${pill}
                    </div>
                    <div class="supplier-actions">
                      <button type="button" class="btn btn-emerald btn-sm" data-sup-pay="${esc(s.SupplierID)}">Pay</button>
                      <button type="button" class="btn btn-primary btn-sm" data-sup-ledger="${esc(s.SupplierID)}">Ledger</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-sup-edit="${esc(s.SupplierID)}">Edit</button>
                      <button type="button" class="btn btn-danger-soft btn-sm" data-sup-del="${esc(s.SupplierID)}">Delete</button>
                    </div>
                  </article>
                `;
              }).join("")}
            </div>`
      }
    `;

    $("sup-add-btn").addEventListener("click", () => openSupplierFormModal(null, () => renderSuppliersView(container)));
    const eAdd = $("sup-empty-add");
    if (eAdd) eAdd.addEventListener("click", () => openSupplierFormModal(null, () => renderSuppliersView(container)));
    const sInp = $("sup-search");
    sInp.addEventListener("input", (e) => {
      ws.supplierSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderSuppliersView(container);
      const n = $("sup-search");
      if (n) { n.focus(); if (typeof pos === "number") n.setSelectionRange(pos, pos); }
    });
    container.querySelectorAll("[data-sfilter]").forEach((b) => b.addEventListener("click", () => { ws.supplierFilter = b.dataset.sfilter; renderSuppliersView(container); }));
    container.querySelectorAll("[data-sup-pay]").forEach((b) => b.addEventListener("click", () => { const s = findSupplierById(b.dataset.supPay); if (s) openPaySupplierModal(s, () => renderActiveView()); }));
    container.querySelectorAll("[data-sup-ledger]").forEach((b) => b.addEventListener("click", () => { ws.selectedSupplierId = b.dataset.supLedger; switchTab("supplier-ledger"); }));
    container.querySelectorAll("[data-sup-edit]").forEach((b) => b.addEventListener("click", () => { const s = findSupplierById(b.dataset.supEdit); if (s) openSupplierFormModal(s, () => renderActiveView()); }));
    container.querySelectorAll("[data-sup-del]").forEach((b) => b.addEventListener("click", () => { const s = findSupplierById(b.dataset.supDel); if (s) confirmAndDeleteSupplier(s); }));
  }

  function renderSupplierLedgerView(container) {
    const ledger = buildSupplierLedger(ws.selectedSupplierId);
    if (!ledger) { ws.partiesViewTab = "suppliers"; switchTab("parties"); return; }
    const s = ledger.supplier;

    container.innerHTML = `
      <div style="margin-bottom:10px;">
        <button type="button" class="btn btn-secondary btn-sm" id="sl-back">&larr; Back to Suppliers</button>
      </div>
      <div class="card" style="margin-bottom:14px;">
        <div class="row-main" style="margin-bottom:12px;">
          <div>
            <h2 style="margin:0;font-size:20px;">${esc(s.Name)}</h2>
            <div class="row-sub">${esc(s.Phone || "No phone")}${isGSTMode() && s.GSTIN ? ` · GSTIN: ${esc(s.GSTIN)}` : ""}${s.Address ? ` · ${esc(s.Address)}` : ""}</div>
          </div>
          <div class="row-amount">
            <strong class="${ledger.netPayable > 0.004 ? "text-red" : "text-green"}" style="font-size:19px;">${esc(fmtINR(Math.abs(ledger.netPayable)))}</strong>
            <small>${ledger.netPayable > 0.004 ? "Net Payable" : ledger.netPayable < -0.004 ? "Advance Given" : "Settled"}</small>
          </div>
        </div>
        <div class="ledger-stats-row cols-7">
          <div class="ledger-stat"><span>Opening</span><strong>${esc(fmtINR(ledger.openingBalance))}</strong></div>
          <div class="ledger-stat"><span>Purchased</span><strong>${esc(fmtINR(ledger.totalPurchased))}</strong></div>
          <div class="ledger-stat"><span>Charges (+)</span><strong style="color:#B45309;">${esc(fmtINR(ledger.totalExtraCharges))}</strong></div>
          <div class="ledger-stat"><span>Returns (-)</span><strong class="text-green">${esc(fmtINR(ledger.totalPurchaseReturns))}</strong></div>
          <div class="ledger-stat"><span>Paid Out (-)</span><strong class="text-green">${esc(fmtINR(ledger.totalPaidOut))}</strong></div>
          <div class="ledger-stat"><span>JV Adj (+/-)</span><strong style="color:#5B21B6;">${(ledger.jvSupplierCr - ledger.jvSupplierDr) >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(ledger.jvSupplierCr - ledger.jvSupplierDr)))}</strong></div>
          <div class="ledger-stat"><span>Net Payable</span><strong class="${ledger.netPayable > 0.004 ? "text-red" : "text-green"}">${esc(fmtINR(Math.abs(ledger.netPayable)))}${ledger.netPayable < -0.004 ? " Adv" : ""}</strong></div>
        </div>
        <div class="row-actions" style="margin-top:12px;">
          <button type="button" class="btn btn-primary btn-sm" id="sl-new-pur">+ Purchase Bill</button>
          <button type="button" class="btn btn-emerald btn-sm" id="sl-pay-btn">Pay Supplier</button>
          <button type="button" class="btn btn-secondary btn-sm" id="sl-new-note">+ Return / Note</button>
          <button type="button" class="btn btn-secondary btn-sm" id="sl-pdf-btn">Statement PDF</button>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Supplier Ledger Timeline</h3></div>
        ${
          ledger.timeline.length === 0
            ? `<div class="empty-state"><p>No transactions recorded yet.</p></div>`
            : `<div class="timeline-list">
                ${ledger.timeline.map((ev) => {
                  const isPay = ev.type === "purchase-payment";
                  const isPur = ev.type === "purchase";
                  const isRet = ev.type === "purchase-return";
                  const isChg = ev.type === "purchase-charge";
                  const isJv = ev.type === "jv";
                  const unadj = isPay ? getPurchasePaymentUnadjusted(ev.ref) : 0;
                  const cls = isPay ? "tl-payment" : isRet ? "tl-cn" : isChg ? "tl-dn" : isJv ? "tl-jv" : isPur ? "tl-bill" : "";
                  return `
                    <div class="timeline-item ${cls}">
                      <div class="row-main">
                        <div style="min-width:0;">
                          <div class="row-title">
                            ${isRet ? `<span class="badge badge-cn">DN</span>` : isChg ? `<span class="badge badge-dn">CN</span>` : isJv ? `<span class="badge badge-jv">JV</span>` : ""}
                            <span>${esc(ev.title)}</span>
                          </div>
                          <div class="row-sub">${ev.date ? fmtDate(ev.date) : "Opening"}${ev.subtitle ? ` · ${esc(ev.subtitle)}` : ""}</div>
                          ${isPay && unadj > 0.01 ? `<div style="margin-top:4px;"><span class="badge badge-advance">${esc(fmtINR(unadj))} Unadjusted (Advance Paid)</span></div>` : ""}
                        </div>
                        <div class="row-amount">
                          ${ev.debit > 0 ? `<strong class="text-red">+${esc(fmtINR(ev.debit))}</strong>` : `<strong class="text-green">-${esc(fmtINR(ev.credit))}</strong>`}
                          <small>Bal: ${esc(fmtINR(Math.abs(ev.runningBalance)))}${ev.runningBalance < -0.004 ? " Adv" : ""}</small>
                        </div>
                      </div>
                      ${
                        isPur
                          ? `<div class="row-actions">
                              <button type="button" class="btn btn-secondary btn-sm" data-sl-pur-pdf="${esc(ev.ref.PurchaseID)}">PDF</button>
                              <button type="button" class="btn btn-secondary btn-sm" data-sl-pur-edit="${esc(ev.ref.PurchaseID)}">Edit</button>
                              <button type="button" class="btn btn-secondary btn-sm" data-sl-pur-note="${esc(ev.ref.PurchaseID)}">Return / Note</button>
                            </div>`
                          : isPay
                          ? `<div class="row-actions">
                              ${unadj > 0.01 ? `<button type="button" class="btn btn-outline-blue btn-sm" data-sl-pay-adj="${esc(ev.ref.PaymentID)}">Adjust Bills</button>` : ""}
                              <button type="button" class="btn btn-secondary btn-sm" data-sl-pay-edit="${esc(ev.ref.PaymentID)}">Edit</button>
                              <button type="button" class="btn btn-danger-soft btn-sm" data-sl-pay-del="${esc(ev.ref.PaymentID)}">Delete</button>
                            </div>`
                          : (isRet || isChg)
                          ? `<div class="row-actions">
                              <button type="button" class="btn btn-secondary btn-sm" data-sl-pn-pdf="${esc(ev.ref.NoteID)}">PDF</button>
                              <button type="button" class="btn btn-secondary btn-sm" data-sl-pn-edit="${esc(ev.ref.NoteID)}">Edit</button>
                              <button type="button" class="btn btn-danger-soft btn-sm" data-sl-pn-del="${esc(ev.ref.NoteID)}">Delete</button>
                            </div>`
                          : isJv
                          ? `<div class="row-actions">
                              <button type="button" class="btn btn-secondary btn-sm" data-sl-jv-pdf="${esc(ev.ref.VoucherID)}">PDF</button>
                              <button type="button" class="btn btn-secondary btn-sm" data-sl-jv-edit="${esc(ev.ref.VoucherID)}">Edit</button>
                            </div>`
                          : ""
                      }
                    </div>
                  `;
                }).join("")}
              </div>`
        }
      </div>
    `;

    $("sl-back").addEventListener("click", () => { ws.partiesViewTab = "suppliers"; switchTab("parties"); });
    $("sl-new-pur").addEventListener("click", () => startNewPurchase({ supplierId: s.SupplierID }));
    $("sl-pay-btn").addEventListener("click", () => openPaySupplierModal(s, () => renderSupplierLedgerView(container)));
    $("sl-new-note").addEventListener("click", () => startNewPurchaseNote({ supplierId: s.SupplierID }));
    $("sl-pdf-btn").addEventListener("click", () => triggerSupplierStatementPdf(ledger));

    container.querySelectorAll("[data-sl-pur-pdf]").forEach((b) => b.addEventListener("click", () => { const p = ws.purchases.find((x) => x.PurchaseID === b.dataset.slPurPdf); if (p) triggerPurchasePdf(p); }));
    container.querySelectorAll("[data-sl-pur-edit]").forEach((b) => b.addEventListener("click", () => { const p = ws.purchases.find((x) => x.PurchaseID === b.dataset.slPurEdit); if (p) startEditPurchase(p); }));
    container.querySelectorAll("[data-sl-pur-note]").forEach((b) => b.addEventListener("click", () => { const p = ws.purchases.find((x) => x.PurchaseID === b.dataset.slPurNote); if (p) startNewPurchaseNote({ supplierId: s.SupplierID, originalPurchase: p }); }));
    container.querySelectorAll("[data-sl-pay-adj]").forEach((b) => b.addEventListener("click", () => { const pay = ws.purchasePayments.find((x) => x.PaymentID === b.dataset.slPayAdj); if (pay) openPaySupplierModal(s, () => renderSupplierLedgerView(container), { editingPayment: pay, scrollToAdjust: true }); }));
    container.querySelectorAll("[data-sl-pay-edit]").forEach((b) => b.addEventListener("click", () => { const pay = ws.purchasePayments.find((x) => x.PaymentID === b.dataset.slPayEdit); if (pay) openPaySupplierModal(s, () => renderSupplierLedgerView(container), { editingPayment: pay }); }));
    container.querySelectorAll("[data-sl-pay-del]").forEach((b) => b.addEventListener("click", () => { const pay = ws.purchasePayments.find((x) => x.PaymentID === b.dataset.slPayDel); if (pay) confirmAndDeletePurchasePayment(pay, () => renderSupplierLedgerView(container)); }));
    container.querySelectorAll("[data-sl-pn-pdf]").forEach((b) => b.addEventListener("click", () => { const n = ws.purchaseNotes.find((x) => x.NoteID === b.dataset.slPnPdf); if (n) triggerPurchaseNotePdf(n); }));
    container.querySelectorAll("[data-sl-pn-edit]").forEach((b) => b.addEventListener("click", () => { const n = ws.purchaseNotes.find((x) => x.NoteID === b.dataset.slPnEdit); if (n) startEditPurchaseNote(n); }));
    container.querySelectorAll("[data-sl-pn-del]").forEach((b) => b.addEventListener("click", () => { const n = ws.purchaseNotes.find((x) => x.NoteID === b.dataset.slPnDel); if (n) confirmAndDeletePurchaseNote(n, () => renderSupplierLedgerView(container)); }));
    container.querySelectorAll("[data-sl-jv-pdf]").forEach((b) => b.addEventListener("click", () => { const jv = ws.journalVouchers.find((x) => x.VoucherID === b.dataset.slJvPdf); if (jv) triggerJVPdf(jv); }));
    container.querySelectorAll("[data-sl-jv-edit]").forEach((b) => b.addEventListener("click", () => { const jv = ws.journalVouchers.find((x) => x.VoucherID === b.dataset.slJvEdit); if (jv) openJVModal(jv, () => renderSupplierLedgerView(container)); }));
  }

  async function confirmAndDeletePurchasePayment(pay, onDone = null) {
    const ok = await confirmDialog({
      title: "Delete Payment Made?",
      message: `Remove payout of ${fmtINR(pay.Amount)} on ${fmtDate(pay.PaymentDate)}?`,
      confirmLabel: "Delete Payment",
      danger: true
    });
    if (!ok) return;
    try {
      const res = await wsPost("deletePurchasePayment", { PaymentID: pay.PaymentID });
      ws.purchasePayments = ws.purchasePayments.filter((x) => x.PaymentID !== pay.PaymentID);
      const updPurs = (res && res.updatedPurchases) || (res && res.data && res.data.updatedPurchases);
      if (Array.isArray(updPurs)) updPurs.forEach(upsertPurchaseInState);
      persistWorkspaceCache();
      showToast("Purchase payment deleted.", "success");
      if (typeof onDone === "function") onDone();
      else renderActiveView();
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to delete payment.", "error");
    }
  }

  function openPaySupplierModal(preselectedSupplier = null, onSaved = null, options = {}) {
    const editingPay = options.editingPayment || null;
    const isEdit = Boolean(editingPay);
    const excludePayId = isEdit ? editingPay.PaymentID : null;
    const preSupId = editingPay ? editingPay.SupplierID : preselectedSupplier ? preselectedSupplier.SupplierID : "";

    let selectedSupId = preSupId;
    let selectedAdvanceIds = new Set();
    let billAllocMap = new Map();
    if (isEdit) {
      getEffectivePurchaseAllocations(editingPay).forEach((a) => {
        if (a.purchaseId) billAllocMap.set(a.purchaseId, round2(a.amount));
      });
    }

    const body = openModal({
      title: isEdit ? "Edit Payment Made" : "Pay Supplier",
      bodyHtml: `
        <form id="psup-form" class="form-grid" novalidate>
          <div class="form-field">
            <label for="psup-id">Supplier *</label>
            <select id="psup-id" class="select" ${isEdit ? "disabled" : ""} required>
              <option value="">Select Supplier</option>
              ${ws.suppliers.map((s) => `<option value="${esc(s.SupplierID)}" ${s.SupplierID === preSupId ? "selected" : ""}>${esc(s.Name)}${s.Phone ? ` (${esc(s.Phone)})` : ""}</option>`).join("")}
            </select>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="psup-amt">Amount Paid (₹) *</label>
              <input id="psup-amt" type="number" step="any" min="0" inputmode="decimal" class="input" value="${esc(isEdit ? editingPay.Amount : "")}" placeholder="0.00" />
            </div>
            <div class="form-field">
              <label for="psup-date">Date *</label>
              <input id="psup-date" type="date" class="input" value="${esc(isEdit ? editingPay.PaymentDate : getTodayISO())}" required />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="psup-mode">Payment Mode</label>
              <select id="psup-mode" class="select">
                ${["Cash", "UPI", "Bank Transfer", "Cheque", "Card"].map((m) => `<option value="${m}" ${isEdit && editingPay.Mode === m ? "selected" : ""}>${m}</option>`).join("")}
              </select>
            </div>
            <div class="form-field">
              <label for="psup-note">Note <span class="label-hint">(optional)</span></label>
              <input id="psup-note" type="text" class="input" value="${esc(isEdit ? editingPay.Note : "")}" placeholder="UTR / remark" />
            </div>
          </div>
          <div id="psup-dynamic-sections" style="display:flex;flex-direction:column;gap:10px;"></div>
          <div id="psup-err" class="form-alert form-alert-error hidden"></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="psup-cancel">Cancel</button>
            <button type="submit" class="btn btn-emerald" id="psup-save">${isEdit ? "Update Payment" : "Save Payment"}</button>
          </div>
        </form>
      `
    });

    const supSel = body.querySelector("#psup-id");
    const amtInp = body.querySelector("#psup-amt");
    const dynBox = body.querySelector("#psup-dynamic-sections");
    const errEl = body.querySelector("#psup-err");

    function getAdvancePayments() {
      if (isEdit || !selectedSupId) return [];
      return ws.purchasePayments
        .filter((p) => p.SupplierID === selectedSupId && getPurchasePaymentUnadjusted(p) > 0.01)
        .map((p) => ({ pay: p, available: getPurchasePaymentUnadjusted(p) }));
    }
    function getPendingBills() {
      if (!selectedSupId) return [];
      return ws.purchases
        .filter((p) => p.SupplierID === selectedSupId)
        .map((p) => ({ pur: p, sum: getPurchasePaymentSummary(p, excludePayId) }))
        .filter((x) => x.sum.balanceDue > 0.01 || billAllocMap.has(x.pur.PurchaseID))
        .sort((a, b) => String(a.pur.PurchaseDate).localeCompare(String(b.pur.PurchaseDate)));
    }
    function getPoolInfo() {
      const newCash = Math.max(0, round2(amtInp.value));
      const advs = getAdvancePayments();
      const fromAdv = round2(advs.filter((a) => selectedAdvanceIds.has(a.pay.PaymentID)).reduce((s, a) => s + a.available, 0));
      const totalPool = round2(newCash + fromAdv);
      let adjusted = 0;
      billAllocMap.forEach((v) => { adjusted = round2(adjusted + Math.max(0, toNum(v))); });
      return { newCash, fromAdv, totalPool, adjusted, remaining: round2(totalPool - adjusted) };
    }

    function updateSummaryStripOnly() {
      const p = getPoolInfo();
      const strip = dynBox.querySelector("#psup-pool-summary");
      if (strip) {
        strip.innerHTML = `
          <span>New Payment: <strong>${esc(fmtINR(p.newCash))}</strong></span>
          ${p.fromAdv > 0 ? `<span>From Advance: <strong>${esc(fmtINR(p.fromAdv))}</strong></span>` : ""}
          <span>Total Pool: <strong>${esc(fmtINR(p.totalPool))}</strong></span>
          <span>Adjusted: <strong>${esc(fmtINR(p.adjusted))}</strong></span>
          <span class="${p.remaining < -0.01 ? "text-red" : "text-green"}">${p.remaining < -0.01 ? "Exceeds Pool!" : `Remaining Advance: <strong>${esc(fmtINR(p.remaining))}</strong>`}</span>
        `;
      }
      if (p.remaining >= -0.01) errEl.classList.add("hidden");
    }

    function renderDynamicSections() {
      if (!selectedSupId) { dynBox.innerHTML = ""; return; }
      const advs = getAdvancePayments();
      const bills = getPendingBills();
      const pInfo = getPoolInfo();

      const advHtml = advs.length
        ? `<div class="pay-section-box adv-box">
            <div class="pay-section-head"><span>Previous Advance Paid Available (${esc(fmtINR(round2(advs.reduce((s, a) => s + a.available, 0))))})</span></div>
            <div class="pay-section-body">
              ${advs.map((a) => `
                <div class="adv-row-card ${selectedAdvanceIds.has(a.pay.PaymentID) ? "checked" : ""}">
                  <label class="pay-check-label">
                    <input type="checkbox" data-padv-chk="${esc(a.pay.PaymentID)}" ${selectedAdvanceIds.has(a.pay.PaymentID) ? "checked" : ""} />
                    <span><strong>${esc(fmtDate(a.pay.PaymentDate))} · ${esc(a.pay.Mode)}</strong><br/><small>Total ${esc(fmtINR(a.pay.Amount))} · Available <strong>${esc(fmtINR(a.available))}</strong></small></span>
                  </label>
                </div>
              `).join("")}
            </div>
          </div>`
        : "";

      const billsHtml = `<div class="pay-section-box" id="psup-bills-box">
        <div class="pay-section-head">
          <span>Adjust Against Pending Purchase Bills (Optional)</span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-outline-blue btn-sm" id="psup-auto-adj">Auto-Adjust (Oldest First)</button>
            <button type="button" class="btn btn-ghost btn-sm" id="psup-clear-adj">Clear</button>
          </div>
        </div>
        <div class="pay-section-body">
          ${
            bills.length === 0
              ? `<div class="text-muted" style="font-size:12.5px;padding:4px;">No pending purchase bills. Saving will store full amount as Advance Paid.</div>`
              : bills.map(({ pur, sum }) => {
                  const curVal = billAllocMap.has(pur.PurchaseID) ? billAllocMap.get(pur.PurchaseID) : "";
                  const isChk = billAllocMap.has(pur.PurchaseID);
                  return `
                    <div class="adj-bill-card ${isChk ? "checked" : ""}">
                      <div class="adj-bill-top">
                        <label class="pay-check-label">
                          <input type="checkbox" data-pbadj-chk="${esc(pur.PurchaseID)}" ${isChk ? "checked" : ""} />
                          <span><strong>${esc(pur.PurchaseNo)}</strong>${pur.SupplierBillNo ? ` (${esc(pur.SupplierBillNo)})` : ""} · ${esc(fmtDate(pur.PurchaseDate))}<br/><small>Total: ${esc(fmtINR(pur.GrandTotal))} · Due: <strong class="text-red">${esc(fmtINR(sum.balanceDue))}</strong>${sum.returnNoteAmount > 0.01 ? ` · <span class="cn-mini-badge">DN: -${esc(fmtINR(sum.returnNoteAmount))}</span>` : ""}</small></span>
                        </label>
                      </div>
                      ${isChk ? `<div class="adj-bill-meta"><span>Adjust Amount</span><span class="adj-input-wrap">₹ <input type="number" step="any" min="0" max="${sum.balanceDue}" data-pbadj-amt="${esc(pur.PurchaseID)}" value="${esc(curVal)}" /></span></div>` : ""}
                    </div>
                  `;
                }).join("")
          }
        </div>
      </div>`;

      const summaryBar = `<div id="psup-pool-summary" style="display:flex;flex-wrap:wrap;gap:8px 12px;padding:9px 11px;border-radius:10px;background:#F1F5F9;border:1px solid #CBD5E1;font-size:12px;"></div>`;
      dynBox.innerHTML = advHtml + billsHtml + summaryBar;
      updateSummaryStripOnly();

      dynBox.querySelectorAll("[data-padv-chk]").forEach((chk) => {
        chk.addEventListener("change", () => {
          if (chk.checked) selectedAdvanceIds.add(chk.dataset.padvChk);
          else selectedAdvanceIds.delete(chk.dataset.padvChk);
          renderDynamicSections();
        });
      });
      dynBox.querySelectorAll("[data-pbadj-chk]").forEach((chk) => {
        chk.addEventListener("change", () => {
          const pid = chk.dataset.pbadjChk;
          if (chk.checked) {
            const hit = bills.find((b) => b.pur.PurchaseID === pid);
            const pool = getPoolInfo();
            const fill = hit ? Math.min(hit.sum.balanceDue, Math.max(0, pool.remaining)) : 0;
            billAllocMap.set(pid, round2(fill));
          } else {
            billAllocMap.delete(pid);
          }
          renderDynamicSections();
        });
      });
      dynBox.querySelectorAll("[data-pbadj-amt]").forEach((inp) => {
        inp.addEventListener("input", () => {
          billAllocMap.set(inp.dataset.pbadjAmt, Math.max(0, round2(inp.value)));
          updateSummaryStripOnly();
        });
      });
      const autoBtn = dynBox.querySelector("#psup-auto-adj");
      if (autoBtn) autoBtn.addEventListener("click", () => {
        billAllocMap.clear();
        let left = getPoolInfo().totalPool;
        bills.forEach(({ pur, sum }) => {
          if (left <= 0.004) return;
          const take = round2(Math.min(sum.balanceDue, left));
          if (take > 0.004) { billAllocMap.set(pur.PurchaseID, take); left = round2(left - take); }
        });
        renderDynamicSections();
      });
      const clrBtn = dynBox.querySelector("#psup-clear-adj");
      if (clrBtn) clrBtn.addEventListener("click", () => { billAllocMap.clear(); renderDynamicSections(); });
    }

    supSel.addEventListener("change", () => { selectedSupId = supSel.value; selectedAdvanceIds.clear(); billAllocMap.clear(); renderDynamicSections(); });
    amtInp.addEventListener("input", updateSummaryStripOnly);
    body.querySelector("#psup-cancel").addEventListener("click", () => closeModal(false));

    renderDynamicSections();
    if (options.scrollToAdjust) {
      setTimeout(() => { const b = dynBox.querySelector("#psup-bills-box"); if (b && b.scrollIntoView) b.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, 60);
    }

    body.querySelector("#psup-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.classList.add("hidden");
      const sup = findSupplierById(selectedSupId);
      if (!sup) { errEl.textContent = "Please select a supplier."; errEl.classList.remove("hidden"); return; }

      const pool = getPoolInfo();
      if (pool.totalPool <= 0.004) { errEl.textContent = "Enter Amount Paid > 0 or select a previous advance to adjust."; errEl.classList.remove("hidden"); return; }
      if (pool.remaining < -0.01) { errEl.textContent = `Adjusted amount (${fmtINR(pool.adjusted)}) exceeds available pool (${fmtINR(pool.totalPool)}).`; errEl.classList.remove("hidden"); return; }

      const allocs = [];
      billAllocMap.forEach((amt, pid) => {
        if (amt > 0.004) {
          const pur = ws.purchases.find((x) => x.PurchaseID === pid);
          allocs.push({ purchaseId: pid, purchaseNo: pur ? pur.PurchaseNo : pid, amount: round2(amt) });
        }
      });

      // Split AdvanceAdjustments strictly from excess over newCash
      let fromNewLeft = pool.newCash;
      const neededFromAdv = allocs.map((a) => {
        const takeNew = Math.min(a.amount, fromNewLeft);
        fromNewLeft = round2(fromNewLeft - takeNew);
        return { ...a, needAdv: round2(a.amount - takeNew) };
      }).filter((x) => x.needAdv > 0.004);

      const advAdjustments = [];
      if (!isEdit && selectedAdvanceIds.size > 0 && neededFromAdv.length > 0) {
        const advQueue = getAdvancePayments().filter((a) => selectedAdvanceIds.has(a.pay.PaymentID)).map((a) => ({ pid: a.pay.PaymentID, avail: a.available, add: [] }));
        neededFromAdv.forEach((item) => {
          let rem = item.needAdv;
          for (const adv of advQueue) {
            if (rem <= 0.004) break;
            if (adv.avail <= 0.004) continue;
            const take = round2(Math.min(adv.avail, rem));
            adv.add.push({ purchaseId: item.purchaseId, purchaseNo: item.purchaseNo, amount: take });
            adv.avail = round2(adv.avail - take);
            rem = round2(rem - take);
          }
        });
        advQueue.forEach((a) => { if (a.add.length) advAdjustments.push({ PaymentID: a.pid, AddAllocations: a.add }); });
      }

      const newPayAllocs = allocs.map((a) => {
        const advTaken = neededFromAdv.find((x) => x.purchaseId === a.purchaseId);
        const keep = round2(a.amount - (advTaken ? advTaken.needAdv : 0));
        return keep > 0.004 ? { purchaseId: a.purchaseId, purchaseNo: a.purchaseNo, amount: keep } : null;
      }).filter(Boolean);

      const payload = {
        PaymentDate: body.querySelector("#psup-date").value || getTodayISO(),
        SupplierID: sup.SupplierID,
        SupplierName: sup.Name,
        Amount: pool.newCash,
        Mode: body.querySelector("#psup-mode").value,
        Note: body.querySelector("#psup-note").value.trim(),
        Allocations: isEdit ? allocs : newPayAllocs,
        AdvanceAdjustments: advAdjustments
      };
      if (isEdit) payload.PaymentID = editingPay.PaymentID;

      const btn = body.querySelector("#psup-save");
      btn.disabled = true; setModalLocked(true); btn.innerHTML = `<span class="spinner"></span> Saving...`;
      try {
        const res = await wsPost("savePurchasePayment", payload);
        const retPay = (res && res.payment) || (res && res.data && res.data.payment) || null;
        if (retPay) upsertPurchasePaymentInState(retPay);
        else if (pool.newCash > 0.004 || isEdit) {
          upsertPurchasePaymentInState({ ...payload, PaymentID: payload.PaymentID || `PPAY_${Date.now()}`, AllocationsJSON: JSON.stringify(payload.Allocations) });
        }
        const updPays = (res && res.updatedPayments) || (res && res.data && res.data.updatedPayments);
        if (Array.isArray(updPays)) updPays.forEach(upsertPurchasePaymentInState);
        const updPurs = (res && res.updatedPurchases) || (res && res.data && res.data.updatedPurchases);
        if (Array.isArray(updPurs)) updPurs.forEach(upsertPurchaseInState);
        persistWorkspaceCache();
        setModalLocked(false); closeModal(true);
        showToast(isEdit ? "Payment updated!" : "Supplier payment saved!", "success");
        if (typeof onSaved === "function") onSaved();
        else renderActiveView();
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        btn.disabled = false; btn.textContent = isEdit ? "Update Payment" : "Save Payment";
        errEl.textContent = (err && err.message) || "Failed to save payment.";
        errEl.classList.remove("hidden");
      }
    });
  }

  /* ---- PURCHASE BILL CREATE / EDIT ---- */
  function startNewPurchase({ supplierId = "" } = {}) {
    ws.purchaseDraft = createEmptyPurchaseDraft(ws.activeMode);
    if (supplierId) {
      const s = findSupplierById(supplierId);
      if (s) { ws.purchaseDraft.supplierId = s.SupplierID; ws.purchaseDraft.supplierQuery = s.Name; }
    }
    ws.newBillTab = "purchase";
    switchTab("new-bill");
  }

  function startEditPurchase(pur) {
    if (!pur) return;
    const gst = isGSTMode();
    let rawItems = Array.isArray(pur.ItemsJSON) ? pur.ItemsJSON : [];
    let extra = { ChallanNo: "", Transport: "", VehicleNo: "", LRNo: "" };
    if (pur.ExtraJSON) { try { extra = { ...extra, ...JSON.parse(pur.ExtraJSON) }; } catch (_e) {} }
    const paid = cleanZero(pur.PaidAtCreation);
    const gt = cleanZero(pur.GrandTotal);
    const payType = paid > 0 ? (paid >= gt - 0.005 ? "full" : "partial") : "unpaid";

    ws.purchaseDraft = {
      editingPurchaseId: pur.PurchaseID,
      editingPurchaseNo: pur.PurchaseNo,
      supplierId: pur.SupplierID,
      supplierQuery: pur.SupplierName,
      purchaseDate: parseDateISO(pur.PurchaseDate) || getTodayISO(),
      supplierBillNo: pur.SupplierBillNo || "",
      items: rawItems.length ? rawItems.map((it) => {
        const dType = it.discountType === "Rs" ? "Rs" : it.discountType === "%" ? "%" : toNum(it.discount) > 0 ? "Rs" : "%";
        const dVal = it.discountValue !== undefined && it.discountValue !== "" ? String(it.discountValue) : toNum(it.discount) > 0 ? String(it.discount) : "";
        return gst
          ? { id: uid(), itemId: String(it.itemId || ""), name: String(it.name || ""), hsn: String(it.hsn || ""), qty: String(it.qty ?? "1"), unit: String(it.unit || "NOS").toUpperCase(), unitMode: "", customUnit: "", rate: String(it.rate ?? ""), discountValue: dVal, discountType: dType, gstRate: String(it.gstRate ?? "5"), metaNote: String(it.metaNote || ""), designNo: String(it.designNo || ""), color: String(it.color || ""), mrp: it.mrp !== undefined ? String(it.mrp) : "", batchNo: String(it.batchNo || ""), serialNo: String(it.serialNo || ""), warrantyMonths: it.warrantyMonths !== undefined ? String(it.warrantyMonths) : "", meta: it.meta && typeof it.meta === "object" ? { ...it.meta } : {} }
          : { id: uid(), itemId: String(it.itemId || ""), name: String(it.name || ""), qty: String(it.qty ?? "1"), unit: String(it.unit || "NOS").toUpperCase(), unitMode: "", customUnit: "", rate: String(it.rate ?? ""), discountValue: dVal, discountType: dType, metaNote: String(it.metaNote || ""), designNo: String(it.designNo || ""), color: String(it.color || ""), mrp: it.mrp !== undefined ? String(it.mrp) : "", batchNo: String(it.batchNo || ""), serialNo: String(it.serialNo || ""), warrantyMonths: it.warrantyMonths !== undefined ? String(it.warrantyMonths) : "", meta: it.meta && typeof it.meta === "object" ? { ...it.meta } : {} };
      }) : [createEmptyItem(ws.activeMode)],
      discount: !gst && toNum(pur.Discount) > 0 ? String(pur.Discount) : "",
      paymentType: payType,
      partialAmount: payType === "partial" ? String(paid) : "",
      paymentMode: pur.PaymentMode || "Cash",
      notes: pur.Notes || "",
      transportOpen: Boolean(extra.ChallanNo || extra.Transport || extra.VehicleNo || extra.LRNo),
      adjustments: parseAdjustments(extra),
      extraRaw: { ...extra },
      extra
    };
    ws.newBillTab = "purchase";
    switchTab("new-bill");
  }

  function calculatePurchaseDraft() {
    if (!ws.purchaseDraft) ws.purchaseDraft = createEmptyPurchaseDraft(ws.activeMode);
    const d = ws.purchaseDraft;
    const gst = isGSTMode();
    const supplier = findSupplierById(d.supplierId);
    const bizSC = resolveStateCode(ws.settings.StateCode, ws.settings.State);
    const supSC = supplier ? resolveStateCode(supplier.StateCode, supplier.State) : "";
    const isInterState = Boolean(gst && bizSC && supSC && bizSC !== supSC);

    let subTotal = 0; let itemsDiscountTotal = 0; let taxableAmount = 0; let totalTax = 0;
    const itemsCalc = d.items.map((it) => {
      const qty = Math.max(0, toNum(it.qty));
      const rate = Math.max(0, toNum(it.rate));
      const rawUnit = it.unitMode === "OTHER" ? (it.customUnit ?? it.unit) : it.unit;
      const unit = String(rawUnit || "NOS").trim().toUpperCase() || "NOS";
      const gross = round2(qty * rate);
      const discountType = it.discountType === "Rs" ? "Rs" : "%";
      const discountValue = Math.max(0, toNum(it.discountValue !== undefined ? it.discountValue : it.discount));
      const discount = discountType === "%" ? Math.min(gross, round2((gross * discountValue) / 100)) : Math.min(gross, round2(discountValue));
      const lineNet = Math.max(0, round2(gross - discount));
      itemsDiscountTotal = round2(itemsDiscountTotal + discount);
      if (gst) {
        const gRate = Math.max(0, toNum(it.gstRate));
        const taxAmount = round2((lineNet * gRate) / 100);
        taxableAmount = round2(taxableAmount + lineNet);
        totalTax = round2(totalTax + taxAmount);
        return { ...it, qty, unit, rate, discountValue, discountType, discount, taxable: lineNet, gstRate: gRate, taxAmount, total: round2(lineNet + taxAmount) };
      }
      subTotal = round2(subTotal + lineNet);
      return { ...it, qty, unit, rate, discountValue, discountType, discount, total: lineNet };
    });
    if (!Array.isArray(d.adjustments)) d.adjustments = [];
    const adjCalc = computeAdjustmentsBreakdown(d.adjustments, gst, isInterState);
    const { validAdjustments, adjTaxableTotal, adjCgstTotal, adjSgstTotal, adjIgstTotal, adjPostTaxTotal, adjustmentNet } = adjCalc;
    if (gst) {
      const itemsCgst = isInterState ? 0 : round2(totalTax / 2);
      const itemsSgst = isInterState ? 0 : round2(totalTax - itemsCgst);
      const itemsIgst = isInterState ? totalTax : 0;
      const itemsTaxable = taxableAmount;
      const totalTaxable = round2(itemsTaxable + adjTaxableTotal);
      const cgst = round2(itemsCgst + adjCgstTotal);
      const sgst = round2(itemsSgst + adjSgstTotal);
      const igst = round2(itemsIgst + adjIgstTotal);
      const baseTotalBeforeAdjustments = round2(itemsTaxable + itemsCgst + itemsSgst + itemsIgst);
      const rawPreRoundTotal = round2(totalTaxable + cgst + sgst + igst + adjPostTaxTotal);
      const taxableNeg = totalTaxable < -0.004;
      const adjTooHigh = taxableNeg || rawPreRoundTotal < -0.004;
      const adjWarnMsg = taxableNeg
        ? "Taxable amount negative ho raha hai — pre-tax Less kam karein."
        : rawPreRoundTotal < -0.004
        ? "Less amount bill total se zyada hai"
        : "";
      const preRoundTotal = Math.max(0, rawPreRoundTotal);
      const grandTotal = Math.round(preRoundTotal);
      return { supplier, bizSC, supSC, isInterState, itemsCalc, totalDiscount: itemsDiscountTotal, itemsTaxable, taxableAmount: totalTaxable, cgst, sgst, igst, adjCalc, adjTaxableTotal, adjCgstTotal, adjSgstTotal, adjIgstTotal, adjPostTaxTotal, baseTotalBeforeAdjustments, validAdjustments, adjustmentNet, adjTooHigh, adjWarnMsg, preRoundTotal, roundOff: round2(grandTotal - preRoundTotal), grandTotal };
    }
    const billDisc = Math.min(subTotal, Math.max(0, round2(d.discount)));
    const baseTotalBeforeAdjustments = Math.max(0, round2(subTotal - billDisc));
    const adjTooHigh = baseTotalBeforeAdjustments + adjustmentNet < -0.004;
    const adjWarnMsg = adjTooHigh ? "Less amount bill total se zyada hai" : "";
    return { supplier, itemsCalc, subTotal, discount: billDisc, totalDiscount: round2(itemsDiscountTotal + billDisc), adjCalc, adjTaxableTotal: 0, adjPostTaxTotal: adjustmentNet, baseTotalBeforeAdjustments, validAdjustments, adjustmentNet, adjTooHigh, adjWarnMsg, roundOff: 0, grandTotal: Math.max(0, round2(baseTotalBeforeAdjustments + adjustmentNet)) };
  }

  function renderPurchaseBillView(container) {
    if (!ws.purchaseDraft) ws.purchaseDraft = createEmptyPurchaseDraft(ws.activeMode);
    const d = ws.purchaseDraft;
    const gst = isGSTMode();
    const isEditing = Boolean(d.editingPurchaseId);
    const calc = calculatePurchaseDraft();
    const purNoDisplay = isEditing ? d.editingPurchaseNo || d.editingPurchaseId : getNextPurchasePreview();

    let sepAdj = 0; let retAmt = 0;
    if (isEditing) {
      const orig = ws.purchases.find((p) => p.PurchaseID === d.editingPurchaseId);
      if (orig) {
        const s = getPurchasePaymentSummary(orig);
        sepAdj = Math.max(0, round2(s.paidAmount - cleanZero(orig.PaidAtCreation)));
        retAmt = s.returnNoteAmount;
      }
    }
    const paidPreview = d.paymentType === "full" ? calc.grandTotal : d.paymentType === "partial" ? Math.min(calc.grandTotal, Math.max(0, round2(d.partialAmount))) : 0;
    const balDue = Math.max(0, round2(calc.grandTotal - sepAdj - retAmt - paidPreview));

    const itemsHtml = d.items.map((it, idx) => {
      const lc = calc.itemsCalc[idx];
      const discType = it.discountType === "Rs" ? "Rs" : "%";
      const discHint = discType === "%" && lc.discount > 0 ? `= ${fmtINR(lc.discount)} off` : "";
      return `
        <div class="bi-card" data-pb-item-idx="${idx}" data-item-id="${esc(it.itemId || "")}">
          <div class="item-editor-head">
            <span>Item #${idx + 1}</span>
            ${d.items.length > 1 ? `<button type="button" class="btn btn-danger-soft btn-sm" data-pb-rem="${idx}">Remove</button>` : ""}
          </div>
          <div class="bi-full">
            <div class="bi-field">
              <label>Item / Service Name *</label>
              <input type="text" data-pb-field="name" data-idx="${idx}" placeholder="Type or tap to pick from catalog" value="${esc(it.name)}" />
            </div>
          </div>
          ${gst ? `
            <div class="bi-row-2">
              <div class="bi-field"><label>HSN/SAC</label><input type="text" data-pb-field="hsn" data-idx="${idx}" placeholder="e.g. 5208" value="${esc(it.hsn || "")}" /></div>
              ${renderItemUnitHtml(it, idx, "data-pb-field")}
            </div>
            <div class="bi-row-2">
              <div class="bi-field"><label>Qty</label><input type="number" step="any" min="0" inputmode="decimal" data-pb-field="qty" data-idx="${idx}" value="${esc(it.qty)}" /></div>
              <div class="bi-field"><label>Rate (₹)</label><input type="number" step="any" min="0" inputmode="decimal" data-pb-field="rate" data-idx="${idx}" placeholder="0.00" value="${esc(it.rate)}" /></div>
            </div>
            <div class="bi-row-disc">
              <div class="bi-field">
                <label>Discount</label>
                <div class="bi-disc-group">
                  <input type="number" step="any" min="0" inputmode="decimal" data-pb-field="discountValue" data-idx="${idx}" placeholder="0" value="${esc(it.discountValue ?? "")}" />
                  <select data-pb-field="discountType" data-idx="${idx}" aria-label="Discount type"><option value="%" ${discType === "%" ? "selected" : ""}>%</option><option value="Rs" ${discType === "Rs" ? "selected" : ""}>₹</option></select>
                </div>
                <span class="disc-hint" data-pb-disc-hint="${idx}">${esc(discHint)}</span>
              </div>
              <div class="bi-field">
                <label>GST %</label>
                <select data-pb-field="gstRate" data-idx="${idx}">${GST_RATES.map((r) => `<option value="${r}" ${Number(it.gstRate) === r ? "selected" : ""}>${r}%</option>`).join("")}</select>
              </div>
            </div>
            ${renderCategoryItemStripsHtml(it, idx, "data-pb-field")}
            <div class="item-line-preview"><span>Taxable: ${esc(fmtINR(lc.taxable))}</span><span>Tax: ${esc(fmtINR(lc.taxAmount))}</span><strong>Total: ${esc(fmtINR(lc.total))}</strong></div>
          ` : `
            <div class="bi-row-2">
              <div class="bi-field"><label>Qty</label><input type="number" step="any" min="0" inputmode="decimal" data-pb-field="qty" data-idx="${idx}" value="${esc(it.qty)}" /></div>
              ${renderItemUnitHtml(it, idx, "data-pb-field")}
            </div>
            <div class="bi-row-2">
              <div class="bi-field"><label>Rate (₹)</label><input type="number" step="any" min="0" inputmode="decimal" data-pb-field="rate" data-idx="${idx}" placeholder="0.00" value="${esc(it.rate)}" /></div>
              <div class="bi-field">
                <label>Discount</label>
                <div class="bi-disc-group">
                  <input type="number" step="any" min="0" inputmode="decimal" data-pb-field="discountValue" data-idx="${idx}" placeholder="0" value="${esc(it.discountValue ?? "")}" />
                  <select data-pb-field="discountType" data-idx="${idx}" aria-label="Discount type"><option value="%" ${discType === "%" ? "selected" : ""}>%</option><option value="Rs" ${discType === "Rs" ? "selected" : ""}>₹</option></select>
                </div>
                <span class="disc-hint" data-pb-disc-hint="${idx}">${esc(discHint)}</span>
              </div>
            </div>
            ${renderCategoryItemStripsHtml(it, idx, "data-pb-field")}
            <div class="item-line-preview"><span>${lc.discount > 0 ? `After Disc (-${esc(fmtINR(lc.discount))})` : "Line Amount"}</span><strong>${esc(fmtINR(lc.total))}</strong></div>
          `}
        </div>
      `;
    }).join("");

    container.innerHTML = `
      ${isEditing ? `<div class="edit-bill-banner"><span>Editing Purchase: <strong>${esc(purNoDisplay)}</strong></span><button type="button" class="btn btn-sm" id="pb-cancel-edit">Cancel Edit</button></div>` : ""}
      <div class="page-head">
        <div>
          <h2>${isEditing ? "Edit Purchase Bill" : "New Purchase Bill"}</h2>
          <small>${isEditing ? "Purchase No" : "Next Purchase No Preview"}: <strong>${esc(purNoDisplay)}</strong></small>
        </div>
      </div>

      <div class="nb-grid">
        <div style="display:flex;flex-direction:column;gap:14px;">
          <div class="card">
            <div class="form-grid">
              <div class="form-field party-combo">
                <label>Supplier *</label>
                <div class="party-combo-row">
                  <input id="pb-supplier-search" type="text" class="input" placeholder="Search supplier name or phone..." value="${esc(d.supplierQuery)}" autocomplete="off" />
                  <button type="button" class="btn btn-secondary" id="pb-add-sup">+ Add Supplier</button>
                </div>
                <div id="pb-supplier-dropdown" class="party-dropdown hidden"></div>
                ${calc.supplier ? `<div class="selected-party-chip"><div><strong>${esc(calc.supplier.Name)}</strong><div class="text-muted" style="font-size:12px;">${esc(calc.supplier.Phone || "No phone")}${gst && calc.supplier.GSTIN ? ` · GSTIN: ${esc(calc.supplier.GSTIN)}` : ""}</div></div><button type="button" class="btn btn-ghost btn-sm" id="pb-clr-sup">Change</button></div>` : ""}
              </div>
              <div class="form-row-2">
                <div class="form-field"><label for="pb-date">Purchase Date</label><input id="pb-date" type="date" class="input" value="${esc(d.purchaseDate)}" /></div>
                <div class="form-field"><label>Purchase No (Auto)</label><input type="text" class="input" value="${esc(purNoDisplay)}" readonly style="background:#F8FAFC;font-weight:700;" /></div>
              </div>
              <div class="form-field">
                <label for="pb-sup-bill">Supplier Bill No <span class="label-hint">(vendor invoice ref, e.g. INV/889)</span></label>
                <input id="pb-sup-bill" type="text" class="input" value="${esc(d.supplierBillNo)}" placeholder="e.g. INV/889" />
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><h3>Items</h3><button type="button" class="btn btn-secondary btn-sm" id="pb-add-item">+ Add Item</button></div>
            <div class="items-stack">${itemsHtml}</div>
          </div>

          <details class="transport-accordion" id="pb-trans-acc" ${d.transportOpen ? "open" : ""}>
            <summary>Transport / Challan / LR Details (Optional)</summary>
            <div class="transport-accordion-body">
              <div class="form-row-2">
                <div class="form-field"><label>Challan No</label><input type="text" class="input" data-pb-ex="ChallanNo" value="${esc(d.extra.ChallanNo || "")}" /></div>
                <div class="form-field"><label>LR / Bilty No</label><input type="text" class="input" data-pb-ex="LRNo" value="${esc(d.extra.LRNo || "")}" /></div>
              </div>
              <div class="form-row-2">
                <div class="form-field"><label>Transport</label><input type="text" class="input" data-pb-ex="Transport" value="${esc(d.extra.Transport || "")}" /></div>
                <div class="form-field"><label>Vehicle No</label><input type="text" class="input" data-pb-ex="VehicleNo" value="${esc(d.extra.VehicleNo || "")}" /></div>
              </div>
            </div>
          </details>

          <div class="card"><div class="form-field"><label for="pb-notes">Notes / Remarks</label><textarea id="pb-notes" class="textarea">${esc(d.notes)}</textarea></div></div>
        </div>

        <div class="nb-summary-sticky card">
          <div class="card-head"><h3>Purchase Summary</h3></div>
          <div id="pb-summary-body">
            ${gst ? renderAdjustmentsEditorHtml(d.adjustments, "pb", true, calc.adjTooHigh, calc.adjCalc, calc.isInterState, calc.adjWarnMsg) : ""}
            <div class="summary-rows" style="${gst ? "margin-top:8px;" : ""}">
              ${gst ? `
                <div class="summary-row"><span class="text-muted">Total Discount</span><span class="text-green" id="pb-disc-val">${calc.totalDiscount > 0 ? "- " : ""}${esc(fmtINR(calc.totalDiscount))}</span></div>
                <div class="summary-row ${Math.abs(calc.adjTaxableTotal || 0) > 0.004 ? "" : "hidden"}" id="pb-items-tax-row"><span class="text-muted">Items Taxable</span><span id="pb-items-tax-val">${esc(fmtINR(calc.itemsTaxable ?? calc.taxableAmount))}</span></div>
                <div class="summary-row ${Math.abs(calc.adjTaxableTotal || 0) > 0.004 ? "" : "hidden"}" id="pb-adj-taxable-row"><span class="text-muted">Other Charges (Taxable)</span><span id="pb-adj-taxable-val" class="${(calc.adjTaxableTotal || 0) < 0 ? "text-green" : ""}">${(calc.adjTaxableTotal || 0) >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(calc.adjTaxableTotal || 0)))}</span></div>
                <div class="summary-row"><span class="text-muted"><strong>Taxable Amount</strong></span><strong id="pb-taxable-val">${esc(fmtINR(calc.taxableAmount))}</strong></div>
                ${calc.isInterState ? `<div class="summary-row"><span class="text-muted">IGST</span><span id="pb-igst-val">${esc(fmtINR(calc.igst))}</span></div>` : `<div class="summary-row"><span class="text-muted">CGST</span><span id="pb-cgst-val">${esc(fmtINR(calc.cgst))}</span></div><div class="summary-row"><span class="text-muted">SGST</span><span id="pb-sgst-val">${esc(fmtINR(calc.sgst))}</span></div>`}
              ` : `
                <div class="summary-row"><span class="text-muted">Sub Total</span><strong id="pb-subtotal-val">${esc(fmtINR(calc.subTotal))}</strong></div>
                <div class="summary-row"><label class="text-muted" style="font-size:13px;">Extra Disc (₹)</label><input id="pb-bill-disc" type="number" step="any" min="0" class="input" style="width:110px;min-height:36px;text-align:right;" value="${esc(d.discount)}" /></div>
                <div class="summary-row"><span class="text-muted">Total Discount</span><span class="text-green" id="pb-disc-val">${calc.totalDiscount > 0 ? "- " : ""}${esc(fmtINR(calc.totalDiscount))}</span></div>
              `}
            </div>
            ${!gst ? renderAdjustmentsEditorHtml(d.adjustments, "pb", false, calc.adjTooHigh, calc.adjCalc, false, calc.adjWarnMsg) : ""}
            <div class="summary-rows" style="margin-top:8px;">
              ${gst ? `<div class="summary-row ${Math.abs(calc.adjPostTaxTotal || 0) > 0.004 ? "" : "hidden"}" id="pb-posttax-row"><span class="text-muted">Post-Tax Adjustment</span><strong id="pb-posttax-val" class="${(calc.adjPostTaxTotal || 0) < 0 ? "text-green" : ""}">${(calc.adjPostTaxTotal || 0) >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(calc.adjPostTaxTotal || 0)))}</strong></div>` : ""}
              ${gst ? `<div class="summary-row"><span class="text-muted">Round Off</span><span id="pb-ro-val">${calc.roundOff >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(calc.roundOff)))}</span></div>` : ""}
              <div class="summary-row total"><span>Grand Total</span><span id="pb-gt-val">${esc(fmtINR(calc.grandTotal))}</span></div>
              ${retAmt > 0.005 ? `<div class="summary-row"><span class="text-muted">Return Notes</span><strong class="text-green">- ${esc(fmtINR(retAmt))}</strong></div>` : ""}
              ${sepAdj > 0.005 ? `<div class="summary-row"><span class="text-muted">Adjusted via Payments</span><strong class="text-green">${esc(fmtINR(sepAdj))}</strong></div>` : ""}
              <div class="summary-row"><span class="text-muted">Balance Payable</span><strong id="pb-due-val" class="${balDue > 0.01 ? "text-red" : "text-green"}">${esc(fmtINR(balDue))}</strong></div>
            </div>
          </div>

          <div class="form-field" style="margin-top:14px;">
            <label>Paid at Purchase</label>
            <div class="segmented">
              <button type="button" class="seg-btn ${d.paymentType === "unpaid" ? "active" : ""}" data-pb-pay="unpaid">Unpaid</button>
              <button type="button" class="seg-btn ${d.paymentType === "partial" ? "active" : ""}" data-pb-pay="partial">Partial</button>
              <button type="button" class="seg-btn ${d.paymentType === "full" ? "active" : ""}" data-pb-pay="full">Full Paid</button>
            </div>
          </div>
          ${d.paymentType === "partial" ? `<div class="form-field" style="margin-top:10px;"><label>Paid Amount (₹)</label><input id="pb-partial-amt" type="number" step="any" min="0" inputmode="decimal" class="input" value="${esc(d.partialAmount)}" /></div>` : ""}
          ${d.paymentType !== "unpaid" ? `<div class="form-field" style="margin-top:10px;"><label>Payment Mode</label><select id="pb-pay-mode" class="select">${["Cash", "UPI", "Bank Transfer", "Cheque", "Card"].map((m) => `<option value="${m}" ${d.paymentMode === m ? "selected" : ""}>${m}</option>`).join("")}</select></div>` : ""}

          <button type="button" class="btn btn-primary btn-block btn-lg" id="pb-save-btn" style="margin-top:16px;" ${calc.adjTooHigh ? "disabled" : ""}>${isEditing ? "Update Purchase Bill" : "Save Purchase Bill"} (${esc(fmtINR(calc.grandTotal))})</button>
        </div>
      </div>
    `;

    const cEdit = container.querySelector("#pb-cancel-edit");
    if (cEdit) cEdit.addEventListener("click", () => { ws.purchaseDraft = createEmptyPurchaseDraft(ws.activeMode); ws.billsViewTab = "purchases"; switchTab("bills"); });
    const sSearch = container.querySelector("#pb-supplier-search");
    const sDrop = container.querySelector("#pb-supplier-dropdown");
    const drawDrop = (qStr) => {
      const q = String(qStr || "").trim().toLowerCase();
      const hits = ws.suppliers.filter((s) => !q || s.Name.toLowerCase().includes(q) || s.Phone.toLowerCase().includes(q));
      sDrop.innerHTML = hits.length
        ? hits.slice(0, 30).map((s) => `<button type="button" class="party-opt" data-pb-pick="${esc(s.SupplierID)}"><div><strong>${esc(s.Name)}</strong><small>${esc(s.Phone || "No phone")}</small></div><span style="font-size:12px;color:#1D4ED8;font-weight:700;">Select</span></button>`).join("")
        : `<div style="padding:12px;font-size:13px;color:#64748B;">No matching supplier.</div>`;
      sDrop.querySelectorAll("[data-pb-pick]").forEach((opt) => opt.addEventListener("click", () => {
        const s = findSupplierById(opt.dataset.pbPick);
        if (s) { d.supplierId = s.SupplierID; d.supplierQuery = s.Name; sDrop.classList.add("hidden"); renderPurchaseBillView(container); }
      }));
      sDrop.classList.remove("hidden");
    };
    sSearch.addEventListener("focus", () => drawDrop(sSearch.value));
    sSearch.addEventListener("input", (e) => { d.supplierQuery = e.target.value; drawDrop(e.target.value); });
    const clrSup = container.querySelector("#pb-clr-sup");
    if (clrSup) clrSup.addEventListener("click", () => { d.supplierId = ""; d.supplierQuery = ""; renderPurchaseBillView(container); });
    container.querySelector("#pb-add-sup").addEventListener("click", () => openSupplierFormModal(null, (sup) => { d.supplierId = sup.SupplierID; d.supplierQuery = sup.Name; renderPurchaseBillView(container); }));
    container.querySelector("#pb-date").addEventListener("change", (e) => { d.purchaseDate = e.target.value || getTodayISO(); });
    container.querySelector("#pb-sup-bill").addEventListener("input", (e) => { d.supplierBillNo = e.target.value; });
    container.querySelector("#pb-notes").addEventListener("input", (e) => { d.notes = e.target.value; });
    container.querySelector("#pb-trans-acc").addEventListener("toggle", (e) => { d.transportOpen = e.target.open; });
    container.querySelectorAll("[data-pb-ex]").forEach((inp) => inp.addEventListener("input", (e) => { d.extra[inp.dataset.pbEx] = e.target.value; }));
    container.querySelector("#pb-add-item").addEventListener("click", () => { d.items.push(createEmptyItem(ws.activeMode)); renderPurchaseBillView(container); });
    container.querySelectorAll("[data-pb-rem]").forEach((b) => b.addEventListener("click", () => { const i = Number(b.dataset.pbRem); if (d.items.length > 1) { d.items.splice(i, 1); renderPurchaseBillView(container); } }));

    const refreshPurTotals = () => {
      const nc = calculatePurchaseDraft();
      container.querySelectorAll(".bi-card[data-pb-item-idx]").forEach((card) => {
        const i = Number(card.dataset.pbItemIdx); const lc = nc.itemsCalc[i]; if (!lc) return;
        const h = card.querySelector(`[data-pb-disc-hint="${i}"]`);
        if (h) h.textContent = lc.discountType === "%" && lc.discount > 0 ? `= ${fmtINR(lc.discount)} off` : "";
        const pv = card.querySelector(".item-line-preview");
        if (pv) pv.innerHTML = gst ? `<span>Taxable: ${esc(fmtINR(lc.taxable))}</span><span>Tax: ${esc(fmtINR(lc.taxAmount))}</span><strong>Total: ${esc(fmtINR(lc.total))}</strong>` : `<span>${lc.discount > 0 ? `After Disc (-${esc(fmtINR(lc.discount))})` : "Line Amount"}</span><strong>${esc(fmtINR(lc.total))}</strong>`;
      });
      if (gst && nc.adjCalc && Array.isArray(nc.adjCalc.rowCalcs)) {
        nc.adjCalc.rowCalcs.forEach((rc, idx) => {
          const pill = container.querySelector(`[data-pb-adj-tax="${idx}"]`);
          if (pill) {
            pill.textContent = formatAdjTaxPillText(rc, nc.isInterState);
            pill.className = `adj-tax-pill ${rc.sign < 0 ? "less" : ""}`;
          }
        });
      }
      const dEl = container.querySelector("#pb-disc-val");
      if (dEl) dEl.textContent = `${nc.totalDiscount > 0 ? "- " : ""}${fmtINR(nc.totalDiscount)}`;
      if (gst) {
        const itRow = container.querySelector("#pb-items-tax-row");
        const adRow = container.querySelector("#pb-adj-taxable-row");
        const showAdjTax = Math.abs(nc.adjTaxableTotal || 0) > 0.004;
        if (itRow) itRow.classList.toggle("hidden", !showAdjTax);
        if (adRow) adRow.classList.toggle("hidden", !showAdjTax);
        const itVal = container.querySelector("#pb-items-tax-val"); if (itVal) itVal.textContent = fmtINR(nc.itemsTaxable ?? nc.taxableAmount);
        const adVal = container.querySelector("#pb-adj-taxable-val");
        if (adVal) { adVal.textContent = `${nc.adjTaxableTotal >= 0 ? "+" : "-"}${fmtINR(Math.abs(nc.adjTaxableTotal || 0))}`; adVal.className = (nc.adjTaxableTotal || 0) < 0 ? "text-green" : ""; }
        const tx = container.querySelector("#pb-taxable-val"); if (tx) tx.textContent = fmtINR(nc.taxableAmount);
        const ig = container.querySelector("#pb-igst-val"); if (ig) ig.textContent = fmtINR(nc.igst);
        const cg = container.querySelector("#pb-cgst-val"); if (cg) cg.textContent = fmtINR(nc.cgst);
        const sg = container.querySelector("#pb-sgst-val"); if (sg) sg.textContent = fmtINR(nc.sgst);
        const pr = container.querySelector("#pb-posttax-row"); if (pr) pr.classList.toggle("hidden", Math.abs(nc.adjPostTaxTotal || 0) <= 0.004);
        const pv2 = container.querySelector("#pb-posttax-val");
        if (pv2) { pv2.textContent = `${(nc.adjPostTaxTotal || 0) >= 0 ? "+" : "-"}${fmtINR(Math.abs(nc.adjPostTaxTotal || 0))}`; pv2.className = (nc.adjPostTaxTotal || 0) < 0 ? "text-green" : ""; }
      } else {
        const subEl = container.querySelector("#pb-subtotal-val"); if (subEl) subEl.textContent = fmtINR(nc.subTotal);
      }
      const pvAmt = d.paymentType === "full" ? nc.grandTotal : d.paymentType === "partial" ? Math.min(nc.grandTotal, Math.max(0, round2(d.partialAmount))) : 0;
      const ro = container.querySelector("#pb-ro-val"); if (ro) ro.textContent = `${nc.roundOff >= 0 ? "+" : "-"}${fmtINR(Math.abs(nc.roundOff))}`;
      const gt = container.querySelector("#pb-gt-val"); if (gt) gt.textContent = fmtINR(nc.grandTotal);
      const warn = container.querySelector("#pb-adj-warn");
      if (warn) { warn.textContent = nc.adjWarnMsg || "Less amount bill total se zyada hai"; warn.classList.toggle("hidden", !nc.adjTooHigh); }
      const due = container.querySelector("#pb-due-val");
      const dueNum = Math.max(0, round2(nc.grandTotal - sepAdj - retAmt - pvAmt));
      if (due) { due.textContent = fmtINR(dueNum); due.className = dueNum > 0.01 ? "text-red" : "text-green"; }
      const sb = container.querySelector("#pb-save-btn");
      if (sb) {
        sb.textContent = `${isEditing ? "Update Purchase Bill" : "Save Purchase Bill"} (${fmtINR(nc.grandTotal)})`;
        sb.disabled = Boolean(nc.adjTooHigh);
      }
    };
    container.querySelectorAll("[data-pb-field]").forEach((inp) => {
      inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", (e) => {
        const i = Number(inp.dataset.idx); const it = d.items[i]; if (!it) return;
        if (!handleItemUnitField(it, inp.dataset.pbField, e.target.value, inp.closest(".bi-card")) && !handleSqftCalcField(it, inp.dataset.pbField, e.target.value, inp.closest(".bi-card"), i)) it[inp.dataset.pbField] = e.target.value;
        refreshPurTotals();
      });
    });
    attachCatalogPickers(container, d.items, "data-pb-field", {
      rateMode: "purchase",
      onSelect: () => renderPurchaseBillView(container)
    });
    const bDisc = container.querySelector("#pb-bill-disc"); if (bDisc) bDisc.addEventListener("input", (e) => { d.discount = e.target.value; refreshPurTotals(); });
    if (!Array.isArray(d.adjustments)) d.adjustments = [];
    bindAdjustmentsEditor(
      container,
      d.adjustments,
      "pb",
      () => renderPurchaseBillView(container),
      refreshPurTotals,
      () => d.items,
      gst
    );
    container.querySelectorAll("[data-pb-pay]").forEach((b) => b.addEventListener("click", () => { d.paymentType = b.dataset.pbPay; renderPurchaseBillView(container); }));
    const pAmt = container.querySelector("#pb-partial-amt"); if (pAmt) pAmt.addEventListener("input", (e) => { d.partialAmount = e.target.value; refreshPurTotals(); });
    const pMode = container.querySelector("#pb-pay-mode"); if (pMode) pMode.addEventListener("change", (e) => { d.paymentMode = e.target.value; });
    container.querySelector("#pb-save-btn").addEventListener("click", () => handleSavePurchase(container));
  }

  async function handleSavePurchase(container) {
    const d = ws.purchaseDraft;
    const gst = isGSTMode();
    const isEditing = Boolean(d.editingPurchaseId);
    const calc = calculatePurchaseDraft();
    if (!calc.supplier) { showToast("Please select a supplier first.", "error"); return; }
    const validItems = calc.itemsCalc.filter((it) => String(it.name || "").trim() && it.qty > 0 && it.rate >= 0);
    if (!validItems.length) { showToast("Please add at least one valid item.", "error"); return; }
    if (calc.adjTooHigh) { showToast(calc.adjWarnMsg || "Less amount bill total se zyada hai.", "error"); return; }

    const paidAtCreation = d.paymentType === "full" ? calc.grandTotal : d.paymentType === "partial" ? Math.min(calc.grandTotal, Math.max(0, round2(d.partialAmount))) : 0;
    const purExtraMerged = { ...(d.extraRaw && typeof d.extraRaw === "object" ? d.extraRaw : {}), ...(d.extra || {}), adjustments: calc.validAdjustments };
    const payload = {
      PurchaseDate: d.purchaseDate || getTodayISO(),
      SupplierBillNo: String(d.supplierBillNo || "").trim(),
      SupplierID: calc.supplier.SupplierID,
      SupplierName: calc.supplier.Name,
      SupplierPhone: calc.supplier.Phone,
      ItemsJSON: validItems.map((it) => gst
        ? { itemId: String(it.itemId || "").trim(), name: String(it.name).trim(), hsn: String(it.hsn || "").trim(), qty: it.qty, unit: it.unit || "NOS", rate: it.rate, discountValue: it.discountValue, discountType: it.discountType, discount: it.discount, gstRate: it.gstRate, taxable: it.taxable, taxAmount: it.taxAmount, total: it.total, ...pickLineItemMetaPayload(it) }
        : { itemId: String(it.itemId || "").trim(), name: String(it.name).trim(), qty: it.qty, unit: it.unit || "NOS", rate: it.rate, discountValue: it.discountValue, discountType: it.discountType, discount: it.discount, total: it.total, ...pickLineItemMetaPayload(it) }),
      ExtraJSON: JSON.stringify(purExtraMerged),
      TotalDiscount: calc.totalDiscount,
      GrandTotal: calc.grandTotal,
      PaidAtCreation: paidAtCreation,
      PaymentMode: paidAtCreation > 0 ? d.paymentMode : "",
      Notes: String(d.notes || "").trim()
    };
    if (isEditing) { payload.PurchaseID = d.editingPurchaseId; payload.PurchaseNo = d.editingPurchaseNo; }
    if (gst) {
      payload.SupplierGSTIN = calc.supplier.GSTIN;
      payload.SupplierState = calc.supplier.State ? `${calc.supplier.State}${calc.supSC ? ` (${calc.supSC})` : ""}` : "";
      payload.TaxableAmount = calc.taxableAmount; payload.CGST = calc.cgst; payload.SGST = calc.sgst; payload.IGST = calc.igst; payload.RoundOff = calc.roundOff;
    } else {
      payload.SubTotal = calc.subTotal; payload.Discount = calc.discount;
    }

    const btn = container.querySelector("#pb-save-btn");
    btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> Saving Purchase...`;
    try {
      const res = await wsPost("savePurchase", payload);
      const retPur = (res && res.purchase) || (res && res.data && res.data.purchase) || null;
      const savedNo = String((isEditing ? d.editingPurchaseNo : "") || (retPur && retPur.PurchaseNo) || (res && res.PurchaseNo) || getNextPurchasePreview());
      const savedPur = normalizePurchase({ ...payload, ...(retPur || {}), PurchaseID: (retPur && retPur.PurchaseID) || payload.PurchaseID || savedNo, PurchaseNo: savedNo });
      upsertPurchaseInState(savedPur);
      const updPurs = (res && res.updatedPurchases) || (res && res.data && res.data.updatedPurchases);
      if (Array.isArray(updPurs)) updPurs.forEach(upsertPurchaseInState);
      const updPays = (res && res.updatedPayments) || (res && res.data && res.data.updatedPayments);
      if (Array.isArray(updPays)) updPays.forEach(upsertPurchasePaymentInState);
      const delPayId = (res && res.deletedPaymentId) || (res && res.data && res.data.deletedPaymentId);
      if (delPayId) ws.purchasePayments = ws.purchasePayments.filter((x) => x.PaymentID !== delPayId);
      applyStockSync((res && res.stockSync) || (res && res.data && res.data.stockSync));
      persistWorkspaceCache();
      ws.purchaseDraft = createEmptyPurchaseDraft(ws.activeMode);
      syncData({ silent: true });

      const modalBody = openModal({
        title: isEditing ? "Purchase Bill Updated!" : "Purchase Bill Saved!",
        bodyHtml: `
          <div style="text-align:center;padding:8px 0 14px;">
            <div style="font-size:19px;font-weight:800;">${esc(savedPur.PurchaseNo)}</div>
            <div class="text-muted" style="font-size:14px;">${esc(savedPur.SupplierName)}${savedPur.SupplierBillNo ? ` · ${esc(savedPur.SupplierBillNo)}` : ""} &bull; <strong>${esc(fmtINR(savedPur.GrandTotal))}</strong></div>
          </div>
          <div style="display:flex;flex-direction:column;gap:9px;">
            <button type="button" class="btn btn-primary btn-block" id="ps-pdf-ok">Download PDF</button>
            <button type="button" class="btn btn-secondary btn-block" id="ps-add-another">Add Another</button>
            <button type="button" class="btn btn-emerald btn-block" id="ps-view-all">View Purchases</button>
          </div>
        `
      });
      modalBody.querySelector("#ps-pdf-ok").addEventListener("click", () => triggerPurchasePdf(savedPur));
      modalBody.querySelector("#ps-add-another").addEventListener("click", () => { closeModal(true); startNewPurchase(); });
      modalBody.querySelector("#ps-view-all").addEventListener("click", () => { closeModal(true); ws.billsViewTab = "purchases"; switchTab("bills"); });
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to save purchase bill.", "error");
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = `${isEditing ? "Update Purchase Bill" : "Save Purchase Bill"} (${fmtINR(calc.grandTotal)})`; }
    }
  }

  async function confirmAndDeletePurchase(pur) {
    const ok = await confirmDialog({
      title: `Delete Purchase ${pur.PurchaseNo}?`,
      message: "This removes the purchase bill and refunds any payment adjustments back to advance paid.",
      confirmLabel: "Delete Purchase",
      danger: true
    });
    if (!ok) return;
    try {
      const res = await wsPost("deletePurchase", { PurchaseID: pur.PurchaseID });
      ws.purchases = ws.purchases.filter((x) => x.PurchaseID !== pur.PurchaseID);
      const updPays = (res && res.updatedPayments) || (res && res.data && res.data.updatedPayments);
      if (Array.isArray(updPays)) updPays.forEach(upsertPurchasePaymentInState);
      applyStockSync((res && res.stockSync) || (res && res.data && res.data.stockSync));
      persistWorkspaceCache();
      showToast("Purchase bill deleted.", "success");
      renderActiveView();
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to delete purchase.", "error");
    }
  }

  function renderPurchaseRowCard(pur) {
    const sum = getPurchasePaymentSummary(pur);
    return `
      <div class="bill-row-card">
        <div class="row-main">
          <div>
            <div class="row-title">
              <span>${esc(pur.PurchaseNo || "PUR")}</span>
              ${getStatusBadgeHtml(sum.status)}
              ${pur.SupplierBillNo ? `<span class="pur-pill-sub">${esc(pur.SupplierBillNo)}</span>` : ""}
              ${sum.returnNoteAmount > 0.01 ? `<span class="cn-mini-badge">DN: -${esc(fmtINR(sum.returnNoteAmount))}</span>` : ""}
              ${renderAdjPillHtml(pur.ExtraJSON)}
            </div>
            <div class="row-sub">${esc(pur.SupplierName || "Supplier")} · ${esc(fmtDate(pur.PurchaseDate))}</div>
          </div>
          <div class="row-amount">
            <strong>${esc(fmtINR(pur.GrandTotal))}</strong>
            <small class="${sum.balanceDue > 0.01 ? "text-red" : "text-green"}">${sum.balanceDue > 0.01 ? `Payable: ${esc(fmtINR(sum.balanceDue))}` : "Paid"}</small>
          </div>
        </div>
        <div class="row-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-pur-pdf="${esc(pur.PurchaseID)}">PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" data-pur-edit="${esc(pur.PurchaseID)}">Edit</button>
          <button type="button" class="btn btn-outline-blue btn-sm" data-pur-note="${esc(pur.PurchaseID)}">Return / Note</button>
          <button type="button" class="btn btn-danger-soft btn-sm" data-pur-del="${esc(pur.PurchaseID)}">Delete</button>
        </div>
      </div>
    `;
  }

  function renderPurchasesHistoryBranch(container, segHeader) {
    const q = ws.purchaseSearch.trim().toLowerCase();
    const filtered = sortPurchasesNewestFirst(ws.purchases).filter((p) => {
      if (!q) return true;
      return p.PurchaseNo.toLowerCase().includes(q) || p.SupplierName.toLowerCase().includes(q) || p.SupplierBillNo.toLowerCase().includes(q);
    });
    const total = round2(filtered.reduce((s, p) => s + toNum(p.GrandTotal), 0));

    container.innerHTML = `
      ${segHeader}
      <div class="page-head">
        <div><h2>Purchase Bills</h2><small>${filtered.length} bills · Total: <strong>${esc(fmtINR(total))}</strong></small></div>
        <button type="button" class="btn btn-primary btn-sm" id="ph-new-btn">+ Purchase Bill</button>
      </div>
      <div class="toolbar">
        <div class="search-wrap">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="ph-search" type="search" class="input" placeholder="Search Purchase No, Supplier, Bill No..." value="${esc(ws.purchaseSearch)}" />
        </div>
      </div>
      ${filtered.length === 0 ? `<div class="empty-state"><h3>No purchase bills yet</h3><p>Record your first vendor bill to track payable and Input GST.</p><button type="button" class="btn btn-primary" id="ph-empty-add">+ Purchase Bill</button></div>` : `<div class="list-stack">${filtered.map(renderPurchaseRowCard).join("")}</div>`}
    `;

    container.querySelectorAll("[data-bv-tab]").forEach((b) => b.addEventListener("click", () => { ws.billsViewTab = b.dataset.bvTab; renderBillsView(container); }));
    $("ph-new-btn").addEventListener("click", () => startNewPurchase());
    const ea = $("ph-empty-add"); if (ea) ea.addEventListener("click", () => startNewPurchase());
    const inp = $("ph-search");
    inp.addEventListener("input", (e) => { ws.purchaseSearch = e.target.value; const pos = e.target.selectionStart; renderPurchasesHistoryBranch(container, segHeader); const n = $("ph-search"); if (n) { n.focus(); if (typeof pos === "number") n.setSelectionRange(pos, pos); } });
    container.querySelectorAll("[data-pur-pdf]").forEach((b) => b.addEventListener("click", () => { const p = ws.purchases.find((x) => x.PurchaseID === b.dataset.purPdf); if (p) triggerPurchasePdf(p); }));
    container.querySelectorAll("[data-pur-edit]").forEach((b) => b.addEventListener("click", () => { const p = ws.purchases.find((x) => x.PurchaseID === b.dataset.purEdit); if (p) startEditPurchase(p); }));
    container.querySelectorAll("[data-pur-note]").forEach((b) => b.addEventListener("click", () => { const p = ws.purchases.find((x) => x.PurchaseID === b.dataset.purNote); if (p) startNewPurchaseNote({ supplierId: p.SupplierID, originalPurchase: p }); }));
    container.querySelectorAll("[data-pur-del]").forEach((b) => b.addEventListener("click", () => { const p = ws.purchases.find((x) => x.PurchaseID === b.dataset.purDel); if (p) confirmAndDeletePurchase(p); }));
  }

  /* ---- PURCHASE NOTES (DEBIT RETURN / CREDIT CHARGE) ---- */
  function startNewPurchaseNote({ supplierId = "", originalPurchase = null, noteType = "Debit" } = {}) {
    const nt = noteType === "Credit" ? "Credit" : "Debit";
    const s = supplierId ? findSupplierById(supplierId) : null;
    ws.purchaseNoteDraft = {
      editingNoteId: "",
      editingNoteNo: "",
      noteType: nt,
      supplierId: originalPurchase ? originalPurchase.SupplierID : supplierId,
      supplierQuery: originalPurchase ? originalPurchase.SupplierName : s ? s.Name : "",
      noteDate: getTodayISO(),
      originalPurchaseId: originalPurchase ? originalPurchase.PurchaseID : "",
      originalPurchaseNo: originalPurchase ? originalPurchase.PurchaseNo : "",
      supplierBillNo: originalPurchase ? originalPurchase.SupplierBillNo || "" : "",
      reason: nt === "Credit" ? "Freight / Extra Charge" : "Purchase Return",
      customReason: "",
      affectsStock: nt !== "Credit",
      items: [createEmptyItem(ws.activeMode)],
      discount: "",
      notes: ""
    };
    switchTab("purchase-note-editor");
  }

  function startEditPurchaseNote(n) {
    if (!n) return;
    const gst = isGSTMode();
    const isCust = n.Reason && !PURCHASE_NOTE_REASONS.includes(n.Reason);
    ws.purchaseNoteDraft = {
      editingNoteId: n.NoteID,
      editingNoteNo: n.NoteNo,
      noteType: n.NoteType === "Credit" ? "Credit" : "Debit",
      supplierId: n.SupplierID,
      supplierQuery: n.SupplierName,
      noteDate: parseDateISO(n.NoteDate) || getTodayISO(),
      originalPurchaseId: n.OriginalPurchaseID || "",
      originalPurchaseNo: n.OriginalPurchaseNo || "",
      supplierBillNo: n.SupplierBillNo || "",
      reason: isCust ? "Other" : n.Reason || "Purchase Return",
      customReason: isCust ? n.Reason : "",
      affectsStock: n.AffectsStock !== undefined ? Boolean(n.AffectsStock) : (n.NoteType !== "Credit" && isStockReturnReason(n.Reason)),
      items: Array.isArray(n.ItemsJSON) && n.ItemsJSON.length ? n.ItemsJSON.map((it) => {
        const dType = it.discountType === "Rs" ? "Rs" : it.discountType === "%" ? "%" : toNum(it.discount) > 0 ? "Rs" : "%";
        const dVal = it.discountValue !== undefined && it.discountValue !== "" ? String(it.discountValue) : toNum(it.discount) > 0 ? String(it.discount) : "";
        return gst
          ? { id: uid(), itemId: String(it.itemId || ""), name: String(it.name || ""), hsn: String(it.hsn || ""), qty: String(it.qty ?? "1"), unit: String(it.unit || "NOS").toUpperCase(), unitMode: "", customUnit: "", rate: String(it.rate ?? ""), discountValue: dVal, discountType: dType, gstRate: String(it.gstRate ?? "5"), metaNote: String(it.metaNote || ""), designNo: String(it.designNo || ""), color: String(it.color || ""), mrp: it.mrp !== undefined ? String(it.mrp) : "", batchNo: String(it.batchNo || ""), serialNo: String(it.serialNo || ""), warrantyMonths: it.warrantyMonths !== undefined ? String(it.warrantyMonths) : "", meta: it.meta && typeof it.meta === "object" ? { ...it.meta } : {} }
          : { id: uid(), itemId: String(it.itemId || ""), name: String(it.name || ""), qty: String(it.qty ?? "1"), unit: String(it.unit || "NOS").toUpperCase(), unitMode: "", customUnit: "", rate: String(it.rate ?? ""), discountValue: dVal, discountType: dType, metaNote: String(it.metaNote || ""), designNo: String(it.designNo || ""), color: String(it.color || ""), mrp: it.mrp !== undefined ? String(it.mrp) : "", batchNo: String(it.batchNo || ""), serialNo: String(it.serialNo || ""), warrantyMonths: it.warrantyMonths !== undefined ? String(it.warrantyMonths) : "", meta: it.meta && typeof it.meta === "object" ? { ...it.meta } : {} };
      }) : [createEmptyItem(ws.activeMode)],
      discount: !gst && toNum(n.Discount) > 0 ? String(n.Discount) : "",
      notes: n.Notes || ""
    };
    switchTab("purchase-note-editor");
  }

  function calculatePurchaseNoteDraft() {
    const d = ws.purchaseNoteDraft;
    const gst = isGSTMode();
    const supplier = findSupplierById(d.supplierId);
    const bizSC = resolveStateCode(ws.settings.StateCode, ws.settings.State);
    const supSC = supplier ? resolveStateCode(supplier.StateCode, supplier.State) : "";
    const isInterState = Boolean(gst && bizSC && supSC && bizSC !== supSC);
    let subTotal = 0; let itemsDiscountTotal = 0; let taxableAmount = 0; let totalTax = 0;
    const itemsCalc = d.items.map((it) => {
      const qty = Math.max(0, toNum(it.qty)); const rate = Math.max(0, toNum(it.rate));
      const rawUnit = it.unitMode === "OTHER" ? (it.customUnit ?? it.unit) : it.unit;
      const unit = String(rawUnit || "NOS").trim().toUpperCase() || "NOS";
      const gross = round2(qty * rate);
      const discountType = it.discountType === "Rs" ? "Rs" : "%";
      const discountValue = Math.max(0, toNum(it.discountValue !== undefined ? it.discountValue : it.discount));
      const discount = discountType === "%" ? Math.min(gross, round2((gross * discountValue) / 100)) : Math.min(gross, round2(discountValue));
      const lineNet = Math.max(0, round2(gross - discount));
      itemsDiscountTotal = round2(itemsDiscountTotal + discount);
      if (gst) {
        const gRate = Math.max(0, toNum(it.gstRate)); const taxAmount = round2((lineNet * gRate) / 100);
        taxableAmount = round2(taxableAmount + lineNet); totalTax = round2(totalTax + taxAmount);
        return { ...it, qty, unit, rate, discountValue, discountType, discount, taxable: lineNet, gstRate: gRate, taxAmount, total: round2(lineNet + taxAmount) };
      }
      subTotal = round2(subTotal + lineNet);
      return { ...it, qty, unit, rate, discountValue, discountType, discount, total: lineNet };
    });
    if (gst) {
      const cgst = isInterState ? 0 : round2(totalTax / 2); const sgst = isInterState ? 0 : round2(totalTax - cgst); const igst = isInterState ? totalTax : 0;
      const exact = round2(taxableAmount + cgst + sgst + igst); const grandTotal = Math.round(exact);
      return { supplier, supSC, isInterState, itemsCalc, totalDiscount: itemsDiscountTotal, taxableAmount, cgst, sgst, igst, roundOff: round2(grandTotal - exact), grandTotal };
    }
    const billDisc = Math.min(subTotal, Math.max(0, round2(d.discount)));
    return { supplier, itemsCalc, subTotal, discount: billDisc, totalDiscount: round2(itemsDiscountTotal + billDisc), grandTotal: Math.max(0, round2(subTotal - billDisc)) };
  }

  function renderPurchaseNoteEditorView(container) {
    if (!ws.purchaseNoteDraft) { startNewPurchaseNote(); return; }
    const d = ws.purchaseNoteDraft;
    const gst = isGSTMode();
    const isEditing = Boolean(d.editingNoteId);
    const isCharge = d.noteType === "Credit";
    const calc = calculatePurchaseNoteDraft();
    const noDisp = isEditing ? d.editingNoteNo : getNextPurchaseNotePreview(d.noteType);
    const supPurchases = d.supplierId ? sortPurchasesNewestFirst(ws.purchases.filter((p) => p.SupplierID === d.supplierId)) : [];

    const itemsHtml = d.items.map((it, idx) => {
      const lc = calc.itemsCalc[idx]; const dt = it.discountType === "Rs" ? "Rs" : "%";
      return `
        <div class="bi-card" data-pnt-idx="${idx}" data-item-id="${esc(it.itemId || "")}">
          <div class="item-editor-head"><span>Item #${idx + 1}</span>${d.items.length > 1 ? `<button type="button" class="btn btn-danger-soft btn-sm" data-pnt-rem="${idx}">Remove</button>` : ""}</div>
          <div class="bi-full"><div class="bi-field"><label>Item / Service Name *</label><input type="text" data-pnt-field="name" data-idx="${idx}" placeholder="Type or tap to pick from catalog" value="${esc(it.name)}" /></div></div>
          ${gst ? `
            <div class="bi-row-2"><div class="bi-field"><label>HSN/SAC</label><input type="text" data-pnt-field="hsn" data-idx="${idx}" value="${esc(it.hsn || "")}" /></div>${renderItemUnitHtml(it, idx, "data-pnt-field")}</div>
            <div class="bi-row-2"><div class="bi-field"><label>Qty</label><input type="number" step="any" min="0" inputmode="decimal" data-pnt-field="qty" data-idx="${idx}" value="${esc(it.qty)}" /></div><div class="bi-field"><label>Rate (₹)</label><input type="number" step="any" min="0" inputmode="decimal" data-pnt-field="rate" data-idx="${idx}" value="${esc(it.rate)}" /></div></div>
            <div class="bi-row-disc"><div class="bi-field"><label>Discount</label><div class="bi-disc-group"><input type="number" step="any" min="0" inputmode="decimal" data-pnt-field="discountValue" data-idx="${idx}" value="${esc(it.discountValue ?? "")}" /><select data-pnt-field="discountType" data-idx="${idx}"><option value="%" ${dt === "%" ? "selected" : ""}>%</option><option value="Rs" ${dt === "Rs" ? "selected" : ""}>₹</option></select></div></div><div class="bi-field"><label>GST %</label><select data-pnt-field="gstRate" data-idx="${idx}">${GST_RATES.map((r) => `<option value="${r}" ${Number(it.gstRate) === r ? "selected" : ""}>${r}%</option>`).join("")}</select></div></div>
            <div class="item-line-preview"><span>Taxable: ${esc(fmtINR(lc.taxable))}</span><span>Tax: ${esc(fmtINR(lc.taxAmount))}</span><strong>Total: ${esc(fmtINR(lc.total))}</strong></div>
          ` : `
            <div class="bi-row-2"><div class="bi-field"><label>Qty</label><input type="number" step="any" min="0" inputmode="decimal" data-pnt-field="qty" data-idx="${idx}" value="${esc(it.qty)}" /></div>${renderItemUnitHtml(it, idx, "data-pnt-field")}</div>
            <div class="bi-row-2"><div class="bi-field"><label>Rate (₹)</label><input type="number" step="any" min="0" inputmode="decimal" data-pnt-field="rate" data-idx="${idx}" value="${esc(it.rate)}" /></div><div class="bi-field"><label>Discount</label><div class="bi-disc-group"><input type="number" step="any" min="0" inputmode="decimal" data-pnt-field="discountValue" data-idx="${idx}" value="${esc(it.discountValue ?? "")}" /><select data-pnt-field="discountType" data-idx="${idx}"><option value="%" ${dt === "%" ? "selected" : ""}>%</option><option value="Rs" ${dt === "Rs" ? "selected" : ""}>₹</option></select></div></div></div>
            <div class="item-line-preview"><span>Line Amount</span><strong>${esc(fmtINR(lc.total))}</strong></div>
          `}
        </div>
      `;
    }).join("");

    container.innerHTML = `
      <div style="margin-bottom:10px;"><button type="button" class="btn btn-secondary btn-sm" id="pnt-back">&larr; Back to Purchase Notes</button></div>
      <div class="page-head"><div><h2>${isEditing ? "Edit" : "New"} ${isCharge ? "Credit Note / Extra Charge" : "Debit Note / Purchase Return"}</h2><small>${isEditing ? "Note No" : "Preview"}: <strong>${esc(noDisp)}</strong></small></div></div>
      <div class="note-type-switch">
        <button type="button" class="note-type-card credit ${!isCharge ? "active" : ""}" data-pnt-type="Debit" ${isEditing ? "disabled" : ""}><strong>Debit Note / Purchase Return (-)</strong><small>Maal wapas / discount — Reduces Payable</small></button>
        <button type="button" class="note-type-card debit ${isCharge ? "active" : ""}" data-pnt-type="Credit" ${isEditing ? "disabled" : ""}><strong>Credit Note / Extra Charge (+)</strong><small>Rate diff / freight — Increases Payable</small></button>
      </div>
      <div class="nb-grid">
        <div style="display:flex;flex-direction:column;gap:14px;">
          <div class="card"><div class="form-grid">
            <div class="form-field party-combo">
              <label>Supplier *</label>
              <input id="pnt-sup-search" type="text" class="input" placeholder="Search supplier..." value="${esc(d.supplierQuery)}" autocomplete="off" />
              <div id="pnt-supplier-dropdown" class="party-dropdown hidden"></div>
              ${calc.supplier ? `<div class="selected-party-chip"><strong>${esc(calc.supplier.Name)}</strong><button type="button" class="btn btn-ghost btn-sm" id="pnt-clr-sup">Change</button></div>` : ""}
            </div>
            <div class="form-row-2"><div class="form-field"><label>Note Date</label><input id="pnt-date" type="date" class="input" value="${esc(d.noteDate)}" /></div><div class="form-field"><label>Note No</label><input type="text" class="input" value="${esc(noDisp)}" readonly style="background:#F8FAFC;font-weight:700;" /></div></div>
            <div class="form-field">
              <label>Against Purchase Bill <span class="label-hint">(optional)</span></label>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <select id="pnt-orig-pur" class="select" style="flex:1;min-width:180px;">
                  <option value="">None / General</option>
                  ${supPurchases.map((p) => `<option value="${esc(p.PurchaseID)}" ${d.originalPurchaseId === p.PurchaseID ? "selected" : ""}>${esc(p.PurchaseNo)}${p.SupplierBillNo ? ` (${esc(p.SupplierBillNo)})` : ""} · ${esc(fmtINR(p.GrandTotal))}</option>`).join("")}
                </select>
                <button type="button" class="btn btn-secondary btn-sm" id="pnt-copy-items" ${d.originalPurchaseId ? "" : "disabled"}>Copy Items from Bill</button>
              </div>
            </div>
            <div class="form-row-2">
              <div class="form-field"><label>Reason</label><select id="pnt-reason" class="select">${PURCHASE_NOTE_REASONS.map((r) => `<option value="${esc(r)}" ${d.reason === r ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></div>
              ${d.reason === "Other" ? `<div class="form-field"><label>Specify Reason</label><input id="pnt-cust-reason" type="text" class="input" value="${esc(d.customReason)}" /></div>` : `<div></div>`}
            </div>
            ${!isCharge && isInventoryEnabled() ? `<label class="affects-stock-row"><input type="checkbox" id="pnt-affects-stock" ${d.affectsStock ? "checked" : ""} /><span><strong style="display:block;font-size:13px;">Deduct returned qty from Stock</strong><small style="color:#475569;font-size:11.5px;">Auto-checked for return reasons. Uncheck for discount, rate diff, or freight.</small></span></label>` : ""}
          </div></div>
          <div class="card"><div class="card-head"><h3>Items</h3><button type="button" class="btn btn-secondary btn-sm" id="pnt-add-item">+ Add Item</button></div><div class="items-stack">${itemsHtml}</div></div>
          <div class="card"><div class="form-field"><label>Remarks</label><textarea id="pnt-notes" class="textarea">${esc(d.notes)}</textarea></div></div>
        </div>
        <div class="nb-summary-sticky card">
          <div class="note-impact-pill ${isCharge ? "debit" : "credit"}">${isCharge ? "Increases" : "Reduces"} ${esc((calc.supplier && calc.supplier.Name) || "Supplier")} Payable by ${esc(fmtINR(calc.grandTotal))}</div>
          <div class="summary-rows">
            ${gst ? `<div class="summary-row"><span class="text-muted">Taxable</span><strong>${esc(fmtINR(calc.taxableAmount))}</strong></div>${calc.isInterState ? `<div class="summary-row"><span class="text-muted">IGST</span><span>${esc(fmtINR(calc.igst))}</span></div>` : `<div class="summary-row"><span class="text-muted">CGST + SGST</span><span>${esc(fmtINR(calc.cgst + calc.sgst))}</span></div>`}` : `<div class="summary-row"><span class="text-muted">Sub Total</span><strong>${esc(fmtINR(calc.subTotal))}</strong></div>`}
            <div class="summary-row total"><span>Grand Total</span><span id="pnt-gt-val">${esc(fmtINR(calc.grandTotal))}</span></div>
          </div>
          <button type="button" class="btn ${isCharge ? "btn-primary" : "btn-emerald"} btn-block btn-lg" id="pnt-save-btn" style="margin-top:16px;">${isEditing ? "Update" : "Save"} Purchase Note (${esc(fmtINR(calc.grandTotal))})</button>
        </div>
      </div>
    `;

    $("pnt-back").addEventListener("click", () => { ws.billsViewTab = "notes"; ws.notesSubTab = "purchase"; switchTab("bills"); });
    container.querySelectorAll("[data-pnt-type]").forEach((b) => b.addEventListener("click", () => { if (!isEditing) { d.noteType = b.dataset.pntType; d.reason = d.noteType === "Credit" ? "Freight / Extra Charge" : "Purchase Return"; d.affectsStock = d.noteType !== "Credit"; renderPurchaseNoteEditorView(container); } }));
    const sSearch = $("pnt-sup-search"); const sDrop = $("pnt-supplier-dropdown");
    const drawDrop = (qStr) => {
      const q = String(qStr || "").trim().toLowerCase();
      const hits = ws.suppliers.filter((s) => !q || s.Name.toLowerCase().includes(q) || s.Phone.toLowerCase().includes(q));
      sDrop.innerHTML = hits.length ? hits.slice(0, 30).map((s) => `<button type="button" class="party-opt" data-pnt-pick="${esc(s.SupplierID)}"><div><strong>${esc(s.Name)}</strong><small>${esc(s.Phone || "")}</small></div><span>Select</span></button>`).join("") : `<div style="padding:10px;font-size:13px;">No supplier found.</div>`;
      sDrop.querySelectorAll("[data-pnt-pick]").forEach((o) => o.addEventListener("click", () => { const s = findSupplierById(o.dataset.pntPick); if (s) { d.supplierId = s.SupplierID; d.supplierQuery = s.Name; d.originalPurchaseId = ""; sDrop.classList.add("hidden"); renderPurchaseNoteEditorView(container); } }));
      sDrop.classList.remove("hidden");
    };
    sSearch.addEventListener("focus", () => drawDrop(sSearch.value));
    sSearch.addEventListener("input", (e) => { d.supplierQuery = e.target.value; drawDrop(e.target.value); });
    const clrS = $("pnt-clr-sup"); if (clrS) clrS.addEventListener("click", () => { d.supplierId = ""; d.supplierQuery = ""; d.originalPurchaseId = ""; renderPurchaseNoteEditorView(container); });
    $("pnt-date").addEventListener("change", (e) => { d.noteDate = e.target.value || getTodayISO(); });
    $("pnt-orig-pur").addEventListener("change", (e) => {
      const p = ws.purchases.find((x) => x.PurchaseID === e.target.value);
      d.originalPurchaseId = p ? p.PurchaseID : ""; d.originalPurchaseNo = p ? p.PurchaseNo : ""; d.supplierBillNo = p ? p.SupplierBillNo || "" : "";
      $("pnt-copy-items").disabled = !p;
    });
    $("pnt-copy-items").addEventListener("click", () => {
      const p = ws.purchases.find((x) => x.PurchaseID === d.originalPurchaseId);
      if (!p || !Array.isArray(p.ItemsJSON) || !p.ItemsJSON.length) { showToast("No items to copy.", "warning"); return; }
      d.items = p.ItemsJSON.map((it) => gst
        ? { id: uid(), itemId: String(it.itemId || ""), name: String(it.name || ""), hsn: String(it.hsn || ""), qty: String(it.qty ?? "1"), unit: String(it.unit || "NOS").toUpperCase(), unitMode: "", customUnit: "", rate: String(it.rate ?? ""), discountValue: String(it.discountValue ?? ""), discountType: it.discountType === "Rs" ? "Rs" : "%", gstRate: String(it.gstRate ?? "5") }
        : { id: uid(), itemId: String(it.itemId || ""), name: String(it.name || ""), qty: String(it.qty ?? "1"), unit: String(it.unit || "NOS").toUpperCase(), unitMode: "", customUnit: "", rate: String(it.rate ?? ""), discountValue: String(it.discountValue ?? ""), discountType: it.discountType === "Rs" ? "Rs" : "%" });
      renderPurchaseNoteEditorView(container);
    });
    $("pnt-reason").addEventListener("change", (e) => { d.reason = e.target.value; if (d.noteType !== "Credit") d.affectsStock = isStockReturnReason(d.reason); renderPurchaseNoteEditorView(container); });
    const pAff = $("pnt-affects-stock"); if (pAff) pAff.addEventListener("change", (e) => { d.affectsStock = Boolean(e.target.checked); });
    const cr = $("pnt-cust-reason"); if (cr) cr.addEventListener("input", (e) => { d.customReason = e.target.value; });
    $("pnt-notes").addEventListener("input", (e) => { d.notes = e.target.value; });
    $("pnt-add-item").addEventListener("click", () => { d.items.push(createEmptyItem(ws.activeMode)); renderPurchaseNoteEditorView(container); });
    container.querySelectorAll("[data-pnt-rem]").forEach((b) => b.addEventListener("click", () => { const i = Number(b.dataset.pntRem); if (d.items.length > 1) { d.items.splice(i, 1); renderPurchaseNoteEditorView(container); } }));
    container.querySelectorAll("[data-pnt-field]").forEach((inp) => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", (e) => {
      const i = Number(inp.dataset.idx); const it = d.items[i]; if (!it) return;
      if (!handleItemUnitField(it, inp.dataset.pntField, e.target.value, inp.closest(".bi-card"))) it[inp.dataset.pntField] = e.target.value;
      const nc = calculatePurchaseNoteDraft();
      const gt = $("pnt-gt-val"); if (gt) gt.textContent = fmtINR(nc.grandTotal);
      const sb = $("pnt-save-btn"); if (sb) sb.textContent = `${isEditing ? "Update" : "Save"} Purchase Note (${fmtINR(nc.grandTotal)})`;
    }));
    attachCatalogPickers(container, d.items, "data-pnt-field", {
      rateMode: "purchase",
      onSelect: () => renderPurchaseNoteEditorView(container)
    });
    $("pnt-save-btn").addEventListener("click", () => handleSavePurchaseNote(container));
  }

  async function handleSavePurchaseNote(container) {
    const d = ws.purchaseNoteDraft; const gst = isGSTMode(); const isEditing = Boolean(d.editingNoteId);
    const calc = calculatePurchaseNoteDraft();
    if (!calc.supplier) { showToast("Please select a supplier.", "error"); return; }
    const validItems = calc.itemsCalc.filter((it) => String(it.name || "").trim() && it.qty > 0);
    if (!validItems.length) { showToast("Add at least one valid item.", "error"); return; }
    const payload = {
      NoteType: d.noteType, NoteDate: d.noteDate || getTodayISO(),
      OriginalPurchaseID: d.originalPurchaseId || "", OriginalPurchaseNo: d.originalPurchaseNo || "", SupplierBillNo: d.supplierBillNo || "",
      SupplierID: calc.supplier.SupplierID, SupplierName: calc.supplier.Name, SupplierPhone: calc.supplier.Phone,
      Reason: d.reason === "Other" ? (d.customReason.trim() || "Other") : d.reason,
      AffectsStock: d.noteType !== "Credit" && isInventoryEnabled() ? Boolean(d.affectsStock) : false,
      ItemsJSON: validItems.map((it) => gst
        ? { itemId: String(it.itemId || "").trim(), name: String(it.name).trim(), hsn: String(it.hsn || "").trim(), qty: it.qty, unit: it.unit || "NOS", rate: it.rate, discountValue: it.discountValue, discountType: it.discountType, discount: it.discount, gstRate: it.gstRate, taxable: it.taxable, taxAmount: it.taxAmount, total: it.total, ...pickLineItemMetaPayload(it) }
        : { itemId: String(it.itemId || "").trim(), name: String(it.name).trim(), qty: it.qty, unit: it.unit || "NOS", rate: it.rate, discountValue: it.discountValue, discountType: it.discountType, discount: it.discount, total: it.total, ...pickLineItemMetaPayload(it) }),
      TotalDiscount: calc.totalDiscount, GrandTotal: calc.grandTotal, Notes: String(d.notes || "").trim()
    };
    if (isEditing) { payload.NoteID = d.editingNoteId; payload.NoteNo = d.editingNoteNo; }
    if (gst) {
      payload.SupplierGSTIN = calc.supplier.GSTIN;
      payload.SupplierState = calc.supplier.State ? `${calc.supplier.State}${calc.supSC ? ` (${calc.supSC})` : ""}` : "";
      payload.TaxableAmount = calc.taxableAmount; payload.CGST = calc.cgst; payload.SGST = calc.sgst; payload.IGST = calc.igst; payload.RoundOff = calc.roundOff;
    } else { payload.SubTotal = calc.subTotal; payload.Discount = calc.discount; }

    const btn = container.querySelector("#pnt-save-btn");
    btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> Saving...`;
    try {
      const res = await wsPost("savePurchaseNote", payload);
      const retN = (res && res.note) || (res && res.data && res.data.note) || null;
      const savedNo = String((isEditing ? d.editingNoteNo : "") || (retN && retN.NoteNo) || getNextPurchaseNotePreview(d.noteType));
      const saved = normalizePurchaseNote({ ...payload, ...(retN || {}), NoteID: (retN && retN.NoteID) || payload.NoteID || savedNo, NoteNo: savedNo });
      upsertPurchaseNoteInState(saved);
      const updPurs = (res && res.updatedPurchases) || (res && res.data && res.data.updatedPurchases);
      if (Array.isArray(updPurs)) updPurs.forEach(upsertPurchaseInState);
      applyStockSync((res && res.stockSync) || (res && res.data && res.data.stockSync));
      persistWorkspaceCache();
      ws.purchaseNoteDraft = null;
      ws.billsViewTab = "notes"; ws.notesSubTab = "purchase";
      switchTab("bills");
      showToast(`${isEditing ? "Updated" : "Saved"} ${saved.NoteNo}`, "success");
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to save purchase note.", "error");
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = "Save Purchase Note"; }
    }
  }

  async function confirmAndDeletePurchaseNote(n, onDone = null) {
    const ok = await confirmDialog({ title: `Delete ${n.NoteNo}?`, message: `Remove purchase note ${n.NoteNo} (${fmtINR(n.GrandTotal)})?`, confirmLabel: "Delete", danger: true });
    if (!ok) return;
    try {
      const res = await wsPost("deletePurchaseNote", { NoteID: n.NoteID });
      ws.purchaseNotes = ws.purchaseNotes.filter((x) => x.NoteID !== n.NoteID);
      const updPurs = (res && res.updatedPurchases) || (res && res.data && res.data.updatedPurchases);
      if (Array.isArray(updPurs)) updPurs.forEach(upsertPurchaseInState);
      applyStockSync((res && res.stockSync) || (res && res.data && res.data.stockSync));
      persistWorkspaceCache();
      showToast("Purchase note deleted.", "success");
      if (typeof onDone === "function") onDone();
      else renderActiveView();
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to delete purchase note.", "error");
    }
  }

  function renderPurchaseNoteRowCard(n) {
    const isRet = n.NoteType === "Debit";
    return `
      <div class="bill-row-card">
        <div class="row-main">
          <div>
            <div class="row-title"><span class="badge ${isRet ? "badge-cn" : "badge-dn"}">${isRet ? "DN RETURN" : "CN CHARGE"}</span><span>${esc(n.NoteNo)}</span></div>
            <div class="row-sub">${esc(n.SupplierName)} · ${esc(fmtDate(n.NoteDate))}${n.OriginalPurchaseNo ? ` · Ref: ${esc(n.OriginalPurchaseNo)}` : ""}${n.Reason ? ` · ${esc(n.Reason)}` : ""}</div>
          </div>
          <div class="row-amount"><strong class="${isRet ? "text-green" : ""}" style="${!isRet ? "color:#B45309;" : ""}">${isRet ? "-" : "+"}${esc(fmtINR(n.GrandTotal))}</strong></div>
        </div>
        <div class="row-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-pn-pdf="${esc(n.NoteID)}">PDF</button>
          <button type="button" class="btn btn-secondary btn-sm" data-pn-edit="${esc(n.NoteID)}">Edit</button>
          <button type="button" class="btn btn-danger-soft btn-sm" data-pn-del="${esc(n.NoteID)}">Delete</button>
        </div>
      </div>
    `;
  }

  function renderPurchaseNotesBranch(container, headerHtml) {
    const q = ws.purchaseNoteSearch.trim().toLowerCase();
    const list = [...ws.purchaseNotes].sort((a, b) => String(b.NoteDate).localeCompare(String(a.NoteDate))).filter((n) => {
      if (ws.purchaseNoteFilter !== "all" && n.NoteType !== ws.purchaseNoteFilter) return false;
      if (!q) return true;
      return n.NoteNo.toLowerCase().includes(q) || n.SupplierName.toLowerCase().includes(q) || n.OriginalPurchaseNo.toLowerCase().includes(q) || n.Reason.toLowerCase().includes(q);
    });
    container.innerHTML = `
      ${headerHtml}
      <div class="page-head"><div><h2>Purchase Notes</h2><small>Returns (Debit Note) &amp; Extra Charges (Credit Note)</small></div><button type="button" class="btn btn-primary btn-sm" id="pnb-new-btn">+ Return / Note</button></div>
      <div class="toolbar">
        <div class="search-wrap"><input id="pnb-search" type="search" class="input" placeholder="Search Note No, Supplier, Reason..." value="${esc(ws.purchaseNoteSearch)}" /></div>
        <div class="filter-pills">
          <button type="button" class="pill-btn ${ws.purchaseNoteFilter === "all" ? "active" : ""}" data-pnf="all">All</button>
          <button type="button" class="pill-btn ${ws.purchaseNoteFilter === "Debit" ? "active" : ""}" data-pnf="Debit">Return (DN)</button>
          <button type="button" class="pill-btn ${ws.purchaseNoteFilter === "Credit" ? "active" : ""}" data-pnf="Credit">Charge (CN)</button>
        </div>
      </div>
      ${list.length === 0 ? `<div class="empty-state"><h3>No purchase notes yet</h3><p>Create a Purchase Return or Extra Charge note anytime.</p><button type="button" class="btn btn-primary" id="pnb-empty-add">+ Return / Note</button></div>` : `<div class="list-stack">${list.map(renderPurchaseNoteRowCard).join("")}</div>`}
    `;
    container.querySelectorAll("[data-bv-tab]").forEach((b) => b.addEventListener("click", () => { ws.billsViewTab = b.dataset.bvTab; renderBillsView(container); }));
    container.querySelectorAll("[data-ns-tab]").forEach((b) => b.addEventListener("click", () => { ws.notesSubTab = b.dataset.nsTab; renderBillsView(container); }));
    $("pnb-new-btn").addEventListener("click", () => startNewPurchaseNote());
    const ea = $("pnb-empty-add"); if (ea) ea.addEventListener("click", () => startNewPurchaseNote());
    const si = $("pnb-search"); si.addEventListener("input", (e) => { ws.purchaseNoteSearch = e.target.value; const pos = e.target.selectionStart; renderPurchaseNotesBranch(container, headerHtml); const n = $("pnb-search"); if (n) { n.focus(); if (typeof pos === "number") n.setSelectionRange(pos, pos); } });
    container.querySelectorAll("[data-pnf]").forEach((b) => b.addEventListener("click", () => { ws.purchaseNoteFilter = b.dataset.pnf; renderPurchaseNotesBranch(container, headerHtml); }));
    container.querySelectorAll("[data-pn-pdf]").forEach((b) => b.addEventListener("click", () => { const n = ws.purchaseNotes.find((x) => x.NoteID === b.dataset.pnPdf); if (n) triggerPurchaseNotePdf(n); }));
    container.querySelectorAll("[data-pn-edit]").forEach((b) => b.addEventListener("click", () => { const n = ws.purchaseNotes.find((x) => x.NoteID === b.dataset.pnEdit); if (n) startEditPurchaseNote(n); }));
    container.querySelectorAll("[data-pn-del]").forEach((b) => b.addEventListener("click", () => { const n = ws.purchaseNotes.find((x) => x.NoteID === b.dataset.pnDel); if (n) confirmAndDeletePurchaseNote(n); }));
  }

  /* ---------------------------------------------------------
     INVENTORY / STOCK MANAGEMENT MODULE (GST & NON-GST)
     --------------------------------------------------------- */
  async function triggerStockReportPdf() {
    setPdfOverlay(true, "Generating Stock Report PDF...");
    try {
      await window.BillingPDF.downloadStockReportPDF(ws.items, ws.settings, ws.activeMode, getPlatformConfig());
      showToast("Stock Report PDF downloaded!", "success");
    } catch (err) {
      showToast((err && err.message) || "Failed to generate Stock Report PDF.", "error");
    } finally {
      setPdfOverlay(false);
    }
  }

  function renderStockBranch(container, segHeader) {
    const gst = isGSTMode();
    const invOn = isInventoryEnabled();
    const profile = getActiveCategoryProfile();
    const batchOn = Boolean(profile.features.batchExpiry);
    const st = getStockStats();
    if (!invOn) ws.stockSubTab = "items";
    const subTab = invOn && ws.stockSubTab === "loss" ? "loss" : "items";

    const subToggleHtml = invOn
      ? `<div class="seg-sub-bar" style="margin-bottom:10px;">
          <button type="button" class="bills-seg-btn ${subTab === "items" ? "active" : ""}" data-stk-sub="items">Items List</button>
          <button type="button" class="bills-seg-btn ${subTab === "loss" ? "active" : ""}" data-stk-sub="loss">Damage / Wastage Log</button>
        </div>`
      : "";

    if (subTab === "loss") {
      renderStockLossLogBranch(container, segHeader, subToggleHtml);
      return;
    }

    const q = String(ws.stockSearch || "").trim().toLowerCase();
    let filt = ws.stockFilter || "all";
    if (!invOn && (filt === "low" || filt === "out")) filt = "all";
    if (!batchOn && filt === "expiring") filt = "all";

    const expSoonCount = batchOn
      ? ws.items.filter((it) => {
          const ex = getExpiryStatus((it.ItemMeta || {}).expiryDate);
          return ex && (ex.state === "soon" || ex.state === "expired");
        }).length
      : 0;

    const filtered = [...ws.items]
      .sort((a, b) => a.Name.localeCompare(b.Name))
      .filter((it) => {
        if (filt === "goods" && it.ItemType !== "Goods") return false;
        if (filt === "services" && it.ItemType !== "Service") return false;
        if (filt === "low" && (!isItemStockTracked(it) || it.CurrentStock > it.MinStockAlert || it.CurrentStock <= 0)) return false;
        if (filt === "out" && (!isItemStockTracked(it) || it.CurrentStock > 0)) return false;
        if (filt === "expiring") {
          const ex = getExpiryStatus((it.ItemMeta || {}).expiryDate);
          if (!ex || (ex.state !== "soon" && ex.state !== "expired")) return false;
        }
        if (!q) return true;
        const metaTxt = it.ItemMetaJSON ? String(it.ItemMetaJSON).toLowerCase() : "";
        return (
          it.Name.toLowerCase().includes(q) ||
          it.SKU.toLowerCase().includes(q) ||
          it.Category.toLowerCase().includes(q) ||
          (gst && it.HSN.toLowerCase().includes(q)) ||
          metaTxt.includes(q)
        );
      });

    container.innerHTML = `
      ${segHeader}
      ${subToggleHtml}
      ${
        invOn
          ? `<div class="stock-summary-grid">
              <div class="stock-sum-card"><span>Total Products</span><strong>${st.total}</strong></div>
              <div class="stock-sum-card" style="border-left:3px solid #D97706;"><span>Low Stock Alerts</span><strong style="color:#B45309;">${st.lowCount}</strong></div>
              <div class="stock-sum-card" style="border-left:3px solid #DC2626;"><span>Out of Stock</span><strong class="text-red">${st.outCount}</strong></div>
              <div class="stock-sum-card" style="border-left:3px solid #059669;"><span>Est. Stock Value</span><strong class="text-green" style="font-size:15.5px;">${esc(fmtINR(st.stockValue))}</strong></div>
            </div>`
          : `<div class="page-head" style="margin-bottom:10px;">
              <div>
                <h2 style="margin:0;">Items / Rate List</h2>
                <small>${st.total} items (${st.goodsCount} goods · ${st.serviceCount} services) · Stock tracking OFF</small>
              </div>
            </div>`
      }

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <button type="button" class="btn btn-primary btn-sm" id="stk-add-btn">+ Add Item</button>
        ${invOn ? `<button type="button" class="btn btn-sm btn-loss-tint" id="stk-loss-btn">Damage / Wastage</button>` : ""}
        ${invOn ? `<button type="button" class="btn btn-secondary btn-sm" id="stk-pdf-btn">Stock Report PDF</button>` : ""}
        ${invOn ? `<button type="button" class="btn btn-outline-teal btn-sm" id="stk-recalc-btn" title="Recalculate all stock balances from bills, purchases & movements">&#x21bb; Sync / Recalc</button>` : ""}
      </div>

      <div class="toolbar">
        <div class="search-wrap">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="stk-search" type="search" class="input" placeholder="Search Name, SKU/Barcode, Category${gst ? ", HSN" : ""}..." value="${esc(ws.stockSearch)}" />
        </div>
        <div class="filter-pills" style="overflow-x:auto;flex-wrap:nowrap;">
          <button type="button" class="pill-btn ${filt === "all" ? "active" : ""}" data-sf="all">All</button>
          ${invOn ? `<button type="button" class="pill-btn ${filt === "low" ? "active" : ""}" data-sf="low">Low Stock</button>` : ""}
          ${invOn ? `<button type="button" class="pill-btn ${filt === "out" ? "active" : ""}" data-sf="out">Out of Stock</button>` : ""}
          ${batchOn ? `<button type="button" class="pill-btn ${filt === "expiring" ? "active" : ""}" data-sf="expiring">Expiring Soon${expSoonCount > 0 ? ` (${expSoonCount})` : ""}</button>` : ""}
          <button type="button" class="pill-btn ${filt === "goods" ? "active" : ""}" data-sf="goods">Goods</button>
          <button type="button" class="pill-btn ${filt === "services" ? "active" : ""}" data-sf="services">Services</button>
        </div>
      </div>

      ${
        filtered.length === 0
          ? `<div class="empty-state"><h3>No items found</h3><p>${ws.items.length === 0 ? "Add Goods or Service items to auto-fill rates, HSN, and units on bills & purchases." : "Try clearing your search or filter."}</p><button type="button" class="btn btn-primary" id="stk-empty-add">+ Add First Item</button></div>`
          : `<div class="list-stack">
              ${filtered.map((it) => {
                const tracked = isItemStockTracked(it);
                const pillHtml = getStockPillHtml(it);
                const meta = it.ItemMeta || {};
                const expInfo = batchOn ? getExpiryStatus(meta.expiryDate) : null;
                const expBadge = expInfo && (expInfo.state === "expired" || expInfo.state === "soon")
                  ? `<span class="exp-badge ${expInfo.state}">Exp: ${esc(fmtDate(expInfo.iso).slice(0, 8))}</span>`
                  : "";
                const metaLine = [
                  profile.features.sareeMeta && meta.designNo ? `Design: ${meta.designNo}` : "",
                  profile.features.sareeMeta && meta.color ? meta.color : "",
                  profile.features.sqftCalc && meta.size ? meta.size : "",
                  profile.features.batchExpiry && meta.mrp ? `MRP ${fmtINR(meta.mrp)}` : "",
                  profile.features.batchExpiry && meta.batchNo ? `Batch: ${meta.batchNo}` : "",
                  profile.features.serialWarranty && meta.brandModel ? meta.brandModel : "",
                  profile.features.serialWarranty && meta.warrantyMonths ? `${meta.warrantyMonths} Mo Warr.` : ""
                ].filter(Boolean).join(" · ");
                return `
                <div class="bill-row-card">
                  <div class="row-main">
                    <div style="min-width:0;flex:1;">
                      <div class="row-title" style="flex-wrap:wrap;">
                        <span>${esc(it.Name)}</span>
                        ${it.SKU ? `<span class="cat-pill">${esc(it.SKU)}</span>` : ""}
                        ${it.Category ? `<span class="cat-pill" style="background:#EFF6FF;color:#1D4ED8;">${esc(it.Category)}</span>` : ""}
                        ${expBadge}
                      </div>
                      <div class="row-sub" style="margin-top:4px;">
                        Sale: <strong>${esc(fmtINR(it.SaleRate))}</strong> &nbsp;|&nbsp; Buy: <strong>${esc(fmtINR(it.PurchaseRate))}</strong>
                        ${gst ? ` &nbsp;|&nbsp; GST: <strong>${it.GSTRate}%</strong>${it.HSN ? ` · HSN: ${esc(it.HSN)}` : ""}` : ""}
                        ${metaLine ? `<div style="margin-top:2px;font-size:11.5px;color:#475569;">${esc(metaLine)}</div>` : ""}
                      </div>
                    </div>
                    ${pillHtml ? `<div class="row-amount" style="flex:0 0 auto;">${pillHtml}</div>` : ""}
                  </div>
                  <div class="row-actions" style="margin-top:8px;">
                    ${tracked ? `<button type="button" class="btn btn-sm btn-loss-tint" data-stk-loss="${esc(it.ItemID)}">Loss</button>` : ""}
                    ${tracked ? `<button type="button" class="btn btn-outline-teal btn-sm" data-stk-adj="${esc(it.ItemID)}">Adjust</button>` : ""}
                    ${tracked ? `<button type="button" class="btn btn-secondary btn-sm" data-stk-hist="${esc(it.ItemID)}">History</button>` : ""}
                    <button type="button" class="btn btn-outline-blue btn-sm" data-stk-edit="${esc(it.ItemID)}">Edit</button>
                    <button type="button" class="btn btn-danger-soft btn-sm" data-stk-del="${esc(it.ItemID)}">Delete</button>
                  </div>
                </div>`;
              }).join("")}
            </div>`
      }
    `;

    container.querySelectorAll("[data-bv-tab]").forEach((b) => b.addEventListener("click", () => { ws.billsViewTab = b.dataset.bvTab; renderBillsView(container); }));
    container.querySelectorAll("[data-stk-sub]").forEach((b) => b.addEventListener("click", () => { ws.stockSubTab = b.dataset.stkSub; renderStockBranch(container, segHeader); }));
    $("stk-add-btn").addEventListener("click", () => openItemFormModal(null, () => renderStockBranch(container, segHeader)));
    const lossTopBtn = $("stk-loss-btn");
    if (lossTopBtn) lossTopBtn.addEventListener("click", () => openRecordStockLossModal(null, () => renderStockBranch(container, segHeader)));
    const ea = $("stk-empty-add"); if (ea) ea.addEventListener("click", () => openItemFormModal(null, () => renderStockBranch(container, segHeader)));
    const pdfBtn = $("stk-pdf-btn");
    if (pdfBtn) pdfBtn.addEventListener("click", () => triggerStockReportPdf());
    const recBtn = $("stk-recalc-btn");
    if (recBtn) {
      recBtn.addEventListener("click", async () => {
        recBtn.disabled = true; recBtn.innerHTML = `<span class="spinner"></span> Syncing...`;
        try {
          const res = await wsPost("recalculateAllStocks", {});
          const retItems = (res && res.items) || (res && res.data && res.data.items);
          if (Array.isArray(retItems)) ws.items = retItems.map(normalizeItem);
          const retMvs = (res && res.stockMovements) || (res && res.data && res.data.stockMovements);
          if (Array.isArray(retMvs)) ws.stockMovements = retMvs.map(normalizeStockMovement);
          persistWorkspaceCache();
          showToast("All stocks recalculated!", "success");
          renderStockBranch(container, segHeader);
        } catch (err) {
          if (err && err.isAuthLock) return;
          showToast((err && err.message) || "Failed to recalculate stocks.", "error");
          if (recBtn && recBtn.isConnected) { recBtn.disabled = false; recBtn.textContent = "↻ Sync / Recalc"; }
        }
      });
    }
    const si = $("stk-search");
    si.addEventListener("input", (e) => {
      ws.stockSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderStockBranch(container, segHeader);
      const n = $("stk-search"); if (n) { n.focus(); if (typeof pos === "number") n.setSelectionRange(pos, pos); }
    });
    container.querySelectorAll("[data-sf]").forEach((b) => b.addEventListener("click", () => { ws.stockFilter = b.dataset.sf; renderStockBranch(container, segHeader); }));
    container.querySelectorAll("[data-stk-loss]").forEach((b) => b.addEventListener("click", () => { const it = findCatalogItemById(b.dataset.stkLoss); if (it) openRecordStockLossModal(it, () => renderStockBranch(container, segHeader)); }));
    container.querySelectorAll("[data-stk-adj]").forEach((b) => b.addEventListener("click", () => { const it = findCatalogItemById(b.dataset.stkAdj); if (it) openAdjustStockModal(it, () => renderStockBranch(container, segHeader)); }));
    container.querySelectorAll("[data-stk-hist]").forEach((b) => b.addEventListener("click", () => { const it = findCatalogItemById(b.dataset.stkHist); if (it) openStockLedgerModal(it, () => renderStockBranch(container, segHeader)); }));
    container.querySelectorAll("[data-stk-edit]").forEach((b) => b.addEventListener("click", () => { const it = findCatalogItemById(b.dataset.stkEdit); if (it) openItemFormModal(it, () => renderStockBranch(container, segHeader)); }));
    container.querySelectorAll("[data-stk-del]").forEach((b) => b.addEventListener("click", () => { const it = findCatalogItemById(b.dataset.stkDel); if (it) confirmAndDeleteItem(it, () => renderStockBranch(container, segHeader)); }));
  }

  function renderStockLossLogBranch(container, segHeader, subToggleHtml) {
    const monthFilter = String(ws.lossMonthFilter || "").trim();
    const typeFilter = String(ws.lossTypeFilter || "all").toUpperCase();
    const rows = ws.stockMovements
      .filter(isLossMovement)
      .filter((m) => (!monthFilter || String(m.MovementDate || "").slice(0, 7) === monthFilter))
      .filter((m) => (typeFilter === "ALL" || String(m.MovementType || "").toUpperCase() === typeFilter))
      .sort((a, b) => String(b.MovementDate).localeCompare(String(a.MovementDate)) || String(b.CreatedAt || b.MovementID).localeCompare(String(a.CreatedAt || a.MovementID)));

    let totalQty = 0;
    let totalLoss = 0;
    rows.forEach((m) => {
      const q = Math.abs(toNum(m.QtyChange));
      const uc = Math.max(0, toNum(m.UnitCost));
      const amt = toNum(m.LossAmount) > 0 ? toNum(m.LossAmount) : round2(q * uc);
      totalQty = round2(totalQty + q);
      totalLoss = round2(totalLoss + amt);
    });
    const fmtQ = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
    const periodLabel = monthFilter || "All Time";

    container.innerHTML = `
      ${segHeader}
      ${subToggleHtml}
      <div class="stock-summary-grid" style="margin-bottom:10px;">
        <div class="stock-sum-card"><span>Total Entries</span><strong>${rows.length}</strong></div>
        <div class="stock-sum-card"><span>Total Qty Lost</span><strong>${esc(fmtQ(totalQty))}</strong></div>
        <div class="stock-sum-card" style="grid-column:span 2;border-left:3.5px solid #DC2626;background:#FEF2F2;"><span>Total Loss Value</span><strong class="text-red" style="font-size:17px;">${esc(fmtINR(totalLoss))}</strong></div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <button type="button" class="btn btn-sm btn-loss-tint" id="loss-add-btn">+ Record Loss</button>
        <button type="button" class="btn btn-secondary btn-sm" id="loss-pdf-btn">Download Loss PDF</button>
      </div>

      <div class="loss-info-note">Loss value is tracked separately for visibility (already included in Purchase cost, not double-counted in Expenses).</div>

      <div class="form-row-2" style="margin-bottom:10px;">
        <div class="form-field">
          <label for="loss-month">Filter Month</label>
          <input id="loss-month" type="month" class="input" value="${esc(monthFilter)}" />
        </div>
        <div class="form-field">
          <label for="loss-type-f">Loss Type</label>
          <select id="loss-type-f" class="select">
            <option value="all" ${typeFilter === "ALL" ? "selected" : ""}>All Types</option>
            ${LOSS_TYPES.map((t) => `<option value="${t.code}" ${typeFilter === t.code ? "selected" : ""}>${esc(t.short)}</option>`).join("")}
          </select>
        </div>
      </div>

      ${
        rows.length === 0
          ? `<div class="empty-state"><h3>No Damage / Wastage entries</h3><p>Use "+ Record Loss" whenever goods break, expire, or go missing.</p></div>`
          : `<div class="list-stack">
              ${rows.map((m) => {
                const it = findCatalogItemById(m.ItemID);
                const unit = m.Unit || (it && it.Unit) || "NOS";
                const q = Math.abs(toNum(m.QtyChange));
                const uc = Math.max(0, round2(toNum(m.UnitCost)));
                const amt = toNum(m.LossAmount) > 0 ? round2(toNum(m.LossAmount)) : round2(q * uc);
                const tMeta = getLossTypeMeta(m.MovementType);
                return `
                  <div class="bill-row-card">
                    <div class="row-main">
                      <div style="min-width:0;flex:1;">
                        <div class="row-title" style="flex-wrap:wrap;gap:6px;">
                          <span class="mv-badge ${String(tMeta.code).toLowerCase()}">${esc(tMeta.short)}</span>
                          <span>${esc(m.ItemName || (it && it.Name) || "Item")}</span>
                        </div>
                        <div class="row-sub" style="margin-top:3px;">
                          ${esc(fmtDate(m.MovementDate))} &bull; <strong>-${esc(fmtQ(q))} ${esc(unit)}</strong> @ ${esc(fmtINR(uc))}
                          ${m.Note ? `<div style="margin-top:2px;color:#475569;">${esc(m.Note)}</div>` : ""}
                        </div>
                      </div>
                      <div class="row-amount">
                        <strong class="text-red">${esc(fmtINR(amt))}</strong>
                      </div>
                    </div>
                    <div class="row-actions" style="margin-top:8px;">
                      <button type="button" class="btn btn-danger-soft btn-sm" data-loss-del="${esc(m.MovementID)}" data-loss-item="${esc(m.ItemID)}">Delete &amp; Restore Stock</button>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>`
      }
    `;

    container.querySelectorAll("[data-bv-tab]").forEach((b) => b.addEventListener("click", () => { ws.billsViewTab = b.dataset.bvTab; renderBillsView(container); }));
    container.querySelectorAll("[data-stk-sub]").forEach((b) => b.addEventListener("click", () => { ws.stockSubTab = b.dataset.stkSub; renderStockBranch(container, segHeader); }));
    $("loss-add-btn").addEventListener("click", () => openRecordStockLossModal(null, () => renderStockBranch(container, segHeader)));
    $("loss-pdf-btn").addEventListener("click", () => triggerStockLossPdf(rows, periodLabel));
    $("loss-month").addEventListener("change", (e) => { ws.lossMonthFilter = e.target.value || ""; renderStockBranch(container, segHeader); });
    $("loss-type-f").addEventListener("change", (e) => { ws.lossTypeFilter = e.target.value || "all"; renderStockBranch(container, segHeader); });
    container.querySelectorAll("[data-loss-del]").forEach((b) => {
      b.addEventListener("click", async () => {
        const mvId = b.dataset.lossDel;
        const itemId = b.dataset.lossItem;
        const ok = await confirmDialog({
          title: "Delete Loss & Restore Stock?",
          message: "This removes the loss entry and restores the deducted stock quantity back to the item.",
          confirmLabel: "Delete & Restore",
          danger: true
        });
        if (!ok) return;
        try {
          const res = await wsPost("deleteStockMovement", { MovementID: mvId, ItemID: itemId });
          ws.stockMovements = ws.stockMovements.filter((x) => x.MovementID !== mvId);
          const retItem = (res && res.item) || (res && res.data && res.data.item) || null;
          if (retItem) upsertItemInState(retItem);
          else {
            const cur = findCatalogItemById(itemId);
            if (cur) {
              const newMvs = ws.stockMovements.filter((m) => m.ItemID === itemId);
              upsertItemInState({ ...cur, CurrentStock: round2(cur.OpeningStock + newMvs.reduce((s, m) => s + m.QtyChange, 0)) });
            }
          }
          persistWorkspaceCache();
          showToast("Loss entry deleted & stock restored!", "success");
          renderStockBranch(container, segHeader);
        } catch (err) {
          if (err && err.isAuthLock) return;
          showToast((err && err.message) || "Failed to delete loss entry.", "error");
        }
      });
    });
  }

  async function triggerStockLossPdf(rows, periodLabel) {
    if (!window.BillingPDF || typeof window.BillingPDF.downloadStockLossPDF !== "function") {
      showToast("PDF engine still loading — please try again.", "error");
      return;
    }
    showPdfProgress("Generating Loss Report PDF...");
    try {
      const enriched = (rows || []).map((m) => {
        const it = findCatalogItemById(m.ItemID);
        return { ...m, ItemName: m.ItemName || (it && it.Name) || "Item", Unit: m.Unit || (it && it.Unit) || "NOS" };
      });
      await window.BillingPDF.downloadStockLossPDF(enriched, periodLabel || "All Time", ws.settings, ws.activeMode, getPlatformConfig());
    } catch (err) {
      showToast((err && err.message) || "Failed to generate Loss Report PDF.", "error");
    } finally {
      hidePdfProgress();
    }
  }

  function openRecordStockLossModal(preselectedItem = null, onSaved = null) {
    const trackedItems = ws.items.filter(isItemStockTracked).sort((a, b) => a.Name.localeCompare(b.Name));
    if (!trackedItems.length) {
      showToast("Add a stock-tracked Goods item first.", "warning");
      return;
    }
    const profile = getActiveCategoryProfile();
    let selItem = (preselectedItem && isItemStockTracked(preselectedItem)) ? preselectedItem : null;
    const defCost = (it) => (it ? round2(it.PurchaseRate > 0 ? it.PurchaseRate : it.SaleRate) : 0);

    const body = openModal({
      title: "Record Damage / Wastage Loss",
      bodyHtml: `
        <form id="loss-form" class="form-grid" onsubmit="return false;" novalidate>
          <input type="hidden" id="lf-item-id" value="${esc(selItem ? selItem.ItemID : "")}" />
          <div class="form-field party-combo">
            <label for="lf-item-search">Item *</label>
            <input id="lf-item-search" type="text" class="input" data-item-id="${esc(selItem ? selItem.ItemID : "")}" placeholder="Search stock-tracked item..." value="${esc(selItem ? selItem.Name : "")}" autocomplete="off" />
            <div id="lf-item-drop" class="party-dropdown hidden"></div>
            <div id="lf-item-chip" class="${selItem ? "" : "hidden"}" style="font-size:12px;color:#0369A1;font-weight:700;margin-top:4px;">
              ${selItem ? `Available: ${esc(selItem.CurrentStock)} ${esc(selItem.Unit)}` : ""}
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="lf-type">Loss Type *</label>
              <select id="lf-type" class="select">
                ${LOSS_TYPES.map((t) => `<option value="${t.code}" ${profile.defaultLossType === t.code ? "selected" : ""}>${esc(t.label)}</option>`).join("")}
              </select>
            </div>
            <div class="form-field">
              <label for="lf-date">Date</label>
              <input id="lf-date" type="date" class="input" value="${getTodayISO()}" />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="lf-qty">Quantity Lost *</label>
              <input id="lf-qty" type="number" step="any" min="0" inputmode="decimal" class="input" placeholder="e.g. 2" />
              <div id="lf-stock-prev" class="loss-stock-prev"></div>
            </div>
            <div class="form-field">
              <label for="lf-cost">Unit Cost (₹)</label>
              <input id="lf-cost" type="number" step="any" min="0" inputmode="decimal" class="input" value="${esc(selItem ? defCost(selItem) : "")}" placeholder="0.00" />
            </div>
          </div>
          <div class="loss-val-pill">
            <span>Estimated Loss Value:</span>
            <strong id="lf-total-val">₹0.00</strong>
          </div>
          <div class="form-field">
            <label for="lf-note">Reason / Remark</label>
            <input id="lf-note" type="text" class="input" placeholder="e.g. Transport breakage, cutting waste, expired batch" />
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="lf-cancel">Cancel</button>
            <button type="button" class="btn btn-danger" id="lf-save">Save Loss &amp; Deduct Stock</button>
          </div>
        </form>
      `
    });

    const searchInp = body.querySelector("#lf-item-search");
    const hiddenItemId = body.querySelector("#lf-item-id");
    const drop = body.querySelector("#lf-item-drop");
    const chip = body.querySelector("#lf-item-chip");
    const qtyInp = body.querySelector("#lf-qty");
    const costInp = body.querySelector("#lf-cost");
    const prevEl = body.querySelector("#lf-stock-prev");
    const totEl = body.querySelector("#lf-total-val");

    const refreshPreview = () => {
      const q = Math.max(0, round2(toNum(qtyInp.value)));
      const c = Math.max(0, round2(toNum(costInp.value)));
      totEl.textContent = fmtINR(round2(q * c));
      if (!selItem) { prevEl.textContent = ""; return; }
      const after = round2(selItem.CurrentStock - q);
      prevEl.textContent = `Current: ${selItem.CurrentStock} → After Loss: ${after} ${selItem.Unit}`;
      prevEl.className = `loss-stock-prev ${after < 0 ? "neg" : ""}`;
    };

    const drawItems = (qStr) => {
      const q = String(qStr || "").trim().toLowerCase();
      const hits = trackedItems.filter((it) => !q || it.Name.toLowerCase().includes(q) || it.SKU.toLowerCase().includes(q));
      drop.innerHTML = hits.length
        ? hits.slice(0, 25).map((it) => `<button type="button" class="party-opt" data-lf-pick="${esc(it.ItemID)}"><div><strong>${esc(it.Name)}</strong><small>Available: ${esc(it.CurrentStock)} ${esc(it.Unit)}</small></div><span style="font-size:12px;color:#B91C1C;font-weight:700;">Select</span></button>`).join("")
        : `<div style="padding:10px;font-size:13px;color:#64748B;">No matching tracked item.</div>`;
      drop.querySelectorAll("[data-lf-pick]").forEach((btn) => {
        btn.addEventListener("mousedown", (ev) => ev.preventDefault());
        btn.addEventListener("click", () => {
          selItem = findCatalogItemById(btn.dataset.lfPick);
          if (!selItem) return;
          if (hiddenItemId) hiddenItemId.value = selItem.ItemID;
          searchInp.dataset.itemId = selItem.ItemID;
          searchInp.value = selItem.Name;
          costInp.value = String(defCost(selItem));
          chip.textContent = `Available: ${selItem.CurrentStock} ${selItem.Unit}`;
          chip.classList.remove("hidden");
          drop.classList.add("hidden");
          refreshPreview();
        });
      });
      drop.classList.remove("hidden");
    };

    searchInp.addEventListener("focus", () => drawItems(searchInp.value));
    searchInp.addEventListener("input", () => drawItems(searchInp.value));
    searchInp.addEventListener("blur", () => setTimeout(() => drop.classList.add("hidden"), 180));
    qtyInp.addEventListener("input", refreshPreview);
    costInp.addEventListener("input", refreshPreview);
    refreshPreview();

    body.querySelector("#lf-cancel").addEventListener("click", () => closeModal(false));

    let isSavingLoss = false;
    const handleLossSubmit = async (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (isSavingLoss) return;
      const btn = body.querySelector("#lf-save");
      try {
        const pickedId =
          (selItem && selItem.ItemID) ||
          (hiddenItemId && hiddenItemId.value) ||
          (searchInp && searchInp.dataset && searchInp.dataset.itemId) ||
          "";
        const resolvedItem = pickedId ? findCatalogItemById(pickedId) || selItem : selItem;
        if (!resolvedItem) { showToast("Please select an item.", "error"); return; }
        const rawQty = Number(qtyInp.value);
        if (!Number.isFinite(rawQty) || rawQty <= 0) { showToast("Enter Quantity Lost (> 0).", "error"); return; }
        const qty = round2(Math.abs(rawQty));
        const unitCost = Math.max(0, round2(toNum(costInp.value)));
        const lossType = body.querySelector("#lf-type").value || "DAMAGE";
        const mvDate = body.querySelector("#lf-date").value || getTodayISO();
        const note = body.querySelector("#lf-note").value.trim();

        const payload = {
          ItemID: resolvedItem.ItemID,
          LossType: lossType,
          MovementDate: mvDate,
          Qty: qty,
          UnitCost: unitCost,
          Note: note
        };
        isSavingLoss = true;
        if (btn) {
          btn.disabled = true;
          btn.innerHTML = `<span class="spinner"></span> Saving...`;
        }
        setModalLocked(true);

        const res = await wsPost("recordStockLoss", payload);
        const retItem = (res && res.item) || (res && res.data && res.data.item) || null;
        if (retItem) upsertItemInState(retItem);
        else upsertItemInState({ ...resolvedItem, CurrentStock: round2(resolvedItem.CurrentStock - qty) });
        const retMv = (res && res.movement) || (res && res.data && res.data.movement) || null;
        const mvObj = normalizeStockMovement(
          retMv || {
            MovementID: uid(),
            ItemID: resolvedItem.ItemID,
            ItemName: resolvedItem.Name,
            Unit: resolvedItem.Unit,
            MovementDate: mvDate,
            MovementType: lossType,
            QtyChange: -qty,
            UnitCost: unitCost,
            LossAmount: round2(qty * unitCost),
            RefType: "LOSS",
            Note: note,
            CreatedAt: new Date().toISOString()
          }
        );
        ws.stockMovements.unshift(mvObj);
        persistWorkspaceCache();
        setModalLocked(false);
        closeModal(true);
        showToast(`Loss recorded & stock updated (-${qty} ${resolvedItem.Unit}).`, "success");
        if (typeof onSaved === "function") onSaved();
        else renderActiveView();
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        if (btn && btn.isConnected) {
          btn.disabled = false;
          btn.textContent = "Save Loss & Deduct Stock";
        }
        showToast((err && err.message) || "Failed to record stock loss.", "error");
      } finally {
        isSavingLoss = false;
      }
    };

    const lossForm = body.querySelector("#loss-form");
    if (lossForm) lossForm.addEventListener("submit", handleLossSubmit);
    const lossSaveBtn = body.querySelector("#lf-save");
    if (lossSaveBtn) lossSaveBtn.addEventListener("click", handleLossSubmit);
  }

  function openItemFormModal(existing = null, onSaved = null) {
    const gst = isGSTMode();
    const invOn = isInventoryEnabled();
    const isEdit = Boolean(existing);
    const it = existing || {};
    const profile = getActiveCategoryProfile();
    const pf = profile.features || {};
    const imMeta = parseItemMeta(it.ItemMeta || it.ItemMetaJSON);
    const orderedUnits = getOrderedUnitPresets(profile);
    let itemType = it.ItemType === "Service" ? "Service" : "Goods";
    let trackStock = isEdit ? (String(it.TrackStock || "Yes").toLowerCase() !== "no") : true;
    const unitInfo = resolveItemUnit({ unit: it.Unit || profile.defaultUnit || "NOS" });
    const existingCats = Array.from(new Set(ws.items.map((x) => x.Category).filter(Boolean)));
    const showStockInputs = () => invOn && itemType === "Goods" && trackStock;

    const body = openModal({
      title: isEdit ? `Edit Item: ${it.Name}` : "Add New Item / Service",
      bodyHtml: `
        <form id="im-form" class="form-grid" novalidate>
          <div class="seg-sub-bar" style="margin-bottom:4px;">
            <button type="button" class="bills-seg-btn ${itemType === "Goods" ? "active" : ""}" data-im-type="Goods">Goods</button>
            <button type="button" class="bills-seg-btn ${itemType === "Service" ? "active" : ""}" data-im-type="Service">Service</button>
          </div>
          <div class="form-field">
            <label for="im-name">Item Name *</label>
            <input id="im-name" type="text" class="input" value="${esc(it.Name || "")}" placeholder="e.g. Cotton Saree 6.3m" required />
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="im-sku">SKU / Code / Barcode</label>
              <input id="im-sku" type="text" class="input" value="${esc(it.SKU || "")}" placeholder="Optional" />
            </div>
            <div class="form-field">
              <label for="im-cat">Category</label>
              <input id="im-cat" type="text" class="input" list="im-cat-list" value="${esc(it.Category || "")}" placeholder="e.g. Sarees" />
              <datalist id="im-cat-list">${existingCats.map((c) => `<option value="${esc(c)}"></option>`).join("")}</datalist>
            </div>
          </div>
          <div class="form-field">
            <label for="im-unit">Unit</label>
            <select id="im-unit" class="select">
              ${orderedUnits.map((u) => `<option value="${u}" ${unitInfo.selectVal === u ? "selected" : ""}>${u}</option>`).join("")}
              <option value="OTHER" ${unitInfo.selectVal === "OTHER" ? "selected" : ""}>Other (Custom)</option>
            </select>
            <input id="im-unit-custom" type="text" class="input ${unitInfo.isCustom ? "" : "hidden"}" value="${esc(unitInfo.customVal)}" placeholder="Enter custom unit" maxlength="16" style="text-transform:uppercase;margin-top:6px;" />
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="im-sale">Sale Rate (₹)</label>
              <input id="im-sale" type="number" step="any" min="0" inputmode="decimal" class="input" value="${esc(isEdit ? it.SaleRate : "")}" placeholder="0.00" />
            </div>
            <div class="form-field">
              <label for="im-buy">Purchase Rate (₹)</label>
              <input id="im-buy" type="number" step="any" min="0" inputmode="decimal" class="input" value="${esc(isEdit ? it.PurchaseRate : "")}" placeholder="0.00" />
            </div>
          </div>
          ${
            gst
              ? `
            <div class="form-row-2">
              <div class="form-field">
                <label for="im-hsn">HSN / SAC</label>
                <input id="im-hsn" type="text" class="input" value="${esc(it.HSN || "")}" placeholder="e.g. 5407" />
              </div>
              <div class="form-field">
                <label for="im-gst">GST %</label>
                <select id="im-gst" class="select">
                  ${GST_RATES.map((r) => `<option value="${r}" ${Number(isEdit ? it.GSTRate : profile.defaultGst) === r ? "selected" : ""}>${r}%</option>`).join("")}
                </select>
              </div>
            </div>`
              : ""
          }
          ${pf.sareeMeta ? `
            <div class="st-series-head">Textile / Saree Details</div>
            <div class="form-row-2">
              <div class="form-field"><label for="im-m-design">Design / Catalog No.</label><input id="im-m-design" type="text" class="input" value="${esc(imMeta.designNo || "")}" placeholder="e.g. D-104" /></div>
              <div class="form-field"><label for="im-m-color">Color</label><input id="im-m-color" type="text" class="input" value="${esc(imMeta.color || "")}" placeholder="e.g. Red / Maroon" /></div>
            </div>
            <div class="form-field"><label for="im-m-cut">Cut / Length (Mtr)</label><input id="im-m-cut" type="text" class="input" value="${esc(imMeta.cut || "")}" placeholder="e.g. 6.3 Mtr with blouse" /></div>
          ` : ""}
          ${pf.sqftCalc ? `
            <div class="st-series-head">Granite / Marble / Tiles Details</div>
            <div class="form-row-2">
              <div class="form-field"><label for="im-m-size">Size (L &times; W)</label><input id="im-m-size" type="text" class="input" value="${esc(imMeta.size || "")}" placeholder="e.g. 8×4 ft" /></div>
              <div class="form-field"><label for="im-m-finish">Thickness / Finish</label><input id="im-m-finish" type="text" class="input" value="${esc(imMeta.finish || "")}" placeholder="e.g. 18mm Polish" /></div>
            </div>
            <div class="form-field"><label for="im-m-lot">Lot / Slab No.</label><input id="im-m-lot" type="text" class="input" value="${esc(imMeta.lotNo || "")}" placeholder="e.g. LOT-42" /></div>
          ` : ""}
          ${pf.batchExpiry ? `
            <div class="st-series-head">MRP / Batch / Expiry Details</div>
            <div class="form-row-2">
              <div class="form-field"><label for="im-m-mrp">MRP (₹)</label><input id="im-m-mrp" type="number" step="any" min="0" inputmode="decimal" class="input" value="${esc(imMeta.mrp ?? "")}" placeholder="0.00" /></div>
              <div class="form-field"><label for="im-m-batch">Batch No.</label><input id="im-m-batch" type="text" class="input" value="${esc(imMeta.batchNo || "")}" placeholder="Optional" /></div>
            </div>
            <div class="form-field"><label for="im-m-exp">Expiry Date</label><input id="im-m-exp" type="date" class="input" value="${esc(parseDateISO(imMeta.expiryDate || ""))}" /></div>
          ` : ""}
          ${pf.serialWarranty ? `
            <div class="st-series-head">Electronics / Warranty Details</div>
            <div class="form-row-2">
              <div class="form-field"><label for="im-m-brand">Brand / Model</label><input id="im-m-brand" type="text" class="input" value="${esc(imMeta.brandModel || "")}" placeholder="e.g. Samsung A15" /></div>
              <div class="form-field"><label for="im-m-war">Default Warranty (Months)</label><input id="im-m-war" type="number" min="0" step="1" inputmode="numeric" class="input" value="${esc(imMeta.warrantyMonths ?? "")}" placeholder="e.g. 12" /></div>
            </div>
          ` : ""}
          <div id="im-track-wrap" class="${itemType === "Goods" && invOn ? "" : "hidden"}">
            <label class="affects-stock-row" style="background:#F0F9FF;border-color:#BAE6FD;margin-top:0;">
              <input type="checkbox" id="im-track-stock" ${trackStock ? "checked" : ""} />
              <span>
                <strong style="display:block;font-size:13px;">Track Stock Quantity for this item</strong>
                <small style="color:#475569;font-size:11.5px;">Uncheck to keep as Catalog Only (auto-fill Rate/HSN without stock tracking).</small>
              </span>
            </label>
          </div>
          <div id="im-stock-fields" class="${showStockInputs() ? "" : "hidden"}">
            <div class="form-row-2">
              <div class="form-field">
                <label for="im-open">Opening Stock</label>
                <input id="im-open" type="number" step="any" inputmode="decimal" class="input" value="${esc(isEdit ? it.OpeningStock : 0)}" />
              </div>
              <div class="form-field">
                <label for="im-min">Low Stock Alert Level</label>
                <input id="im-min" type="number" step="any" min="0" inputmode="decimal" class="input" value="${esc(isEdit ? it.MinStockAlert : 5)}" />
              </div>
            </div>
            <small class="text-muted" style="display:block;margin-top:4px;font-size:11.5px;">Current stock auto-updates from Bills, Purchases &amp; Returns.</small>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="im-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="im-save">${isEdit ? "Update Item" : "Save Item"}</button>
          </div>
        </form>
      `
    });

    const trackWrap = body.querySelector("#im-track-wrap");
    const trackChk = body.querySelector("#im-track-stock");
    const stkBox = body.querySelector("#im-stock-fields");
    const syncStockVisibility = () => {
      trackWrap.classList.toggle("hidden", !(invOn && itemType === "Goods"));
      stkBox.classList.toggle("hidden", !showStockInputs());
    };
    if (trackChk) {
      trackChk.addEventListener("change", () => {
        trackStock = Boolean(trackChk.checked);
        syncStockVisibility();
      });
    }
    body.querySelectorAll("[data-im-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        itemType = btn.dataset.imType;
        body.querySelectorAll("[data-im-type]").forEach((x) => x.classList.toggle("active", x.dataset.imType === itemType));
        syncStockVisibility();
      });
    });

    const uSel = body.querySelector("#im-unit");
    const uCust = body.querySelector("#im-unit-custom");
    uSel.addEventListener("change", () => {
      uCust.classList.toggle("hidden", uSel.value !== "OTHER");
      if (uSel.value === "OTHER") uCust.focus();
    });

    body.querySelector("#im-cancel").addEventListener("click", () => closeModal(false));
    body.querySelector("#im-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = body.querySelector("#im-name").value.trim();
      if (!name) { showToast("Item Name is required.", "error"); return; }
      const unitVal = uSel.value === "OTHER" ? (uCust.value.trim().toUpperCase() || "NOS") : uSel.value;
      const trackVal = itemType === "Service"
        ? "No"
        : (invOn ? (trackStock ? "Yes" : "No") : (isEdit ? (it.TrackStock || "No") : "No"));
      const opening = (itemType === "Service" || trackVal === "No") ? (isEdit ? it.OpeningStock || 0 : 0) : round2(toNum(body.querySelector("#im-open").value));
      const minAlert = (itemType === "Service" || trackVal === "No") ? (isEdit ? it.MinStockAlert || 0 : 0) : Math.max(0, round2(toNum(body.querySelector("#im-min").value)));
      const nextMeta = { ...imMeta };
      if (pf.sareeMeta) {
        nextMeta.designNo = body.querySelector("#im-m-design").value.trim();
        nextMeta.color = body.querySelector("#im-m-color").value.trim();
        nextMeta.cut = body.querySelector("#im-m-cut").value.trim();
      }
      if (pf.sqftCalc) {
        nextMeta.size = body.querySelector("#im-m-size").value.trim();
        nextMeta.finish = body.querySelector("#im-m-finish").value.trim();
        nextMeta.lotNo = body.querySelector("#im-m-lot").value.trim();
      }
      if (pf.batchExpiry) {
        const mv = toNum(body.querySelector("#im-m-mrp").value);
        nextMeta.mrp = mv > 0 ? round2(mv) : "";
        nextMeta.batchNo = body.querySelector("#im-m-batch").value.trim();
        nextMeta.expiryDate = body.querySelector("#im-m-exp").value || "";
      }
      if (pf.serialWarranty) {
        nextMeta.brandModel = body.querySelector("#im-m-brand").value.trim();
        const wv = Math.floor(toNum(body.querySelector("#im-m-war").value));
        nextMeta.warrantyMonths = wv > 0 ? wv : "";
      }
      Object.keys(nextMeta).forEach((k) => { if (nextMeta[k] === "" || nextMeta[k] === null || nextMeta[k] === undefined) delete nextMeta[k]; });
      const payload = {
        Name: name,
        SKU: body.querySelector("#im-sku").value.trim(),
        Category: body.querySelector("#im-cat").value.trim(),
        ItemType: itemType,
        TrackStock: trackVal,
        Unit: unitVal,
        SaleRate: Math.max(0, round2(toNum(body.querySelector("#im-sale").value))),
        PurchaseRate: Math.max(0, round2(toNum(body.querySelector("#im-buy").value))),
        HSN: gst ? body.querySelector("#im-hsn").value.trim() : "",
        GSTRate: gst ? Math.max(0, toNum(body.querySelector("#im-gst").value)) : 0,
        OpeningStock: opening,
        MinStockAlert: minAlert,
        ItemMetaJSON: Object.keys(nextMeta).length ? JSON.stringify(nextMeta) : ""
      };
      if (isEdit) payload.ItemID = it.ItemID;

      const btn = body.querySelector("#im-save");
      btn.disabled = true; setModalLocked(true); btn.innerHTML = `<span class="spinner"></span> Saving...`;
      try {
        const res = await wsPost("saveItem", payload);
        const retItem = (res && res.item) || (res && res.data && res.data.item) || null;
        const saved = normalizeItem({
          ...payload,
          CurrentStock: isEdit ? it.CurrentStock + (opening - it.OpeningStock) : opening,
          ...(retItem || {}),
          ItemID: (retItem && retItem.ItemID) || payload.ItemID || uid()
        });
        upsertItemInState(saved);
        persistWorkspaceCache();
        setModalLocked(false);
        closeModal(true);
        showToast(`${isEdit ? "Item updated" : "Item added"}: ${saved.Name}`, "success");
        if (typeof onSaved === "function") onSaved(saved);
        else renderActiveView();
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        btn.disabled = false; btn.textContent = isEdit ? "Update Item" : "Save Item";
        showToast((err && err.message) || "Failed to save item.", "error");
      }
    });
  }

  async function confirmAndDeleteItem(it, onDone = null) {
    const ok = await confirmDialog({
      title: `Delete "${it.Name}"?`,
      message: "This removes the item from your catalog. Old saved bills & purchases will NOT be deleted.",
      confirmLabel: "Delete Item",
      danger: true
    });
    if (!ok) return;
    try {
      await wsPost("deleteItem", { ItemID: it.ItemID });
      ws.items = ws.items.filter((x) => x.ItemID !== it.ItemID);
      persistWorkspaceCache();
      showToast("Item deleted.", "success");
      if (typeof onDone === "function") onDone();
      else renderActiveView();
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to delete item.", "error");
    }
  }

  function openAdjustStockModal(item, onSaved = null) {
    if (!item || item.ItemType === "Service") return;
    let adjMode = "IN";

    const body = openModal({
      title: `Adjust Stock: ${item.Name}`,
      bodyHtml: `
        <form id="adj-form" class="form-grid" novalidate>
          <div class="ch-info-chip">
            Current: <strong>${esc(Number.isInteger(item.CurrentStock) ? item.CurrentStock : item.CurrentStock.toFixed(2))} ${esc(item.Unit)}</strong>
          </div>
          <div class="seg-3-bar">
            <button type="button" class="bills-seg-btn active" data-adj-mode="IN">Stock In (+)</button>
            <button type="button" class="bills-seg-btn" data-adj-mode="OUT">Stock Out (-)</button>
            <button type="button" class="bills-seg-btn" data-adj-mode="SET">Set Exact</button>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="adj-date">Date *</label>
              <input id="adj-date" type="date" class="input" value="${esc(getTodayISO())}" required />
            </div>
            <div class="form-field">
              <label for="adj-qty" id="adj-qty-lbl">Quantity (+) *</label>
              <input id="adj-qty" type="number" step="any" min="0" inputmode="decimal" class="input" placeholder="0" required />
            </div>
          </div>
          <div class="form-field">
            <label for="adj-note">Reason / Note</label>
            <input id="adj-note" type="text" class="input" placeholder="e.g. Damaged, Wastage, Physical Audit, Opening Correction" />
          </div>
          <div class="jv-balance-bar" id="adj-preview" style="background:#F0F9FF;border-color:#BAE6FD;">
            New Stock will be: <strong>${esc(item.CurrentStock)} ${esc(item.Unit)}</strong>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="adj-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="adj-save">Save Adjustment</button>
          </div>
        </form>
      `
    });

    const qtyInp = body.querySelector("#adj-qty");
    const qtyLbl = body.querySelector("#adj-qty-lbl");
    const prevEl = body.querySelector("#adj-preview");
    const calcNext = () => {
      const q = Math.max(0, round2(toNum(qtyInp.value)));
      if (adjMode === "IN") return round2(item.CurrentStock + q);
      if (adjMode === "OUT") return round2(item.CurrentStock - q);
      return round2(toNum(qtyInp.value));
    };
    const updatePreview = () => {
      const nxt = calcNext();
      const s = Number.isInteger(nxt) ? String(nxt) : nxt.toFixed(2);
      prevEl.innerHTML = `New Stock will be: <strong style="color:${nxt <= 0 ? "#B91C1C" : "#0F766E"};">${esc(s)} ${esc(item.Unit)}</strong>`;
    };
    body.querySelectorAll("[data-adj-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        adjMode = btn.dataset.adjMode;
        body.querySelectorAll("[data-adj-mode]").forEach((x) => x.classList.toggle("active", x.dataset.adjMode === adjMode));
        qtyLbl.textContent = adjMode === "IN" ? "Quantity (+) *" : adjMode === "OUT" ? "Quantity (-) *" : "Exact Count *";
        updatePreview();
      });
    });
    qtyInp.addEventListener("input", updatePreview);
    body.querySelector("#adj-cancel").addEventListener("click", () => closeModal(false));

    body.querySelector("#adj-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const rawQty = Number(qtyInp.value);
      if (!Number.isFinite(rawQty)) { showToast("Enter a valid quantity.", "error"); return; }
      if (adjMode !== "SET" && rawQty <= 0) { showToast("Enter a positive quantity (> 0).", "error"); return; }
      if (adjMode === "SET" && rawQty < 0) { showToast("Exact stock count cannot be negative.", "error"); return; }
      const payload = {
        ItemID: item.ItemID,
        AdjustType: adjMode, // "IN" | "OUT" | "SET"
        Qty: adjMode === "SET" ? round2(rawQty) : round2(Math.abs(rawQty)),
        MovementDate: body.querySelector("#adj-date").value || getTodayISO(),
        Note: body.querySelector("#adj-note").value.trim()
      };
      const btn = body.querySelector("#adj-save");
      btn.disabled = true; setModalLocked(true); btn.innerHTML = `<span class="spinner"></span> Saving...`;
      try {
        const res = await wsPost("adjustStock", payload);
        const retItem = (res && res.item) || (res && res.data && res.data.item) || null;
        if (retItem) upsertItemInState(retItem);
        else upsertItemInState({ ...item, CurrentStock: calcNext() });
        const retMv = (res && res.movement) || (res && res.data && res.data.movement) || null;
        if (retMv) ws.stockMovements.push(normalizeStockMovement(retMv));
        else {
          const delta = round2(calcNext() - item.CurrentStock);
          if (Math.abs(delta) > 0.0001) {
            ws.stockMovements.push(normalizeStockMovement({
              MovementID: uid(),
              ItemID: item.ItemID,
              ItemName: item.Name,
              MovementDate: payload.MovementDate,
              MovementType: delta >= 0 ? "ADJUST_IN" : "ADJUST_OUT",
              QtyChange: delta,
              RefType: "MANUAL",
              Note: payload.Note || adjMode,
              CreatedAt: new Date().toISOString()
            }));
          }
        }
        persistWorkspaceCache();
        setModalLocked(false);
        closeModal(true);
        showToast("Stock adjusted!", "success");
        if (typeof onSaved === "function") onSaved();
        else renderActiveView();
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        btn.disabled = false; btn.textContent = "Save Adjustment";
        showToast((err && err.message) || "Failed to adjust stock.", "error");
      }
    });
  }

  function openStockLedgerModal(item, onChanged = null) {
    if (!item) return;
    const body = openModal({
      title: `Stock History: ${item.Name}`,
      bodyHtml: `<div id="slm-root"></div>`
    });

    function renderLedger() {
      const root = body.querySelector("#slm-root");
      if (!root) return;
      const curItem = findCatalogItemById(item.ItemID) || item;
      const mvs = ws.stockMovements
        .filter((m) => m.ItemID === curItem.ItemID)
        .sort((a, b) => {
          const d = String(a.MovementDate).localeCompare(String(b.MovementDate));
          if (d !== 0) return d;
          return String(a.CreatedAt || a.MovementID).localeCompare(String(b.CreatedAt || b.MovementID));
        });

      let running = round2(curItem.OpeningStock);
      let totalIn = 0;
      let totalOut = 0;
      const rows = mvs.map((m) => {
        if (m.QtyChange >= 0) totalIn = round2(totalIn + m.QtyChange);
        else totalOut = round2(totalOut + Math.abs(m.QtyChange));
        running = round2(running + m.QtyChange);
        return { ...m, bal: running };
      }).reverse();

      const mvClass = (t) => {
        const up = String(t || "").toUpperCase();
        if (["DAMAGE", "WASTAGE", "EXPIRED", "THEFT_LOSS", "SAMPLE_FREE"].includes(up)) return up.toLowerCase();
        return up === "PURCHASE" || up === "SALE_RETURN" || up === "ADJUST_IN" ? "in" : up === "SALE" || up === "PURCHASE_RETURN" || up === "ADJUST_OUT" ? "out" : "adj";
      };
      const fmtQ = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

      root.innerHTML = `
        <div class="stock-summary-grid" style="margin-bottom:10px;">
          <div class="stock-sum-card"><span>Opening</span><strong>${esc(fmtQ(curItem.OpeningStock))}</strong></div>
          <div class="stock-sum-card"><span>Total In (+)</span><strong class="text-green">+${esc(fmtQ(totalIn))}</strong></div>
          <div class="stock-sum-card"><span>Total Out (-)</span><strong class="text-red">-${esc(fmtQ(totalOut))}</strong></div>
          <div class="stock-sum-card"><span>Closing</span><strong style="color:#0369A1;">${esc(fmtQ(running))} ${esc(curItem.Unit)}</strong></div>
        </div>
        ${
          rows.length === 0
            ? `<div class="empty-state" style="padding:18px 8px;"><p>No stock movements yet.</p></div>`
            : `<div class="list-stack" style="max-height:52vh;overflow-y:auto;">
                ${rows.map((r) => `
                  <div class="timeline-item" style="padding:9px 10px;">
                    <div class="row-main">
                      <div style="min-width:0;">
                        <div class="row-title" style="gap:6px;flex-wrap:wrap;">
                          <span class="mv-badge ${mvClass(r.MovementType)}">${esc(r.MovementType)}</span>
                          ${r.RefNo ? `<span style="font-size:12.5px;font-weight:700;">${esc(r.RefNo)}</span>` : ""}
                        </div>
                        <div class="row-sub">${esc(fmtDate(r.MovementDate))}${r.Note ? ` · ${esc(r.Note)}` : ""}</div>
                      </div>
                      <div class="row-amount">
                        <strong class="${r.QtyChange >= 0 ? "text-green" : "text-red"}">${r.QtyChange >= 0 ? "+" : ""}${esc(fmtQ(r.QtyChange))}</strong>
                        <small>Bal: ${esc(fmtQ(r.bal))}</small>
                      </div>
                    </div>
                    ${r.RefType === "MANUAL" ? `<div class="row-actions" style="margin-top:6px;"><button type="button" class="btn btn-danger-soft btn-xs" data-del-mv="${esc(r.MovementID)}">Delete</button></div>` : ""}
                  </div>
                `).join("")}
              </div>`
        }
      `;

      root.querySelectorAll("[data-del-mv]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const mvId = btn.dataset.delMv;
          const ok = await confirmDialog({ title: "Delete Manual Adjustment?", message: "This removes the manual stock movement and updates current stock.", confirmLabel: "Delete", danger: true });
          if (!ok) return;
          try {
            const res = await wsPost("deleteStockMovement", { MovementID: mvId, ItemID: curItem.ItemID });
            ws.stockMovements = ws.stockMovements.filter((x) => x.MovementID !== mvId);
            const retItem = (res && res.item) || (res && res.data && res.data.item) || null;
            if (retItem) upsertItemInState(retItem);
            else {
              const newMvs = ws.stockMovements.filter((m) => m.ItemID === curItem.ItemID);
              const recomputed = round2(curItem.OpeningStock + newMvs.reduce((s, m) => s + m.QtyChange, 0));
              upsertItemInState({ ...curItem, CurrentStock: recomputed });
            }
            persistWorkspaceCache();
            showToast("Movement deleted.", "success");
            renderLedger();
            if (typeof onChanged === "function") onChanged();
          } catch (err) {
            if (err && err.isAuthLock) return;
            showToast((err && err.message) || "Failed to delete movement.", "error");
          }
        });
      });
    }
    renderLedger();
  }

  /* ---------------------------------------------------------
     EXPENSES (KHARCHA) & JOURNAL VOUCHER (JV) MODULES
     --------------------------------------------------------- */
  async function triggerExpensePdf(expense) {
    if (!expense) return;
    setPdfOverlay(true, "Generating Expense Voucher PDF...");
    try {
      await window.BillingPDF.downloadExpensePDF(expense, ws.settings, ws.activeMode, getPlatformConfig());
      showToast(`PDF downloaded: ${expense.ExpenseNo || "Expense"}`, "success");
    } catch (err) {
      showToast((err && err.message) || "Failed to generate Expense PDF.", "error");
    } finally {
      setPdfOverlay(false);
    }
  }

  async function triggerJVPdf(jv) {
    if (!jv) return;
    setPdfOverlay(true, "Generating Journal Voucher PDF...");
    try {
      await window.BillingPDF.downloadJournalVoucherPDF(jv, ws.settings, ws.activeMode, getPlatformConfig());
      showToast(`PDF downloaded: ${jv.VoucherNo || "JV"}`, "success");
    } catch (err) {
      showToast((err && err.message) || "Failed to generate JV PDF.", "error");
    } finally {
      setPdfOverlay(false);
    }
  }

  function renderExpensesBranch(container, segHeader) {
    const thisMonth = getTodayISO().slice(0, 7);
    const q = ws.expenseSearch.trim().toLowerCase();
    const catFilter = ws.expenseCategoryFilter || "all";
    const monthFilter = ws.expenseMonthFilter || "";

    const monthTotal = round2(
      ws.expenses
        .filter((e) => String(e.ExpenseDate).startsWith(thisMonth))
        .reduce((s, e) => s + toNum(e.GrandTotal), 0)
    );
    const profitSum = computeProfitSummary();

    const filtered = [...ws.expenses]
      .sort((a, b) => {
        const d = String(b.ExpenseDate).localeCompare(String(a.ExpenseDate));
        if (d !== 0) return d;
        return String(b.ExpenseNo || b.ExpenseID).localeCompare(String(a.ExpenseNo || a.ExpenseID));
      })
      .filter((e) => {
        if (catFilter !== "all" && e.Category !== catFilter) return false;
        if (monthFilter && !String(e.ExpenseDate).startsWith(monthFilter)) return false;
        if (!q) return true;
        return (
          e.ExpenseNo.toLowerCase().includes(q) ||
          e.Title.toLowerCase().includes(q) ||
          e.Category.toLowerCase().includes(q) ||
          e.PaidTo.toLowerCase().includes(q) ||
          e.ReferenceNo.toLowerCase().includes(q)
        );
      });

    // Top spending categories breakdown from filtered list
    const catTotals = new Map();
    filtered.forEach((e) => {
      catTotals.set(e.Category, round2((catTotals.get(e.Category) || 0) + toNum(e.GrandTotal)));
    });
    const topCats = [...catTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

    container.innerHTML = `
      ${segHeader}
      <div class="card" style="margin-bottom:12px;">
        <div class="row-main" style="flex-wrap:wrap;gap:10px;">
          <div>
            <h2 style="margin:0;font-size:19px;">Expenses (Kharcha)</h2>
            <div class="row-sub" style="margin-top:4px;">
              This Month: <strong style="color:#BE123C;">${esc(fmtINR(monthTotal))}</strong>
              &nbsp;·&nbsp; Total: <strong>${esc(fmtINR(profitSum.totalExpenses))}</strong>
              ${Math.abs(profitSum.jvExpenses) > 0.004 ? `<span style="font-size:11.5px;color:#5B21B6;"> (Direct ${esc(fmtINR(profitSum.directExpenses))} ${profitSum.jvExpenses >= 0 ? "+" : "−"} JV ${esc(fmtINR(Math.abs(profitSum.jvExpenses)))})</span>` : ""}
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="exp-new-btn">+ Add Expense</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="search-wrap">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="exp-search" type="search" class="input" placeholder="Search Expense No, Title, Paid To, Ref..." value="${esc(ws.expenseSearch)}" />
        </div>
        <div class="form-row-2" style="width:100%;margin-top:6px;">
          <select id="exp-cat-filter" class="select" aria-label="Filter by Category">
            <option value="all" ${catFilter === "all" ? "selected" : ""}>All Categories</option>
            ${EXPENSE_CATEGORIES.map((c) => `<option value="${esc(c)}" ${catFilter === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
          </select>
          <input id="exp-month-filter" type="month" class="input" value="${esc(monthFilter)}" aria-label="Filter by Month" />
        </div>
      </div>

      ${
        topCats.length > 0
          ? `<div class="exp-cat-strip">${topCats.map(([c, amt]) => `<span class="exp-cat-pill">${esc(c)}: ${esc(fmtINR(amt))}</span>`).join("")}</div>`
          : ""
      }

      ${
        filtered.length === 0
          ? `<div class="empty-state"><h3>No expenses found</h3><p>${ws.expenses.length === 0 ? "Record rent, salary, electricity, tea, transport, or any business kharcha." : "Try clearing your search or filters."}</p><button type="button" class="btn btn-primary" id="exp-empty-add">+ Add Expense</button></div>`
          : `<div class="list-stack">
              ${filtered
                .map(
                  (e) => `
                <div class="bill-row-card">
                  <div class="row-main">
                    <div style="min-width:0;flex:1;">
                      <div class="row-title">
                        <span class="exp-cat-pill" style="padding:2px 8px;font-size:10.5px;">${esc(e.Category)}</span>
                        <span>${esc(e.ExpenseNo || "EXP")}</span>
                      </div>
                      <div style="font-weight:700;font-size:14.5px;margin-top:3px;">${esc(e.Title)}</div>
                      <div class="row-sub">
                        ${esc(fmtDate(e.ExpenseDate))} · ${esc(e.PaymentMode)}${e.PaidTo ? ` · Paid to: ${esc(e.PaidTo)}` : ""}${e.ReferenceNo ? ` · Ref: ${esc(e.ReferenceNo)}` : ""}
                        ${isGSTMode() && e.GSTAmount > 0.004 ? `<br/><span class="text-green">Incl. GST (${e.GSTRate}%): ${esc(fmtINR(e.GSTAmount))}</span>` : ""}
                      </div>
                    </div>
                    <div class="row-amount">
                      <strong style="color:#BE123C;">${esc(fmtINR(e.GrandTotal))}</strong>
                    </div>
                  </div>
                  <div class="row-actions">
                    <button type="button" class="btn btn-secondary btn-sm" data-exp-pdf="${esc(e.ExpenseID)}">PDF</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-exp-edit="${esc(e.ExpenseID)}">Edit</button>
                    <button type="button" class="btn btn-danger-soft btn-sm" data-exp-del="${esc(e.ExpenseID)}">Delete</button>
                  </div>
                </div>`
                )
                .join("")}
            </div>`
      }
    `;

    container.querySelectorAll("[data-bv-tab]").forEach((b) => b.addEventListener("click", () => { ws.billsViewTab = b.dataset.bvTab; renderBillsView(container); }));
    $("exp-new-btn").addEventListener("click", () => openExpenseModal(null, () => renderExpensesBranch(container, segHeader)));
    const ea = $("exp-empty-add");
    if (ea) ea.addEventListener("click", () => openExpenseModal(null, () => renderExpensesBranch(container, segHeader)));
    const sInp = $("exp-search");
    sInp.addEventListener("input", (ev) => {
      ws.expenseSearch = ev.target.value;
      const pos = ev.target.selectionStart;
      renderExpensesBranch(container, segHeader);
      const n = $("exp-search");
      if (n) { n.focus(); if (typeof pos === "number") n.setSelectionRange(pos, pos); }
    });
    $("exp-cat-filter").addEventListener("change", (ev) => { ws.expenseCategoryFilter = ev.target.value; renderExpensesBranch(container, segHeader); });
    $("exp-month-filter").addEventListener("change", (ev) => { ws.expenseMonthFilter = ev.target.value; renderExpensesBranch(container, segHeader); });
    container.querySelectorAll("[data-exp-pdf]").forEach((b) => b.addEventListener("click", () => { const e = ws.expenses.find((x) => x.ExpenseID === b.dataset.expPdf); if (e) triggerExpensePdf(e); }));
    container.querySelectorAll("[data-exp-edit]").forEach((b) => b.addEventListener("click", () => { const e = ws.expenses.find((x) => x.ExpenseID === b.dataset.expEdit); if (e) openExpenseModal(e, () => renderExpensesBranch(container, segHeader)); }));
    container.querySelectorAll("[data-exp-del]").forEach((b) => b.addEventListener("click", () => { const e = ws.expenses.find((x) => x.ExpenseID === b.dataset.expDel); if (e) confirmAndDeleteExpense(e, () => renderExpensesBranch(container, segHeader)); }));
  }

  function openExpenseModal(existing = null, onSaved = null) {
    const gst = isGSTMode();
    const isEdit = Boolean(existing);
    const ex = existing || {};
    const expNoPreview = isEdit ? ex.ExpenseNo : getNextExpensePreview();
    const curCat = EXPENSE_CATEGORIES.includes(ex.Category) ? ex.Category : "Other";
    const gstRates = [0, 5, 12, 18, 28];

    const body = openModal({
      title: isEdit ? `Edit Expense: ${expNoPreview}` : "Add Expense (Kharcha)",
      bodyHtml: `
        <form id="ex-form" class="form-grid" novalidate>
          <div class="form-row-2">
            <div class="form-field">
              <label for="ex-date">Expense Date *</label>
              <input id="ex-date" type="date" class="input" value="${esc(ex.ExpenseDate || getTodayISO())}" required />
            </div>
            <div class="form-field">
              <label for="ex-no">Expense No (Auto)</label>
              <input id="ex-no" type="text" class="input" value="${esc(expNoPreview)}" readonly style="background:#F1F5F9;font-weight:700;" />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="ex-cat">Category *</label>
              <select id="ex-cat" class="select">
                ${EXPENSE_CATEGORIES.map((c) => `<option value="${esc(c)}" ${curCat === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
              </select>
            </div>
            <div class="form-field">
              <label for="ex-mode">Payment Mode</label>
              <select id="ex-mode" class="select">
                ${["Cash", "UPI", "Bank Transfer", "Card", "Cheque"].map((m) => `<option value="${m}" ${(ex.PaymentMode || "Cash") === m ? "selected" : ""}>${m}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="form-field">
            <label for="ex-title">Title / Description *</label>
            <input id="ex-title" type="text" class="input" value="${esc(ex.Title || "")}" placeholder="e.g. Shop Electricity Bill, Staff Tea" required />
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="ex-paidto">Paid To (Optional)</label>
              <input id="ex-paidto" type="text" class="input" value="${esc(ex.PaidTo || "")}" placeholder="Vendor / Person name" />
            </div>
            <div class="form-field">
              <label for="ex-ref">Bill / Receipt Ref No</label>
              <input id="ex-ref" type="text" class="input" value="${esc(ex.ReferenceNo || "")}" placeholder="Optional" />
            </div>
          </div>
          ${
            gst
              ? `
            <div class="form-row-2">
              <div class="form-field">
                <label for="ex-taxable">Taxable Amount (₹) *</label>
                <input id="ex-taxable" type="number" step="any" min="0" inputmode="decimal" class="input" value="${esc(isEdit ? ex.TaxableAmount : "")}" placeholder="0.00" required />
              </div>
              <div class="form-field">
                <label for="ex-gst-rate">GST %</label>
                <select id="ex-gst-rate" class="select">
                  ${gstRates.map((r) => `<option value="${r}" ${Number(ex.GSTRate || 0) === r ? "selected" : ""}>${r}%</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="jv-balance-bar" style="background:#FFF1F2;border-color:#FECDD3;">
              <span>GST: <strong id="ex-gst-amt">${esc(fmtINR(ex.GSTAmount || 0))}</strong></span>
              <span>Grand Total: <strong id="ex-grand-amt" style="color:#BE123C;">${esc(fmtINR(ex.GrandTotal || 0))}</strong></span>
            </div>
            <div class="form-field">
              <label for="ex-vgstin">Vendor GSTIN (Optional)</label>
              <input id="ex-vgstin" type="text" class="input" maxlength="15" style="text-transform:uppercase;" value="${esc(ex.VendorGSTIN || "")}" placeholder="08ABCDE1234F1Z5" />
            </div>`
              : `
            <div class="form-field">
              <label for="ex-amount">Amount (₹) *</label>
              <input id="ex-amount" type="number" step="any" min="0" inputmode="decimal" class="input" value="${esc(isEdit ? ex.GrandTotal : "")}" placeholder="0.00" required />
            </div>`
          }
          <div class="form-field">
            <label for="ex-notes">Notes (Optional)</label>
            <textarea id="ex-notes" class="textarea" rows="2" placeholder="Any extra detail...">${esc(ex.Notes || "")}</textarea>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="ex-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="ex-save">${isEdit ? "Update Expense" : "Save Expense"}</button>
          </div>
        </form>
      `
    });

    if (gst) {
      const txEl = body.querySelector("#ex-taxable");
      const rtEl = body.querySelector("#ex-gst-rate");
      const recalc = () => {
        const tx = Math.max(0, toNum(txEl.value));
        const rt = Math.max(0, toNum(rtEl.value));
        const g = round2((tx * rt) / 100);
        body.querySelector("#ex-gst-amt").textContent = fmtINR(g);
        body.querySelector("#ex-grand-amt").textContent = fmtINR(round2(tx + g));
      };
      txEl.addEventListener("input", recalc);
      rtEl.addEventListener("change", recalc);
    }

    body.querySelector("#ex-cancel").addEventListener("click", () => closeModal(false));
    body.querySelector("#ex-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = body.querySelector("#ex-title").value.trim();
      if (!title) { showToast("Please enter Expense Title / Description.", "error"); return; }
      const taxable = gst ? Math.max(0, toNum(body.querySelector("#ex-taxable").value)) : Math.max(0, toNum(body.querySelector("#ex-amount").value));
      if (taxable <= 0) { showToast("Please enter a valid positive amount.", "error"); return; }
      const gstRate = gst ? Math.max(0, toNum(body.querySelector("#ex-gst-rate").value)) : 0;
      const gstAmount = gst ? round2((taxable * gstRate) / 100) : 0;
      const grandTotal = round2(taxable + gstAmount);

      const payload = {
        ExpenseDate: body.querySelector("#ex-date").value || getTodayISO(),
        Category: body.querySelector("#ex-cat").value || "Other",
        Title: title,
        PaidTo: body.querySelector("#ex-paidto").value.trim(),
        PaymentMode: body.querySelector("#ex-mode").value || "Cash",
        Amount: taxable,
        TaxableAmount: taxable,
        GSTRate: gstRate,
        GSTAmount: gstAmount,
        GrandTotal: grandTotal,
        VendorGSTIN: gst ? body.querySelector("#ex-vgstin").value.trim().toUpperCase() : "",
        ReferenceNo: body.querySelector("#ex-ref").value.trim(),
        Notes: body.querySelector("#ex-notes").value.trim()
      };
      if (isEdit) {
        payload.ExpenseID = ex.ExpenseID;
        payload.ExpenseNo = ex.ExpenseNo;
      }

      const btn = body.querySelector("#ex-save");
      btn.disabled = true; setModalLocked(true); btn.innerHTML = `<span class="spinner"></span> Saving...`;
      try {
        const res = await wsPost("saveExpense", payload);
        const ret = (res && res.expense) || (res && res.data && res.data.expense) || null;
        const savedNo = String((isEdit ? ex.ExpenseNo : "") || (ret && ret.ExpenseNo) || getNextExpensePreview());
        const saved = normalizeExpense({ ...payload, ...(ret || {}), ExpenseID: (ret && ret.ExpenseID) || payload.ExpenseID || savedNo, ExpenseNo: savedNo });
        upsertExpenseInState(saved);
        if (!isEdit && ws.settings) {
          ws.settings.NextExpenseNo = Math.max(1, Math.floor(toNum(ws.settings.NextExpenseNo) || 1)) + 1;
        }
        persistWorkspaceCache();
        setModalLocked(false);
        closeModal(true);
        showToast(`${isEdit ? "Expense updated" : "Expense saved"}: ${saved.ExpenseNo}`, "success");
        if (typeof onSaved === "function") onSaved(saved);
        else renderActiveView();
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        btn.disabled = false; btn.textContent = isEdit ? "Update Expense" : "Save Expense";
        showToast((err && err.message) || "Failed to save expense.", "error");
      }
    });
  }

  async function confirmAndDeleteExpense(exp, onDone = null) {
    const ok = await confirmDialog({
      title: `Delete ${exp.ExpenseNo || "Expense"}?`,
      message: `Remove expense "${exp.Title}" (${fmtINR(exp.GrandTotal)}) dated ${fmtDate(exp.ExpenseDate)}?`,
      confirmLabel: "Delete Expense",
      danger: true
    });
    if (!ok) return;
    try {
      await wsPost("deleteExpense", { ExpenseID: exp.ExpenseID });
      ws.expenses = ws.expenses.filter((x) => x.ExpenseID !== exp.ExpenseID);
      persistWorkspaceCache();
      showToast("Expense deleted.", "success");
      if (typeof onDone === "function") onDone();
      else renderActiveView();
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to delete expense.", "error");
    }
  }

  function renderJVBranch(container, segHeader) {
    const q = ws.jvSearch.trim().toLowerCase();
    const typeFilter = ws.jvTypeFilter || "all";
    const filtered = [...ws.journalVouchers]
      .sort((a, b) => {
        const d = String(b.VoucherDate).localeCompare(String(a.VoucherDate));
        if (d !== 0) return d;
        return String(b.VoucherNo || b.VoucherID).localeCompare(String(a.VoucherNo || a.VoucherID));
      })
      .filter((jv) => {
        if (typeFilter !== "all" && jv.JVType !== typeFilter) return false;
        if (!q) return true;
        const entriesTxt = parseJVEntries(jv).map((e) => `${e.accountName} ${e.accountType} ${e.lineNote}`).join(" ").toLowerCase();
        return (
          jv.VoucherNo.toLowerCase().includes(q) ||
          jv.JVType.toLowerCase().includes(q) ||
          jv.Narration.toLowerCase().includes(q) ||
          jv.ReferenceBillNo.toLowerCase().includes(q) ||
          entriesTxt.includes(q)
        );
      });

    container.innerHTML = `
      ${segHeader}
      <div class="page-head">
        <div>
          <h2>Journal Vouchers (JV)</h2>
          <small>Double-entry adjustments (Debit = Credit) across parties, suppliers &amp; expenses</small>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="jv-new-btn">+ New JV</button>
      </div>
      <div class="toolbar">
        <div class="search-wrap">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="jv-search" type="search" class="input" placeholder="Search Voucher No, Account, Narration..." value="${esc(ws.jvSearch)}" />
        </div>
        <div class="filter-pills" style="overflow-x:auto;flex-wrap:nowrap;">
          <button type="button" class="pill-btn ${typeFilter === "all" ? "active" : ""}" data-jvf="all">All</button>
          ${JV_TYPES.map((t) => `<button type="button" class="pill-btn ${typeFilter === t ? "active" : ""}" data-jvf="${esc(t)}" style="white-space:nowrap;">${esc(t)}</button>`).join("")}
        </div>
      </div>

      ${
        filtered.length === 0
          ? `<div class="empty-state"><h3>No journal vouchers yet</h3><p>${ws.journalVouchers.length === 0 ? "Pass balanced Dr/Cr entries for Party Transfer, Settlement Discount, Supplier Discount, or Accrued Expenses." : "Try clearing your search or type filter."}</p><button type="button" class="btn btn-primary" id="jv-empty-add">+ New JV</button></div>`
          : `<div class="list-stack">
              ${filtered
                .map((jv) => {
                  const entries = parseJVEntries(jv);
                  return `
                  <div class="bill-row-card">
                    <div class="row-main" style="margin-bottom:8px;">
                      <div style="min-width:0;">
                        <div class="row-title">
                          <span class="badge badge-jv">${esc(jv.JVType)}</span>
                          <span>${esc(jv.VoucherNo || "JV")}</span>
                        </div>
                        <div class="row-sub">${esc(fmtDate(jv.VoucherDate))}${jv.ReferenceBillNo ? ` · Ref: ${esc(jv.ReferenceBillNo)}` : ""}</div>
                      </div>
                      <div class="row-amount">
                        <strong style="color:#5B21B6;">${esc(fmtINR(jv.TotalAmount))}</strong>
                      </div>
                    </div>
                    <div class="jv-lines-summary">
                      ${entries.map((e) => `<div><span class="${e.side === "Dr" ? "jv-dr-tag" : "jv-cr-tag"}">${e.side}:</span> ${esc(e.accountName || e.accountType)} <span style="color:#64748B;">(${esc(e.accountType)})</span> — <strong>${esc(fmtINR(e.amount))}</strong>${e.lineNote ? ` <span style="color:#64748B;">· ${esc(e.lineNote)}</span>` : ""}</div>`).join("")}
                    </div>
                    ${jv.Narration ? `<div class="row-sub" style="margin-top:6px;"><em>${esc(jv.Narration)}</em></div>` : ""}
                    <div class="row-actions" style="margin-top:8px;">
                      <button type="button" class="btn btn-secondary btn-sm" data-jv-pdf="${esc(jv.VoucherID)}">PDF</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-jv-edit="${esc(jv.VoucherID)}">Edit</button>
                      <button type="button" class="btn btn-danger-soft btn-sm" data-jv-del="${esc(jv.VoucherID)}">Delete</button>
                    </div>
                  </div>`;
                })
                .join("")}
            </div>`
      }
    `;

    container.querySelectorAll("[data-bv-tab]").forEach((b) => b.addEventListener("click", () => { ws.billsViewTab = b.dataset.bvTab; renderBillsView(container); }));
    $("jv-new-btn").addEventListener("click", () => openJVModal(null, () => renderJVBranch(container, segHeader)));
    const ea = $("jv-empty-add");
    if (ea) ea.addEventListener("click", () => openJVModal(null, () => renderJVBranch(container, segHeader)));
    const sInp = $("jv-search");
    sInp.addEventListener("input", (ev) => {
      ws.jvSearch = ev.target.value;
      const pos = ev.target.selectionStart;
      renderJVBranch(container, segHeader);
      const n = $("jv-search");
      if (n) { n.focus(); if (typeof pos === "number") n.setSelectionRange(pos, pos); }
    });
    container.querySelectorAll("[data-jvf]").forEach((b) => b.addEventListener("click", () => { ws.jvTypeFilter = b.dataset.jvf; renderJVBranch(container, segHeader); }));
    container.querySelectorAll("[data-jv-pdf]").forEach((b) => b.addEventListener("click", () => { const jv = ws.journalVouchers.find((x) => x.VoucherID === b.dataset.jvPdf); if (jv) triggerJVPdf(jv); }));
    container.querySelectorAll("[data-jv-edit]").forEach((b) => b.addEventListener("click", () => { const jv = ws.journalVouchers.find((x) => x.VoucherID === b.dataset.jvEdit); if (jv) openJVModal(jv, () => renderJVBranch(container, segHeader)); }));
    container.querySelectorAll("[data-jv-del]").forEach((b) => b.addEventListener("click", () => { const jv = ws.journalVouchers.find((x) => x.VoucherID === b.dataset.jvDel); if (jv) confirmAndDeleteJV(jv, () => renderJVBranch(container, segHeader)); }));
  }

  function openJVModal(existing = null, onSaved = null) {
    const isEdit = Boolean(existing);
    const jv = existing || {};
    const vNoPreview = isEdit ? jv.VoucherNo : getNextJVPreview();
    let lines = isEdit
      ? parseJVEntries(jv).map((e) => ({ ...e }))
      : [
          { side: "Dr", accountType: "Supplier", accountId: "", accountName: "", amount: "", lineNote: "" },
          { side: "Cr", accountType: "Customer", accountId: "", accountName: "", amount: "", lineNote: "" }
        ];
    while (lines.length < 2) {
      lines.push({ side: lines.length === 0 ? "Dr" : "Cr", accountType: "Other", accountId: "", accountName: "", amount: "", lineNote: "" });
    }
    let selectedJvType = isEdit ? (JV_TYPES.includes(jv.JVType) ? jv.JVType : "Adjustment") : "Party Transfer";
    let selectedPreset = isEdit ? "custom" : "party_transfer";

    const body = openModal({
      title: isEdit ? `Edit JV: ${vNoPreview}` : "Create Journal Voucher (JV)",
      bodyHtml: `
        <form id="jvm-form" class="form-grid" novalidate>
          <div class="form-row-2">
            <div class="form-field">
              <label for="jvm-date">Voucher Date *</label>
              <input id="jvm-date" type="date" class="input" value="${esc(jv.VoucherDate || getTodayISO())}" required />
            </div>
            <div class="form-field">
              <label for="jvm-no">Voucher No (Auto)</label>
              <input id="jvm-no" type="text" class="input" value="${esc(vNoPreview)}" readonly style="background:#F1F5F9;font-weight:700;" />
            </div>
          </div>
          ${
            !isEdit
              ? `
            <div class="form-field">
              <label for="jvm-preset">Quick Preset Template</label>
              <select id="jvm-preset" class="select">
                ${JV_PRESETS.map((p) => `<option value="${esc(p.id)}" ${selectedPreset === p.id ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
              </select>
            </div>`
              : ""
          }
          <div class="form-row-2">
            <div class="form-field">
              <label for="jvm-type">JV Type *</label>
              <select id="jvm-type" class="select">
                ${JV_TYPES.map((t) => `<option value="${esc(t)}" ${selectedJvType === t ? "selected" : ""}>${esc(t)}</option>`).join("")}
              </select>
            </div>
            <div class="form-field">
              <label for="jvm-ref">Ref Bill No (Optional)</label>
              <input id="jvm-ref" type="text" class="input" value="${esc(jv.ReferenceBillNo || "")}" placeholder="Optional" />
            </div>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
            <strong style="font-size:13.5px;">Debit / Credit Lines (Min 2)</strong>
            <button type="button" class="btn btn-secondary btn-sm" id="jvm-add-line">+ Add Line</button>
          </div>
          <div id="jvm-lines-wrap" style="display:flex;flex-direction:column;gap:8px;"></div>

          <div class="form-field">
            <label for="jvm-narr">Narration / Reason *</label>
            <textarea id="jvm-narr" class="textarea" rows="2" placeholder="e.g. Adjusted customer balance against supplier payable" required>${esc(jv.Narration || "")}</textarea>
          </div>

          <div class="jv-balance-bar" id="jvm-bal-bar" style="position:sticky;bottom:0;z-index:2;"></div>

          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="jvm-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="jvm-save">${isEdit ? "Update JV" : "Save JV"}</button>
          </div>
        </form>
      `
    });

    function buildAccountPickerHtml(line, idx) {
      if (line.accountType === "Customer") {
        return `<select class="select jvm-acct-sel" data-idx="${idx}">
          <option value="">Select Customer...</option>
          ${ws.parties.map((p) => `<option value="${esc(p.PartyID)}" data-name="${esc(p.Name)}" ${normId(line.accountId) === p.PartyID ? "selected" : ""}>${esc(p.Name)}${p.Phone ? ` (${esc(p.Phone)})` : ""}</option>`).join("")}
        </select>`;
      }
      if (line.accountType === "Supplier") {
        return `<select class="select jvm-acct-sel" data-idx="${idx}">
          <option value="">Select Supplier...</option>
          ${ws.suppliers.map((s) => `<option value="${esc(s.SupplierID)}" data-name="${esc(s.Name)}" ${normId(line.accountId) === s.SupplierID ? "selected" : ""}>${esc(s.Name)}${s.Phone ? ` (${esc(s.Phone)})` : ""}</option>`).join("")}
        </select>`;
      }
      if (line.accountType === "Expense") {
        const val = EXPENSE_CATEGORIES.includes(line.accountName) ? line.accountName : (EXPENSE_CATEGORIES.includes(line.accountId) ? line.accountId : "Other");
        return `<select class="select jvm-acct-sel" data-idx="${idx}">
          ${EXPENSE_CATEGORIES.map((c) => `<option value="${esc(c)}" data-name="${esc(c)}" ${val === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
        </select>`;
      }
      const placeholder = line.accountType === "Cash" ? "Cash Account" : line.accountType === "Bank" ? "e.g. SBI Current A/C" : line.accountType === "Capital" ? "e.g. Owner Capital" : "Account Name";
      return `<input type="text" class="input jvm-acct-txt" data-idx="${idx}" value="${esc(line.accountName || (line.accountType === "Cash" ? "Cash" : ""))}" placeholder="${esc(placeholder)}" />`;
    }

    function updateBalanceBar() {
      const dr = round2(lines.filter((l) => l.side === "Dr").reduce((s, l) => s + Math.max(0, toNum(l.amount)), 0));
      const cr = round2(lines.filter((l) => l.side === "Cr").reduce((s, l) => s + Math.max(0, toNum(l.amount)), 0));
      const diff = round2(Math.abs(dr - cr));
      const isBalanced = dr > 0.004 && diff <= 0.01;
      const bar = body.querySelector("#jvm-bal-bar");
      const saveBtn = body.querySelector("#jvm-save");
      if (bar) {
        bar.innerHTML = `
          <div><span>Dr: <strong>${esc(fmtINR(dr))}</strong></span> &nbsp;|&nbsp; <span>Cr: <strong>${esc(fmtINR(cr))}</strong></span></div>
          ${isBalanced ? `<span class="jv-bal-ok">Balanced ✓</span>` : `<span class="jv-bal-err">Difference: ${esc(fmtINR(diff))}</span>`}
        `;
      }
      if (saveBtn) saveBtn.disabled = !isBalanced;
      return { dr, cr, diff, isBalanced };
    }

    function renderLines() {
      const wrap = body.querySelector("#jvm-lines-wrap");
      wrap.innerHTML = lines
        .map(
          (l, idx) => `
          <div class="jv-line-card" data-line="${idx}">
            <div class="jv-line-top">
              <select class="select jvm-side" data-idx="${idx}">
                <option value="Dr" ${l.side === "Dr" ? "selected" : ""}>Dr</option>
                <option value="Cr" ${l.side === "Cr" ? "selected" : ""}>Cr</option>
              </select>
              <select class="select jvm-atype" data-idx="${idx}">
                ${JV_ACCOUNT_TYPES.map((t) => `<option value="${t}" ${l.accountType === t ? "selected" : ""}>${t}</option>`).join("")}
              </select>
              <button type="button" class="btn btn-danger-soft btn-xs" style="height:40px;padding:0;" data-rm-line="${idx}" ${lines.length <= 2 ? "disabled" : ""} aria-label="Remove line">&times;</button>
            </div>
            <div class="jv-line-bot">
              ${buildAccountPickerHtml(l, idx)}
              <input type="number" step="any" min="0" inputmode="decimal" class="input jvm-amt" data-idx="${idx}" value="${esc(l.amount)}" placeholder="Amount (₹)" />
            </div>
            <input type="text" class="input jvm-note" data-idx="${idx}" value="${esc(l.lineNote)}" placeholder="Short line note (optional)" style="height:36px;font-size:13px;" />
          </div>`
        )
        .join("");

      wrap.querySelectorAll(".jvm-side").forEach((el) => el.addEventListener("change", (ev) => { lines[+ev.target.dataset.idx].side = ev.target.value; updateBalanceBar(); }));
      wrap.querySelectorAll(".jvm-atype").forEach((el) => el.addEventListener("change", (ev) => {
        const i = +ev.target.dataset.idx;
        const nt = ev.target.value;
        lines[i].accountType = nt;
        lines[i].accountId = nt === "Expense" ? "Other" : "";
        lines[i].accountName = nt === "Expense" ? "Other" : nt === "Cash" ? "Cash" : "";
        renderLines();
      }));
      wrap.querySelectorAll(".jvm-acct-sel").forEach((el) => el.addEventListener("change", (ev) => {
        const i = +ev.target.dataset.idx;
        const opt = ev.target.options[ev.target.selectedIndex];
        lines[i].accountId = ev.target.value;
        lines[i].accountName = (opt && opt.dataset.name) || ev.target.value || "";
      }));
      wrap.querySelectorAll(".jvm-acct-txt").forEach((el) => el.addEventListener("input", (ev) => {
        const i = +ev.target.dataset.idx;
        lines[i].accountName = ev.target.value;
        lines[i].accountId = "";
      }));
      wrap.querySelectorAll(".jvm-amt").forEach((el) => el.addEventListener("input", (ev) => {
        lines[+ev.target.dataset.idx].amount = ev.target.value;
        updateBalanceBar();
      }));
      wrap.querySelectorAll(".jvm-note").forEach((el) => el.addEventListener("input", (ev) => {
        lines[+ev.target.dataset.idx].lineNote = ev.target.value;
      }));
      wrap.querySelectorAll("[data-rm-line]").forEach((el) => el.addEventListener("click", (ev) => {
        if (lines.length <= 2) return;
        lines.splice(+ev.currentTarget.dataset.rmLine, 1);
        renderLines();
      }));
      updateBalanceBar();
    }

    const presetEl = body.querySelector("#jvm-preset");
    if (presetEl) {
      presetEl.addEventListener("change", (ev) => {
        const p = JV_PRESETS.find((x) => x.id === ev.target.value);
        if (!p) return;
        selectedPreset = p.id;
        body.querySelector("#jvm-type").value = p.jvType;
        if (Array.isArray(p.lines)) {
          lines = p.lines.map((ln) => ({ ...ln }));
          renderLines();
        }
      });
    }

    body.querySelector("#jvm-add-line").addEventListener("click", () => {
      lines.push({ side: "Cr", accountType: "Other", accountId: "", accountName: "", amount: "", lineNote: "" });
      renderLines();
    });

    renderLines();

    body.querySelector("#jvm-cancel").addEventListener("click", () => closeModal(false));
    body.querySelector("#jvm-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const narration = body.querySelector("#jvm-narr").value.trim();
      if (!narration) { showToast("Please enter Narration / Reason.", "error"); return; }

      const bal = updateBalanceBar();
      if (!bal.isBalanced) {
        showToast("Journal Voucher must be balanced (Total Debit = Total Credit).", "error");
        return;
      }

      const activeLines = lines
        .map((l) => ({
          side: l.side === "Cr" ? "Cr" : "Dr",
          accountType: l.accountType || "Other",
          accountId: String(l.accountId || "").trim(),
          accountName: String(l.accountName || (l.accountType === "Cash" ? "Cash" : "")).trim(),
          amount: round2(Math.max(0, toNum(l.amount))),
          lineNote: String(l.lineNote || "").trim()
        }))
        .filter((l) => l.amount > 0.004);

      if (activeLines.length < 2) {
        showToast("Enter at least 2 valid lines with amount > 0.", "error");
        return;
      }
      for (const l of activeLines) {
        if ((l.accountType === "Customer" || l.accountType === "Supplier") && !l.accountId) {
          showToast(`Please select a ${l.accountType} for the ${l.side} line.`, "error");
          return;
        }
        if (!l.accountName) {
          showToast(`Please enter an Account Name for the ${l.side} (${l.accountType}) line.`, "error");
          return;
        }
      }

      const payload = {
        VoucherDate: body.querySelector("#jvm-date").value || getTodayISO(),
        JVType: body.querySelector("#jvm-type").value || "Adjustment",
        ReferenceBillNo: body.querySelector("#jvm-ref").value.trim(),
        Narration: narration,
        TotalAmount: bal.dr,
        EntriesJSON: JSON.stringify(activeLines)
      };
      if (isEdit) {
        payload.VoucherID = jv.VoucherID;
        payload.VoucherNo = jv.VoucherNo;
      }

      const btn = body.querySelector("#jvm-save");
      btn.disabled = true; setModalLocked(true); btn.innerHTML = `<span class="spinner"></span> Saving...`;
      try {
        const res = await wsPost("saveJournalVoucher", payload);
        const ret = (res && res.voucher) || (res && res.journalVoucher) || (res && res.data && (res.data.voucher || res.data.journalVoucher)) || null;
        const savedNo = String((isEdit ? jv.VoucherNo : "") || (ret && ret.VoucherNo) || getNextJVPreview());
        const saved = normalizeJV({ ...payload, ...(ret || {}), VoucherID: (ret && ret.VoucherID) || payload.VoucherID || savedNo, VoucherNo: savedNo });
        upsertJVInState(saved);
        if (!isEdit && ws.settings) {
          ws.settings.NextJVNo = Math.max(1, Math.floor(toNum(ws.settings.NextJVNo) || 1)) + 1;
        }
        persistWorkspaceCache();
        setModalLocked(false);
        closeModal(true);
        showToast(`${isEdit ? "JV updated" : "JV saved"}: ${saved.VoucherNo}`, "success");
        if (typeof onSaved === "function") onSaved(saved);
        else renderActiveView();
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        btn.disabled = false; btn.textContent = isEdit ? "Update JV" : "Save JV";
        showToast((err && err.message) || "Failed to save Journal Voucher.", "error");
      }
    });
  }

  async function confirmAndDeleteJV(jv, onDone = null) {
    const ok = await confirmDialog({
      title: `Delete ${jv.VoucherNo || "JV"}?`,
      message: `Remove Journal Voucher ${jv.VoucherNo} (${fmtINR(jv.TotalAmount)})? Customer/Supplier balances and Expense totals will update immediately.`,
      confirmLabel: "Delete JV",
      danger: true
    });
    if (!ok) return;
    try {
      await wsPost("deleteJournalVoucher", { VoucherID: jv.VoucherID });
      ws.journalVouchers = ws.journalVouchers.filter((x) => x.VoucherID !== jv.VoucherID);
      persistWorkspaceCache();
      showToast("Journal Voucher deleted.", "success");
      if (typeof onDone === "function") onDone();
      else renderActiveView();
    } catch (err) {
      if (err && err.isAuthLock) return;
      showToast((err && err.message) || "Failed to delete JV.", "error");
    }
  }

  /* ---------------------------------------------------------
     MODALS: PARTY, RECEIVE PAYMENT, SETTINGS (PER MODE)
     --------------------------------------------------------- */
  function openPartyFormModal(existingParty = null, onSaved = null) {
    const gst = isGSTMode();
    const isEdit = Boolean(existingParty);
    const p = existingParty || {};
    const selState = gst ? resolveStateCode(p.StateCode, p.State) : "";

    const body = openModal({
      title: isEdit ? "Edit Party" : "Add New Party",
      bodyHtml: `
        <form id="pf-form" class="form-grid" novalidate>
          <div class="form-field">
            <label for="pf-name">Party / Customer Name *</label>
            <input id="pf-name" type="text" class="input" value="${esc(p.Name || "")}" placeholder="e.g. Verma Hardware" required />
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="pf-phone">Phone Number</label>
              <input id="pf-phone" type="tel" class="input" value="${esc(p.Phone || "")}" placeholder="10-digit mobile" />
            </div>
            <div class="form-field">
              <label for="pf-opening">Opening Balance (₹)</label>
              <input id="pf-opening" type="number" step="any" class="input" value="${esc(p.OpeningBalance ?? 0)}" />
            </div>
          </div>
          <div class="form-field">
            <label for="pf-address">Address</label>
            <textarea id="pf-address" class="textarea" placeholder="Shop/street, city">${esc(p.Address || "")}</textarea>
          </div>
          ${
            gst
              ? `
            <div class="form-row-2">
              <div class="form-field">
                <label for="pf-gstin">GSTIN</label>
                <input id="pf-gstin" type="text" class="input" maxlength="15" style="text-transform:uppercase;" value="${esc(p.GSTIN || "")}" placeholder="08ABCDE1234F1Z5" />
              </div>
              <div class="form-field">
                <label for="pf-state">State &amp; Code</label>
                <select id="pf-state" class="select">
                  <option value="">Select State</option>
                  ${INDIAN_STATES.map((s) => `<option value="${s.code}" data-state-name="${esc(s.name)}" ${selState === s.code ? "selected" : ""}>${s.code} - ${esc(s.name)}</option>`).join("")}
                </select>
              </div>
            </div>`
              : ""
          }
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="pf-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="pf-save">${isEdit ? "Update Party" : "Save Party"}</button>
          </div>
        </form>
      `
    });

    body.querySelector("#pf-cancel").addEventListener("click", () => closeModal(false));
    body.querySelector("#pf-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = body.querySelector("#pf-name").value.trim();
      if (!name) {
        showToast("Party name is required.", "error");
        return;
      }
      const data = {
        Name: name,
        Phone: body.querySelector("#pf-phone").value.trim(),
        Address: body.querySelector("#pf-address").value.trim(),
        OpeningBalance: round2(body.querySelector("#pf-opening").value)
      };
      if (isEdit) data.PartyID = p.PartyID;
      if (gst) {
        const stSel = body.querySelector("#pf-state");
        const opt = stSel.options[stSel.selectedIndex];
        data.GSTIN = body.querySelector("#pf-gstin").value.trim().toUpperCase();
        data.StateCode = stSel.value || "";
        data.State = opt && opt.dataset.stateName ? opt.dataset.stateName : "";
      }

      const btn = body.querySelector("#pf-save");
      btn.disabled = true;
      setModalLocked(true);
      btn.innerHTML = `<span class="spinner"></span> Saving...`;

      try {
        const prevIds = new Set(ws.parties.map((x) => x.PartyID));
        const res = await wsPost("saveParty", data);
        await syncData({ silent: true });

        let saved = null;
        if (isEdit) {
          saved = findPartyById(p.PartyID);
        } else {
          const retId = normId(res.PartyID || (res.party && res.party.PartyID) || (res.data && res.data.PartyID));
          saved = (retId && findPartyById(retId)) || ws.parties.find((x) => !prevIds.has(x.PartyID) && x.Name === data.Name);
        }
        setModalLocked(false);
        closeModal(true);
        showToast(isEdit ? "Party updated!" : "Party added!", "success");
        if (typeof onSaved === "function") onSaved(saved);
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        btn.disabled = false;
        btn.textContent = isEdit ? "Update Party" : "Save Party";
        showToast((err && err.message) || "Failed to save party.", "error");
      }
    });
  }

  function openReceivePaymentModal(preselectedParty = null, onSaved = null, options = {}) {
    const editingPayment = options && options.editingPayment ? options.editingPayment : null;
    const isEdit = Boolean(editingPayment);
    const scrollToBills = Boolean(options && options.scrollToBills);

    if (ws.parties.length === 0) {
      showToast("Add a party first before recording a payment.", "warning");
      return;
    }

    const outMap = getPartyOutstandingMap();
    const excludePaymentId = isEdit ? editingPayment.PaymentID : null;

    let selectedPartyId = isEdit
      ? normId(editingPayment.PartyID)
      : preselectedParty
      ? normId(preselectedParty.PartyID)
      : "";
    const selectedAdvanceIds = new Set();
    const billAdjustments = new Map(); // billId -> numeric amount

    // Pre-fill existing bill adjustments when editing a payment
    if (isEdit) {
      getEffectiveAllocations(editingPayment).forEach((a) => {
        const matched = ws.bills.find(
          (b) =>
            (a.billId && b.BillID === a.billId) ||
            (a.billNo && String(b.BillNo || "").toLowerCase() === a.billNo.toLowerCase())
        );
        const key = (matched && matched.BillID) || a.billId;
        if (key && a.amount > 0.004) {
          billAdjustments.set(key, round2(a.amount));
        }
      });
    }

    const body = openModal({
      title: isEdit ? "Edit Payment" : "Receive Payment",
      bodyHtml: `
        <form id="pay-form" class="form-grid" novalidate>
          <div class="form-field">
            <label for="pay-party">Party *</label>
            <select id="pay-party" class="select" required ${isEdit ? "disabled" : ""}>
              <option value="">Select Party</option>
              ${ws.parties
                .map((p) => {
                  const due = (outMap.get(p.PartyID) || { outstanding: 0 }).outstanding;
                  return `<option value="${esc(p.PartyID)}" ${p.PartyID === selectedPartyId ? "selected" : ""}>${esc(p.Name)} (${due > 0.01 ? `Due: ${fmtINR(due)}` : due < -0.01 ? `Adv: ${fmtINR(Math.abs(due))}` : "Settled"})</option>`;
                })
                .join("")}
            </select>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="pay-amount">Amount Received (₹) *</label>
              <input id="pay-amount" type="number" step="any" min="0" class="input" placeholder="0.00" value="${isEdit ? esc(editingPayment.Amount) : ""}" />
            </div>
            <div class="form-field">
              <label for="pay-date">Date *</label>
              <input id="pay-date" type="date" class="input" value="${isEdit ? esc(editingPayment.PaymentDate || getTodayISO()) : getTodayISO()}" required />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="pay-mode">Payment Mode</label>
              <select id="pay-mode" class="select">
                ${["Cash", "UPI", "Bank", "Cheque"]
                  .map((m) => `<option value="${m}" ${isEdit && editingPayment.Mode === m ? "selected" : ""}>${m}</option>`)
                  .join("")}
              </select>
            </div>
            <div class="form-field">
              <label for="pay-ref">Ref Bill No <span class="label-hint">(optional)</span></label>
              <input id="pay-ref" type="text" class="input" placeholder="Leave blank if adjusting below" value="${isEdit ? esc(editingPayment.ReferenceBillNo || "") : ""}" />
            </div>
          </div>
          <div class="form-field">
            <label for="pay-note">Note <span class="label-hint">(optional)</span></label>
            <input id="pay-note" type="text" class="input" placeholder="e.g. Paid via GPay / Advance" value="${isEdit ? esc(editingPayment.Note || "") : ""}" />
          </div>

          <!-- Dynamic Section A: Unadjusted Advance Available -->
          <div id="pay-advance-container" class="hidden"></div>

          <!-- Dynamic Section B: Adjust Against Pending Bills -->
          <div id="pay-bills-container" class="hidden"></div>

          <div id="pay-error" class="form-alert form-alert-error hidden"></div>

          <div class="pay-summary-sticky">
            <div class="pay-sum-grid" id="pay-summary-grid"></div>
            <div style="display:flex;justify-content:flex-end;gap:10px;">
              <button type="button" class="btn btn-secondary" id="pay-cancel">Cancel</button>
              <button type="submit" class="btn btn-emerald" id="pay-save">${isEdit ? "Update Payment" : "Save Payment"}</button>
            </div>
          </div>
        </form>
      `
    });

    const partySel = body.querySelector("#pay-party");
    const amtInp = body.querySelector("#pay-amount");
    const advContainer = body.querySelector("#pay-advance-container");
    const billsContainer = body.querySelector("#pay-bills-container");
    const errEl = body.querySelector("#pay-error");
    const sumGrid = body.querySelector("#pay-summary-grid");

    function getAvailableAdvancesForParty() {
      if (isEdit || !selectedPartyId) return [];
      return ws.payments
        .filter((p) => p.PartyID === selectedPartyId && getPaymentUnadjusted(p) > 0.01)
        .sort((a, b) => String(a.PaymentDate).localeCompare(String(b.PaymentDate)));
    }

    function getAdjustableBillsForParty() {
      if (!selectedPartyId) return [];
      return ws.bills
        .filter((b) => {
          if (b.PartyID !== selectedPartyId) return false;
          const sum = getBillPaymentSummary(b, excludePaymentId);
          return sum.balanceDue > 0.01 || billAdjustments.has(b.BillID);
        })
        .map((b) => ({
          bill: b,
          due: getBillPaymentSummary(b, excludePaymentId).balanceDue
        }))
        .sort((a, b) => {
          const dCmp = String(a.bill.BillDate).localeCompare(String(b.bill.BillDate));
          if (dCmp !== 0) return dCmp;
          return String(a.bill.BillNo || "").localeCompare(String(b.bill.BillNo || ""));
        });
    }

    function computePoolAndTotals() {
      const newPay = Math.max(0, round2(amtInp.value));
      let advPool = 0;
      getAvailableAdvancesForParty().forEach((adv) => {
        if (selectedAdvanceIds.has(adv.PaymentID)) {
          advPool = round2(advPool + getPaymentUnadjusted(adv));
        }
      });
      const totalPool = round2(newPay + advPool);
      let adjustedTotal = 0;
      billAdjustments.forEach((v) => {
        if (toNum(v) > 0.004) adjustedTotal = round2(adjustedTotal + toNum(v));
      });
      const remaining = round2(totalPool - adjustedTotal);
      return { newPay, advPool, totalPool, adjustedTotal, remaining };
    }

    function renderSummary() {
      const t = computePoolAndTotals();
      const remClass = t.remaining < -0.005 ? "text-red" : t.remaining > 0.005 ? "text-gst" : "text-green";
      sumGrid.innerHTML = `
        <span>New Payment: <strong>${esc(fmtINR(t.newPay))}</strong></span>
        ${t.advPool > 0.005 ? `<span>From Advance: <strong class="text-green">${esc(fmtINR(t.advPool))}</strong></span>` : ""}
        <span>Total Pool: <strong>${esc(fmtINR(t.totalPool))}</strong></span>
        <span>Adjusted to Bills: <strong>${esc(fmtINR(t.adjustedTotal))}</strong></span>
        <span>Remaining as Advance: <strong class="${remClass}">${esc(fmtINR(Math.abs(t.remaining)))}${t.remaining < -0.005 ? " (Over)" : ""}</strong></span>
      `;
    }

    function renderDynamicSections() {
      errEl.classList.add("hidden");
      const advances = getAvailableAdvancesForParty();
      if (advances.length === 0) {
        advContainer.innerHTML = "";
        advContainer.classList.add("hidden");
      } else {
        const totalAvailAdv = round2(advances.reduce((s, p) => s + getPaymentUnadjusted(p), 0));
        advContainer.classList.remove("hidden");
        advContainer.innerHTML = `
          <div class="pay-section-box adv-box">
            <div class="pay-section-head">
              <span>Previous Advance Available: ${esc(fmtINR(totalAvailAdv))}</span>
              <span style="font-size:11.5px;font-weight:600;">Check to apply</span>
            </div>
            <div class="pay-section-body">
              ${advances
                .map((p) => {
                  const avail = getPaymentUnadjusted(p);
                  const checked = selectedAdvanceIds.has(p.PaymentID);
                  return `
                    <div class="adv-row-card ${checked ? "checked" : ""}">
                      <div class="adv-row-top">
                        <label class="pay-check-label">
                          <input type="checkbox" data-adv-check="${esc(p.PaymentID)}" ${checked ? "checked" : ""} />
                          <div>
                            <strong>${esc(fmtDate(p.PaymentDate))} · ${esc(p.Mode)}</strong>
                            <div class="text-muted" style="font-size:11.5px;">Total ${esc(fmtINR(p.Amount))}${p.Note ? ` · ${esc(p.Note)}` : ""}</div>
                          </div>
                        </label>
                        <div style="text-align:right;font-size:12px;">
                          <div style="color:#065F46;font-weight:800;">Avail: ${esc(fmtINR(avail))}</div>
                          <div style="color:#1D4ED8;font-weight:600;">Use Advance</div>
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
        `;
        advContainer.querySelectorAll("[data-adv-check]").forEach((chk) => {
          chk.addEventListener("change", () => {
            const id = chk.dataset.advCheck;
            if (chk.checked) selectedAdvanceIds.add(id);
            else selectedAdvanceIds.delete(id);
            chk.closest(".adv-row-card").classList.toggle("checked", chk.checked);
            renderSummary();
          });
        });
      }

      const adjBills = getAdjustableBillsForParty();
      if (!selectedPartyId || adjBills.length === 0) {
        billsContainer.innerHTML = selectedPartyId
          ? `<div class="pay-section-box"><div class="pay-section-head"><span>Adjust Against Pending Bills (Optional)</span><span class="text-muted" style="font-weight:500;">No pending bills</span></div></div>`
          : "";
        billsContainer.classList.toggle("hidden", !selectedPartyId);
      } else {
        billsContainer.classList.remove("hidden");
        billsContainer.innerHTML = `
          <div class="pay-section-box" id="pay-bills-box">
            <div class="pay-section-head">
              <span>Adjust Against Pending Bills (Optional)</span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-outline-blue btn-xs" id="pay-auto-adj">Auto-Adjust (Oldest First)</button>
                <button type="button" class="btn btn-secondary btn-xs" id="pay-clear-adj">Clear</button>
              </div>
            </div>
            <div class="pay-section-body">
              ${adjBills
                .map(({ bill, due }) => {
                  const val = billAdjustments.has(bill.BillID) ? round2(billAdjustments.get(bill.BillID)) : 0;
                  const checked = billAdjustments.has(bill.BillID) && val > 0;
                  const cnAmt = getCreditNoteTotalForBill(bill);
                  return `
                    <div class="adj-bill-card ${checked ? "checked" : ""}" data-bill-card="${esc(bill.BillID)}">
                      <div class="adj-bill-top">
                        <label class="pay-check-label">
                          <input type="checkbox" data-bill-chk="${esc(bill.BillID)}" data-bill-due="${due}" ${checked ? "checked" : ""} />
                          <div>
                            <strong>${esc(bill.BillNo)}</strong> ${cnAmt > 0.01 ? `<span class="cn-mini-badge">CN: -${esc(fmtINR(cnAmt))}</span>` : ""}
                            <div class="text-muted" style="font-size:11.5px;">${esc(fmtDate(bill.BillDate))}</div>
                          </div>
                        </label>
                        <span class="badge badge-unpaid" style="font-size:11px;">Due: ${esc(fmtINR(due))}</span>
                      </div>
                      <div class="adj-bill-meta">
                        <span>Total: <strong>${esc(fmtINR(bill.GrandTotal))}</strong></span>
                        <div class="adj-input-wrap">
                          <span>Adjust ₹</span>
                          <input type="number" step="any" min="0" max="${due}" data-bill-amt="${esc(bill.BillID)}" data-bill-due="${due}" value="${val > 0 ? val : ""}" placeholder="0.00" ${checked ? "" : "disabled"} />
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
        `;

        billsContainer.querySelector("#pay-auto-adj").addEventListener("click", () => {
          errEl.classList.add("hidden");
          const pool = computePoolAndTotals().totalPool;
          if (pool <= 0.004) {
            errEl.textContent = "Enter Amount Received or check an existing Advance first, then tap Auto-Adjust.";
            errEl.classList.remove("hidden");
            return;
          }
          billAdjustments.clear();
          let rem = pool;
          adjBills.forEach(({ bill, due }) => {
            if (rem <= 0.004 || due <= 0.004) return;
            const take = round2(Math.min(due, rem));
            if (take > 0.004) {
              billAdjustments.set(bill.BillID, take);
              rem = round2(rem - take);
            }
          });
          renderDynamicSections();
        });

        billsContainer.querySelector("#pay-clear-adj").addEventListener("click", () => {
          billAdjustments.clear();
          renderDynamicSections();
        });

        billsContainer.querySelectorAll("[data-bill-chk]").forEach((chk) => {
          chk.addEventListener("change", () => {
            errEl.classList.add("hidden");
            const bid = chk.dataset.billChk;
            const due = round2(chk.dataset.billDue);
            const amtField = billsContainer.querySelector(`[data-bill-amt="${bid}"]`);
            const card = chk.closest(".adj-bill-card");

            if (chk.checked) {
              const t = computePoolAndTotals();
              const others = t.adjustedTotal - toNum(billAdjustments.get(bid) || 0);
              const avail = Math.max(0, round2(t.totalPool - others));
              const fill = round2(Math.min(due, avail));
              billAdjustments.set(bid, fill);
              if (amtField) {
                amtField.disabled = false;
                amtField.value = fill > 0 ? fill : "";
              }
              if (card) card.classList.add("checked");
            } else {
              billAdjustments.delete(bid);
              if (amtField) {
                amtField.disabled = true;
                amtField.value = "";
              }
              if (card) card.classList.remove("checked");
            }
            renderSummary();
          });
        });

        billsContainer.querySelectorAll("[data-bill-amt]").forEach((inp) => {
          inp.addEventListener("input", () => {
            errEl.classList.add("hidden");
            const bid = inp.dataset.billAmt;
            const due = round2(inp.dataset.billDue);
            const t = computePoolAndTotals();
            const others = t.adjustedTotal - toNum(billAdjustments.get(bid) || 0);
            const maxAllowed = Math.max(0, round2(Math.min(due, t.totalPool - others)));
            let entered = Math.max(0, round2(inp.value));
            if (entered > maxAllowed) {
              entered = maxAllowed;
              inp.value = entered > 0 ? entered : "";
            }
            if (entered > 0.004) billAdjustments.set(bid, entered);
            else billAdjustments.delete(bid);
            renderSummary();
          });
        });
      }

      renderSummary();
    }

    partySel.addEventListener("change", () => {
      selectedPartyId = normId(partySel.value);
      selectedAdvanceIds.clear();
      billAdjustments.clear();
      renderDynamicSections();
    });

    amtInp.addEventListener("input", () => {
      errEl.classList.add("hidden");
      renderSummary();
    });

    renderDynamicSections();

    if (scrollToBills) {
      setTimeout(() => {
        const box = body.querySelector("#pay-bills-box");
        if (box) box.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 90);
    }

    body.querySelector("#pay-cancel").addEventListener("click", () => closeModal(false));
    body.querySelector("#pay-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.classList.add("hidden");

      const party = findPartyById(selectedPartyId);
      if (!party) {
        errEl.textContent = "Please select a party.";
        errEl.classList.remove("hidden");
        return;
      }

      const totals = computePoolAndTotals();
      if (totals.adjustedTotal > totals.totalPool + 0.005) {
        errEl.textContent = `Adjusted to Bills (${fmtINR(totals.adjustedTotal)}) exceeds Total Pool (${fmtINR(totals.totalPool)}).`;
        errEl.classList.remove("hidden");
        return;
      }

      if (totals.newPay <= 0.004 && (!isEdit && totals.advPool <= 0.004)) {
        errEl.textContent = "Enter Amount Received or check an existing Advance to apply.";
        errEl.classList.remove("hidden");
        return;
      }
      if (!isEdit && totals.newPay <= 0.004 && totals.adjustedTotal <= 0.004) {
        errEl.textContent = "Select at least one pending bill to adjust using your checked Advance.";
        errEl.classList.remove("hidden");
        return;
      }
      if (isEdit && totals.newPay <= 0.004) {
        errEl.textContent = "Payment amount must be greater than ₹0.";
        errEl.classList.remove("hidden");
        return;
      }

      // Split billAdjustments: consume new payment cash FIRST, then checked old advances
      const newCashAllocations = [];
      const advBuckets = getAvailableAdvancesForParty()
        .filter((p) => selectedAdvanceIds.has(p.PaymentID))
        .map((p) => ({
          PaymentID: p.PaymentID,
          avail: getPaymentUnadjusted(p),
          AddAllocations: []
        }));

      let cashLeft = totals.newPay;
      billAdjustments.forEach((rawAmt, bid) => {
        let amt = round2(rawAmt);
        if (amt <= 0.004) return;
        const b = ws.bills.find((x) => x.BillID === bid);
        const billNo = (b && b.BillNo) || "";

        if (cashLeft > 0.004) {
          const fromCash = round2(Math.min(amt, cashLeft));
          newCashAllocations.push({ billId: bid, billNo, amount: fromCash });
          cashLeft = round2(cashLeft - fromCash);
          amt = round2(amt - fromCash);
        }

        if (amt > 0.004 && !isEdit) {
          for (const bucket of advBuckets) {
            if (amt <= 0.004) break;
            if (bucket.avail <= 0.004) continue;
            const take = round2(Math.min(amt, bucket.avail));
            bucket.AddAllocations.push({ billId: bid, billNo, amount: take });
            bucket.avail = round2(bucket.avail - take);
            amt = round2(amt - take);
          }
        }
      });

      const advanceAdjustments = advBuckets
        .filter((b) => b.AddAllocations.length > 0)
        .map((b) => ({ PaymentID: b.PaymentID, AddAllocations: b.AddAllocations }));

      const refInput = body.querySelector("#pay-ref").value.trim();
      const payload = {
        PaymentDate: body.querySelector("#pay-date").value || getTodayISO(),
        PartyID: party.PartyID,
        PartyName: party.Name,
        Amount: totals.newPay,
        Mode: body.querySelector("#pay-mode").value,
        Note: body.querySelector("#pay-note").value.trim(),
        ReferenceBillNo:
          newCashAllocations.length > 0 ? newCashAllocations[0].billNo : refInput,
        Allocations: newCashAllocations,
        AdvanceAdjustments: advanceAdjustments
      };
      if (isEdit) payload.PaymentID = editingPayment.PaymentID;

      const btn = body.querySelector("#pay-save");
      btn.disabled = true;
      setModalLocked(true);
      btn.innerHTML = `<span class="spinner"></span> ${isEdit ? "Updating..." : "Saving..."}`;

      try {
        const res = await wsPost("savePayment", payload);
        const resData = res && res.data && typeof res.data === "object" ? res.data : res;

        // Immediately apply returned payment, updatedPayments & updatedBills into state + cache
        if (res && res.payment) upsertPaymentInState(res.payment);
        else if (resData && resData.payment) upsertPaymentInState(resData.payment);

        const updPays = (res && res.updatedPayments) || (resData && resData.updatedPayments);
        if (Array.isArray(updPays)) updPays.forEach(upsertPaymentInState);

        const updBills = (res && res.updatedBills) || (resData && resData.updatedBills);
        if (Array.isArray(updBills)) updBills.forEach(upsertBillInState);

        persistWorkspaceCache();
        setModalLocked(false);
        closeModal(true);
        renderActiveView();
        showToast(
          isEdit
            ? "Payment & bill adjustments updated!"
            : totals.newPay > 0
            ? `Payment of ${fmtINR(totals.newPay)} saved!`
            : `Advance of ${fmtINR(totals.adjustedTotal)} adjusted to bills!`,
          "success"
        );
        if (typeof onSaved === "function") onSaved();
        syncData({ silent: true });
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        btn.disabled = false;
        btn.textContent = isEdit ? "Update Payment" : "Save Payment";
        errEl.textContent = (err && err.message) || "Failed to save payment.";
        errEl.classList.remove("hidden");
      }
    });
  }

  function compressLogoFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//i.test(file.type)) {
        reject(new Error("Please select a valid image file (PNG/JPG/WEBP)."));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Unable to read image file."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid or corrupted image file."));
        img.onload = () => {
          const MAX_BYTES_CHARS = 24500; // strictly < 25KB Base64 string for Google Sheets cells
          const tryRender = (maxW, format, quality) => {
            const scale = Math.min(1, maxW / img.width);
            let w = Math.max(1, Math.round(img.width * scale));
            let h = Math.max(1, Math.round(img.height * scale));
            if (h > 160) {
              const hs = 160 / h;
              h = 160;
              w = Math.max(1, Math.round(w * hs));
            }
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            if (format === "image/jpeg") {
              ctx.fillStyle = "#FFFFFF";
              ctx.fillRect(0, 0, w, h);
            }
            ctx.drawImage(img, 0, 0, w, h);
            return canvas.toDataURL(format, quality);
          };

          // Try PNG first if source is PNG to preserve crisp transparent logos
          if (file.type === "image/png") {
            const pngUrl = tryRender(220, "image/png");
            if (pngUrl.length <= MAX_BYTES_CHARS) {
              resolve(pngUrl);
              return;
            }
          }

          // Fallback: progressively compress JPEG until strictly under 25KB
          const widths = [220, 180, 150, 120];
          const qualities = [0.82, 0.7, 0.58, 0.45, 0.32];
          for (const w of widths) {
            for (const q of qualities) {
              const url = tryRender(w, "image/jpeg", q);
              if (url.length <= MAX_BYTES_CHARS) {
                resolve(url);
                return;
              }
            }
          }
          resolve(tryRender(100, "image/jpeg", 0.3));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function openSettingsModal() {
    const gst = isGSTMode();
    const s = ws.settings || {};
    const selState = gst ? resolveStateCode(s.StateCode, s.State) : "";
    let currentLogoDataUrl = String(s.LogoDataURL || "").trim();

    // Parse legacy BankDetails gently if structured fields are blank
    const legacyBank = String(s.BankDetails || "").trim();

    const needsInitialSyncNote = String(s.InitialSyncDone || "").trim().toLowerCase() !== "yes";

    const baseTitle = gst ? "GST Settings" : "Non-GST Settings";
    const sectionTitles = {
      profile: "Business Profile",
      bank: "Bank & UPI QR",
      series: "Bill & Voucher Series",
      inventory: "Inventory & Terms",
      ca: "CA Details & Export",
      security: "Backup & Security"
    };
    const body = openModal({
      title: baseTitle,
      bodyHtml: `
        <form id="st-form" novalidate>
          <div class="st-nav-bar hidden" id="st-sub-nav">
            <button type="button" class="btn btn-secondary btn-sm" id="st-back-menu">&larr; All Settings</button>
            <strong id="st-sec-title" style="font-size:14.5px;color:#0F172A;"></strong>
          </div>

          <div id="st-menu-view">
            ${
              needsInitialSyncNote
                ? `<div class="sync-info-note" style="margin-bottom:10px;">First-time save will auto-copy your Shop Name, Logo, Address, Phone &amp; Bank details to the other mode too. Future edits stay completely separate.</div>`
                : ""
            }
            <div class="st-menu-grid">
              <button type="button" class="st-cat-btn" data-st-open="profile">
                <span class="st-dirty-dot hidden" data-st-dot="profile"></span>
                <span class="st-cat-ico">&#127978;</span>
                <strong>Business Profile</strong>
                <small>Logo, Name, Address, Phone${gst ? ", GSTIN, PAN, State" : ""}</small>
              </button>
              <button type="button" class="st-cat-btn" data-st-open="bank">
                <span class="st-dirty-dot hidden" data-st-dot="bank"></span>
                <span class="st-cat-ico">&#127974;</span>
                <strong>Bank &amp; UPI QR</strong>
                <small>Account, IFSC &amp; UPI ID</small>
              </button>
              <button type="button" class="st-cat-btn" data-st-open="series">
                <span class="st-dirty-dot hidden" data-st-dot="series"></span>
                <span class="st-cat-ico">&#128290;</span>
                <strong>Bill &amp; Voucher Series</strong>
                <small>Invoice, Challan, Note, Pur, EXP, JV</small>
              </button>
              <button type="button" class="st-cat-btn" data-st-open="inventory">
                <span class="st-dirty-dot hidden" data-st-dot="inventory"></span>
                <span class="st-cat-ico">&#128230;</span>
                <strong>Inventory &amp; Terms</strong>
                <small>Stock Toggle &amp; Invoice Terms</small>
              </button>
              ${
                gst
                  ? `<button type="button" class="st-cat-btn" data-st-open="ca">
                      <span class="st-dirty-dot hidden" data-st-dot="ca"></span>
                      <span class="st-cat-ico">&#128196;</span>
                      <strong>CA Details &amp; Export</strong>
                      <small>CA Contact &amp; Send to CA</small>
                    </button>`
                  : ""
              }
              <button type="button" class="st-cat-btn" data-st-open="security">
                <span class="st-cat-ico">&#128274;</span>
                <strong>Backup &amp; Security</strong>
                <small>Backup .json &amp; Password</small>
              </button>
            </div>
          </div>

          <div class="st-panel hidden" data-st-panel="profile">
            <div class="form-field">
              <label>Shop Logo <span class="label-hint">(auto-compressed max 220px, &lt; 25KB)</span></label>
              <div class="logo-upload-box">
                <div class="logo-preview-frame" id="st-logo-preview">
                  ${currentLogoDataUrl ? `<img src="${esc(currentLogoDataUrl)}" alt="Shop Logo" />` : `<span>No Logo</span>`}
                </div>
                <div class="logo-upload-controls">
                  <div class="logo-upload-btns">
                    <label class="btn btn-secondary btn-sm" style="cursor:pointer;margin:0;">
                      Upload Logo
                      <input id="st-logo-input" type="file" accept="image/*" class="hidden" />
                    </label>
                    <button type="button" class="btn btn-danger-soft btn-sm ${currentLogoDataUrl ? "" : "hidden"}" id="st-logo-remove">Remove Logo</button>
                  </div>
                  <span class="logo-meta-note" id="st-logo-meta">${currentLogoDataUrl ? `Saved (${(currentLogoDataUrl.length / 1024).toFixed(1)} KB)` : "PNG or JPG — appears top-right on A4 PDF"}</span>
                </div>
              </div>
            </div>
            <div class="form-field">
              <label for="st-biz">Shop / Business Name *</label>
              <input id="st-biz" type="text" class="input" value="${esc(s.BusinessName || (getAuthSub() || {}).shopName || "")}" required />
            </div>
            <div class="form-field">
              <label for="st-tagline">Tagline / Subtitle <span class="label-hint">(shown in teal invoice ribbon)</span></label>
              <input id="st-tagline" type="text" class="input" value="${esc(s.Tagline || "")}" placeholder="e.g. Wholesale &amp; Retail Cloth Merchants" />
            </div>
            <div class="form-field">
              <label for="st-addr">Business Address</label>
              <textarea id="st-addr" class="textarea">${esc(s.Address || "")}</textarea>
            </div>
            <div class="form-row-2">
              <div class="form-field">
                <label for="st-phone">Phone / Tel</label>
                <input id="st-phone" type="tel" class="input" value="${esc(s.Phone || "")}" />
              </div>
              <div class="form-field">
                <label for="st-email">Email</label>
                <input id="st-email" type="email" class="input" value="${esc(s.Email || "")}" placeholder="shop@email.com" />
              </div>
            </div>
            <div class="form-field">
              <label for="st-website">Website</label>
              <input id="st-website" type="text" class="input" value="${esc(s.Website || "")}" placeholder="www.myshop.com" />
            </div>
            ${(() => {
              const curProf = getActiveCategoryProfile();
              return `
              <div class="st-series-head">Business Category Profile</div>
              <div class="form-field">
                <label for="st-biz-cat">Shop / Business Category</label>
                <select id="st-biz-cat" class="select">
                  ${Object.values(SHOP_CATEGORIES).map((c) => `<option value="${c.code}" ${curProf.code === c.code ? "selected" : ""}>${esc(c.label)}</option>`).join("")}
                </select>
              </div>
              <details class="cat-feat-acc">
                <summary>Customize Category Features</summary>
                <div class="cat-feat-grid">
                  <label class="cat-feat-chk"><input type="checkbox" id="st-feat-sqft" ${curProf.features.sqftCalc ? "checked" : ""} /> SQFT L&times;W Calculator</label>
                  <label class="cat-feat-chk"><input type="checkbox" id="st-feat-saree" ${curProf.features.sareeMeta ? "checked" : ""} /> Design / Color / Cut Fields</label>
                  <label class="cat-feat-chk"><input type="checkbox" id="st-feat-batch" ${curProf.features.batchExpiry ? "checked" : ""} /> MRP / Batch / Expiry</label>
                  <label class="cat-feat-chk"><input type="checkbox" id="st-feat-serial" ${curProf.features.serialWarranty ? "checked" : ""} /> IMEI / Serial &amp; Warranty</label>
                </div>
              </details>`;
            })()}
            ${
              gst
                ? `
              <div class="st-series-head">Tax Registration</div>
              <div class="form-row-2">
                <div class="form-field">
                  <label for="st-gstin">Business GSTIN</label>
                  <input id="st-gstin" type="text" class="input" maxlength="15" style="text-transform:uppercase;" value="${esc(s.GSTIN || "")}" placeholder="08ABCDE1234F1Z5" />
                </div>
                <div class="form-field">
                  <label for="st-pan">PAN Number</label>
                  <input id="st-pan" type="text" class="input" maxlength="10" style="text-transform:uppercase;" value="${esc(s.PAN || "")}" placeholder="ABCDE1234F" />
                </div>
              </div>
              <div class="form-field">
                <label for="st-state">State &amp; GST Code</label>
                <select id="st-state" class="select">
                  <option value="">Select State</option>
                  ${INDIAN_STATES.map((st) => `<option value="${st.code}" data-state-name="${esc(st.name)}" ${selState === st.code ? "selected" : ""}>${st.code} - ${esc(st.name)}</option>`).join("")}
                </select>
              </div>`
                : ""
            }
          </div>

          <div class="st-panel hidden" data-st-panel="bank">
            <div class="form-row-2">
              <div class="form-field">
                <label for="st-bank-name">Bank Name</label>
                <input id="st-bank-name" type="text" class="input" value="${esc(s.BankName || "")}" placeholder="e.g. State Bank of India" />
              </div>
              <div class="form-field">
                <label for="st-bank-branch">Branch</label>
                <input id="st-bank-branch" type="text" class="input" value="${esc(s.BankBranch || "")}" placeholder="e.g. Main Bazar Branch" />
              </div>
            </div>
            <div class="form-row-2">
              <div class="form-field">
                <label for="st-bank-acc">Account Number</label>
                <input id="st-bank-acc" type="text" class="input" value="${esc(s.BankAccount || "")}" placeholder="123456789012" />
              </div>
              <div class="form-field">
                <label for="st-bank-ifsc">IFSC Code</label>
                <input id="st-bank-ifsc" type="text" class="input" style="text-transform:uppercase;" value="${esc(s.BankIFSC || "")}" placeholder="SBIN0001234" />
              </div>
            </div>
            <div class="form-field">
              <label for="st-upi">UPI ID <span class="label-hint">(generates Pay using UPI QR on PDF)</span></label>
              <input id="st-upi" type="text" class="input" value="${esc(s.UPI_ID || "")}" placeholder="shop@okaxis" />
            </div>
          </div>

          <div class="st-panel hidden" data-st-panel="series">
            <div class="st-series-head">Sales Invoice</div>
            <div class="st-series-row">
              <div class="form-field"><label for="st-prefix">Prefix</label><input id="st-prefix" type="text" class="input" value="${esc(s.InvoicePrefix || (gst ? `GST-${new Date().getFullYear()}-` : "BILL-"))}" /></div>
              <div class="form-field"><label for="st-nextno">Next No</label><input id="st-nextno" type="number" min="1" class="input" value="${esc(s.NextInvoiceNo || 1)}" /></div>
            </div>
            <div class="st-series-head">Delivery Challan</div>
            <div class="st-series-row">
              <div class="form-field"><label for="st-ch-prefix">Prefix</label><input id="st-ch-prefix" type="text" class="input" value="${esc(s.ChallanPrefix || (gst ? `CH${String(new Date().getFullYear()).slice(-2)}-` : "CH-"))}" /></div>
              <div class="form-field"><label for="st-ch-next">Next No</label><input id="st-ch-next" type="number" min="1" class="input" value="${esc(s.NextChallanNo || 1)}" /></div>
            </div>
            <div class="st-series-head">Sales Credit / Debit Note</div>
            <div class="st-series-row">
              <div class="form-field"><label for="st-cn-prefix">Credit Note Prefix</label><input id="st-cn-prefix" type="text" class="input" value="${esc(s.CreditNotePrefix || (gst ? `CN${String(new Date().getFullYear()).slice(-2)}-` : "CN-"))}" /></div>
              <div class="form-field"><label for="st-cn-next">Next CN</label><input id="st-cn-next" type="number" min="1" class="input" value="${esc(s.NextCreditNoteNo || 1)}" /></div>
            </div>
            <div class="st-series-row">
              <div class="form-field"><label for="st-dn-prefix">Debit Note Prefix</label><input id="st-dn-prefix" type="text" class="input" value="${esc(s.DebitNotePrefix || (gst ? `DN${String(new Date().getFullYear()).slice(-2)}-` : "DN-"))}" /></div>
              <div class="form-field"><label for="st-dn-next">Next DN</label><input id="st-dn-next" type="number" min="1" class="input" value="${esc(s.NextDebitNoteNo || 1)}" /></div>
            </div>
            <div class="st-series-head">Purchase Bill</div>
            <div class="st-series-row">
              <div class="form-field"><label for="st-pur-prefix">Prefix</label><input id="st-pur-prefix" type="text" class="input" value="${esc(s.PurchasePrefix || (gst ? `PUR${String(new Date().getFullYear()).slice(-2)}-` : "PUR-"))}" /></div>
              <div class="form-field"><label for="st-pur-next">Next No</label><input id="st-pur-next" type="number" min="1" class="input" value="${esc(s.NextPurchaseNo || 1)}" /></div>
            </div>
            <div class="st-series-head">Purchase Return / Charge</div>
            <div class="st-series-row">
              <div class="form-field"><label for="st-pdn-prefix">Return (DN) Prefix</label><input id="st-pdn-prefix" type="text" class="input" value="${esc(s.PurchaseDNPrefix || (gst ? `PRN${String(new Date().getFullYear()).slice(-2)}-` : "PRN-"))}" /></div>
              <div class="form-field"><label for="st-pdn-next">Next No</label><input id="st-pdn-next" type="number" min="1" class="input" value="${esc(s.NextPurchaseDNNo || 1)}" /></div>
            </div>
            <div class="st-series-row">
              <div class="form-field"><label for="st-pcn-prefix">Charge (CN) Prefix</label><input id="st-pcn-prefix" type="text" class="input" value="${esc(s.PurchaseCNPrefix || (gst ? `PCN${String(new Date().getFullYear()).slice(-2)}-` : "PCN-"))}" /></div>
              <div class="form-field"><label for="st-pcn-next">Next No</label><input id="st-pcn-next" type="number" min="1" class="input" value="${esc(s.NextPurchaseCNNo || 1)}" /></div>
            </div>
            <div class="st-series-head">Expense Voucher</div>
            <div class="st-series-row">
              <div class="form-field"><label for="st-exp-prefix">Prefix</label><input id="st-exp-prefix" type="text" class="input" value="${esc(s.ExpensePrefix || (gst ? `EXP${String(new Date().getFullYear()).slice(-2)}-` : "EXP-"))}" /></div>
              <div class="form-field"><label for="st-exp-next">Next No</label><input id="st-exp-next" type="number" min="1" class="input" value="${esc(s.NextExpenseNo || 1)}" /></div>
            </div>
            <div class="st-series-head">Journal Voucher</div>
            <div class="st-series-row">
              <div class="form-field"><label for="st-jv-prefix">Prefix</label><input id="st-jv-prefix" type="text" class="input" value="${esc(s.JVPrefix || (gst ? `JV${String(new Date().getFullYear()).slice(-2)}-` : "JV-"))}" /></div>
              <div class="form-field"><label for="st-jv-next">Next No</label><input id="st-jv-next" type="number" min="1" class="input" value="${esc(s.NextJVNo || 1)}" /></div>
            </div>
          </div>

          <div class="st-panel hidden" data-st-panel="inventory">
            <label class="affects-stock-row" style="background:#F0F9FF;border-color:#BAE6FD;margin-top:0;">
              <input type="checkbox" id="st-track-inv" ${String(s.TrackInventory || "Yes").toLowerCase() !== "no" ? "checked" : ""} />
              <span>
                <strong style="display:block;font-size:13px;">Enable Inventory / Stock Tracking</strong>
                <small style="color:#475569;font-size:11.5px;">Turn OFF if you only want to save Items/Rate List for fast billing without tracking stock quantity.</small>
              </span>
            </label>
            <div class="form-field">
              <label for="st-terms">Terms &amp; Conditions</label>
              <textarea id="st-terms" class="textarea" rows="4" placeholder="Goods once sold will not be taken back.&#10;Subject to local jurisdiction only.">${esc(s.Terms || "")}</textarea>
            </div>
          </div>

          ${
            gst
              ? `<div class="st-panel hidden" data-st-panel="ca">
                  <div class="form-row-2">
                    <div class="form-field">
                      <label for="st-ca-name">CA Name</label>
                      <input id="st-ca-name" type="text" class="input" value="${esc(s.CAName || "")}" placeholder="e.g. CA Rajesh Sharma" />
                    </div>
                    <div class="form-field">
                      <label for="st-ca-phone">CA WhatsApp Number</label>
                      <input id="st-ca-phone" type="tel" class="input" maxlength="10" inputmode="numeric" value="${esc(s.CAPhone || "")}" placeholder="10-digit mobile" />
                    </div>
                  </div>
                  <div class="form-field">
                    <label for="st-ca-email">CA Email</label>
                    <input id="st-ca-email" type="email" class="input" value="${esc(s.CAEmail || "")}" placeholder="ca@firm.com" />
                  </div>
                  <button type="button" class="ca-settings-card-btn" id="st-open-ca">
                    <div>
                      <strong>Open Send to CA</strong>
                      <small>Export strict GST-only Excel (.xlsx) or Summary PDF for your CA</small>
                    </div>
                    <span class="backup-settings-arrow">Open &rarr;</span>
                  </button>
                </div>`
              : ""
          }

          <div class="st-panel hidden" data-st-panel="security">
            <button type="button" class="backup-settings-card-btn" id="st-open-backup">
              <div>
                <strong>Backup &amp; Restore</strong>
                <small>Download or restore your complete GST &amp; Non-GST shop backup (.json)</small>
              </div>
              <span class="backup-settings-arrow">Open &rarr;</span>
            </button>
            <button type="button" class="backup-settings-card-btn" id="st-open-pass">
              <div>
                <strong>Change Password</strong>
                <small>Update your login password for this shop account</small>
              </div>
              <span class="backup-settings-arrow">Open &rarr;</span>
            </button>
          </div>

          <div class="st-sticky-save" id="st-save-bar">
            <button type="button" class="btn btn-secondary" id="st-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="st-save">Save Settings</button>
          </div>
        </form>
      `
    });

    const menuView = body.querySelector("#st-menu-view");
    const subNav = body.querySelector("#st-sub-nav");
    const secTitleEl = body.querySelector("#st-sec-title");
    const saveBar = body.querySelector("#st-save-bar");
    const modalTitleEl = body.closest(".modal-card") ? body.closest(".modal-card").querySelector(".modal-head h3, #modal-title") : null;
    const dirtySections = new Set();

    const markDirty = (sec) => {
      if (!sec || sec === "security") return;
      dirtySections.add(sec);
      const dot = body.querySelector(`[data-st-dot="${sec}"]`);
      if (dot) dot.classList.remove("hidden");
    };

    const showSettingsSection = (sec) => {
      const panels = body.querySelectorAll("[data-st-panel]");
      if (!sec) {
        menuView.classList.remove("hidden");
        subNav.classList.add("hidden");
        panels.forEach((p) => p.classList.add("hidden"));
        saveBar.classList.remove("hidden");
        if (modalTitleEl) modalTitleEl.textContent = baseTitle;
        return;
      }
      menuView.classList.add("hidden");
      subNav.classList.remove("hidden");
      if (secTitleEl) secTitleEl.textContent = sectionTitles[sec] || sec;
      if (modalTitleEl) modalTitleEl.textContent = sectionTitles[sec] || baseTitle;
      panels.forEach((p) => p.classList.toggle("hidden", p.dataset.stPanel !== sec));
      saveBar.classList.toggle("hidden", sec === "security");
    };

    body.querySelectorAll("[data-st-open]").forEach((btn) => {
      btn.addEventListener("click", () => showSettingsSection(btn.dataset.stOpen));
    });
    body.querySelector("#st-back-menu").addEventListener("click", () => showSettingsSection(""));
    body.querySelectorAll("[data-st-panel]").forEach((panel) => {
      const sec = panel.dataset.stPanel;
      panel.addEventListener("input", () => markDirty(sec));
      panel.addEventListener("change", () => markDirty(sec));
    });

    const openCaBtn = body.querySelector("#st-open-ca");
    if (openCaBtn) {
      openCaBtn.addEventListener("click", () => openSendToCAModal());
    }
    const openBkBtn = body.querySelector("#st-open-backup");
    if (openBkBtn) {
      openBkBtn.addEventListener("click", () => openBackupRestoreModal({ initialTab: "backup" }));
    }
    const openPassBtn = body.querySelector("#st-open-pass");
    if (openPassBtn) {
      openPassBtn.addEventListener("click", () => openChangePasswordModal());
    }

    const logoInput = body.querySelector("#st-logo-input");
    const logoPreview = body.querySelector("#st-logo-preview");
    const logoMeta = body.querySelector("#st-logo-meta");
    const logoRemoveBtn = body.querySelector("#st-logo-remove");

    logoInput.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      logoMeta.textContent = "Compressing logo...";
      try {
        const dataUrl = await compressLogoFile(file);
        currentLogoDataUrl = dataUrl;
        markDirty("profile");
        logoPreview.innerHTML = `<img src="${esc(dataUrl)}" alt="Shop Logo" />`;
        logoRemoveBtn.classList.remove("hidden");
        const kb = (dataUrl.length / 1024).toFixed(1);
        logoMeta.textContent = `Ready (${kb} KB) — click Save Settings to store`;
        if (dataUrl.length >= 25000) {
          showToast("Logo is slightly dense; try a simpler PNG/JPG for best results.", "warning");
        }
      } catch (err) {
        logoMeta.textContent = (err && err.message) || "Failed to process image.";
        showToast((err && err.message) || "Failed to process logo.", "error");
      } finally {
        logoInput.value = "";
      }
    });

    logoRemoveBtn.addEventListener("click", () => {
      currentLogoDataUrl = "";
      markDirty("profile");
      logoPreview.innerHTML = `<span>No Logo</span>`;
      logoRemoveBtn.classList.add("hidden");
      logoMeta.textContent = "Logo removed — click Save Settings to apply";
    });

    const stCatSel = body.querySelector("#st-biz-cat");
    if (stCatSel) {
      stCatSel.addEventListener("change", () => {
        const preset = SHOP_CATEGORIES[stCatSel.value] || SHOP_CATEGORIES.GENERAL;
        const f = preset.features;
        body.querySelector("#st-feat-sqft").checked = Boolean(f.sqftCalc);
        body.querySelector("#st-feat-saree").checked = Boolean(f.sareeMeta);
        body.querySelector("#st-feat-batch").checked = Boolean(f.batchExpiry);
        body.querySelector("#st-feat-serial").checked = Boolean(f.serialWarranty);
      });
    }

    body.querySelector("#st-cancel").addEventListener("click", () => closeModal(false));
    body.querySelector("#st-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const bizName = body.querySelector("#st-biz").value.trim();
      if (!bizName) {
        showToast("Business Name is required.", "error");
        return;
      }
      const stSel = gst ? body.querySelector("#st-state") : null;
      const selOpt = stSel ? stSel.options[stSel.selectedIndex] : null;

      const bankName = body.querySelector("#st-bank-name").value.trim();
      const bankBranch = body.querySelector("#st-bank-branch").value.trim();
      const bankAccount = body.querySelector("#st-bank-acc").value.trim();
      const bankIfsc = body.querySelector("#st-bank-ifsc").value.trim().toUpperCase();

      const composedBankSummary = [
        bankName && `Bank: ${bankName}`,
        bankBranch && `Branch: ${bankBranch}`,
        bankAccount && `A/C: ${bankAccount}`,
        bankIfsc && `IFSC: ${bankIfsc}`
      ]
        .filter(Boolean)
        .join("\n");

      const payload = {
        BusinessName: bizName,
        Tagline: body.querySelector("#st-tagline").value.trim(),
        LogoDataURL: currentLogoDataUrl,
        Address: body.querySelector("#st-addr").value.trim(),
        Phone: body.querySelector("#st-phone").value.trim(),
        Email: body.querySelector("#st-email").value.trim(),
        Website: body.querySelector("#st-website").value.trim(),
        BusinessCategory: body.querySelector("#st-biz-cat") ? body.querySelector("#st-biz-cat").value : "GENERAL",
        CategoryConfigJSON: JSON.stringify({
          features: {
            sqftCalc: Boolean(body.querySelector("#st-feat-sqft") && body.querySelector("#st-feat-sqft").checked),
            sareeMeta: Boolean(body.querySelector("#st-feat-saree") && body.querySelector("#st-feat-saree").checked),
            batchExpiry: Boolean(body.querySelector("#st-feat-batch") && body.querySelector("#st-feat-batch").checked),
            serialWarranty: Boolean(body.querySelector("#st-feat-serial") && body.querySelector("#st-feat-serial").checked)
          }
        }),
        GSTIN: gst ? body.querySelector("#st-gstin").value.trim().toUpperCase() : "",
        PAN: gst ? body.querySelector("#st-pan").value.trim().toUpperCase() : "",
        State: gst && selOpt && selOpt.dataset.stateName ? selOpt.dataset.stateName : "",
        StateCode: gst && stSel ? stSel.value || "" : "",
        BankName: bankName,
        BankBranch: bankBranch,
        BankAccount: bankAccount,
        BankIFSC: bankIfsc,
        BankDetails: composedBankSummary || legacyBank,
        UPI_ID: body.querySelector("#st-upi").value.trim(),
        InvoicePrefix: body.querySelector("#st-prefix").value.trim(),
        NextInvoiceNo: Math.max(1, Math.floor(toNum(body.querySelector("#st-nextno").value) || 1)),
        CreditNotePrefix: body.querySelector("#st-cn-prefix").value.trim(),
        NextCreditNoteNo: Math.max(1, Math.floor(toNum(body.querySelector("#st-cn-next").value) || 1)),
        DebitNotePrefix: body.querySelector("#st-dn-prefix").value.trim(),
        NextDebitNoteNo: Math.max(1, Math.floor(toNum(body.querySelector("#st-dn-next").value) || 1)),
        PurchasePrefix: body.querySelector("#st-pur-prefix").value.trim(),
        NextPurchaseNo: Math.max(1, Math.floor(toNum(body.querySelector("#st-pur-next").value) || 1)),
        PurchaseDNPrefix: body.querySelector("#st-pdn-prefix").value.trim(),
        NextPurchaseDNNo: Math.max(1, Math.floor(toNum(body.querySelector("#st-pdn-next").value) || 1)),
        PurchaseCNPrefix: body.querySelector("#st-pcn-prefix").value.trim(),
        NextPurchaseCNNo: Math.max(1, Math.floor(toNum(body.querySelector("#st-pcn-next").value) || 1)),
        ExpensePrefix: body.querySelector("#st-exp-prefix").value.trim(),
        NextExpenseNo: Math.max(1, Math.floor(toNum(body.querySelector("#st-exp-next").value) || 1)),
        JVPrefix: body.querySelector("#st-jv-prefix").value.trim(),
        NextJVNo: Math.max(1, Math.floor(toNum(body.querySelector("#st-jv-next").value) || 1)),
        ChallanPrefix: body.querySelector("#st-ch-prefix").value.trim(),
        NextChallanNo: Math.max(1, Math.floor(toNum(body.querySelector("#st-ch-next").value) || 1)),
        TrackInventory: body.querySelector("#st-track-inv").checked ? "Yes" : "No",
        ...(gst ? {
          CAName: body.querySelector("#st-ca-name").value.trim(),
          CAPhone: body.querySelector("#st-ca-phone").value.replace(/\D/g, "").slice(-10),
          CAEmail: body.querySelector("#st-ca-email").value.trim()
        } : {}),
        Terms: body.querySelector("#st-terms").value.trim()
      };

      const btn = body.querySelector("#st-save");
      btn.disabled = true;
      setModalLocked(true);
      btn.innerHTML = `<span class="spinner"></span> Saving...`;

      try {
        const saveRes = await wsPost("saveSettings", payload);
        const otherMode = gst ? "NonGST" : "GST";
        if (saveRes && (saveRes.syncedOtherMode === true || (saveRes.data && saveRes.data.syncedOtherMode === true))) {
          try {
            localStorage.removeItem(getCacheKey(otherMode));
          } catch (_e) {}
        }
        await syncData({ silent: true });
        // Immediately reflect all newly saved fields locally even if backend sheet lacks new optional columns
        ws.settings = { ...(ws.settings || {}), ...payload };
        persistWorkspaceCache();
        try {
          const curU = getAuthUser();
          if (curU) writeJsonLS(LS_USER, { ...curU, businessCategory: payload.BusinessCategory });
        } catch (_e) {}
        // Update authUser.shopLogo in localStorage & refresh header/launcher/PWA manifest branding
        persistUserShopLogo(currentLogoDataUrl, bizName);
        setModalLocked(false);
        closeModal(true);
        showToast(
          saveRes && saveRes.syncedOtherMode
            ? "Settings saved & synced to both modes!"
            : "Settings saved!",
          "success"
        );
      } catch (err) {
        setModalLocked(false);
        if (err && err.isAuthLock) return;
        btn.disabled = false;
        btn.textContent = "Save Settings";
        showToast((err && err.message) || "Failed to save settings.", "error");
      }
    });
  }

  /* ---------------------------------------------------------
     STRICT GST-ONLY "SEND TO CA" EXPORT (XLSX / CSV / PDF / WHATSAPP)
     NEVER includes Non-GST data, passwords, stock logs, bank/UPI details, or shop logo
     --------------------------------------------------------- */
  const CA_FORBIDDEN_KEY_RE = /^(password|token|authtoken|logodataurl|platformlogodataurl|upi_id|bankaccount|bankifsc|bankname|bankbranch|bankdetails|stockmovements|nongst|_internal|__)/i;

  function sanitizeCARow(row, sections = {}) {
    if (!row || typeof row !== "object") return {};
    const out = {};
    Object.keys(row).forEach((k) => {
      if (CA_FORBIDDEN_KEY_RE.test(k)) return;
      if (!sections.includePartyContact && /^(partyphone|partyaddress|supplierphone|supplieraddress|phone|address)$/i.test(k)) return;
      if (!sections.includeNotes && /^(notes|remarks|internalnotes)$/i.test(k)) return;
      if (!sections.includePaymentStatus && /^(paidamount|paidatcreation|status|balancedue)$/i.test(k)) return;
      if (/^(itemsjson|extrajson)$/i.test(k)) return;
      const val = row[k];
      if (val === undefined || val === null || val === "") return;
      out[k] = typeof val === "object" ? JSON.stringify(val) : val;
    });
    return out;
  }

  function getCAPeriodDates(preset) {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const pad = (n) => String(n).padStart(2, "0");
    const iso = (yr, mo, dy) => {
      const dt = new Date(Date.UTC(yr, mo, dy));
      return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
    };
    if (preset === "this_month") return { fromDate: iso(y, m, 1), toDate: iso(y, m + 1, 0) };
    if (preset === "last_month") return { fromDate: iso(y, m - 1, 1), toDate: iso(y, m, 0) };
    if (preset === "last_quarter") {
      const curQ = Math.floor(m / 3);
      const prevQStartMo = (curQ - 1) * 3;
      return { fromDate: iso(y, prevQStartMo, 1), toDate: iso(y, prevQStartMo + 3, 0) };
    }
    if (preset === "current_fy") {
      const fyStartYr = m >= 3 ? y : y - 1;
      return { fromDate: iso(fyStartYr, 3, 1), toDate: iso(fyStartYr + 1, 2, 31) };
    }
    return { fromDate: iso(y, m - 1, 1), toDate: iso(y, m, 0) };
  }

  function buildCASummarySheetRows(caPackage, fromDate, toDate) {
    const meta = (caPackage && caPackage.meta) || {};
    const sum = (caPackage && caPackage.summary) || {};
    const sB2B = sum.salesB2B || {};
    const sB2C = sum.salesB2C || {};
    const sCN = sum.salesCN || {};
    const sDN = sum.salesDN || {};
    const sPur = sum.purchases || {};
    const sPRN = sum.purchaseReturns || {};
    const sPCN = sum.purchaseCharges || {};
    const n = (v) => round2(toNum(v));
    const outGst = sum.outputGst !== undefined
      ? n(sum.outputGst)
      : round2(n(sB2B.cgst) + n(sB2B.sgst) + n(sB2B.igst) + n(sB2C.cgst) + n(sB2C.sgst) + n(sB2C.igst) - n(sCN.cgst) - n(sCN.sgst) - n(sCN.igst) + n(sDN.cgst) + n(sDN.sgst) + n(sDN.igst));
    const inGst = sum.inputGst !== undefined
      ? n(sum.inputGst)
      : round2(n(sPur.cgst) + n(sPur.sgst) + n(sPur.igst) - n(sPRN.cgst) - n(sPRN.sgst) - n(sPRN.igst) + n(sPCN.cgst) + n(sPCN.sgst) + n(sPCN.igst));
    return [
      { Field: "Business Name", Value: meta.BusinessName || ws.settings.BusinessName || "" },
      { Field: "GSTIN", Value: meta.GSTIN || ws.settings.GSTIN || "" },
      { Field: "PAN", Value: meta.PAN || ws.settings.PAN || "" },
      { Field: "Period From", Value: fromDate || meta.fromDate || "" },
      { Field: "Period To", Value: toDate || meta.toDate || "" },
      { Field: "Sales B2B (Docs / Taxable / Total)", Value: `${sB2B.count || 0} / ${n(sB2B.taxable)} / ${n(sB2B.total)}` },
      { Field: "Sales B2C (Docs / Taxable / Total)", Value: `${sB2C.count || 0} / ${n(sB2C.taxable)} / ${n(sB2C.total)}` },
      { Field: "Sales Credit Notes (-)", Value: `${sCN.count || 0} / ${n(sCN.taxable)} / ${n(sCN.total)}` },
      { Field: "Sales Debit Notes (+)", Value: `${sDN.count || 0} / ${n(sDN.taxable)} / ${n(sDN.total)}` },
      { Field: "Purchases (GSTR-2B Match)", Value: `${sPur.count || 0} / ${n(sPur.taxable)} / ${n(sPur.total)}` },
      { Field: "Purchase Returns / DN (-)", Value: `${sPRN.count || 0} / ${n(sPRN.taxable)} / ${n(sPRN.total)}` },
      { Field: "Purchase Charges / CN (+)", Value: `${sPCN.count || 0} / ${n(sPCN.taxable)} / ${n(sPCN.total)}` },
      { Field: "Est. Output GST", Value: outGst },
      { Field: "Est. Input GST (ITC)", Value: inGst },
      { Field: "Est. Net GST Payable / (ITC)", Value: round2(outGst - inGst) },
      { Field: "Privacy Note", Value: "GST-only export. No Non-GST, passwords, stock logs, bank/UPI details, or shop logo included." },
      { Field: "Verification Note", Value: "Estimate from software records — verify with GSTR-2B before filing" }
    ];
  }

  function downloadCAWorkbook(caPackage, fromDate, toDate, sections = {}) {
    const pkg = caPackage && typeof caPackage === "object" ? caPackage : {};
    const biz = String((pkg.meta && pkg.meta.BusinessName) || ws.settings.BusinessName || "Business").trim();
    const safeBiz = sanitizeBackupFilenamePart(biz);
    const fileBase = `CA_GST_Data_${safeBiz}_${fromDate}_to_${toDate}`;

    const rawSales = Array.isArray(pkg.sales) ? pkg.sales : [];
    const salesB2B = Array.isArray(pkg.salesB2B)
      ? pkg.salesB2B
      : rawSales.filter((r) => String(r.InvoiceType || "").toUpperCase() === "B2B" || (!r.InvoiceType && String(r.PartyGSTIN || "").trim() !== ""));
    const salesB2C = Array.isArray(pkg.salesB2C)
      ? pkg.salesB2C
      : rawSales.filter((r) => String(r.InvoiceType || "").toUpperCase() === "B2C" || (!r.InvoiceType && String(r.PartyGSTIN || "").trim() === ""));

    const sheets = [
      { name: "Summary", rows: buildCASummarySheetRows(pkg, fromDate, toDate) }
    ];
    if (sections.sales) {
      if (salesB2B.length || pkg.salesB2B) sheets.push({ name: "Sales_B2B", rows: salesB2B.map((r) => sanitizeCARow(r, sections)) });
      if (salesB2C.length || pkg.salesB2C) sheets.push({ name: "Sales_B2C", rows: salesB2C.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.includeLineItems && Array.isArray(pkg.salesItems) && pkg.salesItems.length) {
      sheets.push({ name: "Sales_Items", rows: pkg.salesItems.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.hsn && Array.isArray(pkg.hsnSummary)) {
      sheets.push({ name: "HSN_Summary", rows: pkg.hsnSummary.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.salesNotes && Array.isArray(pkg.salesNotes)) {
      sheets.push({ name: "Sales_CN_DN", rows: pkg.salesNotes.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.purchases && Array.isArray(pkg.purchases)) {
      sheets.push({ name: "Purchases", rows: pkg.purchases.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.includeLineItems && Array.isArray(pkg.purchaseItems) && pkg.purchaseItems.length) {
      sheets.push({ name: "Purchase_Items", rows: pkg.purchaseItems.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.purchaseNotes && Array.isArray(pkg.purchaseNotes)) {
      sheets.push({ name: "Purchase_Notes", rows: pkg.purchaseNotes.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.gstExpenses && Array.isArray(pkg.gstExpenses)) {
      sheets.push({ name: "GST_Expenses", rows: pkg.gstExpenses.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.allExpenses && Array.isArray(pkg.expenses)) {
      sheets.push({ name: "Expenses", rows: pkg.expenses.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.jv && Array.isArray(pkg.journalVouchers)) {
      sheets.push({ name: "Journal_Vouchers", rows: pkg.journalVouchers.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.salesPayments && Array.isArray(pkg.salesPayments)) {
      sheets.push({ name: "Sales_Payments", rows: pkg.salesPayments.map((r) => sanitizeCARow(r, sections)) });
    }
    if (sections.purchasePayments && Array.isArray(pkg.purchasePayments)) {
      sheets.push({ name: "Purchase_Payments", rows: pkg.purchasePayments.map((r) => sanitizeCARow(r, sections)) });
    }

    if (window.XLSX && window.XLSX.utils) {
      const wb = window.XLSX.utils.book_new();
      sheets.forEach((sh) => {
        const safeRows = sh.rows.length ? sh.rows : [{ Note: "No records for this period" }];
        const wsObj = window.XLSX.utils.json_to_sheet(safeRows);
        const colKeys = Object.keys(safeRows[0] || {});
        wsObj["!cols"] = colKeys.map((k) => {
          const maxLen = Math.max(
            k.length,
            ...safeRows.slice(0, 200).map((r) => String(r[k] ?? "").length)
          );
          return { wch: Math.min(48, Math.max(12, maxLen + 2)) };
        });
        window.XLSX.utils.book_append_sheet(wb, wsObj, sh.name.slice(0, 31));
      });
      window.XLSX.writeFile(wb, `${fileBase}.xlsx`);
      return { format: "xlsx", fileName: `${fileBase}.xlsx`, sheetCount: sheets.length };
    }

    const escCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csvParts = [];
    sheets.forEach((sh) => {
      csvParts.push(`\n=== ${sh.name} ===`);
      if (!sh.rows.length) { csvParts.push("No records for this period"); return; }
      const keys = Object.keys(sh.rows[0]);
      csvParts.push(keys.map(escCsv).join(","));
      sh.rows.forEach((r) => csvParts.push(keys.map((k) => escCsv(r[k])).join(",")));
    });
    const blob = new Blob([csvParts.join("\n").trim()], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${fileBase}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return { format: "csv", fileName: `${fileBase}.csv`, sheetCount: sheets.length };
  }

  function openSendToCAModal() {
    if (!isGSTMode()) return;
    const initDates = getCAPeriodDates("last_month");
    let activePreset = "last_month";
    let lastPackage = null;

    const body = openModal({
      title: "Send to CA (GST-Only Export)",
      bodyHtml: `
        <form id="ca-form" class="form-grid" onsubmit="return false;" novalidate>
          <div class="ca-privacy-note">
            <span>&#128274;</span>
            <span>Only selected GST data is exported. Non-GST bills, passwords, stock logs, shop logo, bank/UPI details &amp; full backups are NEVER sent.</span>
          </div>

          <div class="ca-preset-strip">
            <button type="button" class="pill-btn" data-ca-preset="this_month">This Month</button>
            <button type="button" class="pill-btn active" data-ca-preset="last_month">Last Month</button>
            <button type="button" class="pill-btn" data-ca-preset="last_quarter">Last Quarter</button>
            <button type="button" class="pill-btn" data-ca-preset="current_fy">Current FY (Apr–Mar)</button>
            <button type="button" class="pill-btn" data-ca-preset="custom">Custom Range</button>
          </div>
          <div class="form-row-2">
            <div class="form-field"><label for="ca-from">From Date</label><input id="ca-from" type="date" class="input" value="${esc(initDates.fromDate)}" required /></div>
            <div class="form-field"><label for="ca-to">To Date</label><input id="ca-to" type="date" class="input" value="${esc(initDates.toDate)}" required /></div>
          </div>

          <div class="ca-group-box">
            <div class="ca-group-title">Standard Monthly GST Return (Default ON)</div>
            <label class="ca-chk-row"><input type="checkbox" id="ca-sec-sales" checked /><span>Sales Register (B2B &amp; B2C)</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-sec-hsn" checked /><span>HSN-wise Sales Summary</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-sec-snotes" checked /><span>Sales Credit / Debit Notes (CDNR)</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-sec-pur" checked /><span>Purchase Register (for GSTR-2B Match / ITC)</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-sec-pnotes" checked /><span>Purchase Return / Notes</span></label>
          </div>

          <div class="ca-group-box">
            <div class="ca-group-title">Optional Accounting Data (Default OFF)</div>
            <label class="ca-chk-row"><input type="checkbox" id="ca-sec-gexp" /><span>GST Expenses (Only rows with GST &gt; 0)</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-sec-aexp" /><span>All Expenses (for Full Accounting)</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-sec-jv" /><span>Journal Vouchers (JV)</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-sec-spay" /><span>Sales Payments Received</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-sec-ppay" /><span>Supplier Payments Made</span></label>
          </div>

          <div class="ca-group-box">
            <div class="ca-group-title">Privacy Controls (Default OFF)</div>
            <label class="ca-chk-row"><input type="checkbox" id="ca-priv-contact" /><span>Include Party Phone &amp; Address</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-priv-items" /><span>Include Item-wise Line Details</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-priv-paystat" /><span>Include Payment Status / Paid Amount on Bills</span></label>
            <label class="ca-chk-row"><input type="checkbox" id="ca-priv-notes" /><span>Include Internal Bill Remarks / Notes</span></label>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;">
            <button type="button" class="btn btn-primary btn-block" id="ca-xlsx-btn">Download CA Excel (.xlsx)</button>
            <button type="button" class="btn btn-secondary btn-block" id="ca-pdf-btn">Download CA Summary PDF</button>
            <button type="button" class="btn btn-whatsapp btn-block" id="ca-wa-btn">Send Summary on WhatsApp</button>
          </div>
        </form>
      `
    });

    const fromInp = body.querySelector("#ca-from");
    const toInp = body.querySelector("#ca-to");
    body.querySelectorAll("[data-ca-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activePreset = btn.dataset.caPreset;
        body.querySelectorAll("[data-ca-preset]").forEach((b) => b.classList.toggle("active", b.dataset.caPreset === activePreset));
        if (activePreset !== "custom") {
          const dt = getCAPeriodDates(activePreset);
          fromInp.value = dt.fromDate;
          toInp.value = dt.toDate;
        }
      });
    });

    const readSections = () => ({
      sales: body.querySelector("#ca-sec-sales").checked,
      hsn: body.querySelector("#ca-sec-hsn").checked,
      salesNotes: body.querySelector("#ca-sec-snotes").checked,
      purchases: body.querySelector("#ca-sec-pur").checked,
      purchaseNotes: body.querySelector("#ca-sec-pnotes").checked,
      gstExpenses: body.querySelector("#ca-sec-gexp").checked,
      allExpenses: body.querySelector("#ca-sec-aexp").checked,
      jv: body.querySelector("#ca-sec-jv").checked,
      salesPayments: body.querySelector("#ca-sec-spay").checked,
      purchasePayments: body.querySelector("#ca-sec-ppay").checked,
      includePartyContact: body.querySelector("#ca-priv-contact").checked,
      includeLineItems: body.querySelector("#ca-priv-items").checked,
      includePaymentStatus: body.querySelector("#ca-priv-paystat").checked,
      includeNotes: body.querySelector("#ca-priv-notes").checked
    });

    const fetchCAPackage = async () => {
      const fromDate = fromInp.value;
      const toDate = toInp.value;
      if (!fromDate || !toDate || fromDate > toDate) {
        throw new Error("Please select a valid From and To date range.");
      }
      const sections = readSections();
      const res = await apiPost("exportCAData", { fromDate, toDate, sections });
      const pkg = (res && res.caPackage) || (res && res.data && res.data.caPackage) || null;
      if (!pkg || typeof pkg !== "object") throw new Error("Server did not return CA export package.");
      lastPackage = { pkg, fromDate, toDate, sections };
      return lastPackage;
    };

    body.querySelector("#ca-xlsx-btn").addEventListener("click", async () => {
      const btn = body.querySelector("#ca-xlsx-btn");
      btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> Preparing Excel...`;
      try {
        const { pkg, fromDate, toDate, sections } = await fetchCAPackage();
        const out = downloadCAWorkbook(pkg, fromDate, toDate, sections);
        showToast(out.format === "xlsx" ? `Downloaded ${out.fileName} (${out.sheetCount} tabs)` : `Offline CSV fallback downloaded: ${out.fileName}`, "success");
      } catch (err) {
        if (err && err.isAuthLock) return;
        showToast((err && err.message) || "Failed to export CA Excel.", "error");
      } finally {
        if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = "Download CA Excel (.xlsx)"; }
      }
    });

    body.querySelector("#ca-pdf-btn").addEventListener("click", async () => {
      const btn = body.querySelector("#ca-pdf-btn");
      btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> Preparing PDF...`;
      try {
        const { pkg } = await fetchCAPackage();
        await window.BillingPDF.downloadCASummaryPDF(pkg, ws.settings, getPlatformConfig());
        showToast("CA Summary PDF downloaded!", "success");
      } catch (err) {
        if (err && err.isAuthLock) return;
        showToast((err && err.message) || "Failed to generate CA Summary PDF.", "error");
      } finally {
        if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = "Download CA Summary PDF"; }
      }
    });

    body.querySelector("#ca-wa-btn").addEventListener("click", () => {
      const fromDate = fromInp.value || "";
      const toDate = toInp.value || "";
      const biz = ws.settings.BusinessName || (getAuthSub() || {}).shopName || "My Shop";
      const gstin = ws.settings.GSTIN || "-";
      const caPhone = String(ws.settings.CAPhone || "").replace(/\D/g, "").slice(-10);

      let salesTotal = 0, purTotal = 0, outGst = 0, inGst = 0;
      if (lastPackage && lastPackage.fromDate === fromDate && lastPackage.toDate === toDate && lastPackage.pkg.summary) {
        const sm = lastPackage.pkg.summary;
        salesTotal = round2(toNum((sm.salesB2B || {}).total) + toNum((sm.salesB2C || {}).total));
        purTotal = round2(toNum((sm.purchases || {}).total));
        outGst = round2(toNum(sm.outputGst));
        inGst = round2(toNum(sm.inputGst));
      } else {
        const inRange = (dStr) => (!fromDate || dStr >= fromDate) && (!toDate || dStr <= toDate);
        const sumTax = (arr) => arr.reduce((a, r) => a + toNum(r.CGST) + toNum(r.SGST) + toNum(r.IGST), 0);
        const fBills = ws.bills.filter((b) => inRange(String(b.BillDate)));
        const fCN = ws.notes.filter((n) => n.NoteType === "Credit" && inRange(String(n.NoteDate)));
        const fDN = ws.notes.filter((n) => n.NoteType === "Debit" && inRange(String(n.NoteDate)));
        const fPur = ws.purchases.filter((p) => inRange(String(p.PurchaseDate)));
        const fPRN = ws.purchaseNotes.filter((n) => n.NoteType === "Debit" && inRange(String(n.NoteDate)));
        const fPCN = ws.purchaseNotes.filter((n) => n.NoteType === "Credit" && inRange(String(n.NoteDate)));
        salesTotal = round2(fBills.reduce((a, b) => a + toNum(b.GrandTotal), 0));
        purTotal = round2(fPur.reduce((a, p) => a + toNum(p.GrandTotal), 0));
        outGst = round2(sumTax(fBills) - sumTax(fCN) + sumTax(fDN));
        inGst = round2(sumTax(fPur) - sumTax(fPRN) + sumTax(fPCN));
      }
      const net = round2(outGst - inGst);
      const msg = `*GST Filing Data — ${biz}*\nGSTIN: ${gstin}\nPeriod: ${fromDate} to ${toDate}\n\nGross Sales: ${fmtINR(salesTotal)}\nPurchases: ${fmtINR(purTotal)}\nEst. Output GST: ${fmtINR(outGst)}\nEst. Input GST (ITC): ${fmtINR(inGst)}\n${net >= 0 ? `Est. Net Payable: ${fmtINR(net)}` : `Est. Excess ITC: ${fmtINR(Math.abs(net))}`}\n\nExcel/PDF file attached below.\n(GST-only summary — please verify with GSTR-2B before filing.)`;
      const url = caPhone.length === 10
        ? `https://wa.me/91${caPhone}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/?text=${encodeURIComponent(msg)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    });
  }

  /* ---------------------------------------------------------
     PRIVATE PER-SHOP BACKUP & RESTORE (GST + NON-GST)
     --------------------------------------------------------- */
  function getLastBackupKey(shopId) {
    return `lastBackup_${String(shopId || "default").trim()}`;
  }

  function clearBothWorkspaceCaches(shopId) {
    const id = String(shopId || "").trim();
    const keys = [getCacheKey("GST"), getCacheKey("NonGST")];
    if (id) {
      keys.push(`${CACHE_PREFIX}${id}_GST`, `${CACHE_PREFIX}${id}_NonGST`);
    }
    Array.from(new Set(keys)).forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch (_e) {}
    });
  }

  function countBackupList(val) {
    return Array.isArray(val) ? val.length : 0;
  }

  function extractModeCounts(data, modePrefix) {
    const lowerPrefix = modePrefix.toLowerCase();
    const nested =
      data[modePrefix] ||
      data[lowerPrefix] ||
      (modePrefix === "NonGST" ? data.nonGst || data.nonGST || data.nongst : null) ||
      null;
    const pick = (keyName) => {
      if (nested && typeof nested === "object") {
        const lowerKey = keyName.toLowerCase();
        if (Array.isArray(nested[keyName])) return nested[keyName].length;
        if (Array.isArray(nested[lowerKey])) return nested[lowerKey].length;
        const nHit = Object.keys(nested).find((k) => k.toLowerCase() === lowerKey);
        if (nHit && Array.isArray(nested[nHit])) return nested[nHit].length;
      }
      const flatKey = `${modePrefix}_${keyName}`;
      if (Array.isArray(data[flatKey])) return data[flatKey].length;
      const hitKey = Object.keys(data).find((k) => k.toLowerCase() === flatKey.toLowerCase());
      if (hitKey && Array.isArray(data[hitKey])) return data[hitKey].length;
      return 0;
    };
    return {
      parties: pick("Parties"),
      bills: pick("Bills"),
      payments: pick("Payments"),
      notes: pick("Notes"),
      suppliers: pick("Suppliers"),
      purchases: pick("Purchases"),
      purchasePayments: pick("PurchasePayments"),
      purchaseNotes: pick("PurchaseNotes"),
      expenses: pick("Expenses"),
      journalVouchers: pick("JournalVouchers"),
      items: pick("Items"),
      stockMovements: pick("StockMovements")
    };
  }

  function inspectBackupJson(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { valid: false, error: "Invalid backup file format (expected a JSON object)." };
    }
    if (parsed.app !== "SmartBillSaaS") {
      return {
        valid: false,
        error: "Invalid backup file. This file was not exported from Smart Bill SaaS."
      };
    }
    if (!parsed.data || typeof parsed.data !== "object" || Array.isArray(parsed.data)) {
      return { valid: false, error: "Invalid backup file: missing shop data section." };
    }
    const gst = extractModeCounts(parsed.data, "GST");
    const nonGst = extractModeCounts(parsed.data, "NonGST");
    return {
      valid: true,
      shopId: String(parsed.shopId || parsed.ShopID || "").trim(),
      shopName: String(parsed.shopName || parsed.ShopName || "").trim(),
      exportedAt: String(parsed.exportedAt || parsed.createdAt || "").trim(),
      gst,
      nonGst,
      totalParties: gst.parties + nonGst.parties,
      totalBills: gst.bills + nonGst.bills,
      totalPayments: gst.payments + nonGst.payments,
      totalNotes: gst.notes + nonGst.notes,
      totalSuppliers: gst.suppliers + nonGst.suppliers,
      totalPurchases: gst.purchases + nonGst.purchases,
      totalPurchasePayments: gst.purchasePayments + nonGst.purchasePayments,
      totalPurchaseNotes: gst.purchaseNotes + nonGst.purchaseNotes,
      totalExpenses: gst.expenses + nonGst.expenses,
      totalJournalVouchers: gst.journalVouchers + nonGst.journalVouchers,
      totalItems: gst.items + nonGst.items,
      totalStockMovements: gst.stockMovements + nonGst.stockMovements
    };
  }

  function fmtBackupDateTime(val) {
    if (!val) return "Not specified";
    const dt = new Date(val);
    if (Number.isNaN(dt.getTime())) return String(val);
    return dt.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function renderBackupPreviewHtml(info) {
    if (!info || !info.valid) return "";
    return `
      <div class="backup-preview-card">
        <div class="backup-preview-head">
          <div>
            <strong>${esc(info.shopName || "Unnamed Shop")}</strong>
            <div style="font-size:11.5px;color:#64748B;">Shop ID: <strong>${esc(info.shopId || "—")}</strong></div>
          </div>
          <span>${esc(fmtBackupDateTime(info.exportedAt))}</span>
        </div>
        <div class="backup-preview-body">
          <div class="backup-mode-grid">
            <div class="backup-mode-box gst">
              <div class="backup-mode-label">GST Data</div>
              <div class="backup-counts-list">
                <span>Parties: <strong>${info.gst.parties}</strong></span>
                <span>Bills: <strong>${info.gst.bills}</strong></span>
                <span>Payments: <strong>${info.gst.payments}</strong></span>
                <span>Notes: <strong>${info.gst.notes}</strong></span>
                <span>Suppliers: <strong>${info.gst.suppliers || 0}</strong></span>
                <span>Purchases: <strong>${info.gst.purchases || 0}</strong></span>
                <span>Pur. Pay: <strong>${info.gst.purchasePayments || 0}</strong></span>
                <span>Pur. Notes: <strong>${info.gst.purchaseNotes || 0}</strong></span>
                <span>Expenses: <strong>${info.gst.expenses || 0}</strong></span>
                <span>JV: <strong>${info.gst.journalVouchers || 0}</strong></span>
                <span>Items: <strong>${info.gst.items || 0}</strong></span>
                <span>Stock Logs: <strong>${info.gst.stockMovements || 0}</strong></span>
              </div>
            </div>
            <div class="backup-mode-box nongst">
              <div class="backup-mode-label">Non-GST Data</div>
              <div class="backup-counts-list">
                <span>Parties: <strong>${info.nonGst.parties}</strong></span>
                <span>Bills: <strong>${info.nonGst.bills}</strong></span>
                <span>Payments: <strong>${info.nonGst.payments}</strong></span>
                <span>Notes: <strong>${info.nonGst.notes}</strong></span>
                <span>Suppliers: <strong>${info.nonGst.suppliers || 0}</strong></span>
                <span>Purchases: <strong>${info.nonGst.purchases || 0}</strong></span>
                <span>Pur. Pay: <strong>${info.nonGst.purchasePayments || 0}</strong></span>
                <span>Pur. Notes: <strong>${info.nonGst.purchaseNotes || 0}</strong></span>
                <span>Expenses: <strong>${info.nonGst.expenses || 0}</strong></span>
                <span>JV: <strong>${info.nonGst.journalVouchers || 0}</strong></span>
                <span>Items: <strong>${info.nonGst.items || 0}</strong></span>
                <span>Stock Logs: <strong>${info.nonGst.stockMovements || 0}</strong></span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function sanitizeBackupFilenamePart(str) {
    return String(str || "Shop")
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "Shop";
  }

  function openBackupRestoreModal({ initialTab = "backup" } = {}) {
    const user = getAuthUser() || {};
    const sub = getAuthSub() || {};
    const currentShopId = String(sub.shopId || user.shopId || "").trim();
    const currentShopName = String(sub.shopName || user.shopName || "My Shop").trim();
    const lastKey = getLastBackupKey(currentShopId);

    let activeTab = initialTab === "restore" ? "restore" : "backup";
    let parsedBackup = null;
    let parsedInfo = null;
    let showConfirm = false;
    let lastExportSummary = null;

    const body = openModal({
      title: "Backup & Restore Data",
      bodyHtml: `<div id="bk-root"></div>`
    });

    function renderModalContent() {
      const root = body.querySelector("#bk-root");
      if (!root) return;
      const lastIso = localStorage.getItem(lastKey) || "";
      const lastText = lastIso ? fmtBackupDateTime(lastIso) : "No backup downloaded yet";

      const isMismatch = Boolean(
        parsedInfo && parsedInfo.valid && parsedInfo.shopId !== currentShopId
      );

      root.innerHTML = `
        <div class="backup-tabs" role="tablist">
          <button type="button" class="backup-tab-btn ${activeTab === "backup" ? "active" : ""}" data-bk-tab="backup" role="tab" aria-selected="${activeTab === "backup"}">Download Backup</button>
          <button type="button" class="backup-tab-btn ${activeTab === "restore" ? "active" : ""}" data-bk-tab="restore" role="tab" aria-selected="${activeTab === "restore"}">Restore Data</button>
        </div>

        ${
          activeTab === "backup"
            ? `
          <div class="backup-panel">
            <div class="backup-info-box">
              Downloads only your shop's complete <strong>GST &amp; Non-GST</strong> data (Parties, Bills, Payments, Notes, Purchases, Expenses, Journal Vouchers, Settings &amp; Logo) as a private backup file.
            </div>
            <div class="backup-last-row">
              <span>Last backup downloaded:</span>
              <strong id="bk-last-date">${esc(lastText)}</strong>
            </div>
            <button type="button" class="btn btn-primary btn-block btn-lg" id="bk-download-btn">
              Download Backup File
            </button>
            <div id="bk-export-err" class="form-alert form-alert-error hidden"></div>
            ${
              lastExportSummary
                ? `
              <div class="backup-summary-card">
                <div class="backup-summary-title">Backup downloaded successfully!</div>
                <div class="backup-counts-list">
                  <span>GST Bills: <strong>${lastExportSummary.gst.bills}</strong></span>
                  <span>Non-GST Bills: <strong>${lastExportSummary.nonGst.bills}</strong></span>
                  <span>Parties: <strong>${lastExportSummary.totalParties}</strong></span>
                  <span>Payments: <strong>${lastExportSummary.totalPayments}</strong></span>
                  <span>Notes: <strong>${lastExportSummary.totalNotes}</strong></span>
                  <span>Suppliers: <strong>${lastExportSummary.totalSuppliers || 0}</strong></span>
                  <span>Purchases: <strong>${lastExportSummary.totalPurchases || 0}</strong></span>
                  <span>Pur. Payments: <strong>${lastExportSummary.totalPurchasePayments || 0}</strong></span>
                  <span>Pur. Notes: <strong>${lastExportSummary.totalPurchaseNotes || 0}</strong></span>
                  <span>Expenses: <strong>${lastExportSummary.totalExpenses || 0}</strong></span>
                  <span>JV: <strong>${lastExportSummary.totalJournalVouchers || 0}</strong></span>
                  <span>Items: <strong>${lastExportSummary.totalItems || 0}</strong></span>
                  <span>Stock Logs: <strong>${lastExportSummary.totalStockMovements || 0}</strong></span>
                </div>
              </div>`
                : ""
            }
            <p class="backup-tip">Save this file safely on Google Drive, your phone Downloads, or WhatsApp.</p>
          </div>
        `
            : `
          <div class="backup-panel">
            <label class="backup-file-picker" for="bk-file-input">
              <strong>${parsedInfo && parsedInfo.valid ? "Choose a different .json backup file" : "Select .json Backup File"}</strong>
              <small>Only backups exported for ${esc(currentShopName)} (${esc(currentShopId)}) can be restored</small>
              <input id="bk-file-input" type="file" accept=".json,application/json" class="hidden" />
            </label>

            <div id="bk-file-err" class="form-alert form-alert-error hidden"></div>

            ${parsedInfo && parsedInfo.valid ? renderBackupPreviewHtml(parsedInfo) : ""}

            ${
              isMismatch
                ? `<div class="form-alert form-alert-error" role="alert">This backup belongs to another shop (${esc(parsedInfo.shopName || parsedInfo.shopId)}). You can only restore backups for ${esc(currentShopName)} (${esc(currentShopId)}).</div>`
                : ""
            }

            <div class="backup-warn-box">
              Restoring will replace your shop's current GST &amp; Non-GST records with this backup file. If your Google Sheet was deleted, a new sheet will be created automatically.
            </div>

            ${
              showConfirm && parsedBackup && parsedInfo && parsedInfo.valid && !isMismatch
                ? `
              <div class="backup-confirm-bar">
                <p>Replace all current GST &amp; Non-GST records for ${esc(currentShopName)} with this backup?</p>
                <div class="backup-confirm-actions">
                  <button type="button" class="btn btn-secondary" id="bk-confirm-cancel">Cancel</button>
                  <button type="button" class="btn btn-danger-solid" id="bk-confirm-yes">Yes, Restore Now</button>
                </div>
              </div>`
                : `<button type="button" class="btn btn-danger-solid btn-block btn-lg" id="bk-restore-btn" ${!parsedInfo || !parsedInfo.valid || isMismatch ? "disabled" : ""}>Restore Shop Data</button>`
            }
          </div>
        `
        }
      `;

      root.querySelectorAll("[data-bk-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeTab = btn.dataset.bkTab;
          showConfirm = false;
          renderModalContent();
        });
      });

      const dlBtn = root.querySelector("#bk-download-btn");
      if (dlBtn) {
        dlBtn.addEventListener("click", async () => {
          const errEl = root.querySelector("#bk-export-err");
          if (errEl) errEl.classList.add("hidden");
          dlBtn.disabled = true;
          dlBtn.innerHTML = `<span class="spinner"></span> Preparing Full Backup...`;

          try {
            // Strictly NO mode param — backend exports all 10 tabs of this shop only
            const res = await apiPost("exportBackup", {});
            const backupObj = res.backup || (res.data && res.data.backup) || res.data || null;
            if (!backupObj || typeof backupObj !== "object") {
              throw new Error("Server returned an empty backup payload.");
            }
            const pretty = JSON.stringify(backupObj, null, 2);
            const blob = new Blob([pretty], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const today = getTodayISO();
            const safeShop = sanitizeBackupFilenamePart(backupObj.shopName || currentShopName);
            const safeId = sanitizeBackupFilenamePart(backupObj.shopId || currentShopId || "SHOP");
            const fileName = `Backup_${safeShop}_${safeId}_${today}.json`;

            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);

            const nowIso = new Date().toISOString();
            try {
              localStorage.setItem(lastKey, nowIso);
            } catch (_e) {}

            lastExportSummary = inspectBackupJson(backupObj);
            if (!lastExportSummary.valid) {
              lastExportSummary = {
                valid: true,
                gst: { bills: 0, parties: 0, payments: 0, notes: 0, suppliers: 0, purchases: 0, purchasePayments: 0, purchaseNotes: 0, expenses: 0, journalVouchers: 0, items: 0, stockMovements: 0 },
                nonGst: { bills: 0, parties: 0, payments: 0, notes: 0, suppliers: 0, purchases: 0, purchasePayments: 0, purchaseNotes: 0, expenses: 0, journalVouchers: 0, items: 0, stockMovements: 0 },
                totalParties: 0,
                totalBills: 0,
                totalPayments: 0,
                totalNotes: 0,
                totalSuppliers: 0,
                totalPurchases: 0,
                totalPurchasePayments: 0,
                totalPurchaseNotes: 0,
                totalExpenses: 0,
                totalJournalVouchers: 0,
                totalItems: 0,
                totalStockMovements: 0
              };
            }
            showToast(`Backup downloaded: ${fileName}`, "success");
            renderModalContent();
          } catch (err) {
            if (err && err.isAuthLock) return;
            if (errEl) {
              errEl.textContent = (err && err.message) || "Failed to export backup.";
              errEl.classList.remove("hidden");
            } else {
              showToast((err && err.message) || "Failed to export backup.", "error");
            }
            if (dlBtn.isConnected) {
              dlBtn.disabled = false;
              dlBtn.textContent = "Download Backup File";
            }
          }
        });
      }

      const fileInp = root.querySelector("#bk-file-input");
      if (fileInp) {
        fileInp.addEventListener("change", (e) => {
          const file = e.target.files && e.target.files[0];
          const fileErr = root.querySelector("#bk-file-err");
          if (fileErr) fileErr.classList.add("hidden");
          showConfirm = false;
          if (!file) return;

          const reader = new FileReader();
          reader.onload = () => {
            try {
              const obj = JSON.parse(String(reader.result || ""));
              const info = inspectBackupJson(obj);
              if (!info.valid) {
                parsedBackup = null;
                parsedInfo = null;
                renderModalContent();
                const nextErr = body.querySelector("#bk-file-err");
                if (nextErr) {
                  nextErr.textContent = info.error;
                  nextErr.classList.remove("hidden");
                }
                return;
              }
              parsedBackup = obj;
              parsedInfo = info;
              renderModalContent();
            } catch (_parseErr) {
              parsedBackup = null;
              parsedInfo = null;
              renderModalContent();
              const nextErr = body.querySelector("#bk-file-err");
              if (nextErr) {
                nextErr.textContent = "Could not read JSON file. Please pick a valid Smart Bill backup (.json).";
                nextErr.classList.remove("hidden");
              }
            }
          };
          reader.onerror = () => {
            if (fileErr) {
              fileErr.textContent = "Failed to read the selected file.";
              fileErr.classList.remove("hidden");
            }
          };
          reader.readAsText(file);
        });
      }

      const restoreBtn = root.querySelector("#bk-restore-btn");
      if (restoreBtn) {
        restoreBtn.addEventListener("click", () => {
          if (!parsedBackup || !parsedInfo || !parsedInfo.valid || isMismatch) return;
          showConfirm = true;
          renderModalContent();
        });
      }

      const cancelConfirm = root.querySelector("#bk-confirm-cancel");
      if (cancelConfirm) {
        cancelConfirm.addEventListener("click", () => {
          showConfirm = false;
          renderModalContent();
        });
      }

      const yesConfirm = root.querySelector("#bk-confirm-yes");
      if (yesConfirm) {
        yesConfirm.addEventListener("click", async () => {
          if (!parsedBackup || !parsedInfo || !parsedInfo.valid || isMismatch) return;
          yesConfirm.disabled = true;
          if (cancelConfirm) cancelConfirm.disabled = true;
          setModalLocked(true);
          yesConfirm.innerHTML = `<span class="spinner"></span> Restoring...`;

          try {
            const res = await apiPost("restoreBackup", { backup: parsedBackup });
            clearBothWorkspaceCaches(currentShopId);
            ws.settings = {};
            ws.parties = [];
            ws.bills = [];
            ws.payments = [];
            ws.notes = [];
            ws.suppliers = [];
            ws.purchases = [];
            ws.purchasePayments = [];
            ws.purchaseNotes = [];
            ws.expenses = [];
            ws.journalVouchers = [];
            ws.items = [];
            ws.stockMovements = [];
            ws.hasLoadedOnce = false;

            const returnedLogo =
              res.shopLogo !== undefined
                ? res.shopLogo
                : res.restoreResult && res.restoreResult.shopLogo !== undefined
                ? res.restoreResult.shopLogo
                : undefined;
            if (returnedLogo !== undefined) {
              persistUserShopLogo(returnedLogo, currentShopName);
            }

            const recreated = Boolean(
              res.restoreResult && res.restoreResult.sheetRecreated
            );
            const prevMode = ws.activeMode;
            const wasInApp = getActiveScreenId() === "app-shell" && Boolean(prevMode);

            setModalLocked(false);
            closeModal(true);
            showToast(
              recreated
                ? "New Google Sheet created and all records recovered!"
                : "Shop backup restored successfully!",
              "success"
            );

            if (wasInApp) {
              enterWorkspace(prevMode);
            } else {
              showLauncher();
            }
          } catch (err) {
            setModalLocked(false);
            if (err && err.isAuthLock) return;
            showConfirm = false;
            renderModalContent();
            const nextErr = body.querySelector("#bk-file-err");
            if (nextErr) {
              nextErr.textContent = (err && err.message) || "Failed to restore backup.";
              nextErr.classList.remove("hidden");
            } else {
              showToast((err && err.message) || "Failed to restore backup.", "error");
            }
          }
        });
      }
    }

    renderModalContent();
  }

  /* ---------------------------------------------------------
     GLOBAL EVENTS & INITIALIZATION
     --------------------------------------------------------- */
  function bindStaticEvents() {
    // Hydrate password eye buttons
    document.querySelectorAll(".pwd-toggle").forEach((btn) => {
      if (!btn.innerHTML.trim()) btn.innerHTML = getEyeIconHtml(false);
    });

    // Global outside-click handler to close party search dropdowns without leaking listeners
    document.addEventListener("click", (ev) => {
      if (ev.target.closest(".party-combo")) return;
      ["nb-party-dropdown", "nt-party-dropdown", "pb-supplier-dropdown", "pnt-supplier-dropdown"].forEach((id) => {
        const drop = $(id);
        if (drop && !drop.classList.contains("hidden")) drop.classList.add("hidden");
      });
    });

    // Global delegated password eye toggle
    document.addEventListener("click", (e) => {
      const toggle = e.target.closest("[data-toggle-pwd]");
      if (!toggle) return;
      const input = $(toggle.dataset.togglePwd);
      if (!input) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      toggle.setAttribute("aria-pressed", String(show));
      toggle.setAttribute("aria-label", show ? "Hide password" : "Show password");
      toggle.innerHTML = getEyeIconHtml(show);
    });

    // Auth tabs, pricing plan cards & scroll-to-auth CTAs
    document.querySelectorAll("[data-auth-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.pickPlan) {
          setSignupPlanChoice(btn.dataset.pickPlan);
        }
        switchAuthTab(btn.dataset.authTab);
        if (btn.hasAttribute("data-scroll-auth")) {
          const card = $("auth-card");
          if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    });

    // Signup form 3-pill plan selector
    document.querySelectorAll("[data-signup-plan]").forEach((pill) => {
      pill.addEventListener("click", () => setSignupPlanChoice(pill.dataset.signupPlan));
    });

    // Sanitize signup username & phone live
    $("su-username").addEventListener("input", (e) => {
      const cleaned = e.target.value.toLowerCase().replace(/\s+/g, "");
      if (e.target.value !== cleaned) e.target.value = cleaned;
    });
    $("su-phone").addEventListener("input", (e) => {
      const cleaned = e.target.value.replace(/\D/g, "").slice(0, 10);
      if (e.target.value !== cleaned) e.target.value = cleaned;
    });

    $("login-form").addEventListener("submit", handleLoginSubmit);
    $("signup-form").addEventListener("submit", handleSignupSubmit);

    // PWA Install button (Login page only)
    const loginInstallBtn = $("login-install-btn");
    if (loginInstallBtn) loginInstallBtn.addEventListener("click", openInstallAppModal);

    // Blocked screen actions
    $("blocked-refresh-btn").addEventListener("click", (e) =>
      verifySession({ showFeedback: true, triggerBtn: e.currentTarget })
    );
    $("blocked-logout-btn").addEventListener("click", handleLogout);

    // Sheet missing recovery screen actions
    $("sheet-missing-restore-btn").addEventListener("click", () =>
      openBackupRestoreModal({ initialTab: "restore" })
    );
    $("sheet-missing-logout-btn").addEventListener("click", handleLogout);

    // Renewal screen actions
    $("renewal-back-btn").addEventListener("click", () => {
      if (renewalState.isLocked) return;
      if (renewalState.previousScreen === "app-shell" && ws.activeMode) {
        showScreen("app-shell");
      } else {
        showLauncher();
      }
    });
    $("renewal-logout-btn").addEventListener("click", handleLogout);
    $("plan-card-monthly").addEventListener("click", () => {
      renewalState.selectedPlan = "monthly";
      renderRenewalQrAndLinks();
    });
    $("plan-card-yearly").addEventListener("click", () => {
      renewalState.selectedPlan = "yearly";
      renderRenewalQrAndLinks();
    });
    $("renewal-copy-upi-btn").addEventListener("click", async () => {
      const upi = getPlatformConfig().OwnerUPI;
      if (!upi) {
        showToast("No UPI ID configured yet.", "warning");
        return;
      }
      try {
        await navigator.clipboard.writeText(upi);
        showToast(`UPI ID copied: ${upi}`, "success");
      } catch (_e) {
        const ta = document.createElement("textarea");
        ta.value = upi;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        showToast(`UPI ID copied: ${upi}`, "success");
      }
    });
    $("renewal-refresh-btn").addEventListener("click", (e) =>
      verifySession({ showFeedback: true, triggerBtn: e.currentTarget })
    );

    // Launcher controls
    $("launcher-sub-badge").addEventListener("click", () => {
      if (!isAdminUser()) openRenewalScreen({ isLocked: false });
    });
    $("btn-backup-restore").addEventListener("click", () =>
      openBackupRestoreModal({ initialTab: "backup" })
    );
    $("btn-change-password").addEventListener("click", openChangePasswordModal);
    $("btn-logout").addEventListener("click", handleLogout);
    $("btn-open-admin").addEventListener("click", () => {
      if (window.AdminPanel) window.AdminPanel.open();
    });
    document.querySelectorAll("[data-launch-mode]").forEach((btn) => {
      btn.addEventListener("click", () => enterWorkspace(btn.dataset.launchMode));
    });

    // Billing workspace nav & controls
    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    $("btn-switch-software").addEventListener("click", showLauncher);
    $("sb-switch-btn").addEventListener("click", showLauncher);
    $("btn-sync").addEventListener("click", () => syncData({ silent: false }));
    $("btn-settings").addEventListener("click", openSettingsModal);
    $("sb-settings-btn").addEventListener("click", openSettingsModal);
    $("sb-password-btn").addEventListener("click", openChangePasswordModal);
    $("sb-logout-btn").addEventListener("click", handleLogout);

    // Modal dismiss
    $("modal-close").addEventListener("click", () => closeModal(false));
    $("modal-overlay").addEventListener("click", (e) => {
      if (e.target === $("modal-overlay")) closeModal(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !$("modal-overlay").classList.contains("hidden")) {
        closeModal(false);
      }
    });

    if (typeof window.matchMedia === "function") {
      try {
        const mq = window.matchMedia("(display-mode: standalone)");
        if (mq && typeof mq.addEventListener === "function") {
          mq.addEventListener("change", () => updateInstallButtonVisibility());
        }
      } catch (_e) {}
    }
  }

  function bootstrap() {
    if (!ws.draft) ws.draft = createEmptyDraft("GST");
    if (!ws.purchaseDraft) ws.purchaseDraft = createEmptyPurchaseDraft("GST");
    const bootCfg = getPlatformConfig();
    applyPlatformConfigToUI(bootCfg);
    applyGlobalAppBranding(bootCfg, getAuthUser());
    bindStaticEvents();
    fetchPublicConfig();

    const token = getAuthToken();
    const user = getAuthUser();
    if (token && user) {
      showLauncher();
      verifySession({ showFeedback: false });
    } else {
      showScreen("landing-screen");
    }
    updateInstallButtonVisibility();
  }

  // Expose safe bridge for admin.js
  window.SaaSApp = {
    API_URL,
    getToken: getAuthToken,
    getAuthUser,
    getAuthSub,
    getPlatformConfig,
    setPlatformConfig,
    applyGlobalAppBranding,
    compressPlatformLogoFile,
    renderSquareIconDataUrl,
    apiGet,
    apiPost,
    handleAuthLock,
    showScreen,
    showLauncher,
    showSheetMissingScreen,
    openBackupRestoreModal,
    inspectBackupJson,
    renderBackupPreviewHtml,
    openInstallAppModal,
    isAppInstalled,
    openChangePasswordModal,
    handleLogout,
    openModal,
    closeModal,
    setModalLocked,
    showToast,
    esc,
    fmtDate,
    fmtINR,
    normalizeWhatsAppPhone,
    getEyeIconHtml,
    getStateNameByCode
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})();
