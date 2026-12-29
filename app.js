/* =========================================================
   VyaparFlow — Main Application Module (app.js)
   Dual Completely Isolated Billing Workspaces: GST & NonGST
   Backend: Google Apps Script Web App API (Google Sheets)
   ========================================================= */
(function () {
  "use strict";

  const API_URL = "https://script.google.com/macros/s/AKfycbya69a3yEDzv2a30aQgrtyKBnlly3omSYQZ9AoSt6tQi9hvqJ3bwtPFbCNgdg2lHrcW/exec";

  const CACHE_KEY_PREFIX = "vyaparflow_cache_v1_";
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

  // Clean fresh workspace state generator (guarantees 100% separation on switch)
  function createEmptyDraft(mode) {
    return {
      partyId: "",
      billDate: getTodayISO(),
      items: [createEmptyItem(mode)],
      discount: "",
      paymentType: "unpaid", // "unpaid" | "partial" | "full"
      partialAmount: "",
      paymentMode: "Cash",
      notes: ""
    };
  }

  function createEmptyItem(mode) {
    return mode === "GST"
      ? { id: uid(), name: "", hsn: "", qty: "1", rate: "", gstRate: "18" }
      : { id: uid(), name: "", qty: "1", rate: "" };
  }

  const state = {
    activeMode: null, // strictly "GST" | "NonGST" | null
    currentTab: "dashboard", // "dashboard" | "new-bill" | "parties" | "ledger" | "bills"
    selectedPartyId: null,
    isLoading: false,
    hasLoadedOnce: false,
    lastSyncedAt: null,
    syncError: null,
    settings: {},
    parties: [],
    bills: [],
    payments: [],
    partySearch: "",
    partyFilter: "all", // "all" | "pending" | "settled"
    billSearch: "",
    billDateFilterMode: "all", // "all" | "today" | "month" | "custom"
    billCustomDate: "",
    draft: createEmptyDraft("GST")
  };

  let uidCounter = 1;
  let toastTimer = null;
  let modalLocked = false;
  let modalOnClose = null;
  let deferredInstallPrompt = null;

  /* ---------------------------------------------------------
     DOM REFERENCES
     --------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);

  const dom = {
    launcher: $("launcher-screen"),
    btnInstallApp: $("btn-install-app"),
    appShell: $("app-shell"),
    metaTheme: $("meta-theme-color"),
    modeBadge: $("mode-badge"),
    headerBizName: $("header-business-name"),
    btnSync: $("btn-sync"),
    btnSettings: $("btn-settings"),
    btnSwitch: $("btn-switch-mode"),
    syncBanner: $("sync-banner"),
    syncBannerText: $("sync-banner-text"),
    syncBannerRetry: $("sync-banner-retry"),
    viewDashboard: $("view-dashboard"),
    viewNewBill: $("view-new-bill"),
    viewParties: $("view-parties"),
    viewLedger: $("view-ledger"),
    viewBills: $("view-bills"),
    modalRoot: $("modal-root"),
    modalBackdrop: $("modal-backdrop"),
    modalTitle: $("modal-title"),
    modalBody: $("modal-body"),
    modalClose: $("modal-close"),
    busyOverlay: $("busy-overlay"),
    busyText: $("busy-text"),
    toastContainer: $("toast-container")
  };

  /* ---------------------------------------------------------
     UTILITIES & FORMATTING
     --------------------------------------------------------- */
  function uid() {
    return "i" + Date.now().toString(36) + "_" + (uidCounter++);
  }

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
    if (!cleaned) return 0;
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

  function fmtINR(amount, forceDecimals) {
    const val = cleanZero(amount);
    const hasPaise = Math.abs(val - Math.round(val)) > 0.001;
    const decimals = forceDecimals === true ? 2 : (forceDecimals === false ? 0 : (hasPaise ? 2 : 0));
    return "₹" + val.toLocaleString("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function normalizeDateISO(val) {
    if (!val) return "";
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    // DD/MM/YYYY or DD-MM-YYYY fallback
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    }
    const dt = new Date(s);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, "0");
      const d = String(dt.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
    return s;
  }

  function fmtDateShort(val) {
    const iso = normalizeDateISO(val);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return val ? String(val) : "-";
    const [y, m, d] = iso.split("-").map(Number);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${String(d).padStart(2, "0")} ${months[(m - 1) || 0]} ${y}`;
  }

  function fmtDateDDMMYYYY(val) {
    const iso = normalizeDateISO(val);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return val ? String(val) : "-";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }

  function fmtTimeShort(ts) {
    if (!ts) return "";
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  }

  function parseItemsJSON(raw) {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string" && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch (_e) {
        return [];
      }
    }
    return [];
  }

  function normId(val) {
    return String(val == null ? "" : val).trim();
  }

  function normalizeStateCode(code) {
    const digits = String(code == null ? "" : code).replace(/\D/g, "").trim();
    if (!digits) return "";
    return digits.padStart(2, "0").slice(-2);
  }

  function getInitials(name) {
    const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function sanitizePhoneForWhatsApp(phone) {
    let digits = String(phone || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
    if (digits.length === 10) digits = "91" + digits;
    return digits;
  }

  function openWhatsApp(phone, message) {
    const num = sanitizePhoneForWhatsApp(phone);
    const url = num
      ? `https://wa.me/${num}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function isGSTMode() {
    return state.activeMode === "GST";
  }

  function getNextBillPreview() {
    const prefix = state.settings.InvoicePrefix || (isGSTMode() ? "GST/" : "BILL-");
    const nextNo = toNum(state.settings.NextInvoiceNo) || 1;
    return `${prefix}${String(Math.floor(nextNo)).padStart(3, "0")}`;
  }

  /* ---------------------------------------------------------
     TOAST, BUSY OVERLAY & MODAL HELPERS
     --------------------------------------------------------- */
  function showToast(msg, type = "info") {
    if (toastTimer) clearTimeout(toastTimer);
    dom.toastContainer.innerHTML = `<div class="toast ${esc(type)}">${esc(msg)}</div>`;
    toastTimer = setTimeout(() => {
      dom.toastContainer.innerHTML = "";
    }, 3200);
  }

  function setBusy(visible, text = "Working…") {
    dom.busyText.textContent = text;
    dom.busyOverlay.classList.toggle("hidden", !visible);
  }

  function openModal({ title, bodyHtml, locked = false, onClose = null }) {
    modalLocked = locked;
    modalOnClose = onClose;
    dom.modalTitle.textContent = title;
    dom.modalBody.innerHTML = bodyHtml;
    dom.modalRoot.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    return dom.modalBody;
  }

  function closeModal(force = false) {
    if (modalLocked && !force) return;
    dom.modalRoot.classList.add("hidden");
    dom.modalBody.innerHTML = "";
    document.body.style.overflow = "";
    modalLocked = false;
    const cb = modalOnClose;
    modalOnClose = null;
    if (typeof cb === "function") cb();
  }

  function setModalLocked(locked) {
    modalLocked = locked;
    dom.modalClose.disabled = locked;
  }

  function openConfirmDialog({ title, message, confirmText = "Confirm", danger = false, onConfirm }) {
    const body = openModal({
      title,
      bodyHtml: `
        <p style="margin:0;color:var(--text-secondary);font-size:0.92rem;line-height:1.5;">${message}</p>
        <div class="modal-footer-actions">
          <button type="button" class="btn btn-outline" data-modal-cancel>Cancel</button>
          <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" data-modal-confirm>${esc(confirmText)}</button>
        </div>
      `
    });

    body.querySelector("[data-modal-cancel]").addEventListener("click", () => closeModal());
    const confirmBtn = body.querySelector("[data-modal-confirm]");
    confirmBtn.addEventListener("click", async () => {
      confirmBtn.disabled = true;
      setModalLocked(true);
      const orig = confirmBtn.textContent;
      confirmBtn.innerHTML = `<span class="spinner"></span> Please wait…`;
      try {
        await onConfirm();
        setModalLocked(false);
        closeModal(true);
      } catch (err) {
        setModalLocked(false);
        confirmBtn.disabled = false;
        confirmBtn.textContent = orig;
        showToast(err.message || "Action failed.", "error");
      }
    });
  }

  /* ---------------------------------------------------------
     SVG ICONS (Clean inline icons, zero extra requests)
     --------------------------------------------------------- */
  const ICONS = {
    plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    pdf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M12 18v-6"/><polyline points="9.5 15.5 12 18 14.5 15.5"/></svg>`,
    whatsapp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
    edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
    search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
    back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
    rupee: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12"/><path d="M6 8h12"/><path d="M6 13l8.5 8"/><path d="M6 13h3a4 4 0 0 0 0-10"/></svg>`,
    alert: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
    check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    chevronDown: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
    emptyDoc: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
    emptyUsers: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`
  };

  /* ---------------------------------------------------------
     LOCALSTORAGE CACHE (STRICTLY SEPARATED PER MODE)
     --------------------------------------------------------- */
  function cacheKey(mode) {
    return CACHE_KEY_PREFIX + mode;
  }

  function saveCache(mode, payload) {
    try {
      localStorage.setItem(cacheKey(mode), JSON.stringify({
        savedAt: Date.now(),
        settings: payload.settings || {},
        parties: payload.parties || [],
        bills: payload.bills || [],
        payments: payload.payments || []
      }));
    } catch (_e) {
      // Storage quota full or blocked; safe to ignore
    }
  }

  function loadCache(mode) {
    try {
      const raw = localStorage.getItem(cacheKey(mode));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch (_e) {
      return null;
    }
  }

  /* ---------------------------------------------------------
     DATA NORMALIZATION & API LAYER
     --------------------------------------------------------- */
  function normalizeBill(b) {
    return {
      ...b,
      BillID: normId(b.BillID),
      BillNo: String(b.BillNo == null ? "" : b.BillNo).trim(),
      BillDate: normalizeDateISO(b.BillDate),
      PartyID: normId(b.PartyID),
      PartyName: String(b.PartyName == null ? "" : b.PartyName).trim(),
      PartyPhone: String(b.PartyPhone == null ? "" : b.PartyPhone).trim(),
      PartyGSTIN: String(b.PartyGSTIN == null ? "" : b.PartyGSTIN).trim(),
      PartyState: String(b.PartyState == null ? "" : b.PartyState).trim(),
      ItemsJSON: parseItemsJSON(b.ItemsJSON),
      TaxableAmount: toNum(b.TaxableAmount),
      CGST: toNum(b.CGST),
      SGST: toNum(b.SGST),
      IGST: toNum(b.IGST),
      RoundOff: toNum(b.RoundOff),
      SubTotal: toNum(b.SubTotal),
      Discount: toNum(b.Discount),
      GrandTotal: toNum(b.GrandTotal),
      PaidAtCreation: toNum(b.PaidAtCreation),
      PaymentMode: String(b.PaymentMode == null ? "" : b.PaymentMode).trim(),
      Status: String(b.Status == null ? "" : b.Status).trim(),
      Notes: String(b.Notes == null ? "" : b.Notes).trim()
    };
  }

  function normalizeParty(p) {
    return {
      ...p,
      PartyID: normId(p.PartyID),
      Name: String(p.Name == null ? "" : p.Name).trim(),
      Phone: String(p.Phone == null ? "" : p.Phone).trim(),
      Address: String(p.Address == null ? "" : p.Address).trim(),
      GSTIN: String(p.GSTIN == null ? "" : p.GSTIN).trim(),
      State: String(p.State == null ? "" : p.State).trim(),
      StateCode: normalizeStateCode(p.StateCode),
      OpeningBalance: toNum(p.OpeningBalance)
    };
  }

  function normalizePayment(pay) {
    return {
      ...pay,
      PaymentID: normId(pay.PaymentID),
      PaymentDate: normalizeDateISO(pay.PaymentDate),
      PartyID: normId(pay.PartyID),
      PartyName: String(pay.PartyName == null ? "" : pay.PartyName).trim(),
      Amount: toNum(pay.Amount),
      Mode: String(pay.Mode == null ? "" : pay.Mode).trim(),
      ReferenceBillNo: String(pay.ReferenceBillNo == null ? "" : pay.ReferenceBillNo).trim(),
      Note: String(pay.Note == null ? "" : pay.Note).trim()
    };
  }

  function applyFetchedData(data, savedAt) {
    state.settings = (data && data.settings && typeof data.settings === "object") ? { ...data.settings } : {};
    state.parties = Array.isArray(data.parties) ? data.parties.map(normalizeParty) : [];
    state.bills = Array.isArray(data.bills) ? data.bills.map(normalizeBill) : [];
    state.payments = Array.isArray(data.payments) ? data.payments.map(normalizePayment) : [];
    state.hasLoadedOnce = true;
    state.lastSyncedAt = savedAt || Date.now();
    updateHeaderBusinessName();
  }

  function updateHeaderBusinessName() {
    if (!state.activeMode) return;
    const defaultLabel = isGSTMode() ? "GST Business" : "Non-GST Business";
    dom.headerBizName.textContent = state.settings.BusinessName || defaultLabel;
  }

  function setSyncBanner(text, isError = false, showRetry = false) {
    if (!text) {
      dom.syncBanner.classList.add("hidden");
      dom.syncBanner.classList.remove("error");
      dom.syncBannerRetry.classList.add("hidden");
      return;
    }
    dom.syncBannerText.textContent = text;
    dom.syncBanner.classList.remove("hidden");
    dom.syncBanner.classList.toggle("error", isError);
    dom.syncBannerRetry.classList.toggle("hidden", !showRetry);
  }

  async function apiGetAll(mode) {
    const url = `${API_URL}?mode=${encodeURIComponent(mode)}&action=getAll`;
    const res = await fetch(url, { redirect: "follow" });
    if (!res.ok) {
      throw new Error(`Sync failed (HTTP ${res.status}).`);
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (_e) {
      throw new Error("Invalid response received from Google Sheets backend.");
    }
    if (!json || json.status !== "success") {
      throw new Error((json && (json.message || json.error)) || "Failed to load data.");
    }
    return json;
  }

  async function apiPost(action, data) {
    const mode = state.activeMode;
    if (!mode) throw new Error("No active billing software selected.");

    const res = await fetch(API_URL, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ mode, action, data })
    });
    if (!res.ok) {
      throw new Error(`Request failed (HTTP ${res.status}).`);
    }
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (_e) {
      throw new Error("Unexpected response from Google Sheets backend.");
    }
    if (!json || json.status !== "success") {
      throw new Error((json && (json.message || json.error)) || "Operation failed.");
    }
    return json;
  }

  async function syncData({ silent = false } = {}) {
    const requestedMode = state.activeMode;
    if (!requestedMode) return null;

    state.isLoading = true;
    state.syncError = null;
    dom.btnSync.classList.add("spinning");
    dom.btnSync.disabled = true;

    if (!state.hasLoadedOnce) {
      renderActiveView();
    } else if (!silent) {
      setSyncBanner("Syncing with Google Sheets…", false, false);
    }

    try {
      const json = await apiGetAll(requestedMode);
      // Guard against user switching software mid-flight!
      if (state.activeMode !== requestedMode) return null;

      applyFetchedData(json, Date.now());
      saveCache(requestedMode, {
        settings: state.settings,
        parties: state.parties,
        bills: state.bills,
        payments: state.payments
      });
      setSyncBanner("");
      if (!silent) showToast(`${requestedMode === "GST" ? "GST" : "Non-GST"} data synced!`, "success");
      return json;
    } catch (err) {
      if (state.activeMode !== requestedMode) return null;
      state.syncError = err.message || "Unable to connect to Google Sheets.";
      const suffix = state.hasLoadedOnce ? " Showing cached data." : "";
      setSyncBanner(state.syncError + suffix, true, true);
      if (!silent) showToast(state.syncError, "error");
      return null;
    } finally {
      if (state.activeMode === requestedMode) {
        state.isLoading = false;
        dom.btnSync.classList.remove("spinning");
        dom.btnSync.disabled = false;
        renderActiveView();
      }
    }
  }

  /* ---------------------------------------------------------
     OUTSTANDING CALCULATION (STRICTLY NO DOUBLE COUNTING)
     OpeningBalance + Sum(Bills.GrandTotal) - Sum(Payments.Amount)
     --------------------------------------------------------- */
  function getPartyLedger(partyId) {
    const id = normId(partyId);
    const party = state.parties.find((p) => p.PartyID === id);
    const openingBalance = party ? toNum(party.OpeningBalance) : 0;

    const partyBills = state.bills.filter((b) => b.PartyID === id);
    const partyPayments = state.payments.filter((pay) => pay.PartyID === id);

    const totalBilled = round2(partyBills.reduce((acc, b) => acc + toNum(b.GrandTotal), 0));
    const totalPaid = round2(partyPayments.reduce((acc, p) => acc + toNum(p.Amount), 0));
    const outstanding = cleanZero(openingBalance + totalBilled - totalPaid);

    // Chronological timeline (oldest -> newest) with accurate running balance
    const events = [];

    partyBills.forEach((bill, idx) => {
      events.push({
        type: "bill",
        date: bill.BillDate || "1970-01-01",
        sortOrder: 1,
        tieBreak: bill.BillNo || String(idx).padStart(6, "0"),
        title: `Bill ${bill.BillNo || "(No #)"}`,
        subtitle: bill.Status ? `${bill.Status}${bill.Notes ? " • " + bill.Notes : ""}` : (bill.Notes || ""),
        debit: round2(bill.GrandTotal),
        credit: 0,
        raw: bill
      });
    });

    partyPayments.forEach((pay, idx) => {
      const subParts = [];
      if (pay.Mode) subParts.push(pay.Mode);
      if (pay.ReferenceBillNo) subParts.push(`Ref: ${pay.ReferenceBillNo}`);
      if (pay.Note) subParts.push(pay.Note);
      events.push({
        type: "payment",
        date: pay.PaymentDate || "1970-01-01",
        sortOrder: 2,
        tieBreak: pay.PaymentID || String(idx).padStart(6, "0"),
        title: "Payment Received",
        subtitle: subParts.join(" • "),
        debit: 0,
        credit: round2(pay.Amount),
        raw: pay
      });
    });

    events.sort((a, b) => {
      const dCmp = String(a.date).localeCompare(String(b.date));
      if (dCmp !== 0) return dCmp;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return String(a.tieBreak).localeCompare(String(b.tieBreak));
    });

    const timeline = [];
    let running = cleanZero(openingBalance);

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
      timeline.push({
        ...ev,
        runningBalance: running
      });
    });

    return {
      party,
      openingBalance: cleanZero(openingBalance),
      totalBilled,
      totalPaid,
      outstanding,
      bills: partyBills,
      payments: partyPayments,
      timeline
    };
  }

  function getPartyOutstandingMap() {
    const map = new Map();
    state.parties.forEach((p) => {
      map.set(p.PartyID, {
        opening: toNum(p.OpeningBalance),
        billed: 0,
        paid: 0,
        outstanding: 0
      });
    });
    state.bills.forEach((b) => {
      const rec = map.get(b.PartyID);
      if (rec) rec.billed += toNum(b.GrandTotal);
    });
    state.payments.forEach((pay) => {
      const rec = map.get(pay.PartyID);
      if (rec) rec.paid += toNum(pay.Amount);
    });
    map.forEach((rec) => {
      rec.billed = round2(rec.billed);
      rec.paid = round2(rec.paid);
      rec.outstanding = cleanZero(rec.opening + rec.billed - rec.paid);
    });
    return map;
  }

  function findPartyById(partyId) {
    const id = normId(partyId);
    return state.parties.find((p) => p.PartyID === id) || null;
  }

  function getBillStatusBadgeClass(status) {
    const s = String(status || "").toLowerCase();
    if (s === "paid") return "badge-paid";
    if (s === "partial") return "badge-partial";
    return "badge-unpaid";
  }

  function getSortedBills() {
    return [...state.bills].sort((a, b) => {
      const dCmp = String(b.BillDate).localeCompare(String(a.BillDate));
      if (dCmp !== 0) return dCmp;
      // Tie-break by BillNo descending (handles numeric suffixes nicely)
      return String(b.BillNo || b.BillID).localeCompare(String(a.BillNo || a.BillID), undefined, { numeric: true });
    });
  }

  /* ---------------------------------------------------------
     WHATSAPP SHARE MESSAGE BUILDERS
     --------------------------------------------------------- */
  function buildBillWhatsAppText(bill) {
    const biz = state.settings.BusinessName || "Our Business";
    const lines = [
      `*${biz}*`,
      isGSTMode() ? `Tax Invoice: *${bill.BillNo || "-"}*` : `Bill No: *${bill.BillNo || "-"}*`,
      `Date: ${fmtDateDDMMYYYY(bill.BillDate)}`,
      `Party: ${bill.PartyName || "-"}`,
      `Total Amount: *${fmtINR(bill.GrandTotal)}*`
    ];
    if (bill.PaidAtCreation > 0) {
      const bal = cleanZero(bill.GrandTotal - bill.PaidAtCreation);
      lines.push(`Paid: ${fmtINR(bill.PaidAtCreation)}${bill.PaymentMode ? ` (${bill.PaymentMode})` : ""}`);
      if (bal > 0) lines.push(`Balance on Bill: *${fmtINR(bal)}*`);
    } else if (String(bill.Status || "").toLowerCase() !== "paid") {
      lines.push(`Status: Unpaid`);
    }
    if (state.settings.UPI_ID) {
      lines.push(`UPI ID: ${state.settings.UPI_ID}`);
    }
    lines.push("", "Thank you for your business!");
    return lines.join("\n");
  }

  function buildReminderWhatsAppText(party, outstanding) {
    const biz = state.settings.BusinessName || "Us";
    const lines = [
      `Namaste ${party.Name || "Sir/Madam"},`,
      "",
      `Gentle payment reminder from *${biz}*.`,
      `Your pending outstanding balance is *${fmtINR(outstanding)}*.`
    ];
    if (state.settings.UPI_ID) {
      lines.push(`You can pay conveniently via UPI: *${state.settings.UPI_ID}*`);
    }
    if (state.settings.Phone) {
      lines.push(`For any query, call/WhatsApp: ${state.settings.Phone}`);
    }
    lines.push("", "Thank you! Please share screenshot after payment.");
    return lines.join("\n");
  }

  /* ---------------------------------------------------------
     MODE LAUNCHER & COMPLETE STATE RESET
     --------------------------------------------------------- */
  function enterMode(mode) {
    if (mode !== "GST" && mode !== "NonGST") return;

    // Reset any leftover state from previous mode completely
    clearWorkspaceState();

    state.activeMode = mode;
    state.currentTab = "dashboard";
    state.draft = createEmptyDraft(mode);

    document.body.setAttribute("data-mode", mode);
    dom.metaTheme.setAttribute("content", mode === "GST" ? "#1D4ED8" : "#047857");
    dom.modeBadge.textContent = mode === "GST" ? "GST Billing" : "Non-GST Billing";
    dom.headerBizName.textContent = mode === "GST" ? "GST Business" : "Non-GST Business";

    dom.launcher.classList.add("hidden");
    dom.appShell.classList.remove("hidden");
    updateNavActiveState();

    // Instant render from mode-specific cache if present
    const cached = loadCache(mode);
    if (cached) {
      applyFetchedData(cached, cached.savedAt);
      renderActiveView();
      setSyncBanner(`Loaded saved cache${cached.savedAt ? " (" + fmtTimeShort(cached.savedAt) + ")" : ""}. Refreshing…`, false, false);
    } else {
      renderActiveView();
    }

    // Fetch live data from Google Sheets
    syncData({ silent: true });
    window.scrollTo(0, 0);
  }

  function clearWorkspaceState() {
    closeModal(true);
    setBusy(false);
    setSyncBanner("");

    state.activeMode = null;
    state.currentTab = "dashboard";
    state.selectedPartyId = null;
    state.isLoading = false;
    state.hasLoadedOnce = false;
    state.lastSyncedAt = null;
    state.syncError = null;
    state.settings = {};
    state.parties = [];
    state.bills = [];
    state.payments = [];
    state.partySearch = "";
    state.partyFilter = "all";
    state.billSearch = "";
    state.billDateFilterMode = "all";
    state.billCustomDate = "";
    state.draft = createEmptyDraft("GST");

    // Purge rendered DOM so zero data from previous software lingers
    dom.viewDashboard.innerHTML = "";
    dom.viewNewBill.innerHTML = "";
    dom.viewParties.innerHTML = "";
    dom.viewLedger.innerHTML = "";
    dom.viewBills.innerHTML = "";
    dom.headerBizName.textContent = "";
    dom.btnSync.classList.remove("spinning");
    dom.btnSync.disabled = false;
  }

  function switchSoftware() {
    clearWorkspaceState();
    document.body.setAttribute("data-mode", "");
    dom.metaTheme.setAttribute("content", "#1D4ED8");
    dom.appShell.classList.add("hidden");
    dom.launcher.classList.remove("hidden");
    window.scrollTo(0, 0);
  }

  function navigateTo(tab, opts = {}) {
    if (tab === "ledger" && opts.partyId) {
      state.selectedPartyId = normId(opts.partyId);
    }
    if (tab === "parties" && opts.filter) {
      state.partyFilter = opts.filter;
    }
    state.currentTab = tab;
    updateNavActiveState();
    renderActiveView();
    window.scrollTo(0, 0);
  }

  function updateNavActiveState() {
    const activeNavKey = state.currentTab === "ledger" ? "parties" : state.currentTab;
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === activeNavKey);
    });
  }

  function renderActiveView() {
    if (!state.activeMode) return;

    const views = {
      "dashboard": dom.viewDashboard,
      "new-bill": dom.viewNewBill,
      "parties": dom.viewParties,
      "ledger": dom.viewLedger,
      "bills": dom.viewBills
    };

    Object.entries(views).forEach(([key, el]) => {
      el.classList.toggle("hidden", key !== state.currentTab);
    });

    if (state.isLoading && !state.hasLoadedOnce) {
      renderLoadingSkeleton(views[state.currentTab]);
      return;
    }

    switch (state.currentTab) {
      case "dashboard":
        renderDashboard();
        break;
      case "new-bill":
        renderNewBill();
        break;
      case "parties":
        renderParties();
        break;
      case "ledger":
        renderPartyLedger();
        break;
      case "bills":
        renderBills();
        break;
    }
  }

  function renderLoadingSkeleton(el) {
    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;padding:4px 2px;">
        <div class="spinner spinner-lg" style="width:22px;height:22px;border-width:2.5px;"></div>
        <span style="font-weight:700;color:var(--text-secondary);font-size:0.9rem;">
          Loading ${isGSTMode() ? "GST" : "Non-GST"} data from Google Sheets…
        </span>
      </div>
      <div class="kpi-grid">
        <div class="skeleton skel-kpi"></div>
        <div class="skeleton skel-kpi"></div>
        <div class="skeleton skel-kpi kpi-card-outstanding"></div>
      </div>
      <div class="skeleton skel-card"></div>
      <div class="skeleton skel-card"></div>
      <div class="skeleton skel-card"></div>
    `;
  }

  /* ---------------------------------------------------------
     PDF TRIGGER WRAPPERS
     --------------------------------------------------------- */
  async function handleDownloadBillPdf(bill) {
    if (!bill) return;
    setBusy(true, "Generating A4 PDF…");
    try {
      const party = findPartyById(bill.PartyID);
      await window.BillingPDF.downloadBillPDF(bill, party, state.settings, state.activeMode);
      showToast("PDF downloaded!", "success");
    } catch (err) {
      showToast(err.message || "Failed to generate PDF.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadStatementPdf(partyId) {
    const ledger = getPartyLedger(partyId);
    if (!ledger.party) return;
    setBusy(true, "Generating Statement PDF…");
    try {
      await window.BillingPDF.downloadStatementPDF(ledger.party, ledger, state.settings, state.activeMode);
      showToast("Statement PDF downloaded!", "success");
    } catch (err) {
      showToast(err.message || "Failed to generate statement PDF.", "error");
    } finally {
      setBusy(false);
    }
  }

  /* ---------------------------------------------------------
     VIEW 1: DASHBOARD (HOME)
     --------------------------------------------------------- */
  function renderDashboard() {
    const today = getTodayISO();
    const curMonthPrefix = today.slice(0, 7); // YYYY-MM

    const monthBills = state.bills.filter((b) => String(b.BillDate).startsWith(curMonthPrefix));
    const thisMonthSales = round2(monthBills.reduce((s, b) => s + toNum(b.GrandTotal), 0));

    const outMap = getPartyOutstandingMap();
    let marketOutstanding = 0;
    let pendingPartyCount = 0;
    outMap.forEach((rec) => {
      if (rec.outstanding > 0.005) {
        marketOutstanding += rec.outstanding;
        pendingPartyCount++;
      }
    });
    marketOutstanding = cleanZero(marketOutstanding);

    const totalReceived = round2(state.payments.reduce((s, p) => s + toNum(p.Amount), 0));
    const monthReceived = round2(
      state.payments
        .filter((p) => String(p.PaymentDate).startsWith(curMonthPrefix))
        .reduce((s, p) => s + toNum(p.Amount), 0)
    );

    const recentBills = getSortedBills().slice(0, 5);
    const bizLabel = state.settings.BusinessName;

    dom.viewDashboard.innerHTML = `
      ${!bizLabel ? `
        <div class="card" style="background:var(--primary-light);border-color:var(--primary-border);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-weight:800;font-size:0.9rem;color:var(--primary);">Complete Business Setup</div>
            <div style="font-size:0.8rem;color:var(--text-secondary);">Add your business name, phone, UPI ID${isGSTMode() ? ", GSTIN & state" : ""} for invoices.</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-open-settings>Setup Now</button>
        </div>
      ` : ""}

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">This Month Sales</span>
          <span class="kpi-value num">${esc(fmtINR(thisMonthSales))}</span>
          <span class="kpi-sub">${monthBills.length} bill${monthBills.length === 1 ? "" : "s"} this month</span>
        </div>

        <div class="kpi-card kpi-card-received">
          <span class="kpi-label">Total Received</span>
          <span class="kpi-value num">${esc(fmtINR(totalReceived))}</span>
          <span class="kpi-sub">This month: ${esc(fmtINR(monthReceived))}</span>
        </div>

        <div class="kpi-card kpi-card-outstanding">
          <span class="kpi-label">Total Market Outstanding</span>
          <span class="kpi-value num">${esc(fmtINR(marketOutstanding))}</span>
          <span class="kpi-sub">${pendingPartyCount} part${pendingPartyCount === 1 ? "y" : "ies"} with pending udhaar</span>
        </div>
      </div>

      <div class="quick-actions">
        <button type="button" class="quick-action-btn qa-primary" data-dash-action="new-bill">
          <span class="quick-action-icon">${ICONS.plus}</span>
          <span>+ New Bill</span>
        </button>
        <button type="button" class="quick-action-btn qa-green" data-dash-action="receive-payment">
          <span class="quick-action-icon">${ICONS.rupee}</span>
          <span>+ Receive Payment</span>
        </button>
        <button type="button" class="quick-action-btn qa-red" data-dash-action="pending">
          <span class="quick-action-icon">${ICONS.alert}</span>
          <span>Pending Outstanding</span>
        </button>
      </div>

      <div class="section-heading" style="margin-top:4px;">
        <h2>Recent Bills</h2>
        <button type="button" class="btn-link" data-dash-action="all-bills">View All →</button>
      </div>

      <div class="list-stack">
        ${recentBills.length
          ? recentBills.map((b) => renderBillCardHtml(b, { showDelete: false })).join("")
          : `
            <div class="empty-state">
              ${ICONS.emptyDoc}
              <h4>No bills yet</h4>
              <p>Create your first ${isGSTMode() ? "GST tax invoice" : "bill / estimate"} to get started.</p>
              <button type="button" class="btn btn-primary" data-dash-action="new-bill">${ICONS.plus} Create First Bill</button>
            </div>
          `
        }
      </div>

      ${state.lastSyncedAt ? `
        <div style="text-align:center;font-size:0.75rem;color:var(--text-muted);padding-top:4px;">
          Last synced at ${esc(fmtTimeShort(state.lastSyncedAt))} &bull; ${state.parties.length} parties, ${state.bills.length} bills
        </div>
      ` : ""}
    `;
  }

  function renderBillCardHtml(bill, { showDelete = true } = {}) {
    const statusLabel = bill.Status || "Unpaid";
    return `
      <div class="bill-card" data-bill-id="${esc(bill.BillID)}" data-bill-no="${esc(bill.BillNo)}">
        <div class="bill-card-top">
          <div class="bill-card-meta">
            <div class="bill-no-row">
              <span class="bill-no">${esc(bill.BillNo || "(No #)")}</span>
              <span class="badge ${getBillStatusBadgeClass(statusLabel)}">${esc(statusLabel)}</span>
            </div>
            <div class="bill-party-name">${esc(bill.PartyName || "Unknown Party")}</div>
            <div class="bill-date">${esc(fmtDateShort(bill.BillDate))}${bill.PaymentMode ? ` &bull; ${esc(bill.PaymentMode)}` : ""}</div>
          </div>
          <div class="bill-card-amt">
            <div class="bill-amount num">${esc(fmtINR(bill.GrandTotal))}</div>
            ${bill.PaidAtCreation > 0 && bill.PaidAtCreation < bill.GrandTotal - 0.005
              ? `<div style="font-size:0.72rem;color:var(--warning);font-weight:700;">Paid ${esc(fmtINR(bill.PaidAtCreation))}</div>`
              : ""}
          </div>
        </div>
        <div class="bill-card-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-bill-action="pdf" data-bill-id="${esc(bill.BillID)}" data-bill-no="${esc(bill.BillNo)}">
            ${ICONS.pdf} PDF
          </button>
          <button type="button" class="btn btn-whatsapp-soft btn-sm" data-bill-action="whatsapp" data-bill-id="${esc(bill.BillID)}" data-bill-no="${esc(bill.BillNo)}">
            ${ICONS.whatsapp} WhatsApp
          </button>
          ${showDelete ? `
            <button type="button" class="btn btn-danger-soft btn-sm btn-icon-only" title="Delete Bill" aria-label="Delete Bill" data-bill-action="delete" data-bill-id="${esc(bill.BillID)}" data-bill-no="${esc(bill.BillNo)}">
              ${ICONS.trash}
            </button>
          ` : ""}
        </div>
      </div>
    `;
  }

  /* ---------------------------------------------------------
     VIEW 2: NEW BILL (INVOICE CREATOR)
     --------------------------------------------------------- */
  function isIntraStateSale(party) {
    const bizCode = normalizeStateCode(state.settings.StateCode);
    const partyCode = normalizeStateCode(party && party.StateCode);
    if (!bizCode || !partyCode) return true; // default Intra-state if unconfigured
    return bizCode === partyCode;
  }

  function calculateDraftTotals() {
    const d = state.draft;
    const party = findPartyById(d.partyId);

    if (isGSTMode()) {
      const intra = isIntraStateSale(party);
      let taxableAmount = 0;
      let totalTax = 0;

      const items = d.items.map((row) => {
        const qty = Math.max(0, toNum(row.qty));
        const rate = Math.max(0, toNum(row.rate));
        const gstRate = Math.max(0, toNum(row.gstRate));
        const taxable = round2(qty * rate);
        const taxAmount = round2(taxable * (gstRate / 100));
        const total = round2(taxable + taxAmount);

        taxableAmount += taxable;
        totalTax += taxAmount;

        return {
          id: row.id,
          name: String(row.name || "").trim(),
          hsn: String(row.hsn || "").trim(),
          qty,
          rate,
          gstRate,
          taxable,
          taxAmount,
          total
        };
      });

      taxableAmount = round2(taxableAmount);
      totalTax = round2(totalTax);

      let cgst = 0;
      let sgst = 0;
      let igst = 0;
      if (intra) {
        cgst = round2(totalTax / 2);
        sgst = round2(totalTax - cgst);
      } else {
        igst = totalTax;
      }

      const rawTotal = round2(taxableAmount + cgst + sgst + igst);
      const grandTotal = Math.round(rawTotal);
      const roundOff = round2(grandTotal - rawTotal);

      return {
        isGST: true,
        intra,
        party,
        items,
        taxableAmount,
        cgst,
        sgst,
        igst,
        roundOff,
        grandTotal
      };
    }

    // NON-GST CALCULATION
    let subTotal = 0;
    const items = d.items.map((row) => {
      const qty = Math.max(0, toNum(row.qty));
      const rate = Math.max(0, toNum(row.rate));
      const total = round2(qty * rate);
      subTotal += total;
      return {
        id: row.id,
        name: String(row.name || "").trim(),
        qty,
        rate,
        total
      };
    });

    subTotal = round2(subTotal);
    const rawDiscount = Math.max(0, round2(d.discount));
    const discount = Math.min(rawDiscount, subTotal);
    const grandTotal = cleanZero(Math.max(0, subTotal - discount));

    return {
      isGST: false,
      party,
      items,
      subTotal,
      discount,
      grandTotal
    };
  }

  function renderNewBill() {
    const d = state.draft;
    const gst = isGSTMode();
    const party = findPartyById(d.partyId);
    const outMap = getPartyOutstandingMap();
    const partyBal = party ? (outMap.get(party.PartyID)?.outstanding || 0) : 0;
    const calc = calculateDraftTotals();
    const bizCodeSet = Boolean(normalizeStateCode(state.settings.StateCode));

    const itemsHtml = d.items.map((item, idx) => renderLineItemCardHtml(item, idx, gst, d.items.length > 1)).join("");

    dom.viewNewBill.innerHTML = `
      <div class="section-heading">
        <h2>${gst ? "New GST Tax Invoice" : "New Bill / Estimate"}</h2>
        <span class="badge badge-primary">Next: ${esc(getNextBillPreview())}</span>
      </div>

      <div class="card form-grid">
        <div class="bill-meta-strip">
          <div>
            <div style="font-size:0.72rem;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Bill Number (Auto)</div>
            <strong>${esc(getNextBillPreview())}</strong>
          </div>
          <div class="field" style="width:154px;">
            <label for="nb-date" style="font-size:0.72rem;">Bill Date</label>
            <input id="nb-date" type="date" class="input" style="min-height:40px;padding:6px 10px;" value="${esc(d.billDate)}" />
          </div>
        </div>

        <div class="field">
          <label>Select Party *</label>
          <div class="party-picker-row">
            <button type="button" class="party-picker-btn ${party ? "has-value" : ""}" id="nb-open-party-picker">
              <div class="party-picker-text">
                <div class="party-picker-name">${party ? esc(party.Name) : "Tap to search & select party…"}</div>
                <div class="party-picker-sub">
                  ${party
                    ? `${party.Phone ? esc(party.Phone) + " • " : ""}${gst && party.GSTIN ? "GSTIN: " + esc(party.GSTIN) + " • " : ""}Bal: ${esc(fmtINR(partyBal))}`
                    : `${state.parties.length} part${state.parties.length === 1 ? "y" : "ies"} available`
                  }
                </div>
              </div>
              <span style="width:18px;height:18px;color:var(--text-muted);flex-shrink:0;">${ICONS.chevronDown}</span>
            </button>
            <button type="button" class="btn btn-secondary" id="nb-quick-add-party" style="padding:0 12px;" title="Quick Add Party">
              ${ICONS.plus} <span class="hide-xs">New</span>
            </button>
          </div>
          ${gst ? `
            <div style="margin-top:4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="tax-type-pill" id="nb-supply-pill">
                ${calc.intra ? "Intra-State: CGST + SGST" : "Inter-State: IGST"}
              </span>
              ${!bizCodeSet ? `<button type="button" class="btn-link" style="min-height:24px;font-size:0.75rem;" data-open-settings>Set Business State in Settings</button>` : ""}
            </div>
          ` : ""}
        </div>
      </div>

      <div class="card form-grid">
        <div class="card-title-row" style="margin-bottom:0;">
          <h3 class="card-title">Line Items (${d.items.length})</h3>
          <button type="button" class="btn btn-secondary btn-sm" id="nb-add-item">${ICONS.plus} Add Item</button>
        </div>
        <div id="nb-items-list" class="form-grid" style="gap:10px;">
          ${itemsHtml}
        </div>
      </div>

      <div class="card form-grid">
        <h3 class="card-title">${gst ? "Tax Summary" : "Bill Summary"}</h3>
        ${!gst ? `
          <div class="field">
            <label for="nb-discount">Discount (₹, Optional)</label>
            <input id="nb-discount" type="number" inputmode="decimal" min="0" step="0.01" class="input num" placeholder="0" value="${esc(d.discount)}" />
          </div>
        ` : ""}
        <div id="nb-summary-box" class="summary-box">
          ${renderSummaryBoxHtml(calc)}
        </div>
      </div>

      <div class="card form-grid">
        <h3 class="card-title">Payment at Bill Creation</h3>
        <div class="segmented">
          <button type="button" class="seg-btn ${d.paymentType === "unpaid" ? "active" : ""}" data-pay-status="unpaid">Unpaid<br/>(Udhaar)</button>
          <button type="button" class="seg-btn ${d.paymentType === "partial" ? "active" : ""}" data-pay-status="partial">Partial<br/>Paid</button>
          <button type="button" class="seg-btn ${d.paymentType === "full" ? "active" : ""}" data-pay-status="full">Full<br/>Paid</button>
        </div>

        <div id="nb-payment-extra" class="form-grid ${d.paymentType === "unpaid" ? "hidden" : ""}">
          ${d.paymentType === "partial" ? `
            <div class="field">
              <label for="nb-partial-amt">Amount Received Now (₹)</label>
              <input id="nb-partial-amt" type="number" inputmode="decimal" min="0" step="0.01" class="input num" placeholder="Enter received amount" value="${esc(d.partialAmount)}" />
            </div>
          ` : ""}
          <div class="field">
            <label for="nb-pay-mode">Payment Mode</label>
            <select id="nb-pay-mode" class="select">
              <option value="Cash" ${d.paymentMode === "Cash" ? "selected" : ""}>Cash</option>
              <option value="UPI" ${d.paymentMode === "UPI" ? "selected" : ""}>UPI</option>
              <option value="Bank" ${d.paymentMode === "Bank" ? "selected" : ""}>Bank Transfer</option>
            </select>
          </div>
        </div>

        <div class="field">
          <label for="nb-notes">Notes (Optional)</label>
          <textarea id="nb-notes" class="textarea" rows="2" placeholder="Delivery note, PO ref, remarks…">${esc(d.notes)}</textarea>
        </div>

        <button type="button" class="btn btn-primary btn-lg btn-block" id="nb-save-bill">
          ${ICONS.check} Save Bill &bull; <span id="nb-save-total" class="num">${esc(fmtINR(calc.grandTotal))}</span>
        </button>
      </div>
    `;

    bindNewBillEvents();
  }

  function renderLineItemCardHtml(item, idx, gst, canRemove) {
    const qty = Math.max(0, toNum(item.qty));
    const rate = Math.max(0, toNum(item.rate));

    if (gst) {
      const gstRate = Math.max(0, toNum(item.gstRate));
      const taxable = round2(qty * rate);
      const taxAmount = round2(taxable * (gstRate / 100));
      const total = round2(taxable + taxAmount);

      return `
        <div class="line-item-card" data-item-id="${esc(item.id)}">
          <div class="line-item-head">
            <span class="line-item-index">Item #${idx + 1}</span>
            ${canRemove ? `<button type="button" class="line-item-remove" data-remove-item="${esc(item.id)}" aria-label="Remove item">${ICONS.trash}</button>` : ""}
          </div>
          <div class="form-row-2" style="grid-template-columns:1.55fr 1fr;">
            <div class="field">
              <label>Item Name *</label>
              <input type="text" class="input" data-item-field="name" placeholder="Product / Service" value="${esc(item.name)}" />
            </div>
            <div class="field">
              <label>HSN / SAC</label>
              <input type="text" class="input" data-item-field="hsn" placeholder="e.g. 8471" value="${esc(item.hsn)}" />
            </div>
          </div>
          <div class="form-row-3">
            <div class="field">
              <label>Qty</label>
              <input type="number" inputmode="decimal" min="0" step="0.01" class="input num" data-item-field="qty" value="${esc(item.qty)}" />
            </div>
            <div class="field">
              <label>Rate (₹)</label>
              <input type="number" inputmode="decimal" min="0" step="0.01" class="input num" data-item-field="rate" placeholder="0" value="${esc(item.rate)}" />
            </div>
            <div class="field">
              <label>GST %</label>
              <select class="select" data-item-field="gstRate">
                ${GST_RATES.map((r) => `<option value="${r}" ${String(r) === String(item.gstRate) ? "selected" : ""}>${r}%</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="line-item-total-row">
            <span data-item-tax-hint="${esc(item.id)}">Taxable: ${esc(fmtINR(taxable))} + Tax: ${esc(fmtINR(taxAmount))}</span>
            <strong class="num" data-item-total="${esc(item.id)}">${esc(fmtINR(total))}</strong>
          </div>
        </div>
      `;
    }

    // NON-GST ITEM CARD (ZERO GST/HSN/TAX UI)
    const total = round2(qty * rate);
    return `
      <div class="line-item-card" data-item-id="${esc(item.id)}">
        <div class="line-item-head">
          <span class="line-item-index">Item #${idx + 1}</span>
          ${canRemove ? `<button type="button" class="line-item-remove" data-remove-item="${esc(item.id)}" aria-label="Remove item">${ICONS.trash}</button>` : ""}
        </div>
        <div class="field">
          <label>Item Name *</label>
          <input type="text" class="input" data-item-field="name" placeholder="Item description" value="${esc(item.name)}" />
        </div>
        <div class="form-row-2">
          <div class="field">
            <label>Qty</label>
            <input type="number" inputmode="decimal" min="0" step="0.01" class="input num" data-item-field="qty" value="${esc(item.qty)}" />
          </div>
          <div class="field">
            <label>Rate (₹)</label>
            <input type="number" inputmode="decimal" min="0" step="0.01" class="input num" data-item-field="rate" placeholder="0" value="${esc(item.rate)}" />
          </div>
        </div>
        <div class="line-item-total-row">
          <span>Amount</span>
          <strong class="num" data-item-total="${esc(item.id)}">${esc(fmtINR(total))}</strong>
        </div>
      </div>
    `;
  }

  function renderSummaryBoxHtml(calc) {
    if (calc.isGST) {
      return `
        <div class="summary-row"><span>Taxable Amount</span><span class="num">${esc(fmtINR(calc.taxableAmount, true))}</span></div>
        ${calc.intra
          ? `
            <div class="summary-row"><span>CGST</span><span class="num">${esc(fmtINR(calc.cgst, true))}</span></div>
            <div class="summary-row"><span>SGST</span><span class="num">${esc(fmtINR(calc.sgst, true))}</span></div>
          `
          : `<div class="summary-row"><span>IGST</span><span class="num">${esc(fmtINR(calc.igst, true))}</span></div>`
        }
        <div class="summary-row"><span>Round Off</span><span class="num">${calc.roundOff >= 0 ? "+" : ""}${esc(calc.roundOff.toFixed(2))}</span></div>
        <div class="summary-row summary-row-total">
          <span>Grand Total</span>
          <span class="summary-val num">${esc(fmtINR(calc.grandTotal))}</span>
        </div>
      `;
    }

    return `
      <div class="summary-row"><span>SubTotal</span><span class="num">${esc(fmtINR(calc.subTotal, true))}</span></div>
      ${calc.discount > 0 ? `<div class="summary-row"><span>Discount</span><span class="num" style="color:var(--success);">- ${esc(fmtINR(calc.discount, true))}</span></div>` : ""}
      <div class="summary-row summary-row-total">
        <span>Grand Total</span>
        <span class="summary-val num">${esc(fmtINR(calc.grandTotal))}</span>
      </div>
    `;
  }

  function updateDraftLiveTotals() {
    const calc = calculateDraftTotals();
    // Update each item card total without re-rendering inputs (keeps mobile keyboard focus!)
    calc.items.forEach((item) => {
      const totEl = document.querySelector(`[data-item-total="${item.id}"]`);
      if (totEl) totEl.textContent = fmtINR(item.total);
      if (calc.isGST) {
        const hintEl = document.querySelector(`[data-item-tax-hint="${item.id}"]`);
        if (hintEl) hintEl.textContent = `Taxable: ${fmtINR(item.taxable)} + Tax: ${fmtINR(item.taxAmount)}`;
      }
    });
    const sumBox = $("nb-summary-box");
    if (sumBox) sumBox.innerHTML = renderSummaryBoxHtml(calc);
    const saveTot = $("nb-save-total");
    if (saveTot) saveTot.textContent = fmtINR(calc.grandTotal);
  }

  function bindNewBillEvents() {
    const dateInput = $("nb-date");
    if (dateInput) {
      dateInput.addEventListener("change", (e) => { state.draft.billDate = e.target.value; });
    }

    $("nb-open-party-picker")?.addEventListener("click", openPartyPickerModal);
    $("nb-quick-add-party")?.addEventListener("click", () => {
      openPartyFormModal(null, (newParty) => {
        if (newParty && newParty.PartyID) {
          state.draft.partyId = newParty.PartyID;
        }
        renderNewBill();
      });
    });

    $("nb-add-item")?.addEventListener("click", () => {
      state.draft.items.push(createEmptyItem(state.activeMode));
      renderNewBill();
    });

    const itemsList = $("nb-items-list");
    if (itemsList) {
      itemsList.addEventListener("input", (e) => {
        const field = e.target.dataset.itemField;
        if (!field) return;
        const card = e.target.closest("[data-item-id]");
        if (!card) return;
        const item = state.draft.items.find((it) => it.id === card.dataset.itemId);
        if (!item) return;
        item[field] = e.target.value;
        updateDraftLiveTotals();
      });
      itemsList.addEventListener("change", (e) => {
        const field = e.target.dataset.itemField;
        if (!field) return;
        const card = e.target.closest("[data-item-id]");
        if (!card) return;
        const item = state.draft.items.find((it) => it.id === card.dataset.itemId);
        if (!item) return;
        item[field] = e.target.value;
        updateDraftLiveTotals();
      });
      itemsList.addEventListener("click", (e) => {
        const rmBtn = e.target.closest("[data-remove-item]");
        if (!rmBtn) return;
        if (state.draft.items.length <= 1) return;
        const rmId = rmBtn.dataset.removeItem;
        state.draft.items = state.draft.items.filter((it) => it.id !== rmId);
        renderNewBill();
      });
    }

    $("nb-discount")?.addEventListener("input", (e) => {
      state.draft.discount = e.target.value;
      updateDraftLiveTotals();
    });

    dom.viewNewBill.querySelectorAll("[data-pay-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.draft.paymentType = btn.dataset.payStatus;
        renderNewBill();
      });
    });

    $("nb-partial-amt")?.addEventListener("input", (e) => {
      state.draft.partialAmount = e.target.value;
    });
    $("nb-pay-mode")?.addEventListener("change", (e) => {
      state.draft.paymentMode = e.target.value;
    });
    $("nb-notes")?.addEventListener("input", (e) => {
      state.draft.notes = e.target.value;
    });

    $("nb-save-bill")?.addEventListener("click", handleSaveBill);
  }

  function openPartyPickerModal() {
    const outMap = getPartyOutstandingMap();
    const body = openModal({
      title: "Select Party",
      bodyHtml: `
        <div style="display:flex;gap:8px;align-items:center;">
          <div class="search-box" style="flex:1;">
            ${ICONS.search}
            <input type="text" id="picker-search" class="input" placeholder="Search name, phone${isGSTMode() ? ", GSTIN" : ""}…" autocomplete="off" />
          </div>
          <button type="button" class="btn btn-secondary" id="picker-add-new" style="padding:0 12px;">${ICONS.plus} New</button>
        </div>
        <div id="picker-list" class="picker-list"></div>
      `
    });

    const listEl = body.querySelector("#picker-list");
    const searchEl = body.querySelector("#picker-search");

    const drawList = (q) => {
      const term = String(q || "").trim().toLowerCase();
      const filtered = state.parties.filter((p) => {
        if (!term) return true;
        return p.Name.toLowerCase().includes(term)
          || p.Phone.toLowerCase().includes(term)
          || (isGSTMode() && p.GSTIN.toLowerCase().includes(term));
      });
      if (!filtered.length) {
        listEl.innerHTML = `<div style="text-align:center;padding:20px;color:var(--text-muted);font-size:0.88rem;">No matching party found. Tap <strong>+ New</strong> to create one.</div>`;
        return;
      }
      listEl.innerHTML = filtered.map((p) => {
        const bal = outMap.get(p.PartyID)?.outstanding || 0;
        const balClass = bal > 0.005 ? "bal-due" : (bal < -0.005 ? "bal-advance" : "bal-settled");
        return `
          <button type="button" class="picker-item" data-pick-party="${esc(p.PartyID)}">
            <div style="min-width:0;flex:1;">
              <div style="font-weight:700;font-size:0.93rem;">${esc(p.Name)}</div>
              <div style="font-size:0.76rem;color:var(--text-muted);">
                ${esc(p.Phone || "No phone")}${isGSTMode() && p.GSTIN ? " • " + esc(p.GSTIN) : ""}${isGSTMode() && p.State ? " • " + esc(p.State) : ""}
              </div>
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div style="font-size:0.68rem;color:var(--text-muted);font-weight:700;">BAL</div>
              <div class="${balClass} num" style="font-weight:800;font-size:0.9rem;">${esc(fmtINR(bal))}</div>
            </div>
          </button>
        `;
      }).join("");
    };

    drawList("");
    searchEl.addEventListener("input", (e) => drawList(e.target.value));
    listEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pick-party]");
      if (!btn) return;
      state.draft.partyId = btn.dataset.pickParty;
      closeModal();
      renderNewBill();
    });
    body.querySelector("#picker-add-new").addEventListener("click", () => {
      closeModal();
      openPartyFormModal(null, (newParty) => {
        if (newParty && newParty.PartyID) state.draft.partyId = newParty.PartyID;
        renderNewBill();
      });
    });

    setTimeout(() => searchEl.focus(), 120);
  }

  async function handleSaveBill() {
    const saveBtn = $("nb-save-bill");
    if (!saveBtn || saveBtn.disabled) return;

    const d = state.draft;
    const calc = calculateDraftTotals();
    if (!calc.party) {
      showToast("Please select a party first.", "error");
      return;
    }

    const validItems = calc.items.filter((it) => it.name && it.qty > 0);
    if (!validItems.length) {
      showToast("Add at least one valid item with name and quantity.", "error");
      return;
    }
    if (calc.grandTotal <= 0) {
      showToast("Grand Total must be greater than ₹0.", "error");
      return;
    }

    let paidAtCreation = 0;
    let status = "Unpaid";
    let paymentMode = "";

    if (d.paymentType === "full") {
      paidAtCreation = calc.grandTotal;
      status = "Paid";
      paymentMode = d.paymentMode || "Cash";
    } else if (d.paymentType === "partial") {
      paidAtCreation = round2(d.partialAmount);
      if (paidAtCreation <= 0) {
        showToast("Enter the partial amount received (greater than ₹0).", "error");
        return;
      }
      if (paidAtCreation >= calc.grandTotal) {
        paidAtCreation = calc.grandTotal;
        status = "Paid";
        showToast("Adjusted to Full Paid (equal to bill total).", "info");
      } else {
        status = "Partial";
      }
      paymentMode = d.paymentMode || "Cash";
    }

    let payload;
    if (isGSTMode()) {
      const partyStateDisplay = calc.party.State
        ? `${calc.party.State}${calc.party.StateCode ? ` (${calc.party.StateCode})` : ""}`
        : (calc.party.StateCode || "");
      payload = {
        BillDate: d.billDate || getTodayISO(),
        PartyID: calc.party.PartyID,
        PartyName: calc.party.Name,
        PartyPhone: calc.party.Phone,
        PartyGSTIN: calc.party.GSTIN,
        PartyState: partyStateDisplay,
        ItemsJSON: validItems.map((it) => ({
          name: it.name,
          hsn: it.hsn,
          qty: it.qty,
          rate: it.rate,
          gstRate: it.gstRate,
          taxable: it.taxable,
          taxAmount: it.taxAmount,
          total: it.total
        })),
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
          name: it.name,
          qty: it.qty,
          rate: it.rate,
          total: it.total
        })),
        SubTotal: calc.subTotal,
        Discount: calc.discount,
        GrandTotal: calc.grandTotal,
        PaidAtCreation: paidAtCreation,
        PaymentMode: paymentMode,
        Status: status,
        Notes: String(d.notes || "").trim()
      };
    }

    saveBtn.disabled = true;
    const origHtml = saveBtn.innerHTML;
    saveBtn.innerHTML = `<span class="spinner"></span> Saving Bill…`;

    try {
      const postRes = await apiPost("saveBill", payload);
      const prevIds = new Set(state.bills.map((b) => b.BillID || b.BillNo));

      // Re-sync so we receive backend-assigned BillNo, BillID, NextInvoiceNo & auto-logged Payment row!
      await syncData({ silent: true });

      // Locate saved bill cleanly
      const returnedBillNo = postRes.BillNo || (postRes.bill && postRes.bill.BillNo) || (postRes.data && postRes.data.BillNo) || "";
      let savedBill = null;
      if (returnedBillNo) {
        savedBill = state.bills.find((b) => b.BillNo === String(returnedBillNo));
      }
      if (!savedBill) {
        savedBill = state.bills.find((b) => !prevIds.has(b.BillID || b.BillNo) && b.PartyID === payload.PartyID);
      }
      if (!savedBill) {
        savedBill = normalizeBill({
          ...payload,
          BillNo: returnedBillNo || getNextBillPreview()
        });
      }

      // Reset draft cleanly for next bill
      state.draft = createEmptyDraft(state.activeMode);
      renderNewBill();
      openBillSuccessModal(savedBill);
    } catch (err) {
      showToast(err.message || "Could not save bill.", "error");
      saveBtn.disabled = false;
      saveBtn.innerHTML = origHtml;
    }
  }

  function openBillSuccessModal(bill) {
    const balance = cleanZero(Math.max(0, bill.GrandTotal - bill.PaidAtCreation));
    const body = openModal({
      title: "Bill Saved",
      bodyHtml: `
        <div class="success-hero">
          <div class="success-icon">${ICONS.check}</div>
          <h4>${esc(bill.BillNo || "Invoice")} Created!</h4>
          <p>Saved to Google Sheets${bill.PaidAtCreation > 0 ? " & payment logged automatically" : ""}.</p>
        </div>
        <div class="success-details">
          <div class="summary-row"><span>Party</span><strong>${esc(bill.PartyName)}</strong></div>
          <div class="summary-row"><span>Date</span><strong>${esc(fmtDateShort(bill.BillDate))}</strong></div>
          <div class="summary-row"><span>Grand Total</span><strong class="num" style="color:var(--primary);font-size:1.05rem;">${esc(fmtINR(bill.GrandTotal))}</strong></div>
          <div class="summary-row"><span>Paid at Creation</span><strong class="num" style="color:var(--success);">${esc(fmtINR(bill.PaidAtCreation))}</strong></div>
          ${balance > 0 ? `<div class="summary-row"><span>Balance Due</span><strong class="num" style="color:var(--danger);">${esc(fmtINR(balance))}</strong></div>` : ""}
        </div>
        <div class="form-grid" style="gap:9px;">
          <button type="button" class="btn btn-primary btn-block" id="suc-pdf">${ICONS.pdf} Download A4 PDF</button>
          <button type="button" class="btn btn-whatsapp btn-block" id="suc-wa">${ICONS.whatsapp} Send on WhatsApp</button>
          <div class="modal-footer-actions" style="margin-top:0;">
            <button type="button" class="btn btn-outline" id="suc-another">+ New Bill</button>
            <button type="button" class="btn btn-secondary" id="suc-bills">View Bills</button>
          </div>
        </div>
      `
    });

    body.querySelector("#suc-pdf").addEventListener("click", () => handleDownloadBillPdf(bill));
    body.querySelector("#suc-wa").addEventListener("click", () => openWhatsApp(bill.PartyPhone, buildBillWhatsAppText(bill)));
    body.querySelector("#suc-another").addEventListener("click", () => closeModal());
    body.querySelector("#suc-bills").addEventListener("click", () => {
      closeModal();
      navigateTo("bills");
    });
  }

  /* ---------------------------------------------------------
     VIEW 3: PARTIES & OUTSTANDING
     --------------------------------------------------------- */
  function renderParties() {
    dom.viewParties.innerHTML = `
      <div class="section-heading">
        <h2>Parties &amp; Outstanding</h2>
        <button type="button" class="btn btn-primary btn-sm" id="btn-add-party">${ICONS.plus} Add Party</button>
      </div>

      <div class="search-box">
        ${ICONS.search}
        <input id="parties-search-input" type="text" class="input" placeholder="Search party name or phone…" value="${esc(state.partySearch)}" />
      </div>

      <div class="pill-row">
        <button type="button" class="filter-pill ${state.partyFilter === "all" ? "active" : ""}" data-party-filter="all">All Parties</button>
        <button type="button" class="filter-pill ${state.partyFilter === "pending" ? "active" : ""}" data-party-filter="pending">Pending Udhaar</button>
        <button type="button" class="filter-pill ${state.partyFilter === "settled" ? "active" : ""}" data-party-filter="settled">Settled</button>
      </div>

      <div id="parties-summary-strip" class="filter-summary-strip"></div>
      <div id="parties-list-wrap" class="list-stack"></div>
    `;

    $("btn-add-party").addEventListener("click", () => openPartyFormModal(null, () => renderParties()));
    $("parties-search-input").addEventListener("input", (e) => {
      state.partySearch = e.target.value;
      updatePartiesList();
    });
    dom.viewParties.querySelectorAll("[data-party-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.partyFilter = btn.dataset.partyFilter;
        dom.viewParties.querySelectorAll("[data-party-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        updatePartiesList();
      });
    });

    $("parties-list-wrap").addEventListener("click", (e) => {
      const card = e.target.closest("[data-open-party]");
      if (!card) return;
      navigateTo("ledger", { partyId: card.dataset.openParty });
    });

    updatePartiesList();
  }

  function updatePartiesList() {
    const outMap = getPartyOutstandingMap();
    const q = state.partySearch.trim().toLowerCase();

    const rows = state.parties
      .map((p) => ({
        party: p,
        outstanding: outMap.get(p.PartyID)?.outstanding || 0
      }))
      .filter(({ party, outstanding }) => {
        if (state.partyFilter === "pending" && outstanding <= 0.005) return false;
        if (state.partyFilter === "settled" && outstanding > 0.005) return false;
        if (!q) return true;
        return party.Name.toLowerCase().includes(q)
          || party.Phone.toLowerCase().includes(q)
          || (isGSTMode() && party.GSTIN.toLowerCase().includes(q));
      })
      .sort((a, b) => b.outstanding - a.outstanding || a.party.Name.localeCompare(b.party.Name));

    const totalPendingShown = cleanZero(rows.reduce((s, r) => s + (r.outstanding > 0 ? r.outstanding : 0), 0));
    const strip = $("parties-summary-strip");
    if (strip) {
      strip.innerHTML = `
        <span>Showing <strong>${rows.length}</strong> part${rows.length === 1 ? "y" : "ies"}</span>
        <span>Pending: <strong class="num" style="color:${totalPendingShown > 0 ? "var(--danger)" : "var(--success)"};">${esc(fmtINR(totalPendingShown))}</strong></span>
      `;
    }

    const wrap = $("parties-list-wrap");
    if (!wrap) return;
    if (!rows.length) {
      wrap.innerHTML = `
        <div class="empty-state">
          ${ICONS.emptyUsers}
          <h4>No parties found</h4>
          <p>${state.parties.length ? "Try clearing your search or filter." : "Add your first party to track billing & udhaar."}</p>
          ${!state.parties.length ? `<button type="button" class="btn btn-primary" data-empty-add-party>${ICONS.plus} Add First Party</button>` : ""}
        </div>
      `;
      wrap.querySelector("[data-empty-add-party]")?.addEventListener("click", () => {
        openPartyFormModal(null, () => renderParties());
      });
      return;
    }

    wrap.innerHTML = rows.map(({ party, outstanding }) => {
      const balClass = outstanding > 0.005 ? "bal-due" : (outstanding < -0.005 ? "bal-advance" : "bal-settled");
      const balLabel = outstanding > 0.005 ? "Pending" : (outstanding < -0.005 ? "Advance" : "Settled");
      return `
        <button type="button" class="party-card" data-open-party="${esc(party.PartyID)}">
          <div class="party-avatar">${esc(getInitials(party.Name))}</div>
          <div class="party-info">
            <div class="party-name">${esc(party.Name)}</div>
            <div class="party-sub">
              <span>${esc(party.Phone || "No phone")}</span>
              ${isGSTMode() && party.GSTIN ? `<span class="badge badge-neutral" style="font-size:0.68rem;">${esc(party.GSTIN)}</span>` : ""}
            </div>
          </div>
          <div class="party-bal-wrap">
            <div class="party-bal-label">${balLabel}</div>
            <div class="party-bal-value num ${balClass}">${esc(fmtINR(Math.abs(outstanding)))}</div>
          </div>
        </button>
      `;
    }).join("");
  }

  /* ---------------------------------------------------------
     VIEW 4: FULL PARTY LEDGER
     --------------------------------------------------------- */
  function renderPartyLedger() {
    const ledger = getPartyLedger(state.selectedPartyId);
    if (!ledger.party) {
      navigateTo("parties");
      return;
    }
    const p = ledger.party;
    const gst = isGSTMode();

    const timelineHtml = ledger.timeline.length
      ? ledger.timeline.map((item) => {
        const typeClass = item.type === "bill" ? "debit" : (item.type === "payment" ? "credit" : "opening");
        const balSuffix = item.runningBalance > 0.005 ? " Dr" : (item.runningBalance < -0.005 ? " Cr" : "");
        return `
          <div class="timeline-item ${typeClass}">
            <div class="timeline-top">
              <div style="min-width:0;flex:1;">
                <div class="timeline-title">${esc(item.title)}</div>
                <div class="timeline-sub">
                  ${item.date ? esc(fmtDateShort(item.date)) : ""}${item.date && item.subtitle ? " • " : ""}${esc(item.subtitle || "")}
                </div>
              </div>
              <div class="timeline-amt num ${typeClass}">
                ${item.debit > 0 ? "+ " + esc(fmtINR(item.debit)) : ""}
                ${item.credit > 0 ? "- " + esc(fmtINR(item.credit)) : ""}
              </div>
            </div>
            <div class="timeline-foot">
              <span>Running Bal: <strong class="num" style="color:${item.runningBalance > 0.005 ? "var(--danger)" : "var(--success)"};">${esc(fmtINR(Math.abs(item.runningBalance)))}${balSuffix}</strong></span>
              <div class="timeline-foot-actions">
                ${item.type === "bill" ? `
                  <button type="button" class="mini-action-btn" data-ledger-pdf-bill="${esc(item.raw.BillID)}" data-ledger-pdf-billno="${esc(item.raw.BillNo)}">PDF</button>
                ` : ""}
                ${item.type === "payment" ? `
                  <button type="button" class="mini-action-btn danger" data-ledger-del-pay="${esc(item.raw.PaymentID)}">Delete</button>
                ` : ""}
              </div>
            </div>
          </div>
        `;
      }).join("")
      : `
        <div class="empty-state">
          ${ICONS.emptyDoc}
          <h4>No transactions yet</h4>
          <p>Create a bill or record a payment to build this party's statement.</p>
        </div>
      `;

    dom.viewLedger.innerHTML = `
      <div class="ledger-back-bar">
        <button type="button" class="btn btn-outline btn-sm" id="ledger-back">${ICONS.back} All Parties</button>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-outline btn-sm" id="ledger-edit-party">${ICONS.edit} Edit</button>
          <button type="button" class="btn btn-danger-soft btn-sm" id="ledger-delete-party" aria-label="Delete Party">${ICONS.trash}</button>
        </div>
      </div>

      <div class="ledger-header-card">
        <div class="ledger-party-top">
          <div style="min-width:0;flex:1;">
            <h2 class="ledger-party-name">${esc(p.Name)}</h2>
            <div class="ledger-party-meta">
              ${p.Phone ? esc(p.Phone) : "No phone"}
              ${p.Address ? ` &bull; ${esc(p.Address)}` : ""}
              ${gst && p.GSTIN ? `<br/>GSTIN: ${esc(p.GSTIN)}` : ""}
              ${gst && p.State ? ` &bull; ${esc(p.State)}${p.StateCode ? ` (${esc(p.StateCode)})` : ""}` : ""}
            </div>
          </div>
        </div>

        <div class="ledger-summary-grid">
          <div class="ledger-stat">
            <div class="ledger-stat-label">Opening</div>
            <div class="ledger-stat-value num">${esc(fmtINR(ledger.openingBalance))}</div>
          </div>
          <div class="ledger-stat">
            <div class="ledger-stat-label">Total Billed</div>
            <div class="ledger-stat-value num">${esc(fmtINR(ledger.totalBilled))}</div>
          </div>
          <div class="ledger-stat">
            <div class="ledger-stat-label">Total Paid</div>
            <div class="ledger-stat-value num">${esc(fmtINR(ledger.totalPaid))}</div>
          </div>
          <div class="ledger-stat" style="background:rgba(255,255,255,0.24);">
            <div class="ledger-stat-label">${ledger.outstanding > 0 ? "Outstanding" : (ledger.outstanding < 0 ? "Advance" : "Settled")}</div>
            <div class="ledger-stat-value num">${esc(fmtINR(Math.abs(ledger.outstanding)))}</div>
          </div>
        </div>
      </div>

      <div class="ledger-action-bar">
        <button type="button" class="btn btn-primary btn-full-span" id="ledger-receive-pay">${ICONS.rupee} + Receive Payment</button>
        <button type="button" class="btn btn-secondary" id="ledger-stmt-pdf">${ICONS.pdf} Statement PDF</button>
        <button type="button" class="btn btn-whatsapp" id="ledger-wa-reminder">${ICONS.whatsapp} Reminder</button>
      </div>

      <div class="section-heading" style="margin-top:4px;">
        <h2>Account Timeline</h2>
        <span class="badge badge-neutral">${ledger.timeline.length} entries</span>
      </div>

      <div class="timeline" id="ledger-timeline">
        ${timelineHtml}
      </div>
    `;

    $("ledger-back").addEventListener("click", () => navigateTo("parties"));
    $("ledger-edit-party").addEventListener("click", () => openPartyFormModal(p, () => renderPartyLedger()));
    $("ledger-delete-party").addEventListener("click", () => {
      const warn = (ledger.bills.length || ledger.payments.length || Math.abs(ledger.outstanding) > 0)
        ? `<br/><br/><strong style="color:var(--danger);">Note:</strong> This party has ${ledger.bills.length} bill(s), ${ledger.payments.length} payment(s), and balance <strong>${esc(fmtINR(ledger.outstanding))}</strong>.`
        : "";
      openConfirmDialog({
        title: "Delete Party",
        message: `Are you sure you want to delete <strong>${esc(p.Name)}</strong>?${warn}`,
        confirmText: "Delete Party",
        danger: true,
        onConfirm: async () => {
          await apiPost("deleteParty", { PartyID: p.PartyID });
          await syncData({ silent: true });
          showToast("Party deleted.", "success");
          navigateTo("parties");
        }
      });
    });

    $("ledger-receive-pay").addEventListener("click", () => {
      openReceivePaymentModal(p.PartyID, () => renderPartyLedger());
    });
    $("ledger-stmt-pdf").addEventListener("click", () => handleDownloadStatementPdf(p.PartyID));
    $("ledger-wa-reminder").addEventListener("click", () => {
      if (ledger.outstanding <= 0.005) {
        showToast("No pending udhaar to remind for this party!", "info");
        return;
      }
      openWhatsApp(p.Phone, buildReminderWhatsAppText(p, ledger.outstanding));
    });

    $("ledger-timeline").addEventListener("click", (e) => {
      const pdfBtn = e.target.closest("[data-ledger-pdf-bill]");
      if (pdfBtn) {
        const bill = findBill(pdfBtn.dataset.ledgerPdfBill, pdfBtn.dataset.ledgerPdfBillno);
        if (bill) handleDownloadBillPdf(bill);
        return;
      }
      const delBtn = e.target.closest("[data-ledger-del-pay]");
      if (delBtn) {
        const payId = delBtn.dataset.ledgerDelPay;
        const pay = state.payments.find((x) => x.PaymentID === payId);
        if (!pay) return;
        openConfirmDialog({
          title: "Delete Payment Entry",
          message: `Delete payment of <strong>${esc(fmtINR(pay.Amount))}</strong> dated ${esc(fmtDateShort(pay.PaymentDate))}${pay.ReferenceBillNo ? ` (Ref: ${esc(pay.ReferenceBillNo)})` : ""}? This will recalculate the party outstanding.`,
          confirmText: "Delete Payment",
          danger: true,
          onConfirm: async () => {
            await apiPost("deletePayment", { PaymentID: pay.PaymentID });
            await syncData({ silent: true });
            showToast("Payment deleted.", "success");
            renderPartyLedger();
          }
        });
      }
    });
  }

  /* ---------------------------------------------------------
     VIEW 5: BILLS HISTORY
     --------------------------------------------------------- */
  function findBill(billId, billNo) {
    if (billId) {
      const found = state.bills.find((b) => b.BillID === normId(billId));
      if (found) return found;
    }
    if (billNo) {
      return state.bills.find((b) => b.BillNo === String(billNo).trim()) || null;
    }
    return null;
  }

  function renderBills() {
    dom.viewBills.innerHTML = `
      <div class="section-heading">
        <h2>Bills History</h2>
        <button type="button" class="btn btn-primary btn-sm" id="bills-new-btn">${ICONS.plus} New Bill</button>
      </div>

      <div class="search-box">
        ${ICONS.search}
        <input id="bills-search-input" type="text" class="input" placeholder="Search Bill No or Party Name…" value="${esc(state.billSearch)}" />
      </div>

      <div class="pill-row">
        <button type="button" class="filter-pill ${state.billDateFilterMode === "all" ? "active" : ""}" data-bill-date-mode="all">All Dates</button>
        <button type="button" class="filter-pill ${state.billDateFilterMode === "today" ? "active" : ""}" data-bill-date-mode="today">Today</button>
        <button type="button" class="filter-pill ${state.billDateFilterMode === "month" ? "active" : ""}" data-bill-date-mode="month">This Month</button>
        <button type="button" class="filter-pill ${state.billDateFilterMode === "custom" ? "active" : ""}" data-bill-date-mode="custom">Pick Date</button>
      </div>

      <div id="bills-custom-date-wrap" class="${state.billDateFilterMode === "custom" ? "" : "hidden"}">
        <input id="bills-custom-date" type="date" class="input" value="${esc(state.billCustomDate || getTodayISO())}" />
      </div>

      <div id="bills-summary-strip" class="filter-summary-strip"></div>
      <div id="bills-list-wrap" class="list-stack"></div>
    `;

    $("bills-new-btn").addEventListener("click", () => navigateTo("new-bill"));
    $("bills-search-input").addEventListener("input", (e) => {
      state.billSearch = e.target.value;
      updateBillsList();
    });
    dom.viewBills.querySelectorAll("[data-bill-date-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.billDateFilterMode = btn.dataset.billDateMode;
        if (state.billDateFilterMode === "custom" && !state.billCustomDate) {
          state.billCustomDate = getTodayISO();
          $("bills-custom-date").value = state.billCustomDate;
        }
        dom.viewBills.querySelectorAll("[data-bill-date-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        $("bills-custom-date-wrap").classList.toggle("hidden", state.billDateFilterMode !== "custom");
        updateBillsList();
      });
    });
    $("bills-custom-date").addEventListener("change", (e) => {
      state.billCustomDate = e.target.value;
      updateBillsList();
    });

    updateBillsList();
  }

  function updateBillsList() {
    const q = state.billSearch.trim().toLowerCase();
    const today = getTodayISO();
    const monthPrefix = today.slice(0, 7);

    const filtered = getSortedBills().filter((b) => {
      if (state.billDateFilterMode === "today" && b.BillDate !== today) return false;
      if (state.billDateFilterMode === "month" && !String(b.BillDate).startsWith(monthPrefix)) return false;
      if (state.billDateFilterMode === "custom" && state.billCustomDate && b.BillDate !== state.billCustomDate) return false;
      if (!q) return true;
      return b.BillNo.toLowerCase().includes(q) || b.PartyName.toLowerCase().includes(q);
    });

    const totalSum = round2(filtered.reduce((s, b) => s + toNum(b.GrandTotal), 0));
    const strip = $("bills-summary-strip");
    if (strip) {
      strip.innerHTML = `
        <span><strong>${filtered.length}</strong> bill${filtered.length === 1 ? "" : "s"}</span>
        <span>Total: <strong class="num">${esc(fmtINR(totalSum))}</strong></span>
      `;
    }

    const wrap = $("bills-list-wrap");
    if (!wrap) return;
    if (!filtered.length) {
      wrap.innerHTML = `
        <div class="empty-state">
          ${ICONS.emptyDoc}
          <h4>No bills match your filter</h4>
          <p>${state.bills.length ? "Try changing search text or date filter." : "Create your first bill using the + New Bill button."}</p>
        </div>
      `;
      return;
    }

    wrap.innerHTML = filtered.map((b) => renderBillCardHtml(b, { showDelete: true })).join("");
  }

  /* ---------------------------------------------------------
     MODALS: ADD/EDIT PARTY, RECEIVE PAYMENT, SETTINGS
     --------------------------------------------------------- */
  function resolveStateCode(code, name) {
    const c = normalizeStateCode(code);
    if (c) return c;
    const nm = String(name || "").trim().toLowerCase();
    if (!nm) return "";
    const found = INDIAN_STATES.find((st) => st.name.toLowerCase() === nm);
    return found ? found.code : "";
  }

  function openPartyFormModal(existingParty, onSaved) {
    const isEdit = Boolean(existingParty && existingParty.PartyID);
    const p = existingParty || {};
    const gst = isGSTMode();
    const selectedCode = resolveStateCode(p.StateCode, p.State);

    const body = openModal({
      title: isEdit ? "Edit Party" : "Add New Party",
      bodyHtml: `
        <form id="party-form" class="form-grid" novalidate>
          <div class="field">
            <label for="pf-name">Party Name *</label>
            <input id="pf-name" type="text" class="input" required placeholder="e.g. Shree Ganesh Traders" value="${esc(p.Name || "")}" />
          </div>
          <div class="field">
            <label for="pf-phone">Phone / WhatsApp</label>
            <input id="pf-phone" type="tel" class="input" placeholder="10-digit mobile number" value="${esc(p.Phone || "")}" />
          </div>
          <div class="field">
            <label for="pf-address">Address</label>
            <textarea id="pf-address" class="textarea" rows="2" placeholder="Shop / Street / City">${esc(p.Address || "")}</textarea>
          </div>
          ${gst ? `
            <div class="field">
              <label for="pf-gstin">GSTIN (Optional)</label>
              <input id="pf-gstin" type="text" class="input" maxlength="15" style="text-transform:uppercase;" placeholder="e.g. 24ABCDE1234F1Z5" value="${esc(p.GSTIN || "")}" />
            </div>
            <div class="field">
              <label for="pf-state">State &amp; State Code</label>
              <select id="pf-state" class="select">
                <option value="">-- Select State --</option>
                ${INDIAN_STATES.map((st) => `
                  <option value="${st.code}" data-state-name="${esc(st.name)}" ${selectedCode === st.code ? "selected" : ""}>
                    ${st.code} - ${esc(st.name)}
                  </option>
                `).join("")}
              </select>
            </div>
          ` : ""}
          <div class="field">
            <label for="pf-opening">Opening Balance (₹)</label>
            <input id="pf-opening" type="number" inputmode="decimal" step="0.01" class="input num" placeholder="0" value="${esc(p.OpeningBalance ? String(p.OpeningBalance) : "")}" />
            <span class="field-hint">Positive if party already owes you old udhaar; negative for advance.</span>
          </div>
          <div class="modal-footer-actions">
            <button type="button" class="btn btn-outline" data-pf-cancel>Cancel</button>
            <button type="submit" class="btn btn-primary" id="pf-save">${isEdit ? "Update Party" : "Save Party"}</button>
          </div>
        </form>
      `
    });

    body.querySelector("[data-pf-cancel]").addEventListener("click", () => closeModal());
    body.querySelector("#party-form").addEventListener("submit", async (e) => {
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
      if (isEdit) data.PartyID = existingParty.PartyID;

      if (gst) {
        const stSelect = body.querySelector("#pf-state");
        const opt = stSelect.options[stSelect.selectedIndex];
        data.GSTIN = body.querySelector("#pf-gstin").value.trim().toUpperCase();
        data.StateCode = stSelect.value || "";
        data.State = (opt && opt.dataset.stateName) ? opt.dataset.stateName : "";
      }

      const saveBtn = body.querySelector("#pf-save");
      saveBtn.disabled = true;
      setModalLocked(true);
      saveBtn.innerHTML = `<span class="spinner"></span> Saving…`;

      try {
        const prevPartyIds = new Set(state.parties.map((x) => x.PartyID));
        const res = await apiPost("saveParty", data);
        await syncData({ silent: true });

        let savedParty = null;
        if (isEdit) {
          savedParty = findPartyById(existingParty.PartyID);
        } else {
          const returnedId = normId(res.PartyID || (res.party && res.party.PartyID) || (res.data && res.data.PartyID));
          if (returnedId) savedParty = findPartyById(returnedId);
          if (!savedParty) savedParty = state.parties.find((x) => !prevPartyIds.has(x.PartyID) && x.Name === data.Name);
        }

        setModalLocked(false);
        closeModal(true);
        showToast(isEdit ? "Party updated!" : "Party saved!", "success");
        if (typeof onSaved === "function") onSaved(savedParty);
      } catch (err) {
        setModalLocked(false);
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? "Update Party" : "Save Party";
        showToast(err.message || "Failed to save party.", "error");
      }
    });
  }

  function openReceivePaymentModal(preselectedPartyId, onSaved) {
    if (!state.parties.length) {
      showToast("Add a party first before recording a payment.", "error");
      openPartyFormModal(null, () => renderActiveView());
      return;
    }

    const outMap = getPartyOutstandingMap();
    const selId = normId(preselectedPartyId || state.parties[0].PartyID);

    const body = openModal({
      title: "Receive Payment",
      bodyHtml: `
        <form id="payment-form" class="form-grid" novalidate>
          <div class="field">
            <label for="pay-party">Party *</label>
            <select id="pay-party" class="select">
              ${state.parties.map((p) => {
                const bal = outMap.get(p.PartyID)?.outstanding || 0;
                return `<option value="${esc(p.PartyID)}" ${p.PartyID === selId ? "selected" : ""}>${esc(p.Name)} (Due: ${esc(fmtINR(bal))})</option>`;
              }).join("")}
            </select>
          </div>
          <div id="pay-party-bal-banner" class="filter-summary-strip"></div>
          <div class="form-row-2">
            <div class="field">
              <label for="pay-date">Payment Date *</label>
              <input id="pay-date" type="date" class="input" value="${esc(getTodayISO())}" />
            </div>
            <div class="field">
              <label for="pay-mode">Mode</label>
              <select id="pay-mode" class="select">
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label for="pay-amount">Amount Received (₹) *</label>
            <input id="pay-amount" type="number" inputmode="decimal" min="0.01" step="0.01" class="input num" placeholder="Enter amount" />
          </div>
          <div class="field">
            <label for="pay-ref">Reference Bill No (Optional)</label>
            <input id="pay-ref" type="text" class="input" placeholder="e.g. INV-005" />
          </div>
          <div class="field">
            <label for="pay-note">Note (Optional)</label>
            <input id="pay-note" type="text" class="input" placeholder="UPI ref / remarks" />
          </div>
          <div class="modal-footer-actions">
            <button type="button" class="btn btn-outline" data-pay-cancel>Cancel</button>
            <button type="submit" class="btn btn-success" id="pay-save">Save Payment</button>
          </div>
        </form>
      `
    });

    const partySel = body.querySelector("#pay-party");
    const balBanner = body.querySelector("#pay-party-bal-banner");
    const amtInput = body.querySelector("#pay-amount");

    const updateBanner = () => {
      const bal = outMap.get(partySel.value)?.outstanding || 0;
      balBanner.innerHTML = `
        <span>Current Balance:</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <strong class="num" style="color:${bal > 0 ? "var(--danger)" : "var(--success)"};">${esc(fmtINR(bal))}</strong>
          ${bal > 0 ? `<button type="button" class="mini-action-btn" id="pay-fill-full">Fill Full</button>` : ""}
        </div>
      `;
      balBanner.querySelector("#pay-fill-full")?.addEventListener("click", () => {
        amtInput.value = String(bal);
      });
    };

    updateBanner();
    partySel.addEventListener("change", updateBanner);
    body.querySelector("[data-pay-cancel]").addEventListener("click", () => closeModal());

    body.querySelector("#payment-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const party = findPartyById(partySel.value);
      const amount = round2(amtInput.value);
      if (!party) {
        showToast("Please select a party.", "error");
        return;
      }
      if (amount <= 0) {
        showToast("Enter a valid payment amount greater than ₹0.", "error");
        return;
      }

      const payload = {
        PaymentDate: body.querySelector("#pay-date").value || getTodayISO(),
        PartyID: party.PartyID,
        PartyName: party.Name,
        Amount: amount,
        Mode: body.querySelector("#pay-mode").value,
        ReferenceBillNo: body.querySelector("#pay-ref").value.trim(),
        Note: body.querySelector("#pay-note").value.trim()
      };

      const saveBtn = body.querySelector("#pay-save");
      saveBtn.disabled = true;
      setModalLocked(true);
      saveBtn.innerHTML = `<span class="spinner"></span> Saving…`;

      try {
        await apiPost("savePayment", payload);
        await syncData({ silent: true });
        setModalLocked(false);
        closeModal(true);
        showToast(`Payment of ${fmtINR(amount)} recorded!`, "success");
        if (typeof onSaved === "function") onSaved();
        else renderActiveView();
      } catch (err) {
        setModalLocked(false);
        saveBtn.disabled = false;
        saveBtn.textContent = "Save Payment";
        showToast(err.message || "Failed to save payment.", "error");
      }
    });
  }

  function openSettingsModal() {
    const s = state.settings || {};
    const gst = isGSTMode();
    const selStateCode = resolveStateCode(s.StateCode, s.State);

    const body = openModal({
      title: gst ? "GST Business Settings" : "Non-GST Business Settings",
      bodyHtml: `
        <form id="settings-form" class="form-grid" novalidate>
          <div class="field">
            <label for="st-biz">Business Name *</label>
            <input id="st-biz" type="text" class="input" placeholder="Your firm / shop name" value="${esc(s.BusinessName || "")}" />
          </div>
          <div class="field">
            <label for="st-addr">Business Address</label>
            <textarea id="st-addr" class="textarea" rows="2" placeholder="Full street address, city, pincode">${esc(s.Address || "")}</textarea>
          </div>
          <div class="field">
            <label for="st-phone">Phone Number</label>
            <input id="st-phone" type="tel" class="input" placeholder="Business phone / WhatsApp" value="${esc(s.Phone || "")}" />
          </div>
          ${gst ? `
            <div class="field">
              <label for="st-gstin">Business GSTIN</label>
              <input id="st-gstin" type="text" class="input" maxlength="15" style="text-transform:uppercase;" placeholder="24ABCDE1234F1Z5" value="${esc(s.GSTIN || "")}" />
            </div>
            <div class="field">
              <label for="st-state">State &amp; GST State Code</label>
              <select id="st-state" class="select">
                <option value="">-- Select State --</option>
                ${INDIAN_STATES.map((st) => `
                  <option value="${st.code}" data-state-name="${esc(st.name)}" ${selStateCode === st.code ? "selected" : ""}>
                    ${st.code} - ${esc(st.name)}
                  </option>
                `).join("")}
              </select>
            </div>
          ` : ""}
          <div class="field">
            <label for="st-upi">UPI ID (for QR code on PDF)</label>
            <input id="st-upi" type="text" class="input" placeholder="e.g. mybusiness@upi" value="${esc(s.UPI_ID || "")}" />
          </div>
          ${gst ? `
            <div class="field">
              <label for="st-bank">Bank Details</label>
              <textarea id="st-bank" class="textarea" rows="2" placeholder="Bank Name, A/C No, IFSC Code, Branch">${esc(s.BankDetails || "")}</textarea>
            </div>
          ` : ""}
          <div class="form-row-2">
            <div class="field">
              <label for="st-prefix">Invoice Prefix</label>
              <input id="st-prefix" type="text" class="input" placeholder="${gst ? "GST/" : "BILL-"}" value="${esc(s.InvoicePrefix || "")}" />
            </div>
            <div class="field">
              <label for="st-nextno">Next Invoice No</label>
              <input id="st-nextno" type="number" inputmode="numeric" min="1" step="1" class="input num" placeholder="1" value="${esc(s.NextInvoiceNo != null ? String(s.NextInvoiceNo) : "1")}" />
            </div>
          </div>
          <div class="field">
            <label for="st-terms">Terms &amp; Conditions</label>
            <textarea id="st-terms" class="textarea" rows="2" placeholder="Goods once sold will not be taken back.">${esc(s.Terms || "")}</textarea>
          </div>
          <div class="modal-footer-actions">
            <button type="button" class="btn btn-outline" data-st-cancel>Cancel</button>
            <button type="submit" class="btn btn-primary" id="st-save">Save Settings</button>
          </div>
        </form>
      `
    });

    body.querySelector("[data-st-cancel]").addEventListener("click", () => closeModal());
    body.querySelector("#settings-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const bizName = body.querySelector("#st-biz").value.trim();
      if (!bizName) {
        showToast("Business Name is required.", "error");
        return;
      }

      const stSel = gst ? body.querySelector("#st-state") : null;
      const selOpt = stSel ? stSel.options[stSel.selectedIndex] : null;

      const payload = {
        BusinessName: bizName,
        Address: body.querySelector("#st-addr").value.trim(),
        Phone: body.querySelector("#st-phone").value.trim(),
        GSTIN: gst ? body.querySelector("#st-gstin").value.trim().toUpperCase() : "",
        State: gst && selOpt && selOpt.dataset.stateName ? selOpt.dataset.stateName : "",
        StateCode: gst && stSel ? (stSel.value || "") : "",
        UPI_ID: body.querySelector("#st-upi").value.trim(),
        BankDetails: gst ? body.querySelector("#st-bank").value.trim() : "",
        InvoicePrefix: body.querySelector("#st-prefix").value.trim(),
        NextInvoiceNo: Math.max(1, Math.floor(toNum(body.querySelector("#st-nextno").value) || 1)),
        Terms: body.querySelector("#st-terms").value.trim()
      };

      const saveBtn = body.querySelector("#st-save");
      saveBtn.disabled = true;
      setModalLocked(true);
      saveBtn.innerHTML = `<span class="spinner"></span> Saving…`;

      try {
        await apiPost("saveSettings", payload);
        await syncData({ silent: true });
        setModalLocked(false);
        closeModal(true);
        showToast("Settings saved!", "success");
      } catch (err) {
        setModalLocked(false);
        saveBtn.disabled = false;
        saveBtn.textContent = "Save Settings";
        showToast(err.message || "Failed to save settings.", "error");
      }
    });
  }

  /* ---------------------------------------------------------
     GLOBAL EVENT DELEGATION & BOOTSTRAP
     --------------------------------------------------------- */
  function bindGlobalEvents() {
    // Launcher mode cards
    dom.launcher.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-launch-mode]");
      if (!btn) return;
      enterMode(btn.dataset.launchMode);
    });

    // Header actions
    dom.btnSync.addEventListener("click", () => syncData({ silent: false }));
    dom.syncBannerRetry.addEventListener("click", () => syncData({ silent: false }));
    dom.btnSettings.addEventListener("click", openSettingsModal);
    dom.btnSwitch.addEventListener("click", () => {
      // Directly return to launcher & clear state immediately
      switchSoftware();
    });

    // Bottom navigation tabs
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        navigateTo(btn.dataset.tab);
      });
    });

    // Modal close handlers
    dom.modalClose.addEventListener("click", () => closeModal());
    dom.modalBackdrop.addEventListener("click", () => closeModal());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !dom.modalRoot.classList.contains("hidden")) {
        closeModal();
      }
    });

    // Delegated clicks inside App Main (Dashboard & Bills card buttons + Settings prompt)
    $("app-main").addEventListener("click", (e) => {
      if (e.target.closest("[data-open-settings]")) {
        openSettingsModal();
        return;
      }

      const dashBtn = e.target.closest("[data-dash-action]");
      if (dashBtn) {
        const act = dashBtn.dataset.dashAction;
        if (act === "new-bill") navigateTo("new-bill");
        else if (act === "receive-payment") openReceivePaymentModal(null, () => renderDashboard());
        else if (act === "pending") navigateTo("parties", { filter: "pending" });
        else if (act === "all-bills") navigateTo("bills");
        return;
      }

      const billActBtn = e.target.closest("[data-bill-action]");
      if (billActBtn) {
        const act = billActBtn.dataset.billAction;
        const bill = findBill(billActBtn.dataset.billId, billActBtn.dataset.billNo);
        if (!bill) {
          showToast("Bill record not found. Try syncing.", "error");
          return;
        }
        if (act === "pdf") {
          handleDownloadBillPdf(bill);
        } else if (act === "whatsapp") {
          openWhatsApp(bill.PartyPhone, buildBillWhatsAppText(bill));
        } else if (act === "delete") {
          openConfirmDialog({
            title: "Delete Bill",
            message: `Delete bill <strong>${esc(bill.BillNo || bill.BillID)}</strong> for <strong>${esc(bill.PartyName)}</strong> (${esc(fmtINR(bill.GrandTotal))})? This cannot be undone.`,
            confirmText: "Delete Bill",
            danger: true,
            onConfirm: async () => {
              await apiPost("deleteBill", { BillID: bill.BillID, BillNo: bill.BillNo });
              await syncData({ silent: true });
              showToast("Bill deleted.", "success");
              renderActiveView();
            }
          });
        }
      }
    });
  }

  function registerServiceWorkerAndPWA() {
    // Register relative Service Worker (GitHub Pages subpath-safe)
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.protocol === "http:")) {
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("./sw.js", { scope: "./" })
          .catch(() => {
            // Silently ignore if SW registration is unavailable in the browser context
          });
      });
    }

    // Show clean "Install App" button on Launcher Screen when browser supports install prompt
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (dom.btnInstallApp) {
        dom.btnInstallApp.classList.remove("hidden");
      }
    });

    if (dom.btnInstallApp) {
      dom.btnInstallApp.addEventListener("click", async () => {
        if (!deferredInstallPrompt) return;
        dom.btnInstallApp.disabled = true;
        try {
          deferredInstallPrompt.prompt();
          const { outcome } = await deferredInstallPrompt.userChoice;
          if (outcome === "accepted") {
            showToast("Installing Billing App…", "success");
          }
        } catch (_err) {
          // User dismissed or browser aborted prompt
        } finally {
          deferredInstallPrompt = null;
          dom.btnInstallApp.classList.add("hidden");
          dom.btnInstallApp.disabled = false;
        }
      });
    }

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      if (dom.btnInstallApp) {
        dom.btnInstallApp.classList.add("hidden");
      }
      showToast("Billing App installed!", "success");
    });
  }

  function init() {
    bindGlobalEvents();
    registerServiceWorkerAndPWA();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
