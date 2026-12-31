/* =========================================================
   Smart Bill Pro — Main Multi-Shop SaaS Module (app.js)
   Pure Vanilla JS | Zero Build Tools | Dual Isolated Workspaces
   ========================================================= */
(function () {
  "use strict";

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
     RUNTIME STATE
     --------------------------------------------------------- */
  let uidSeq = 1;
  let deferredInstallPrompt = null;
  let modalLocked = false;
  let modalOnClose = null;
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

  function createEmptyItem(mode) {
    return mode === "GST"
      ? { id: uid(), name: "", hsn: "", qty: "1", unit: "NOS", unitMode: "", customUnit: "", rate: "", discountValue: "", discountType: "%", gstRate: "5" }
      : { id: uid(), name: "", qty: "1", unit: "NOS", unitMode: "", customUnit: "", rate: "", discountValue: "", discountType: "%" };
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
    return `
      <div class="bi-field">
        <label>Unit</label>
        <select class="item-unit" ${fieldAttr}="unitSelect" data-idx="${idx}" aria-label="Unit">
          ${UNIT_PRESETS.map((opt) => `<option value="${opt}" ${u.selectVal === opt ? "selected" : ""}>${opt}</option>`).join("")}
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
      extra: {
        ChallanNo: "",
        ChallanDate: "",
        EWayBillNo: "",
        Transport: "",
        TransportID: ""
      }
    };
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

  const ws = {
    activeMode: null, // strictly "GST" | "NonGST" | null
    currentTab: "dashboard", // "dashboard" | "new-bill" | "note-editor" | "parties" | "ledger" | "bills"
    selectedPartyId: null,
    isLoading: false,
    hasLoadedOnce: false,
    syncError: null,
    settings: {},
    parties: [],
    bills: [],
    payments: [],
    notes: [],
    partySearch: "",
    partyFilter: "all", // "all" | "pending" | "settled"
    billSearch: "",
    billDateFilter: "all", // "all" | "today" | "month" | "custom"
    billCustomDate: "",
    billsViewTab: "invoices", // "invoices" | "notes"
    noteFilter: "all", // "all" | "Credit" | "Debit"
    noteSearch: "",
    draft: createEmptyDraft("GST"),
    noteDraft: null
  };

  const $ = (id) => document.getElementById(id);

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
  let activeManifestBlobUrl = null;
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

  function applyManifestBlob(appName, appShortName, appThemeColor, icon192, icon512) {
    const manifestLink = $("app-manifest");
    const favLink = $("app-favicon");
    const appleLink = $("app-apple-icon");
    const baseUrl = new URL("./", window.location.href).href;

    if (favLink) favLink.setAttribute("href", icon192);
    if (appleLink) appleLink.setAttribute("href", icon192);

    const manifestObj = {
      id: baseUrl,
      name: appName,
      short_name: appShortName,
      start_url: baseUrl,
      scope: baseUrl,
      display: "standalone",
      orientation: "portrait",
      background_color: "#ffffff",
      theme_color: appThemeColor,
      icons: [
        { src: icon192, sizes: "192x192", type: "image/png", purpose: "any maskable" },
        { src: icon512, sizes: "512x512", type: "image/png", purpose: "any maskable" }
      ]
    };

    if (activeManifestBlobUrl) {
      URL.revokeObjectURL(activeManifestBlobUrl);
      activeManifestBlobUrl = null;
    }
    const blob = new Blob([JSON.stringify(manifestObj)], { type: "application/manifest+json" });
    activeManifestBlobUrl = URL.createObjectURL(blob);
    if (manifestLink) manifestLink.setAttribute("href", activeManifestBlobUrl);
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

      // 2. Update Document Head metadata
      document.title = appName;
      const themeMeta = $("meta-theme-color");
      if (themeMeta) themeMeta.setAttribute("content", appThemeColor);
      const appleTitle = $("meta-app-title");
      if (appleTitle) appleTitle.setAttribute("content", appShortName);

      // 3. Cache-keyed dynamic icon & absolute-URL Blob manifest update
      const logoKey = activeLogoSrc
        ? `${activeLogoSrc.length}:${activeLogoSrc.slice(-24)}`
        : "default";
      const iconCacheKey = `${cfg.BrandingUpdatedAt || ""}::${logoKey}`;
      const fullSig = `${iconCacheKey}::${appName}::${appShortName}::${appThemeColor}`;
      if (fullSig === lastBrandingSig) return;
      lastBrandingSig = fullSig;

      const baseUrl = new URL("./", window.location.href).href;
      if (!activeLogoSrc) {
        applyManifestBlob(
          appName,
          appShortName,
          appThemeColor,
          new URL("./icon-192.png", baseUrl).href,
          new URL("./icon-512.png", baseUrl).href
        );
        return;
      }

      const cached = pwaIconCache.get(iconCacheKey);
      if (cached && cached.icon192 && cached.icon512) {
        applyManifestBlob(appName, appShortName, appThemeColor, cached.icon192, cached.icon512);
        return;
      }

      const img = new Image();
      if (/^https?:\/\//i.test(activeLogoSrc)) img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const icon192 = drawSquarePaddedIcon(img, 192);
          const icon512 = drawSquarePaddedIcon(img, 512);
          pwaIconCache.set(iconCacheKey, { icon192, icon512 });
          if (lastBrandingSig === fullSig) {
            applyManifestBlob(appName, appShortName, appThemeColor, icon192, icon512);
          }
        } catch (_e) {
          if (lastBrandingSig === fullSig) {
            applyManifestBlob(
              appName,
              appShortName,
              appThemeColor,
              new URL("./icon-192.png", baseUrl).href,
              new URL("./icon-512.png", baseUrl).href
            );
          }
        }
      };
      img.onerror = () => {
        if (lastBrandingSig === fullSig) {
          applyManifestBlob(
            appName,
            appShortName,
            appThemeColor,
            new URL("./icon-192.png", baseUrl).href,
            new URL("./icon-512.png", baseUrl).href
          );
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
    if (token) localStorage.setItem(LS_TOKEN, String(token).trim());
    const normUser = user ? normalizeAuthUser(user, (getAuthUser() || {}).username) : getAuthUser();
    if (normUser) writeJsonLS(LS_USER, normUser);
    if (sub) writeJsonLS(LS_SUB, normalizeAuthSub(sub, normUser));
    if (platformConfig) setPlatformConfig(platformConfig);
  }

  function clearAuthSession() {
    localStorage.removeItem(LS_TOKEN);
    localStorage.removeItem(LS_USER);
    localStorage.removeItem(LS_SUB);
    ws.activeMode = null;
    ws.parties = [];
    ws.bills = [];
    ws.payments = [];
    ws.notes = [];
    ws.settings = {};
    ws.hasLoadedOnce = false;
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
    updateInstallButtonVisibility();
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

  async function parseApiResponse(res) {
    if (res.status === 401) {
      return { status: "unauthorized", message: "Session expired. Please login again." };
    }
    if (!res.ok) {
      throw new Error(`Server error (HTTP ${res.status}).`);
    }
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (_e) {
      throw new Error("Unexpected response from Google Sheets backend.");
    }
  }

  async function rawPost(payload) {
    const res = await fetch(API_URL, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    return parseApiResponse(res);
  }

  async function apiGet(params = {}, { requiresAuth = true } = {}) {
    const token = getAuthToken();
    if (requiresAuth && !token) {
      handleAuthLock({ status: "unauthorized", message: "Please login to continue." });
      throw makeLockError("unauthorized");
    }
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    if (requiresAuth && token) qs.set("token", token);

    const res = await fetch(`${API_URL}?${qs.toString()}`, { redirect: "follow" });
    const json = await parseApiResponse(res);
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
  }

  async function apiPost(action, data = {}, extra = {}) {
    const token = getAuthToken();
    if (!token) {
      handleAuthLock({ status: "unauthorized", message: "Please login to continue." });
      throw makeLockError("unauthorized");
    }
    const payload = { token, action, data, ...extra };
    const json = await rawPost(payload);
    if (handleAuthLock(json)) {
      throw makeLockError(json.status, json.message);
    }
    if (!json || json.status !== "success") {
      const err = new Error((json && (json.message || json.error)) || "Operation failed.");
      if (json && json.code) err.code = json.code;
      err.payload = json;
      throw err;
    }
    return json;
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
        data: { shopName, ownerName, phone, username, password, planChoice: chosenPlan }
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
      savedAt: Date.now()
    });
  }

  async function syncData({ silent = false } = {}) {
    const reqMode = ws.activeMode;
    if (!reqMode) return;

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
      if (ws.activeMode !== reqMode) return; // Switched workspace mid-flight

      const data = json.data && typeof json.data === "object" ? json.data : json;
      ws.settings = data.settings || json.settings || {};
      ws.parties = (Array.isArray(data.parties) ? data.parties : []).map(normalizeParty);
      ws.bills = (Array.isArray(data.bills) ? data.bills : []).map(normalizeBill);
      ws.payments = (Array.isArray(data.payments) ? data.payments : []).map(normalizePayment);
      ws.notes = (Array.isArray(data.notes) ? data.notes : Array.isArray(json.notes) ? json.notes : []).map(normalizeNote);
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
      if (err && err.isAuthLock) return;
      ws.syncError = (err && err.message) || "Sync failed.";
      setSyncBanner(`Offline / Sync error: ${ws.syncError}`, true, false);
      if (!ws.hasLoadedOnce) renderActiveView();
    } finally {
      ws.isLoading = false;
      if (syncBtn) {
        syncBtn.classList.remove("spinning");
        syncBtn.disabled = false;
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
      ws.settings = {};
      ws.parties = [];
      ws.bills = [];
      ws.payments = [];
      ws.notes = [];
      ws.hasLoadedOnce = false;
      ws.syncError = null;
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
      ws.currentTab === "ledger"
        ? "parties"
        : ws.currentTab === "note-editor"
        ? "bills"
        : ws.currentTab;
    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === navTab);
    });
  }

  function switchTab(tab) {
    ws.currentTab = tab;
    if (tab !== "ledger") ws.selectedPartyId = null;
    updateNavActiveState();
    renderActiveView();
    window.scrollTo({ top: 0, behavior: "instant" });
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
    map.forEach((rec) => {
      rec.outstanding = cleanZero(rec.opening + rec.billed + rec.debitNotes - rec.creditNotes - rec.paid);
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
    const outstanding = cleanZero(
      openingBalance + totalBilled + totalDebitNotes - totalCreditNotes - totalPaid
    );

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
        renderNewBillView(container);
        break;
      case "note-editor":
        renderNoteEditorView(container);
        break;
      case "parties":
        renderPartiesView(container);
        break;
      case "ledger":
        renderLedgerView(container);
        break;
      case "bills":
        renderBillsView(container);
        break;
      default:
        renderDashboardView(container);
        break;
    }
  }

  function renderBillRowCard(bill) {
    const paySum = getBillPaymentSummary(bill);
    return `
      <div class="bill-row-card">
        <div class="row-main">
          <div>
            <div class="row-title">
              <span>${esc(bill.BillNo || "Bill")}</span>
              ${getStatusBadgeHtml(paySum.status)}
              ${paySum.creditNoteAmount > 0.01 ? `<span class="cn-mini-badge">CN: -${esc(fmtINR(paySum.creditNoteAmount))}</span>` : ""}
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
                  name: String(it.name || ""),
                  hsn: String(it.hsn || ""),
                  qty: String(it.qty ?? "1"),
                  unit: String(it.unit || "NOS").toUpperCase(),
                  rate: String(it.rate ?? ""),
                  discountValue: dVal,
                  discountType: dType,
                  gstRate: String(it.gstRate ?? "5")
                }
              : {
                  id: uid(),
                  name: String(it.name || ""),
                  qty: String(it.qty ?? "1"),
                  unit: String(it.unit || "NOS").toUpperCase(),
                  rate: String(it.rate ?? ""),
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

    const salesSubParts = [`${monthBills.length} bills this month`];
    if (monthCreditNotes > 0.004) salesSubParts.push(`Less Credit Notes: ${fmtINR(monthCreditNotes)}`);
    if (monthDebitNotes > 0.004) salesSubParts.push(`+ Debit Notes: ${fmtINR(monthDebitNotes)}`);

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h2>${esc(ws.settings.BusinessName || (getAuthSub() || {}).shopName || "Dashboard")}</h2>
          <small>${isGSTMode() ? "GST Billing Overview" : "Non-GST Billing Overview"}</small>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="dash-new-bill-top">+ New Bill</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">This Month Gross Sales</div>
          <div class="kpi-value">${esc(fmtINR(monthSales))}</div>
          <div class="kpi-sub">${esc(salesSubParts.join(" · "))}</div>
        </div>
        <div class="kpi-card kpi-outstanding">
          <div class="kpi-label">Total Market Outstanding</div>
          <div class="kpi-value text-red">${esc(fmtINR(totalOutstanding))}</div>
          <div class="kpi-sub">${pendingPartiesCount} pending ${pendingPartiesCount === 1 ? "party" : "parties"}</div>
        </div>
        <div class="kpi-card kpi-received">
          <div class="kpi-label">Total Received</div>
          <div class="kpi-value text-green">${esc(fmtINR(totalReceived))}</div>
          <div class="kpi-sub">${ws.payments.length} recorded payments</div>
        </div>
      </div>

      <div class="quick-actions-grid cols-4">
        <button type="button" class="qa-btn qa-primary" id="qa-new-bill">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          <span>New Bill</span>
        </button>
        <button type="button" class="qa-btn qa-green" id="qa-receive-pay">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          <span>Receive Payment</span>
        </button>
        <button type="button" class="qa-btn qa-amber" id="qa-new-note">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="14" x2="15" y2="14"/></svg>
          <span>+ Credit / Debit Note</span>
        </button>
        <button type="button" class="qa-btn qa-red" id="qa-pending">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          <span>Pending Udhaar</span>
        </button>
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
    `;

    $("dash-new-bill-top").addEventListener("click", () => switchTab("new-bill"));
    $("qa-new-bill").addEventListener("click", () => switchTab("new-bill"));
    $("qa-receive-pay").addEventListener("click", () => openReceivePaymentModal(null));
    $("qa-new-note").addEventListener("click", () => startNewNote());
    $("qa-pending").addEventListener("click", () => {
      ws.partyFilter = "pending";
      switchTab("parties");
    });
    $("dash-view-all-bills").addEventListener("click", () => {
      ws.billsViewTab = "invoices";
      switchTab("bills");
    });
    const emptyBtn = $("empty-create-bill");
    if (emptyBtn) emptyBtn.addEventListener("click", () => switchTab("new-bill"));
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

    if (gst) {
      const cgst = isInterState ? 0 : round2(totalTax / 2);
      const sgst = isInterState ? 0 : round2(totalTax - cgst);
      const igst = isInterState ? totalTax : 0;
      const exactTotal = round2(taxableAmount + cgst + sgst + igst);
      const roundedTotal = Math.round(exactTotal);
      const roundOff = round2(roundedTotal - exactTotal);
      return {
        party,
        bizStateCode,
        partyStateCode,
        isInterState,
        itemsCalc,
        grossTotal,
        totalDiscount: itemsDiscountTotal,
        taxableAmount,
        cgst,
        sgst,
        igst,
        roundOff,
        grandTotal: roundedTotal
      };
    }

    const billDiscount = Math.min(subTotal, Math.max(0, round2(ws.draft.discount)));
    const grandTotal = Math.max(0, round2(subTotal - billDiscount));
    const totalDiscount = round2(itemsDiscountTotal + billDiscount);
    return {
      party,
      itemsCalc,
      grossTotal,
      subTotal,
      discount: billDiscount,
      itemsDiscountTotal,
      totalDiscount,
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
          <div class="bi-card" data-item-idx="${idx}">
            <div class="item-editor-head">
              <span>Item #${idx + 1}</span>
              ${d.items.length > 1 ? `<button type="button" class="btn btn-danger-soft btn-sm" data-rem-item="${idx}">Remove</button>` : ""}
            </div>
            <div class="bi-full">
              <div class="bi-field">
                <label>Item / Service Name *</label>
                <input type="text" data-it-field="name" data-idx="${idx}" placeholder="Enter item or service name" value="${esc(it.name)}" />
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
          <div id="nb-summary-body">${renderDraftSummaryInner(calc, paidPreview)}</div>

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

          <button type="button" class="btn btn-primary btn-block btn-lg" id="nb-save-btn" style="margin-top:16px;">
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

  function renderDraftSummaryInner(calc, paidPreview) {
    const { separateAdjusted, cnAmount } = getEditingBillOffsets();
    const due = Math.max(0, round2(calc.grandTotal - separateAdjusted - cnAmount - paidPreview));
    const sepAdjRow =
      separateAdjusted > 0.005
        ? `<div class="summary-row"><span class="text-muted">Adjusted via Payments</span><strong class="text-green">${esc(fmtINR(separateAdjusted))}</strong></div>`
        : "";
    const cnRow =
      cnAmount > 0.005
        ? `<div class="summary-row"><span class="text-muted">Credit Notes Linked</span><strong class="text-green">- ${esc(fmtINR(cnAmount))}</strong></div>`
        : "";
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
          <div class="summary-row"><span class="text-muted">Taxable Amount</span><strong id="nb-taxable-val">${esc(fmtINR(calc.taxableAmount))}</strong></div>
          ${
            calc.isInterState
              ? `<div class="summary-row"><span class="text-muted">IGST</span><span id="nb-igst-val">${esc(fmtINR(calc.igst))}</span></div>`
              : `<div class="summary-row"><span class="text-muted">CGST</span><span id="nb-cgst-val">${esc(fmtINR(calc.cgst))}</span></div>
                 <div class="summary-row"><span class="text-muted">SGST</span><span id="nb-sgst-val">${esc(fmtINR(calc.sgst))}</span></div>`
          }
          <div class="summary-row"><span class="text-muted">Round Off</span><span id="nb-roundoff-val">${calc.roundOff >= 0 ? "+" : "-"}${esc(fmtINR(Math.abs(calc.roundOff)))}</span></div>
          <div class="summary-row total"><span>Grand Total</span><span id="nb-grand-total-val">${esc(fmtINR(calc.grandTotal))}</span></div>
          ${cnRow}
          ${sepAdjRow}
          ${paidPreview > 0 ? `<div class="summary-row"><span class="text-green">Paid at Creation</span><strong class="text-green" id="nb-paid-val">${esc(fmtINR(paidPreview))}</strong></div>` : ""}
          <div class="summary-row"><span class="text-muted">Balance Due</span><strong id="nb-due-val" class="${due > 0.01 ? "text-red" : "text-green"}">${esc(fmtINR(due))}</strong></div>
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
        <div class="summary-row total"><span>Grand Total</span><span id="nb-grand-total-val">${esc(fmtINR(calc.grandTotal))}</span></div>
        ${cnRow}
        ${sepAdjRow}
        ${paidPreview > 0 ? `<div class="summary-row"><span class="text-green">Paid at Creation</span><strong class="text-green" id="nb-paid-val">${esc(fmtINR(paidPreview))}</strong></div>` : ""}
        <div class="summary-row"><span class="text-muted">Balance Due</span><strong id="nb-due-val" class="${due > 0.01 ? "text-red" : "text-green"}">${esc(fmtINR(due))}</strong></div>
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
      const dueEl = container.querySelector("#nb-due-val");
      if (dueEl) {
        dueEl.textContent = fmtINR(due);
        dueEl.className = due > 0.01 ? "text-red" : "text-green";
      }
      const saveBtn = container.querySelector("#nb-save-btn");
      if (saveBtn) {
        saveBtn.textContent = `${ws.draft.editingBillId ? "Update Bill" : "Save Bill"} (${fmtINR(nextCalc.grandTotal)})`;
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
      const preview = card.querySelector(".item-line-preview");
      if (!preview) return;
      if (isGSTMode()) {
        preview.innerHTML = `<span>Taxable: ${esc(fmtINR(lc.taxable))}</span><span>Tax: ${esc(fmtINR(lc.taxAmount))}</span><strong>Total: ${esc(fmtINR(lc.total))}</strong>`;
      } else {
        preview.innerHTML = `<span>${lc.discount > 0 ? `After Disc (-${esc(fmtINR(lc.discount))})` : "Line Amount"}</span><strong>${esc(fmtINR(lc.total))}</strong>`;
      }
    });

    // Update summary without losing focus on discount input
    const activeId = document.activeElement ? document.activeElement.id : "";
    const sumBody = container.querySelector("#nb-summary-body");
    if (sumBody && activeId !== "nb-discount") {
      sumBody.innerHTML = renderDraftSummaryInner(calc, paidPreview);
      bindDiscountInput(container);
    }
    const saveBtn = container.querySelector("#nb-save-btn");
    if (saveBtn) {
      saveBtn.textContent = `${d.editingBillId ? "Update Bill" : `Save ${isGSTMode() ? "Tax Invoice" : "Bill"}`} (${fmtINR(calc.grandTotal)})`;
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
        if (!handleItemUnitField(item, field, e.target.value, cardEl)) {
          item[field] = e.target.value;
        }
        refreshNewBillTotalsOnly(container);
      });
    });

    bindDiscountInput(container);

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
      const extraObj = {};
      if (d.extra) {
        ["ChallanNo", "ChallanDate", "EWayBillNo", "Transport", "TransportID"].forEach((k) => {
          const val = String(d.extra[k] || "").trim();
          if (val) extraObj[k] = val;
        });
      }
      payload = {
        BillDate: d.billDate || getTodayISO(),
        PartyID: calc.party.PartyID,
        PartyName: calc.party.Name,
        PartyPhone: calc.party.Phone,
        PartyGSTIN: calc.party.GSTIN,
        PartyState: partyStateDisplay,
        ItemsJSON: validItems.map((it) => ({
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
          total: it.total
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
      payload = {
        BillDate: d.billDate || getTodayISO(),
        PartyID: calc.party.PartyID,
        PartyName: calc.party.Name,
        PartyPhone: calc.party.Phone,
        ItemsJSON: validItems.map((it) => ({
          name: String(it.name).trim(),
          qty: it.qty,
          unit: it.unit || "NOS",
          rate: it.rate,
          discountValue: it.discountValue,
          discountType: it.discountType,
          discount: it.discount,
          total: it.total
        })),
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
          <button type="button" class="btn btn-primary btn-block" id="bs-pdf">Download A4 PDF</button>
          <button type="button" class="btn btn-whatsapp btn-block" id="bs-wa">Share on WhatsApp</button>
          <button type="button" class="btn btn-secondary btn-block" id="bs-new">Create Another Bill</button>
          <button type="button" class="btn btn-ghost btn-block" id="bs-history">Go to Bills History</button>
        </div>
      `
    });
    body.querySelector("#bs-pdf").addEventListener("click", () => triggerBillPdf(bill));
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

        <div class="ledger-stats-row cols-6">
          <div class="mini-stat"><span>Opening Bal.</span><strong>${esc(fmtINR(ledger.openingBalance))}</strong></div>
          <div class="mini-stat"><span>Total Billed</span><strong>${esc(fmtINR(ledger.totalBilled))}</strong></div>
          <div class="mini-stat"><span>Debit Notes (+)</span><strong style="color:#B45309;">${esc(fmtINR(ledger.totalDebitNotes))}</strong></div>
          <div class="mini-stat"><span>Credit Notes (-)</span><strong class="text-green">${esc(fmtINR(ledger.totalCreditNotes))}</strong></div>
          <div class="mini-stat"><span>Total Paid</span><strong class="text-green">${esc(fmtINR(ledger.totalPaid))}</strong></div>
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
                    extraHtml = `
                      <div style="margin-top:4px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;">
                        ${getStatusBadgeHtml(paySum.status)}
                        ${paySum.creditNoteAmount > 0.01 ? `<span class="cn-mini-badge">CN: -${esc(fmtINR(paySum.creditNoteAmount))}</span>` : ""}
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

  function renderBillsView(container) {
    const isNotesTab = ws.billsViewTab === "notes";
    const segHeader = `
      <div class="bills-seg-bar" role="tablist">
        <button type="button" class="bills-seg-btn ${!isNotesTab ? "active" : ""}" data-bv-tab="invoices">
          Invoices (${ws.bills.length})
        </button>
        <button type="button" class="bills-seg-btn ${isNotesTab ? "active" : ""}" data-bv-tab="notes">
          Credit / Debit Notes (${ws.notes.length})
        </button>
      </div>
    `;

    if (isNotesTab) {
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
        ${segHeader}
        <div class="page-head">
          <div>
            <h2>Credit / Debit Notes</h2>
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
        btn.addEventListener("click", () => {
          ws.billsViewTab = btn.dataset.bvTab;
          renderBillsView(container);
        });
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
                  name: String(it.name || ""),
                  hsn: String(it.hsn || ""),
                  qty: String(it.qty ?? "1"),
                  unit: String(it.unit || "NOS").toUpperCase(),
                  rate: String(it.rate ?? ""),
                  discountValue: dVal,
                  discountType: dType,
                  gstRate: String(it.gstRate ?? "5")
                }
              : {
                  id: uid(),
                  name: String(it.name || ""),
                  qty: String(it.qty ?? "1"),
                  unit: String(it.unit || "NOS").toUpperCase(),
                  rate: String(it.rate ?? ""),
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
          <div class="bi-card" data-nt-item-idx="${idx}">
            <div class="item-editor-head">
              <span>Item #${idx + 1}</span>
              ${d.items.length > 1 ? `<button type="button" class="btn btn-danger-soft btn-sm" data-nt-rem="${idx}">Remove</button>` : ""}
            </div>
            <div class="bi-full">
              <div class="bi-field">
                <label>Item / Service Name *</label>
                <input type="text" data-nt-field="name" data-idx="${idx}" placeholder="Enter item or service name" value="${esc(it.name)}" />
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
          ? { id: uid(), name: String(it.name || ""), hsn: String(it.hsn || ""), qty: String(it.qty ?? "1"), unit: String(it.unit || "NOS").toUpperCase(), rate: String(it.rate ?? ""), discountValue: dVal, discountType: dType, gstRate: String(it.gstRate ?? "5") }
          : { id: uid(), name: String(it.name || ""), qty: String(it.qty ?? "1"), unit: String(it.unit || "NOS").toUpperCase(), rate: String(it.rate ?? ""), discountValue: dVal, discountType: dType };
      });
      renderNoteEditorView(container);
      showToast(`Copied ${d.items.length} item(s) from ${b.BillNo}.`, "success");
    });

    $("nt-reason").addEventListener("change", (e) => {
      d.reason = e.target.value;
      renderNoteEditorView(container);
    });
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
      ItemsJSON: validItems.map((it) =>
        gst
          ? { name: String(it.name).trim(), hsn: String(it.hsn || "").trim(), qty: it.qty, unit: it.unit || "NOS", rate: it.rate, discountValue: it.discountValue, discountType: it.discountType, discount: it.discount, gstRate: it.gstRate, taxable: it.taxable, taxAmount: it.taxAmount, total: it.total }
          : { name: String(it.name).trim(), qty: it.qty, unit: it.unit || "NOS", rate: it.rate, discountValue: it.discountValue, discountType: it.discountType, discount: it.discount, total: it.total }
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

    const body = openModal({
      title: gst ? "GST Software Settings" : "Non-GST Software Settings",
      bodyHtml: `
        <form id="st-form" class="form-grid" novalidate>
          ${
            needsInitialSyncNote
              ? `<div class="sync-info-note">First-time save will auto-copy your Shop Name, Logo, Address, Phone &amp; Bank details to the other mode too. Future edits stay completely separate.</div>`
              : ""
          }
          <!-- Shop Logo Upload -->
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

          ${
            gst
              ? `
            <div class="settings-section-label">Tax Registration</div>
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

          <div class="settings-section-label">Bank &amp; UPI Payment Details</div>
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

          <div class="settings-section-label">Bill &amp; Note Numbering &amp; Terms</div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="st-prefix">Bill Prefix</label>
              <input id="st-prefix" type="text" class="input" value="${esc(s.InvoicePrefix || (gst ? `GST-${new Date().getFullYear()}-` : "BILL-"))}" />
            </div>
            <div class="form-field">
              <label for="st-nextno">Next Bill No</label>
              <input id="st-nextno" type="number" min="1" class="input" value="${esc(s.NextInvoiceNo || 1)}" />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="st-cn-prefix">Credit Note Prefix</label>
              <input id="st-cn-prefix" type="text" class="input" value="${esc(s.CreditNotePrefix || (gst ? `CN${String(new Date().getFullYear()).slice(-2)}-` : "CN-"))}" />
            </div>
            <div class="form-field">
              <label for="st-cn-next">Next CN No</label>
              <input id="st-cn-next" type="number" min="1" class="input" value="${esc(s.NextCreditNoteNo || 1)}" />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label for="st-dn-prefix">Debit Note Prefix</label>
              <input id="st-dn-prefix" type="text" class="input" value="${esc(s.DebitNotePrefix || (gst ? `DN${String(new Date().getFullYear()).slice(-2)}-` : "DN-"))}" />
            </div>
            <div class="form-field">
              <label for="st-dn-next">Next DN No</label>
              <input id="st-dn-next" type="number" min="1" class="input" value="${esc(s.NextDebitNoteNo || 1)}" />
            </div>
          </div>
          <div class="form-field">
            <label for="st-terms">Terms &amp; Conditions</label>
            <textarea id="st-terms" class="textarea" placeholder="Goods once sold will not be taken back.&#10;Subject to local jurisdiction only.">${esc(s.Terms || "")}</textarea>
          </div>
          <button type="button" class="backup-settings-card-btn" id="st-open-backup">
            <div>
              <strong>Backup / Restore Data</strong>
              <small>Download or restore your complete GST &amp; Non-GST shop backup (.json)</small>
            </div>
            <span class="backup-settings-arrow">Open &rarr;</span>
          </button>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="st-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="st-save">Save Settings</button>
          </div>
        </form>
      `
    });

    const openBkBtn = body.querySelector("#st-open-backup");
    if (openBkBtn) {
      openBkBtn.addEventListener("click", () => openBackupRestoreModal({ initialTab: "backup" }));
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
      logoPreview.innerHTML = `<span>No Logo</span>`;
      logoRemoveBtn.classList.add("hidden");
      logoMeta.textContent = "Logo removed — click Save Settings to apply";
    });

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
      notes: pick("Notes")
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
      totalNotes: gst.notes + nonGst.notes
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
              </div>
            </div>
            <div class="backup-mode-box nongst">
              <div class="backup-mode-label">Non-GST Data</div>
              <div class="backup-counts-list">
                <span>Parties: <strong>${info.nonGst.parties}</strong></span>
                <span>Bills: <strong>${info.nonGst.bills}</strong></span>
                <span>Payments: <strong>${info.nonGst.payments}</strong></span>
                <span>Notes: <strong>${info.nonGst.notes}</strong></span>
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
              Downloads only your shop's complete <strong>GST &amp; Non-GST</strong> data (Parties, Bills, Payments, Notes, Settings &amp; Logo) as a private backup file.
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
                gst: { bills: 0, parties: 0, payments: 0, notes: 0 },
                nonGst: { bills: 0, parties: 0, payments: 0, notes: 0 },
                totalParties: 0,
                totalBills: 0,
                totalPayments: 0,
                totalNotes: 0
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
      ["nb-party-dropdown", "nt-party-dropdown"].forEach((id) => {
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

    // PWA install prompt & installed events
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateInstallButtonVisibility();
    });
    window.addEventListener("appinstalled", () => {
      try {
        localStorage.setItem("pwa_installed", "true");
      } catch (_e) {}
      deferredInstallPrompt = null;
      updateInstallButtonVisibility();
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

  function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
    }
  }

  function bootstrap() {
    const bootCfg = getPlatformConfig();
    applyPlatformConfigToUI(bootCfg);
    applyGlobalAppBranding(bootCfg, getAuthUser());
    bindStaticEvents();
    registerServiceWorker();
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
