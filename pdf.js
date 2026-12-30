/* =========================================================
   Smart Bill Pro — Corporate Bordered A4 Vector PDF (pdf.js)
   Engine: jsPDF 2.5.1 + jspdf-autotable 3.8.2 + qrcodejs
   - Zero html2canvas / html2pdf (never blank)
   - Always uses "Rs. " (standard Helvetica lacks the rupee glyph)
   - Supports Shop Logo, Item Discount, Transport ExtraJSON,
     HSN/SAC Summary, Structured Bank Details, UPI QR, and
     Master Admin Powered By + Website QR footer branding.
   ========================================================= */
(function (global) {
  "use strict";

  const PAGE_W = 210;
  const PAGE_H = 297;
  const M_L = 10;
  const M_R = 10;
  const W = PAGE_W - M_L - M_R; // Exact 190mm full width
  const M_TOP = 7;
  const FOOTER_RESERVE = 21; // Reserved bottom band for Admin branding + Website QR

  const C = {
    indigo: [43, 36, 77],     // #2B244D Business Name
    teal: [0, 137, 123],      // #00897B Tagline Ribbon
    tealSoft: [224, 242, 241],// #E0F2F1 Subtle Total Tint
    tealDark: [0, 105, 92],   // #00695C
    navy: [15, 23, 42],
    dark: [30, 41, 59],
    slate: [71, 85, 105],
    muted: [100, 116, 139],
    lightText: [148, 163, 184],
    border: [30, 41, 59],
    borderSoft: [148, 163, 184],
    lineLight: [203, 213, 225],
    tint: [241, 245, 249],
    tintSoft: [248, 250, 252],
    white: [255, 255, 255],
    emerald: [4, 120, 87],
    red: [220, 38, 38]
  };

  /* ---------------------------------------------------------
     SAFE HELPERS
     --------------------------------------------------------- */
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

  function pdfText(val, fallback = "") {
    const s = val == null ? "" : String(val);
    const cleaned = s
      .replace(/\u20B9/g, "Rs. ")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/\u2022/g, "|")
      .replace(/\u00A0/g, " ")
      .replace(/\r\n/g, "\n")
      .trim();
    return cleaned || fallback;
  }

  function fmtRs(amount, decimals = 2) {
    const val = cleanZero(amount);
    return (
      "Rs. " +
      Math.abs(val).toLocaleString("en-IN", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      })
    );
  }

  function fmtQtyNum(q) {
    const n = toNum(q);
    if (Math.abs(n - Math.round(n)) < 0.0001) return String(Math.round(n));
    return n.toLocaleString("en-IN", { maximumFractionDigits: 3 });
  }

  function fmtDateDisplay(val) {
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
    return pdfText(s, "-");
  }

  function parseJsonSafe(raw, expectArray) {
    if (expectArray && Array.isArray(raw)) return raw;
    if (!expectArray && raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
    if (typeof raw === "string" && raw.trim()) {
      try {
        let parsed = JSON.parse(raw);
        if (typeof parsed === "string" && parsed.trim()) {
          parsed = JSON.parse(parsed);
        }
        if (expectArray) return Array.isArray(parsed) ? parsed : [];
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      } catch (_e) {
        return expectArray ? [] : {};
      }
    }
    return expectArray ? [] : {};
  }

  function parseItems(itemsRaw) {
    return parseJsonSafe(itemsRaw, true);
  }

  function parseExtra(extraRaw) {
    return parseJsonSafe(extraRaw, false);
  }

  function sanitizeFilename(name, fallback = "Document") {
    const cleaned = String(name == null ? "" : name)
      .replace(/[\\/:*?"<>|]+/g, "_")
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60);
    return cleaned || fallback;
  }

  function getStoredPlatformConfig(explicitCfg) {
    if (explicitCfg && typeof explicitCfg === "object") return explicitCfg;
    try {
      const raw = global.localStorage && global.localStorage.getItem("platformConfig");
      if (raw) return JSON.parse(raw) || {};
    } catch (_e) {}
    return {};
  }

  /* ---------------------------------------------------------
     INDIAN CURRENCY WORDS (UPPERCASE & NORMAL)
     --------------------------------------------------------- */
  const ONES = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen"
  ];
  const TENS = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"
  ];

  function twoDigitsToWords(n) {
    if (n < 20) return ONES[n];
    const t = Math.floor(n / 10);
    const o = n % 10;
    return TENS[t] + (o ? " " + ONES[o] : "");
  }

  function threeDigitsToWords(n) {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    let out = "";
    if (h) out += ONES[h] + " Hundred";
    if (rest) out += (out ? " and " : "") + twoDigitsToWords(rest);
    return out;
  }

  function integerToIndianWords(num) {
    num = Math.floor(Math.abs(num));
    if (num === 0) return "Zero";
    const crore = Math.floor(num / 10000000);
    num %= 10000000;
    const lakh = Math.floor(num / 100000);
    num %= 100000;
    const thousand = Math.floor(num / 1000);
    num %= 1000;
    const rest = num;

    const parts = [];
    if (crore) parts.push(integerToIndianWords(crore) + " Crore");
    if (lakh) parts.push(twoDigitsToWords(lakh) + " Lakh");
    if (thousand) parts.push(twoDigitsToWords(thousand) + " Thousand");
    if (rest) {
      if (parts.length > 0 && rest < 100) parts.push("and " + twoDigitsToWords(rest));
      else parts.push(threeDigitsToWords(rest));
    }
    return parts.join(" ");
  }

  function numberToIndianWords(amount) {
    const val = round2(Math.abs(toNum(amount)));
    const rupees = Math.floor(val);
    const paise = Math.round((val - rupees) * 100);
    let out = "Rupees " + integerToIndianWords(rupees);
    if (paise > 0) out += " and " + twoDigitsToWords(paise) + " Paise";
    return out + " Only";
  }

  function numberToUpperIndianRupeesWords(amount) {
    const val = round2(Math.abs(toNum(amount)));
    const rupees = Math.floor(val);
    const paise = Math.round((val - rupees) * 100);
    let out = integerToIndianWords(rupees) + " Rupees";
    if (paise > 0) out += " and " + twoDigitsToWords(paise) + " Paise";
    return (out + " Only").toUpperCase();
  }

  /* ---------------------------------------------------------
     QR CODE & LOGO HELPERS
     --------------------------------------------------------- */
  function buildUpiUri(upiId, payeeName, amount, note) {
    const pa = String(upiId || "").replace(/\s+/g, "").trim();
    if (!pa) return "";
    const pn = encodeURIComponent(String(payeeName || "Shop").trim());
    const amNum = round2(amount);
    const parts = [`pa=${pa}`, `pn=${pn}`];
    if (amNum > 0) parts.push(`am=${amNum.toFixed(2)}`);
    parts.push("cu=INR");
    if (note) parts.push(`tn=${encodeURIComponent(String(note).trim().slice(0, 60))}`);
    return `upi://pay?${parts.join("&")}`;
  }

  function generateQrDataUrl(text) {
    return new Promise((resolve) => {
      const content = String(text || "").trim();
      if (!content || typeof global.QRCode !== "function") {
        resolve("");
        return;
      }
      const holder = document.createElement("div");
      holder.style.position = "fixed";
      holder.style.left = "-9999px";
      holder.style.top = "-9999px";
      holder.style.width = "256px";
      holder.style.height = "256px";
      holder.style.background = "#FFFFFF";
      document.body.appendChild(holder);

      try {
        new global.QRCode(holder, {
          text: content,
          width: 256,
          height: 256,
          colorDark: "#0F172A",
          colorLight: "#FFFFFF",
          correctLevel: global.QRCode.CorrectLevel.M
        });
      } catch (_e) {
        if (holder.parentNode) holder.parentNode.removeChild(holder);
        resolve("");
        return;
      }

      setTimeout(() => {
        try {
          const canvas = holder.querySelector("canvas");
          const img = holder.querySelector("img");
          let dataUrl = "";
          if (canvas && typeof canvas.toDataURL === "function") {
            dataUrl = canvas.toDataURL("image/png");
          } else if (img && img.src && img.src.startsWith("data:image/png")) {
            dataUrl = img.src;
          } else if (img && img.complete && img.naturalWidth > 0) {
            const c = document.createElement("canvas");
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            c.getContext("2d").drawImage(img, 0, 0);
            dataUrl = c.toDataURL("image/png");
          }
          resolve(dataUrl);
        } catch (_e) {
          resolve("");
        } finally {
          if (holder.parentNode) holder.parentNode.removeChild(holder);
        }
      }, 100);
    });
  }

  function generateUpiQrDataUrl(upiId, payeeName, amount, note) {
    const uri = buildUpiUri(upiId, payeeName, amount, note);
    if (!uri) return Promise.resolve("");
    return generateQrDataUrl(uri);
  }

  function measureLogo(dataUrl) {
    return new Promise((resolve) => {
      const src = String(dataUrl || "").trim();
      if (!src || !src.startsWith("data:image/")) {
        resolve(null);
        return;
      }
      const format = /^data:image\/jpe?g/i.test(src)
        ? "JPEG"
        : /^data:image\/webp/i.test(src)
        ? "WEBP"
        : "PNG";

      if (typeof global.Image !== "function") {
        resolve({ src, format, w: 1, h: 1 });
        return;
      }
      const img = new global.Image();
      const timer = setTimeout(() => resolve({ src, format, w: 1, h: 1 }), 1200);
      img.onload = () => {
        clearTimeout(timer);
        resolve({ src, format, w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = src;
    });
  }

  function fitAspect(natW, natH, boxW, boxH) {
    const ratio = Math.min(boxW / Math.max(1, natW), boxH / Math.max(1, natH));
    return {
      w: Math.max(1, natW * ratio),
      h: Math.max(1, natH * ratio)
    };
  }

  /* ---------------------------------------------------------
     jsPDF COMMON BLOCKS
     --------------------------------------------------------- */
  function createPdfDoc() {
    if (!global.jspdf || typeof global.jspdf.jsPDF !== "function") {
      throw new Error("jsPDF library failed to load. Please refresh the page.");
    }
    const { jsPDF } = global.jspdf;
    const doc = new jsPDF("p", "mm", "a4");
    if (typeof doc.autoTable !== "function") {
      throw new Error("jsPDF AutoTable plugin failed to load. Please refresh the page.");
    }
    return doc;
  }

  function ensureSpace(doc, currentY, neededH) {
    if (currentY + neededH > PAGE_H - FOOTER_RESERVE) {
      doc.addPage();
      return M_TOP + 2;
    }
    return currentY;
  }

  // Shared Corporate Top Header Block (Business Name #2B244D + Teal Tagline Ribbon #00897B + Logo Right)
  function drawCorporateHeader(doc, settings, logoInfo, startY) {
    const leftW = 140;
    const gap = 4;
    const logoBoxX = M_L + leftW + gap; // x = 154
    const logoBoxW = W - leftW - gap;   // 46mm
    const bizName = pdfText(settings.BusinessName, "BUSINESS NAME").toUpperCase();
    const tagline = pdfText(settings.Tagline);
    const bizAddr = pdfText(settings.Address);
    const tel = pdfText(settings.Phone);
    const web = pdfText(settings.Website);
    const email = pdfText(settings.Email);

    // 1. Business Name (20pt bold uppercase, auto-shrinks gently only if very wide)
    let titleSize = 20;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(titleSize);
    while (doc.getTextWidth(bizName) > leftW - 2 && titleSize > 12.5) {
      titleSize -= 0.5;
      doc.setFontSize(titleSize);
    }
    doc.setTextColor(...C.indigo);
    const nameLines = doc.splitTextToSize(bizName, leftW - 1);
    let ly = startY + (titleSize >= 18 ? 7.2 : 6);
    doc.text(nameLines, M_L, ly);
    ly += (nameLines.length - 1) * (titleSize * 0.42) + 2.4;

    // 2. Full Teal Ribbon Bar (#00897B) with white bold 9.5pt Tagline
    const ribbonH = tagline ? 7.0 : 2.2;
    doc.setFillColor(...C.teal);
    doc.rect(M_L, ly, leftW, ribbonH, "F");
    if (tagline) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(...C.white);
      const tLine = doc.splitTextToSize(tagline, leftW - 6)[0];
      doc.text(tLine, M_L + 3, ly + 4.8);
    }
    ly += ribbonH + 3.4;

    // 3. Two mini-columns below ribbon: Address (left 76mm) | Tel/Web/Email (right 62mm)
    const addrW = 76;
    const contactX = M_L + addrW + 2;
    const contactW = leftW - addrW - 2;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(...C.dark);
    const addrLines = bizAddr ? doc.splitTextToSize(bizAddr, addrW).slice(0, 3) : [];
    if (addrLines.length) doc.text(addrLines, M_L, ly);
    const addrEndY = ly + addrLines.length * 3.4;

    let cy = ly;
    const contacts = [];
    if (tel) contacts.push(["Tel: ", tel]);
    if (web) contacts.push(["Web: ", web]);
    if (email) contacts.push(["Email: ", email]);
    doc.setFontSize(7.6);
    contacts.forEach(([k, v]) => {
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...C.indigo);
      doc.text(k, contactX, cy);
      const kw = doc.getTextWidth(k);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...C.dark);
      doc.text(doc.splitTextToSize(v, Math.max(20, contactW - kw))[0], contactX + kw, cy);
      cy += 3.5;
    });

    const leftEndY = Math.max(addrEndY, cy, startY + 26);
    const logoBoxH = Math.max(24, leftEndY - startY - 1);

    // 4. Right Logo Box (aspect-ratio preserved, never stretched)
    if (logoInfo && logoInfo.src) {
      const fitted = fitAspect(logoInfo.w, logoInfo.h, logoBoxW - 3, logoBoxH - 3);
      const lx = logoBoxX + (logoBoxW - fitted.w) / 2;
      const lImgY = startY + (logoBoxH - fitted.h) / 2;
      try {
        doc.addImage(logoInfo.src, logoInfo.format, lx, lImgY, fitted.w, fitted.h);
      } catch (_e) {
        // Ignore broken base64 logo safely without crashing PDF
      }
    }

    return Math.max(leftEndY, startY + logoBoxH) + 2;
  }

  // Shared Admin Branding + Website QR Footer Bar (drawn on last page or every page)
  function drawAdminFooterBar(doc, platformConfig, websiteQrDataUrl, showPageNumbers) {
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";
    const poweredBy = showBrand ? pdfText(cfg.PoweredByText) : "";
    const websiteUrl = showBrand ? pdfText(cfg.WebsiteURL) : "";
    const hasWebQr = Boolean(showBrand && websiteUrl && websiteQrDataUrl);

    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i += 1) {
      doc.setPage(i);
      const lineY = PAGE_H - 19.5;
      doc.setDrawColor(...C.lineLight);
      doc.setLineWidth(0.25);
      doc.line(M_L, lineY, PAGE_W - M_R, lineY);

      // Left side: Thank you + Powered By
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.0);
      doc.setTextColor(...C.slate);
      doc.text("Thank you for shopping with us!", M_L, lineY + 5.6);

      if (poweredBy) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.4);
        doc.setTextColor(...C.indigo);
        doc.text(poweredBy, M_L, lineY + 10.4);
      }
      if (websiteUrl && showBrand) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.8);
        doc.setTextColor(...C.tealDark);
        doc.text(doc.splitTextToSize(websiteUrl, 130)[0], M_L, lineY + 14.3);
      } else if (showPageNumbers && pageCount > 1) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.8);
        doc.setTextColor(...C.muted);
        doc.text(`Page ${i} of ${pageCount}`, M_L, lineY + 14.3);
      }

      // Right side: Website QR (16mm x 16mm) + Scan Website caption
      if (hasWebQr) {
        const qrX = PAGE_W - M_R - 16;
        const qrY = lineY + 1.5;
        doc.addImage(websiteQrDataUrl, "PNG", qrX, qrY, 16, 16);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.3);
        doc.setTextColor(...C.slate);
        doc.text("Scan Website", qrX - 2, qrY + 9.2, { align: "right" });
        if (showPageNumbers && pageCount > 1) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(6.2);
          doc.setTextColor(...C.muted);
          doc.text(`Page ${i}/${pageCount}`, qrX - 2, qrY + 13.5, { align: "right" });
        }
      } else if (showPageNumbers && pageCount > 1) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.2);
        doc.setTextColor(...C.muted);
        doc.text(`Page ${i} of ${pageCount}`, PAGE_W - M_R, lineY + 10.5, { align: "right" });
      }
    }
  }

  function getBillSaveFilename(bill, mode) {
    const def = mode === "GST" ? "INVOICE" : "BILL";
    const safeNo = sanitizeFilename(bill.BillNo || bill.BillID || def, def);
    const safeParty = sanitizeFilename(bill.PartyName || "Customer", "Customer");
    return `${safeNo}_${safeParty}.pdf`;
  }

  function getStructuredBankLines(settings) {
    const name = pdfText(settings.BankName);
    const branch = pdfText(settings.BankBranch);
    const acc = pdfText(settings.BankAccount);
    const ifsc = pdfText(settings.BankIFSC);
    const upi = pdfText(settings.UPI_ID);
    const rows = [];
    if (name) rows.push(["Name", name]);
    if (branch) rows.push(["Branch", branch]);
    if (acc) rows.push(["Acc. Number", acc]);
    if (ifsc) rows.push(["IFSC", ifsc]);
    if (upi) rows.push(["UPI ID", upi]);
    if (rows.length === 0 && settings.BankDetails) {
      return { rows: [], legacy: pdfText(settings.BankDetails) };
    }
    return { rows, legacy: "" };
  }

  /* ---------------------------------------------------------
     CORPORATE BILL / CREDIT NOTE / DEBIT NOTE PDF (GST & NON-GST)
     downloadBillPDF(bill, settings, mode, platformConfig, docOpts)
     downloadNotePDF(note, settings, mode, platformConfig)
     --------------------------------------------------------- */
  async function downloadBillPDF(bill = {}, settings = {}, mode = "GST", platformConfig = null, docOpts = null) {
    const isGst = mode === "GST";
    const opts = docOpts && typeof docOpts === "object" ? docOpts : {};
    const isNote = Boolean(opts.isNote);
    const noteType = isNote ? (String(opts.noteType || bill.NoteType || "Credit").toLowerCase() === "debit" ? "Debit" : "Credit") : "";
    const isCreditNote = isNote && noteType === "Credit";
    const isDebitNote = isNote && noteType === "Debit";

    const safeBill = bill && typeof bill === "object" ? bill : {};
    const safeSettings = settings && typeof settings === "object" ? settings : {};
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";

    const doc = createPdfDoc();
    const items = parseItems(safeBill.ItemsJSON);
    const extra = isNote ? {} : parseExtra(safeBill.ExtraJSON);

    const bizName = pdfText(safeSettings.BusinessName, "Business Name");
    const bizGstin = isGst ? pdfText(safeSettings.GSTIN) : "";
    const bizPan = isGst ? pdfText(safeSettings.PAN) : "";
    const bizUpi = isCreditNote ? "" : pdfText(safeSettings.UPI_ID); // Never show UPI QR on Credit Note
    const terms = pdfText(safeSettings.Terms);

    const billNo = pdfText(
      isNote ? safeBill.NoteNo || safeBill.NoteID : safeBill.BillNo || safeBill.BillID,
      "-"
    );
    const billDate = fmtDateDisplay(isNote ? safeBill.NoteDate || safeBill.BillDate : safeBill.BillDate);
    const partyName = pdfText(safeBill.PartyName, "Customer");
    const partyAddr = pdfText(safeBill.PartyAddress);
    const partyPhone = pdfText(safeBill.PartyPhone);
    const partyGstin = isGst ? pdfText(safeBill.PartyGSTIN) : "";
    const placeOfSupply = isGst ? pdfText(safeBill.PartyState) : "";

    // Calculate rows, discounts, taxable, and HSN groups accurately
    let totalQty = 0;
    let totalItemDisc = 0;
    let computedTaxable = 0;
    let computedTax = 0;
    const hsnMap = new Map();

    const itemTableRows = items.map((it, idx) => {
      const qty = toNum(it.qty);
      const unit = pdfText(it.unit, "NOS").toUpperCase();
      const rate = round2(it.rate);
      const gross = round2(qty * rate);
      const dType = String(it.discountType || "Rs").trim();
      const dVal = Math.max(0, toNum(it.discountValue));
      let disc = 0;
      if (it.discount !== undefined && it.discount !== null && it.discount !== "") {
        disc = Math.min(gross, Math.max(0, round2(it.discount)));
      } else if (dType === "%" && dVal > 0) {
        disc = Math.min(gross, round2((gross * dVal) / 100));
      } else if (dVal > 0) {
        disc = Math.min(gross, round2(dVal));
      }
      const discLabel =
        disc > 0
          ? dType === "%" && dVal > 0
            ? `${fmtQtyNum(dVal)}% (${disc.toFixed(2)})`
            : fmtRs(disc)
          : "Rs. 0.00";
      const lineNet = it.taxable != null && isGst
        ? round2(it.taxable)
        : Math.max(0, round2(gross - disc));

      totalQty = round2(totalQty + qty);
      totalItemDisc = round2(totalItemDisc + disc);

      if (isGst) {
        const gRate = toNum(it.gstRate);
        const taxAmt = it.taxAmount != null ? round2(it.taxAmount) : round2((lineNet * gRate) / 100);
        computedTaxable = round2(computedTaxable + lineNet);
        computedTax = round2(computedTax + taxAmt);

        const hsnKey = pdfText(it.hsn, "N/A");
        const prev = hsnMap.get(hsnKey) || { hsn: hsnKey, taxable: 0, tax: 0, rates: new Set() };
        prev.taxable = round2(prev.taxable + lineNet);
        prev.tax = round2(prev.tax + taxAmt);
        prev.rates.add(gRate);
        hsnMap.set(hsnKey, prev);

        return [
          String(idx + 1),
          pdfText(it.name, "-"),
          pdfText(it.hsn, "-"),
          `${fmtQtyNum(qty)} ${unit}`,
          fmtRs(rate),
          discLabel,
          fmtRs(lineNet)
        ];
      }

      const amount = it.total != null ? round2(it.total) : lineNet;
      computedTaxable = round2(computedTaxable + amount);
      return [
        String(idx + 1),
        pdfText(it.name, "-"),
        `${fmtQtyNum(qty)} ${unit}`,
        fmtRs(rate),
        discLabel,
        fmtRs(amount)
      ];
    });

    const billExtraDiscount = !isGst ? Math.max(0, round2(safeBill.Discount)) : 0;
    const totalDiscount = round2(
      safeBill.TotalDiscount != null && toNum(safeBill.TotalDiscount) > 0
        ? safeBill.TotalDiscount
        : totalItemDisc + billExtraDiscount
    );

    const subTotalTaxable = isGst
      ? (toNum(safeBill.TaxableAmount) > 0 ? round2(safeBill.TaxableAmount) : computedTaxable)
      : (toNum(safeBill.SubTotal) > 0 ? round2(safeBill.SubTotal) : computedTaxable);

    let cgst = isGst ? round2(safeBill.CGST) : 0;
    let sgst = isGst ? round2(safeBill.SGST) : 0;
    let igst = isGst ? round2(safeBill.IGST) : 0;
    if (isGst && cgst === 0 && sgst === 0 && igst === 0 && computedTax > 0) {
      cgst = round2(computedTax / 2);
      sgst = round2(computedTax - cgst);
    }
    const isIgst = isGst && igst > 0.004 && cgst <= 0.004 && sgst <= 0.004;
    const totalTaxAmt = isGst ? round2(cgst + sgst + igst) : 0;
    const roundOff = isGst ? round2(safeBill.RoundOff) : 0;

    const grandTotal =
      toNum(safeBill.GrandTotal) > 0
        ? round2(safeBill.GrandTotal)
        : isGst
        ? Math.round(subTotalTaxable + totalTaxAmt)
        : Math.max(0, round2(subTotalTaxable - billExtraDiscount));

    const hasPaySummary =
      safeBill.PaidAmount !== undefined &&
      safeBill.PaidAmount !== null &&
      safeBill.PaidAmount !== "" &&
      Number.isFinite(Number(safeBill.PaidAmount));
    const paidAmount = hasPaySummary
      ? round2(safeBill.PaidAmount)
      : round2(safeBill.PaidAtCreation);
    const balanceDue =
      safeBill.BalanceDue !== undefined &&
      safeBill.BalanceDue !== null &&
      safeBill.BalanceDue !== "" &&
      Number.isFinite(Number(safeBill.BalanceDue))
        ? Math.max(0, round2(safeBill.BalanceDue))
        : Math.max(0, round2(grandTotal - paidAmount));
    const payMode = pdfText(safeBill.PaymentMode);

    // Load Logo + UPI QR (omitted on Credit Note!) + Website QR in parallel
    const qrAmt = isDebitNote ? grandTotal : balanceDue > 0 ? balanceDue : grandTotal;
    const qrTag = isDebitNote ? `DN ${billNo}` : `Bill ${billNo}`;
    const [logoInfo, upiQrDataUrl, websiteQrDataUrl] = await Promise.all([
      measureLogo(safeSettings.LogoDataURL),
      !isCreditNote && bizUpi
        ? generateUpiQrDataUrl(bizUpi, bizName, qrAmt, qrTag)
        : Promise.resolve(""),
      showBrand && cfg.WebsiteURL ? generateQrDataUrl(cfg.WebsiteURL) : Promise.resolve("")
    ]);

    /* ---- 1. TOP HEADER BLOCK ---- */
    let y = drawCorporateHeader(doc, safeSettings, logoInfo, M_TOP);

    /* ---- 2. BORDERED TITLE STRIP (190mm) ---- */
    const stripH = 8.5;
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.35);
    doc.rect(M_L, y, W, stripH);

    // Left: PAN (or GSTIN in GST mode)
    if (isGst) {
      const leftLabel = bizPan
        ? `PAN: ${bizPan}`
        : bizGstin
        ? `GSTIN: ${bizGstin}`
        : "";
      if (leftLabel) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.6);
        doc.setTextColor(...C.navy);
        doc.text(leftLabel, M_L + 3, y + 5.4);
        // Also display GSTIN subtly if both PAN and GSTIN exist
        if (bizPan && bizGstin) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(6.4);
          doc.setTextColor(...C.slate);
          doc.text(`GSTIN: ${bizGstin}`, M_L + 3 + doc.getTextWidth(leftLabel) + 3, y + 5.3);
        }
      }
    }

    // Center: TAX INVOICE / ESTIMATE / BILL / CREDIT NOTE / DEBIT NOTE
    const docHeading = isCreditNote
      ? "CREDIT NOTE"
      : isDebitNote
      ? "DEBIT NOTE"
      : isGst
      ? "TAX INVOICE"
      : "ESTIMATE / BILL";
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...(isCreditNote ? C.emerald : isDebitNote ? [180, 83, 9] : C.indigo));
    doc.text(docHeading, M_L + W / 2, y + 5.8, { align: "center" });

    // Right: ORIGINAL FOR RECIPIENT
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.6);
    doc.setTextColor(...C.dark);
    doc.text("ORIGINAL FOR RECIPIENT", PAGE_W - M_R - 3, y + 5.4, { align: "right" });
    y += stripH;

    /* ---- 3. 2-COLUMN CUSTOMER & INVOICE/NOTE META BOX (50% / 50%) ---- */
    const colW = W / 2; // 95mm each
    const custRows = [["M/S", partyName]];
    if (partyAddr) custRows.push(["Address", partyAddr]);
    if (partyPhone) custRows.push(["Phone", partyPhone]);
    if (isGst && partyGstin) custRows.push(["GSTIN", partyGstin]);
    if (isGst && placeOfSupply) custRows.push(["Place of Supply", placeOfSupply]);

    const metaRows = isNote
      ? [["Note No.", billNo], ["Note Date", billDate]]
      : [["Invoice No.", billNo], ["Invoice Date", billDate]];

    if (isNote) {
      if (safeBill.OriginalBillNo) metaRows.push(["Original Invoice No.", pdfText(safeBill.OriginalBillNo)]);
      if (safeBill.OriginalBillDate) metaRows.push(["Original Invoice Date", fmtDateDisplay(safeBill.OriginalBillDate)]);
      if (safeBill.Reason) metaRows.push(["Reason", pdfText(safeBill.Reason)]);
    } else if (isGst) {
      if (extra.ChallanNo) metaRows.push(["Challan No", pdfText(extra.ChallanNo)]);
      if (extra.ChallanDate) metaRows.push(["Challan Date", fmtDateDisplay(extra.ChallanDate)]);
      if (extra.EWayBillNo) metaRows.push(["E-Way Bill No.", pdfText(extra.EWayBillNo)]);
      if (extra.Transport) metaRows.push(["Transport", pdfText(extra.Transport)]);
      if (extra.TransportID) metaRows.push(["Transport ID", pdfText(extra.TransportID)]);
    }

    // Pre-measure box height accurately
    doc.setFontSize(8);
    let leftNeeded = 6.2 + 2.6; // subheader + pad
    custRows.forEach(([, v]) => {
      const lines = doc.splitTextToSize(v, colW - 28);
      leftNeeded += Math.max(4.1, lines.length * 3.4 + 0.8);
    });
    let rightNeeded = 3.0;
    metaRows.forEach(([, v]) => {
      const lines = doc.splitTextToSize(v, colW - 32);
      rightNeeded += Math.max(4.0, lines.length * 3.3 + 0.7);
    });
    const metaBoxH = Math.max(22, leftNeeded, rightNeeded);

    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.35);
    doc.rect(M_L, y, W, metaBoxH);
    doc.line(M_L + colW, y, M_L + colW, y + metaBoxH);

    // Left subheader bar: Customer Detail
    doc.setFillColor(...C.tint);
    doc.rect(M_L + 0.2, y + 0.2, colW - 0.4, 5.8, "F");
    doc.setDrawColor(...C.borderSoft);
    doc.setLineWidth(0.2);
    doc.line(M_L, y + 6.0, M_L + colW, y + 6.0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(...C.navy);
    doc.text("Customer Detail", M_L + colW / 2, y + 4.2, { align: "center" });

    let cy = y + 9.6;
    custRows.forEach(([k, v], i) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.6);
      doc.setTextColor(...C.slate);
      doc.text(`${k}`, M_L + 2.5, cy);
      doc.text(":", M_L + 24, cy);
      doc.setFont("helvetica", i === 0 ? "bold" : "normal");
      doc.setFontSize(i === 0 ? 8.3 : 7.8);
      doc.setTextColor(...C.navy);
      const lines = doc.splitTextToSize(v, colW - 28.5);
      doc.text(lines, M_L + 26.2, cy);
      cy += Math.max(4.2, lines.length * 3.6 + 0.8);
    });

    // Right key-value rows
    let ry = y + 4.4;
    const rx = M_L + colW + 3;
    metaRows.forEach(([k, v], i) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(...C.slate);
      doc.text(k, rx, ry);
      doc.text(":", rx + 25, ry);
      doc.setFont("helvetica", i === 0 ? "bold" : "normal");
      doc.setFontSize(i === 0 ? 8.5 : 7.6);
      doc.setTextColor(...C.navy);
      const lines = doc.splitTextToSize(v, colW - 32);
      doc.text(lines, rx + 27.5, ry);
      ry += Math.max(4.0, lines.length * 3.3 + 0.7);
    });
    y += metaBoxH;

    /* ---- 4. MAIN ITEMS TABLE (TALL BORDERED BOX) ---- */
    const gstWidths = [10, 58, 19, 20, 27, 25, 31]; // 190mm
    const nonGstWidths = [12, 74, 22, 27, 25, 30];  // 190mm
    const colWidths = isGst ? gstWidths : nonGstWidths;

    const headCols = isGst
      ? [["Sr.\nNo.", "Name of Product / Service", "HSN / SAC", "Qty", "Rate", "Disc", "Taxable Value"]]
      : [["Sr.\nNo.", "Name of Product / Service", "Qty", "Rate", "Disc", "Amount"]];

    const colStyles = isGst
      ? {
          0: { cellWidth: gstWidths[0], halign: "center" },
          1: { cellWidth: gstWidths[1], halign: "left" },
          2: { cellWidth: gstWidths[2], halign: "center" },
          3: { cellWidth: gstWidths[3], halign: "right" },
          4: { cellWidth: gstWidths[4], halign: "right" },
          5: { cellWidth: gstWidths[5], halign: "right" },
          6: { cellWidth: gstWidths[6], halign: "right", fontStyle: "bold" }
        }
      : {
          0: { cellWidth: nonGstWidths[0], halign: "center" },
          1: { cellWidth: nonGstWidths[1], halign: "left" },
          2: { cellWidth: nonGstWidths[2], halign: "right" },
          3: { cellWidth: nonGstWidths[3], halign: "right" },
          4: { cellWidth: nonGstWidths[4], halign: "right" },
          5: { cellWidth: nonGstWidths[5], halign: "right", fontStyle: "bold" }
        };

    const tableTopY = y;
    doc.autoTable({
      startY: tableTopY,
      margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 },
      head: headCols,
      body:
        itemTableRows.length > 0
          ? itemTableRows
          : [isGst ? ["-", "No items recorded", "-", "-", "-", "-", "-"] : ["-", "No items recorded", "-", "-", "-", "-"]],
      theme: "plain",
      styles: {
        font: "helvetica",
        fontSize: 7.7,
        cellPadding: { top: 2.3, right: 2.0, bottom: 2.3, left: 2.0 },
        textColor: C.navy,
        valign: "top",
        lineColor: C.lineLight,
        lineWidth: 0
      },
      headStyles: {
        fillColor: C.tint,
        textColor: C.navy,
        fontStyle: "bold",
        fontSize: 7.5,
        halign: "center",
        valign: "middle",
        lineColor: C.border,
        lineWidth: 0.25
      },
      columnStyles: colStyles,
      didDrawPage: (data) => {
        // Draw crisp vertical column dividers inside the rendered rows
        const start = data.pageNumber === 1 ? tableTopY : data.settings.margin.top;
        doc.setDrawColor(...C.border);
        doc.setLineWidth(0.3);
        doc.rect(M_L, start, W, data.cursor.y - start);
        let cxLine = M_L;
        for (let i = 0; i < colWidths.length - 1; i += 1) {
          cxLine += colWidths[i];
          doc.setDrawColor(...C.lineLight);
          doc.setLineWidth(0.2);
          doc.line(cxLine, start, cxLine, data.cursor.y);
        }
      }
    });

    y = doc.lastAutoTable.finalY;

    // Extend tall bordered box dynamically so 1-page corporate invoices look balanced AND fit cleanly
    const estHsnH = isGst ? 14 + Math.max(1, hsnMap.size) * 5.2 + 7.5 : 0;
    const estBottomBlocksH = 22 + 12 + 11.5 + estHsnH + 54;
    const maxSafeBottom = PAGE_H - FOOTER_RESERVE - estBottomBlocksH;
    const minBodyH = isGst ? 46 : 70;
    const targetBottom = Math.min(maxSafeBottom, tableTopY + minBodyH);
    if (doc.internal.getNumberOfPages() === 1 && y < targetBottom) {
      doc.setDrawColor(...C.border);
      doc.setLineWidth(0.3);
      doc.rect(M_L, y, W, targetBottom - y);
      let cxLine = M_L;
      for (let i = 0; i < colWidths.length - 1; i += 1) {
        cxLine += colWidths[i];
        doc.setDrawColor(...C.lineLight);
        doc.setLineWidth(0.2);
        doc.line(cxLine, y, cxLine, targetBottom);
      }
      y = targetBottom;
    }

    // Inside bottom of item box: Right-aligned subtotal & tax/discount breakup lines
    const breakupLines = [];
    if (isGst) {
      breakupLines.push(["Taxable Amount", fmtRs(subTotalTaxable), false]);
      if (isIgst) {
        breakupLines.push(["Add: IGST", fmtRs(igst), false]);
      } else {
        breakupLines.push(["Add: CGST", fmtRs(cgst), false]);
        breakupLines.push(["Add: SGST", fmtRs(sgst), false]);
      }
      if (Math.abs(roundOff) >= 0.005) {
        breakupLines.push(["Round Off", `${roundOff >= 0 ? "+" : "-"}${fmtRs(Math.abs(roundOff))}`, false]);
      }
    } else {
      breakupLines.push(["Sub Total", fmtRs(subTotalTaxable), false]);
      if (billExtraDiscount > 0.004) {
        breakupLines.push(["Less: Extra Bill Discount", `- ${fmtRs(billExtraDiscount)}`, true]);
      }
    }

    const breakupH = breakupLines.length * 4.3 + 2.8;
    y = ensureSpace(doc, y, breakupH + 14);
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.3);
    doc.rect(M_L, y, W, breakupH);

    // Subtle left notes inside breakup area if present
    if (safeBill.Notes) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.2);
      doc.setTextColor(...C.slate);
      doc.text("Note:", M_L + 3, y + 4.4);
      doc.setFont("helvetica", "normal");
      doc.text(doc.splitTextToSize(pdfText(safeBill.Notes), 104).slice(0, 3), M_L + 11.5, y + 4.4);
    }

    const valColW = colWidths[colWidths.length - 1];
    const lblRightX = PAGE_W - M_R - valColW - 4;
    let byLine = y + 4.2;
    breakupLines.forEach(([lbl, val, isGreen]) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.7);
      doc.setTextColor(...(isGreen ? C.emerald : C.dark));
      doc.text(lbl, lblRightX, byLine, { align: "right" });
      doc.setFont("helvetica", "bold");
      doc.text(val, PAGE_W - M_R - 2.2, byLine, { align: "right" });
      byLine += 4.3;
    });
    y += breakupH;

    // Bottom Bordered TOTAL ROW (Total | Total Qty | Total Disc | Grand Total)
    const totRowH = 7.4;
    doc.setFillColor(...C.tealSoft);
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.35);
    doc.rect(M_L, y, W, totRowH, "FD");

    const qtyRightX = isGst
      ? M_L + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] - 2
      : M_L + colWidths[0] + colWidths[1] + colWidths[2] - 2;
    const discRightX = isGst
      ? M_L + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4] + colWidths[5] - 2
      : M_L + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4] - 2;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(...C.navy);
    doc.text("Total", M_L + colWidths[0] + 2, y + 4.9);
    doc.setFontSize(7.5);
    doc.text(fmtQtyNum(totalQty), qtyRightX, y + 4.9, { align: "right" });
    doc.text(fmtRs(totalDiscount), discRightX, y + 4.9, { align: "right" });
    doc.setFontSize(9.0);
    doc.setTextColor(...C.indigo);
    doc.text(fmtRs(grandTotal), PAGE_W - M_R - 2.2, y + 5.0, { align: "right" });
    y += totRowH;

    // Compact Paid & Balance strip (for Invoices) OR Impact strip (for Credit/Debit Notes)
    const payStripH = 5.0;
    doc.setFillColor(...C.tintSoft);
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.25);
    doc.rect(M_L, y, W, payStripH, "FD");
    if (isNote) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.4);
      doc.setTextColor(...(isCreditNote ? C.emerald : [180, 83, 9]));
      const impactText = isCreditNote
        ? `Accounting Impact: Reduces ${partyName} Outstanding by ${fmtRs(grandTotal)}`
        : `Accounting Impact: Increases ${partyName} Outstanding by ${fmtRs(grandTotal)}`;
      doc.text(doc.splitTextToSize(impactText, W - 6)[0], M_L + 3, y + 3.5);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.3);
      doc.setTextColor(...C.slate);
      doc.text(`Paid${payMode ? ` (${payMode})` : ""}: `, M_L + 3, y + 3.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...C.emerald);
      doc.text(fmtRs(paidAmount), M_L + 22 + (payMode ? doc.getTextWidth(` (${payMode})`) : 0), y + 3.5);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(...C.slate);
      doc.text("Balance Due: ", PAGE_W - M_R - 28, y + 3.5, { align: "right" });
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...(balanceDue > 0.004 ? C.red : C.emerald));
      doc.text(fmtRs(balanceDue), PAGE_W - M_R - 2.5, y + 3.5, { align: "right" });
    }
    y += payStripH;

    /* ---- 5. AMOUNT IN WORDS ROW (WITH E & O.E.) ---- */
    const wordsUpper = numberToUpperIndianRupeesWords(grandTotal);
    const wordLines = doc.splitTextToSize(wordsUpper, W - 26);
    const wordsBoxH = Math.max(10.2, 6.0 + wordLines.length * 3.5);
    y = ensureSpace(doc, y, wordsBoxH + 8);

    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.3);
    doc.rect(M_L, y, W, wordsBoxH);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.9);
    doc.setTextColor(...C.muted);
    doc.text("Total in words", M_L + 3, y + 3.7);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.9);
    doc.setTextColor(...C.slate);
    doc.text("(E & O.E.)", PAGE_W - M_R - 3, y + 3.7, { align: "right" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.9);
    doc.setTextColor(...C.navy);
    doc.text(wordLines, M_L + 3, y + 7.6);
    y += wordsBoxH;

    /* ---- 6. HSN / SAC TAX SUMMARY TABLE (GST MODE ONLY) ---- */
    if (isGst) {
      y = ensureSpace(doc, y, 30);
      const hsnGroups = Array.from(hsnMap.values()).sort((a, b) => a.hsn.localeCompare(b.hsn));

      let sumTaxable = 0;
      let sumCgst = 0;
      let sumSgst = 0;
      let sumIgst = 0;
      let sumTaxAll = 0;

      const hsnHead = isIgst
        ? [["HSN / SAC", "Taxable Value", "IGST %", "IGST Amount", "Total Tax"]]
        : [["HSN / SAC", "Taxable Value", "CGST %", "CGST Amt", "SGST %", "SGST Amt", "Total"]];

      const hsnBody = hsnGroups.map((g) => {
        const rates = Array.from(g.rates);
        const rateLabel = rates.length === 1 ? rates[0] : null;
        sumTaxable = round2(sumTaxable + g.taxable);
        sumTaxAll = round2(sumTaxAll + g.tax);

        if (isIgst) {
          sumIgst = round2(sumIgst + g.tax);
          return [
            g.hsn,
            fmtRs(g.taxable),
            rateLabel != null ? `${rateLabel}%` : "Mix",
            fmtRs(g.tax),
            fmtRs(g.tax)
          ];
        }
        const gCgst = round2(g.tax / 2);
        const gSgst = round2(g.tax - gCgst);
        sumCgst = round2(sumCgst + gCgst);
        sumSgst = round2(sumSgst + gSgst);
        return [
          g.hsn,
          fmtRs(g.taxable),
          rateLabel != null ? `${rateLabel / 2}%` : "Mix",
          fmtRs(gCgst),
          rateLabel != null ? `${rateLabel / 2}%` : "Mix",
          fmtRs(gSgst),
          fmtRs(g.tax)
        ];
      });

      const hsnFoot = isIgst
        ? [["Total", fmtRs(sumTaxable), "-", fmtRs(sumIgst), fmtRs(sumTaxAll)]]
        : [["Total", fmtRs(sumTaxable), "-", fmtRs(sumCgst), "-", fmtRs(sumSgst), fmtRs(sumTaxAll)]];

      doc.autoTable({
        startY: y,
        margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 },
        tableWidth: W,
        head: hsnHead,
        body: hsnBody.length > 0 ? hsnBody : [isIgst ? ["-", fmtRs(0), "-", fmtRs(0), fmtRs(0)] : ["-", fmtRs(0), "-", fmtRs(0), "-", fmtRs(0), fmtRs(0)]],
        foot: hsnFoot,
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: 7.2,
          cellPadding: 1.9,
          textColor: C.navy,
          lineColor: C.borderSoft,
          lineWidth: 0.2,
          halign: "right"
        },
        headStyles: {
          fillColor: C.tint,
          textColor: C.navy,
          fontStyle: "bold",
          halign: "center",
          lineColor: C.border,
          lineWidth: 0.25
        },
        footStyles: {
          fillColor: C.tintSoft,
          textColor: C.navy,
          fontStyle: "bold",
          lineColor: C.border,
          lineWidth: 0.25
        },
        columnStyles: isIgst
          ? {
              0: { cellWidth: 34, halign: "center" },
              1: { cellWidth: 44 },
              2: { cellWidth: 24, halign: "center" },
              3: { cellWidth: 44 },
              4: { cellWidth: 44, fontStyle: "bold" }
            }
          : {
              0: { cellWidth: 26, halign: "center" },
              1: { cellWidth: 36 },
              2: { cellWidth: 16, halign: "center" },
              3: { cellWidth: 31 },
              4: { cellWidth: 16, halign: "center" },
              5: { cellWidth: 31 },
              6: { cellWidth: 34, fontStyle: "bold" }
            }
      });

      y = doc.lastAutoTable.finalY;

      // Total Tax in words bordered row
      const taxWords = numberToUpperIndianRupeesWords(totalTaxAmt || sumTaxAll);
      const twLines = doc.splitTextToSize(`Total Tax in words: ${taxWords}`, W - 6);
      const twH = Math.max(7.2, twLines.length * 3.6 + 3.2);
      doc.setDrawColor(...C.border);
      doc.setLineWidth(0.3);
      doc.rect(M_L, y, W, twH);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.4);
      doc.setTextColor(...C.dark);
      doc.text(twLines, M_L + 3, y + 4.7);
      y += twH;
    }

    /* ---- 7. BOTTOM 2-COLUMN BANK, UPI QR, TERMS & SIGNATORY BOX ---- */
    const btmH = 55;
    y = ensureSpace(doc, y, btmH + 1);

    const bLeftW = 110; // ~58%
    const bRightW = W - bLeftW; // 80mm (~42%)
    const bRightX = M_L + bLeftW;

    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.35);
    doc.rect(M_L, y, W, btmH);
    doc.line(bRightX, y, bRightX, y + btmH);

    // Left top header: Bank Details (Invoices & Debit Notes ONLY — omitted on Credit Note)
    doc.setFillColor(...C.tint);
    doc.rect(M_L + 0.2, y + 0.2, bLeftW - 0.4, 5.4, "F");
    doc.setDrawColor(...C.borderSoft);
    doc.setLineWidth(0.2);
    doc.line(M_L, y + 5.6, bRightX, y + 5.6);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(...C.navy);
    doc.text(isCreditNote ? "Credit Note Adjustment" : "Bank Details", M_L + 3, y + 3.9);

    if (isCreditNote) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...C.dark);
      const cnNote = safeBill.OriginalBillNo
        ? `This Credit Note of ${fmtRs(grandTotal)} has been adjusted against Invoice ${pdfText(safeBill.OriginalBillNo)} in your account ledger.`
        : `This Credit Note of ${fmtRs(grandTotal)} has been credited to your account ledger and reduces your payable balance.`;
      doc.text(doc.splitTextToSize(cnNote, bLeftW - 6).slice(0, 4), M_L + 3, y + 10.6);
    } else {
      // Bank details text (left sub-col) + Pay using UPI QR (right sub-col)
      const qrSubW = upiQrDataUrl ? 34 : 0;
      const bankTextW = bLeftW - qrSubW - 5;
      const bankInfo = getStructuredBankLines(safeSettings);

      let bky = y + 9.4;
      if (bankInfo.rows.length > 0) {
        bankInfo.rows.forEach(([k, v]) => {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.1);
          doc.setTextColor(...C.slate);
          doc.text(k, M_L + 3, bky);
          doc.text(":", M_L + 20.5, bky);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(...C.navy);
          const lines = doc.splitTextToSize(v, Math.max(24, bankTextW - 19));
          doc.text(lines[0], M_L + 22.5, bky);
          bky += 4.2;
        });
      } else if (bankInfo.legacy) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.1);
        doc.setTextColor(...C.dark);
        doc.text(doc.splitTextToSize(bankInfo.legacy, bankTextW).slice(0, 5), M_L + 3, bky);
      } else {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.2);
        doc.setTextColor(...C.muted);
        doc.text("Add bank details in Shop Settings.", M_L + 3, bky + 4);
      }

      if (upiQrDataUrl) {
        const qx = bRightX - 30;
        const qy = y + 6.5;
        doc.addImage(upiQrDataUrl, "PNG", qx, qy, 23, 23);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.8);
        doc.setTextColor(...C.indigo);
        doc.text("Pay using UPI", qx + 11.5, qy + 25.8, { align: "center" });
      }
    }

    // Left middle header: Terms and Conditions
    const termsY = y + 34.0;
    doc.setFillColor(...C.tint);
    doc.rect(M_L + 0.2, termsY, bLeftW - 0.4, 4.8, "F");
    doc.setDrawColor(...C.borderSoft);
    doc.setLineWidth(0.2);
    doc.line(M_L, termsY, bRightX, termsY);
    doc.line(M_L, termsY + 4.8, bRightX, termsY + 4.8);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.3);
    doc.setTextColor(...C.navy);
    doc.text("Terms and Conditions", M_L + 3, termsY + 3.4);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.6);
    doc.setTextColor(...C.slate);
    const termLines = terms
      ? doc.splitTextToSize(terms, bLeftW - 6).slice(0, 3)
      : ["Subject to local jurisdiction only."];
    doc.text(termLines, M_L + 3, termsY + 7.6);

    // Bottom left: Customer Signature
    doc.setDrawColor(...C.lineLight);
    doc.line(M_L + 3, y + btmH - 5.8, M_L + 46, y + btmH - 5.8);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...C.dark);
    doc.text("Customer Signature", M_L + 3, y + btmH - 2.3);

    // Right Column: Certified + For Shop + Computer Generated note + Authorised Signatory strip
    const rCenterX = bRightX + bRightW / 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.6);
    doc.setTextColor(...C.slate);
    doc.text("Certified that the particulars given above are true and correct.", rCenterX, y + 5.5, {
      align: "center",
      maxWidth: bRightW - 6
    });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...C.indigo);
    doc.text(doc.splitTextToSize(`For ${bizName.toUpperCase()}`, bRightW - 8)[0], rCenterX, y + 12.2, {
      align: "center"
    });

    // Subtle light-grey italic center text
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.8);
    doc.setTextColor(...C.lightText);
    doc.text(
      [
        isCreditNote
          ? "This is a computer generated credit note"
          : isDebitNote
          ? "This is a computer generated debit note"
          : "This is a computer generated invoice",
        "no signature required."
      ],
      rCenterX,
      y + 30.5,
      { align: "center" }
    );

    // Bottom bordered strip: Authorised Signatory
    const sigStripH = 7.2;
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.25);
    doc.line(bRightX, y + btmH - sigStripH, PAGE_W - M_R, y + btmH - sigStripH);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.0);
    doc.setTextColor(...C.navy);
    doc.text("Authorised Signatory", rCenterX, y + btmH - 2.5, { align: "center" });

    /* ---- 8. ADMIN BRANDING + WEBSITE QR FOOTER BAR ---- */
    drawAdminFooterBar(doc, cfg, websiteQrDataUrl, true);
    if (isNote) {
      const def = isCreditNote ? "CN" : "DN";
      const safeNo = sanitizeFilename(safeBill.NoteNo || safeBill.NoteID || def, def);
      const safeParty = sanitizeFilename(safeBill.PartyName || "Customer", "Customer");
      doc.save(`${safeNo}_${safeParty}.pdf`);
    } else {
      doc.save(getBillSaveFilename(safeBill, mode));
    }
  }

  async function downloadNotePDF(note = {}, settings = {}, mode = "GST", platformConfig = null) {
    const safeNote = note && typeof note === "object" ? note : {};
    const noteType = String(safeNote.NoteType || "Credit").toLowerCase() === "debit" ? "Debit" : "Credit";
    await downloadBillPDF(safeNote, settings, mode, platformConfig, { isNote: true, noteType });
  }

  /* ---------------------------------------------------------
     PARTY STATEMENT PDF (WITH SHOP LOGO + ADMIN FOOTER & QR)
     downloadPartyStatementPDF(party, ledgerRows, summary, settings, mode, platformConfig)
     --------------------------------------------------------- */
  async function downloadPartyStatementPDF(
    party = {},
    ledgerRows = [],
    summary = {},
    settings = {},
    mode = "GST",
    platformConfig = null
  ) {
    const isGst = mode === "GST";
    const p = party && typeof party === "object" ? party : {};
    const s = settings && typeof settings === "object" ? settings : {};
    const sum = summary && typeof summary === "object" ? summary : {};
    const rows = Array.isArray(ledgerRows) ? ledgerRows : [];
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";

    const doc = createPdfDoc();
    const bizName = pdfText(s.BusinessName, "Business Name");
    const bizUpi = pdfText(s.UPI_ID);
    const pName = pdfText(p.Name, "Party");
    const pPhone = pdfText(p.Phone);
    const pAddr = pdfText(p.Address);
    const pGstin = isGst ? pdfText(p.GSTIN) : "";

    const openingBal = cleanZero(sum.openingBalance ?? sum.opening ?? p.OpeningBalance ?? 0);
    const totalBilled = cleanZero(sum.totalBilled ?? sum.billed ?? 0);
    const totalDebitNotes = cleanZero(sum.totalDebitNotes ?? 0);
    const totalCreditNotes = cleanZero(sum.totalCreditNotes ?? 0);
    const totalPaid = cleanZero(sum.totalPaid ?? sum.paid ?? 0);
    const netOutstanding = cleanZero(
      sum.outstanding ?? sum.netOutstanding ?? (openingBal + totalBilled + totalDebitNotes - totalCreditNotes - totalPaid)
    );

    const [logoInfo, upiQrDataUrl, websiteQrDataUrl] = await Promise.all([
      measureLogo(s.LogoDataURL),
      bizUpi && netOutstanding > 0.004
        ? generateUpiQrDataUrl(bizUpi, bizName, netOutstanding, `Statement ${pName}`)
        : Promise.resolve(""),
      showBrand && cfg.WebsiteURL ? generateQrDataUrl(cfg.WebsiteURL) : Promise.resolve("")
    ]);

    // Corporate Logo Header
    let y = drawCorporateHeader(doc, s, logoInfo, M_TOP);

    // Bordered Title Strip
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.35);
    doc.rect(M_L, y, W, 8.5);
    if (isGst && s.GSTIN) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.4);
      doc.setTextColor(...C.navy);
      doc.text(`GSTIN: ${pdfText(s.GSTIN)}`, M_L + 3, y + 5.4);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(...C.indigo);
    doc.text("PARTY ACCOUNT STATEMENT", M_L + W / 2, y + 5.7, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...C.slate);
    doc.text(`Date: ${fmtDateDisplay(new Date().toISOString().slice(0, 10))}`, PAGE_W - M_R - 3, y + 5.4, {
      align: "right"
    });
    y += 8.5;

    // Party Details Box
    const pDetailLines = [
      pPhone ? `Phone: ${pPhone}` : "",
      pAddr ? `Address: ${pAddr}` : "",
      pGstin ? `GSTIN: ${pGstin}` : ""
    ].filter(Boolean);
    const pBoxH = Math.max(15, 9 + pDetailLines.length * 3.8);
    doc.setFillColor(...C.tintSoft);
    doc.rect(M_L, y, W, pBoxH, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...C.tealDark);
    doc.text("ACCOUNT OF", M_L + 3, y + 4.3);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...C.navy);
    doc.text(pName, M_L + 3, y + 9.0);
    if (pDetailLines.length) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(...C.slate);
      doc.text(pDetailLines.join("   |   "), M_L + 3, y + 13.3);
    }
    y += pBoxH;

    // Summary Strip (4 cols normally, or 6 cols when Credit/Debit Notes exist)
    const hasNotesSummary = totalDebitNotes > 0.004 || totalCreditNotes > 0.004;
    const stats = hasNotesSummary
      ? [
          ["OPENING BAL.", fmtRs(openingBal), C.navy],
          ["BILLED", fmtRs(totalBilled), C.navy],
          ["DEBIT NOTES (+)", fmtRs(totalDebitNotes), [180, 83, 9]],
          ["CREDIT NOTES (-)", fmtRs(totalCreditNotes), C.emerald],
          ["PAID", fmtRs(totalPaid), C.emerald],
          [
            "NET OUTSTANDING",
            `${fmtRs(Math.abs(netOutstanding))}${netOutstanding < -0.004 ? " Cr" : ""}`,
            netOutstanding > 0.004 ? C.red : C.emerald
          ]
        ]
      : [
          ["OPENING BALANCE", fmtRs(openingBal), C.navy],
          ["TOTAL BILLED", fmtRs(totalBilled), C.navy],
          ["TOTAL PAID", fmtRs(totalPaid), C.emerald],
          [
            "NET OUTSTANDING",
            `${fmtRs(Math.abs(netOutstanding))}${netOutstanding < -0.004 ? " Cr" : ""}`,
            netOutstanding > 0.004 ? C.red : C.emerald
          ]
        ];
    const boxW = W / stats.length;
    doc.setFillColor(...C.white);
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.3);
    doc.rect(M_L, y, W, 15, "FD");
    for (let i = 1; i < stats.length; i += 1) {
      doc.line(M_L + boxW * i, y, M_L + boxW * i, y + 15);
    }
    stats.forEach(([lbl, val, col], idx) => {
      const cx = M_L + boxW * idx + boxW / 2;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(hasNotesSummary ? 5.9 : 6.6);
      doc.setTextColor(...C.muted);
      doc.text(lbl, cx, y + 5.0, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(hasNotesSummary ? 7.8 : 9.6);
      doc.setTextColor(...col);
      doc.text(val, cx, y + 11.2, { align: "center" });
    });
    y += 18;

    // Chronological Ledger AutoTable
    const bodyRows = rows.map((row) => {
      const title = pdfText(row.title);
      const sub = pdfText(row.subtitle);
      const particulars = sub ? `${title}\n${sub}` : title || "-";
      const debit = cleanZero(row.debit);
      const credit = cleanZero(row.credit);
      const bal = cleanZero(row.runningBalance);
      return [
        row.date ? fmtDateDisplay(row.date) : "Opening",
        particulars,
        debit > 0 ? fmtRs(debit) : "-",
        credit > 0 ? fmtRs(credit) : "-",
        `${fmtRs(Math.abs(bal))}${bal > 0.004 ? " Dr" : bal < -0.004 ? " Cr" : ""}`
      ];
    });

    doc.autoTable({
      startY: y,
      margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 },
      head: [["Date", "Particulars", "Debit", "Credit", "Balance"]],
      body:
        bodyRows.length > 0
          ? bodyRows
          : [["-", "No transactions recorded yet.", "-", "-", fmtRs(0)]],
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 8.0,
        cellPadding: 2.3,
        textColor: C.navy,
        lineColor: C.borderSoft,
        lineWidth: 0.2
      },
      headStyles: {
        fillColor: C.tealSoft,
        textColor: C.indigo,
        fontStyle: "bold",
        lineColor: C.border,
        lineWidth: 0.25
      },
      columnStyles: {
        0: { cellWidth: 23, halign: "center" },
        1: { cellWidth: 79, halign: "left" },
        2: { cellWidth: 28, halign: "right" },
        3: { cellWidth: 28, halign: "right", textColor: C.emerald },
        4: { cellWidth: 32, halign: "right", fontStyle: "bold" }
      }
    });

    y = doc.lastAutoTable.finalY + 6;
    y = ensureSpace(doc, y, 36);

    if (upiQrDataUrl) {
      doc.addImage(upiQrDataUrl, "PNG", M_L, y, 25, 25);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(...C.indigo);
      doc.text("Pay using UPI", M_L + 12.5, y + 28.5, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.2);
      doc.setTextColor(...C.dark);
      doc.text(`Amount Due: ${fmtRs(netOutstanding)}`, M_L + 29, y + 10);
      doc.text(`UPI ID: ${bizUpi}`, M_L + 29, y + 15.5);
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...(netOutstanding > 0.004 ? C.red : C.emerald));
      doc.text(
        netOutstanding > 0.004 ? `Net Payable: ${fmtRs(netOutstanding)}` : "Account Settled - Thank You!",
        M_L,
        y + 12
      );
    }

    const sigX = PAGE_W - M_R - 30;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...C.indigo);
    doc.text(doc.splitTextToSize(`For ${bizName.toUpperCase()}`, 56)[0], sigX, y + 8, { align: "center" });
    doc.setDrawColor(...C.borderSoft);
    doc.line(PAGE_W - M_R - 54, y + 24, PAGE_W - M_R - 6, y + 24);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(...C.navy);
    doc.text("Authorised Signatory", sigX, y + 28.2, { align: "center" });

    drawAdminFooterBar(doc, cfg, websiteQrDataUrl, true);
    doc.save(`Statement_${sanitizeFilename(pName, "Party")}.pdf`);
  }

  global.BillingPDF = {
    downloadBillPDF,
    downloadNotePDF,
    downloadPartyStatementPDF,
    generateUpiQrDataUrl,
    buildUpiUri,
    numberToIndianWords,
    numberToUpperIndianRupeesWords
  };
})(window);
