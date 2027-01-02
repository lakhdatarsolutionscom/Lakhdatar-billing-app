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

  function buildItemMetaLine(it) {
    if (!it || typeof it !== "object") return "";
    const parts = [];
    const note = pdfText(it.metaNote || it.sizeNote || "");
    const m = it.meta && typeof it.meta === "object" ? it.meta : {};
    const design = pdfText(it.designNo || m.designNo || "");
    const color = pdfText(it.color || m.color || "");
    const cut = pdfText(it.cut || m.cut || "");
    const size = pdfText(it.size || m.size || "");
    const finish = pdfText(it.finish || m.finish || "");
    const lotNo = pdfText(it.lotNo || m.lotNo || "");
    const mrp = toNum(it.mrp ?? m.mrp ?? 0);
    const batch = pdfText(it.batchNo || m.batchNo || "");
    const exp = fmtDateDisplay(it.expiryDate || m.expiryDate || "");
    const brandModel = pdfText(it.brandModel || m.brandModel || "");
    const serial = pdfText(it.serialNo || m.serialNo || "");
    const war = pdfText(it.warrantyMonths ?? m.warrantyMonths ?? "");

    if (design) parts.push(`Design: ${design}`);
    if (color) parts.push(`Color: ${color}`);
    if (cut) parts.push(`Cut: ${cut}`);
    if (size && !note.includes(size)) parts.push(`Size: ${size}`);
    if (note) parts.push(note);
    if (finish) parts.push(finish);
    if (lotNo) parts.push(`Lot: ${lotNo}`);
    if (mrp > 0) parts.push(`MRP: ${fmtRs(mrp)}`);
    if (batch) parts.push(`Batch: ${batch}`);
    if (exp && exp !== "-") parts.push(`Exp: ${exp}`);
    if (brandModel) parts.push(brandModel);
    if (serial) parts.push(`IMEI/SN: ${serial}`);
    if (war && toNum(war) > 0) parts.push(`Warranty: ${war} Mo`);
    return parts.join(" | ");
  }

  function formatItemDescWithMeta(it) {
    const base = pdfText(it && it.name, "-");
    const meta = buildItemMetaLine(it);
    return meta ? `${base}\n${meta}` : base;
  }

  function extractPdfAdjustments(extraObj, isGst = false, isIgst = false) {
    const arr = extraObj && Array.isArray(extraObj.adjustments) ? extraObj.adjustments : [];
    return arr
      .filter((a) => a && typeof a === "object")
      .map((a) => {
        const type = String((a && a.type) || "add").toLowerCase() === "less" ? "less" : "add";
        const sign = type === "less" ? -1 : 1;
        const amount = Math.max(0, round2(toNum(a && a.amount)));
        const remark = pdfText(a && a.remark, type === "add" ? "Extra Charge" : "Adjustment Less");
        // Backward compatibility: legacy rows without applyGst / taxMode default to post-tax (No GST)
        const hasTaxFlag = a.applyGst !== undefined || a.taxMode !== undefined;
        const rawApply = hasTaxFlag
          ? Boolean(
              a.applyGst === true ||
              String(a.applyGst).toLowerCase() === "true" ||
              String(a.taxMode || "").toLowerCase() === "taxable"
            )
          : false;
        const applyGst = Boolean(isGst && rawApply);
        const gstPct = applyGst ? Math.max(0, toNum(a.gstPct ?? a.gstRate ?? 0)) : 0;
        const hsn = applyGst ? pdfText(a.hsn || a.sac, "") : "";
        let cgst = 0;
        let sgst = 0;
        let igst = 0;
        if (applyGst && amount > 0.004) {
          const taxTotal = round2((amount * gstPct) / 100);
          if (isIgst) {
            igst = sign * taxTotal;
          } else {
            const half = round2(taxTotal / 2);
            cgst = sign * half;
            sgst = sign * round2(taxTotal - half);
          }
        }
        return {
          remark,
          type,
          sign,
          amount,
          applyGst,
          gstPct,
          hsn,
          cgst,
          sgst,
          igst,
          taxTotal: round2(cgst + sgst + igst)
        };
      })
      .filter((a) => a.amount > 0.004);
  }

  function mergeAdjIntoHsnMap(hsnMap, taxableAdjs) {
    if (!hsnMap || !Array.isArray(taxableAdjs) || taxableAdjs.length === 0) return;
    taxableAdjs.forEach((adj) => {
      const hsnKey = adj.hsn || "OTHER";
      const prev = hsnMap.get(hsnKey) || { hsn: hsnKey, taxable: 0, tax: 0, rates: new Set() };
      prev.taxable = round2(prev.taxable + adj.sign * adj.amount);
      prev.tax = round2(prev.tax + adj.taxTotal);
      prev.rates.add(adj.gstPct);
      hsnMap.set(hsnKey, prev);
    });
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
          formatItemDescWithMeta(it),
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
        formatItemDescWithMeta(it),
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

    let cgst = isGst ? round2(safeBill.CGST) : 0;
    let sgst = isGst ? round2(safeBill.SGST) : 0;
    let igst = isGst ? round2(safeBill.IGST) : 0;
    const isIgstHint = isGst && igst > 0.004 && cgst <= 0.004 && sgst <= 0.004;
    const billAdjs = isNote ? [] : extractPdfAdjustments(extra, isGst, isIgstHint);
    const billTaxAdjs = billAdjs.filter((a) => a.applyGst);
    const billPostAdjs = billAdjs.filter((a) => !a.applyGst);
    const billAdjTaxableNet = round2(billTaxAdjs.reduce((a, r) => a + r.sign * r.amount, 0));
    const billAdjCgstNet = round2(billTaxAdjs.reduce((a, r) => a + r.cgst, 0));
    const billAdjSgstNet = round2(billTaxAdjs.reduce((a, r) => a + r.sgst, 0));
    const billAdjIgstNet = round2(billTaxAdjs.reduce((a, r) => a + r.igst, 0));
    const billPostAdjNet = round2(billPostAdjs.reduce((a, r) => a + r.sign * r.amount, 0));

    const subTotalTaxable = isGst
      ? (toNum(safeBill.TaxableAmount) > 0 ? round2(safeBill.TaxableAmount) : round2(computedTaxable + billAdjTaxableNet))
      : (toNum(safeBill.SubTotal) > 0 ? round2(safeBill.SubTotal) : computedTaxable);

    if (isGst && cgst === 0 && sgst === 0 && igst === 0 && (computedTax > 0 || billTaxAdjs.length > 0)) {
      cgst = round2(computedTax / 2 + billAdjCgstNet);
      sgst = round2((computedTax - round2(computedTax / 2)) + billAdjSgstNet);
      igst = round2(billAdjIgstNet);
    }
    const isIgst = isGst && igst > 0.004 && cgst <= 0.004 && sgst <= 0.004;
    const totalTaxAmt = isGst ? round2(cgst + sgst + igst) : 0;
    const roundOff = isGst ? round2(safeBill.RoundOff) : 0;

    if (isGst && billTaxAdjs.length > 0) {
      mergeAdjIntoHsnMap(hsnMap, billTaxAdjs);
    }

    const grandTotal =
      toNum(safeBill.GrandTotal) > 0
        ? round2(safeBill.GrandTotal)
        : isGst
        ? Math.round(Math.max(0, subTotalTaxable + totalTaxAmt + billPostAdjNet))
        : Math.max(0, round2(subTotalTaxable - billExtraDiscount + billPostAdjNet));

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
      if (billTaxAdjs.length > 0) {
        breakupLines.push(["Items Taxable", fmtRs(computedTaxable), false]);
        billTaxAdjs.forEach((adj) => {
          const isAdd = adj.type === "add";
          const hsnTag = adj.hsn ? ` [${adj.hsn}]` : "";
          const lbl = `${adj.remark}${hsnTag} (${isAdd ? "Add" : "Less"} ${adj.gstPct}% GST)`;
          breakupLines.push([lbl, `${isAdd ? "+" : "-"} ${fmtRs(adj.amount)}`, !isAdd]);
        });
      }
      breakupLines.push(["Taxable Amount", fmtRs(subTotalTaxable), false]);
      if (isIgst) {
        breakupLines.push(["Add: IGST", fmtRs(igst), false]);
      } else {
        breakupLines.push(["Add: CGST", fmtRs(cgst), false]);
        breakupLines.push(["Add: SGST", fmtRs(sgst), false]);
      }
      billPostAdjs.forEach((adj) => {
        const isAdd = adj.type === "add";
        const lbl = `${adj.remark} (${isAdd ? "Add" : "Less"})`;
        breakupLines.push([lbl, `${isAdd ? "+" : "-"} ${fmtRs(adj.amount)}`, !isAdd]);
      });
    } else {
      breakupLines.push(["Sub Total", fmtRs(subTotalTaxable), false]);
      if (billExtraDiscount > 0.004) {
        breakupLines.push(["Less: Extra Bill Discount", `- ${fmtRs(billExtraDiscount)}`, true]);
      }
      billPostAdjs.forEach((adj) => {
        const isAdd = adj.type === "add";
        const lbl = `${adj.remark} (${isAdd ? "Add" : "Less"})`;
        breakupLines.push([lbl, `${isAdd ? "+" : "-"} ${fmtRs(adj.amount)}`, !isAdd]);
      });
    }
    if (isGst && Math.abs(roundOff) >= 0.005) {
      breakupLines.push(["Round Off", `${roundOff >= 0 ? "+" : "-"}${fmtRs(Math.abs(roundOff))}`, false]);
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
    const jvNetAdj = cleanZero((sum.jvCustomerDr ?? 0) - (sum.jvCustomerCr ?? 0));
    const netOutstanding = cleanZero(
      sum.outstanding ?? sum.netOutstanding ?? (openingBal + totalBilled + totalDebitNotes + jvNetAdj - totalCreditNotes - totalPaid)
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

    // Summary Strip (4 cols normally, or 6/7 cols when Credit/Debit Notes or JV exist)
    const hasNotesSummary = totalDebitNotes > 0.004 || totalCreditNotes > 0.004;
    const hasJvSummary = Math.abs(jvNetAdj) > 0.004;
    const stats = (hasNotesSummary || hasJvSummary)
      ? [
          ["OPENING", fmtRs(openingBal), C.navy],
          ["BILLED", fmtRs(totalBilled), C.navy],
          ["DN (+)", fmtRs(totalDebitNotes), [180, 83, 9]],
          ["CN (-)", fmtRs(totalCreditNotes), C.emerald],
          ["PAID (-)", fmtRs(totalPaid), C.emerald],
          ...(hasJvSummary ? [["JV ADJ", `${jvNetAdj >= 0 ? "+" : "-"}${fmtRs(Math.abs(jvNetAdj))}`, [91, 33, 182]]] : []),
          [
            "NET DUE",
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
      doc.setFontSize(hasJvSummary ? 5.3 : hasNotesSummary ? 5.9 : 6.6);
      doc.setTextColor(...C.muted);
      doc.text(lbl, cx, y + 5.0, { align: "center" });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(hasJvSummary ? 6.9 : hasNotesSummary ? 7.8 : 9.6);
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

  /* ---------------------------------------------------------
     PURCHASE BILL, PURCHASE RETURN/CHARGE NOTE & SUPPLIER STATEMENT PDFs
     (Clean bordered A4 corporate style — NO shop UPI QR on Purchase/Return PDFs)
     --------------------------------------------------------- */
  async function drawPurchaseDocPDF(record = {}, settings = {}, mode = "GST", platformConfig = null, opts = {}) {
    const isGst = mode === "GST";
    const isNote = Boolean(opts.isNote);
    const noteType = isNote ? (String(opts.noteType || record.NoteType || "Debit").toLowerCase() === "credit" ? "Credit" : "Debit") : "";
    const isReturnDebit = isNote && noteType === "Debit"; // Reduces Payable
    const isChargeCredit = isNote && noteType === "Credit"; // Increases Payable

    const safeRec = record && typeof record === "object" ? record : {};
    const safeSettings = settings && typeof settings === "object" ? settings : {};
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";

    const doc = createPdfDoc();
    const items = parseItems(safeRec.ItemsJSON);
    const extra = isNote ? {} : parseExtra(safeRec.ExtraJSON);

    const bizName = pdfText(safeSettings.BusinessName, "Business Name");
    const docNo = pdfText(isNote ? safeRec.NoteNo || safeRec.NoteID : safeRec.PurchaseNo || safeRec.PurchaseID, "-");
    const docDate = fmtDateDisplay(isNote ? safeRec.NoteDate : safeRec.PurchaseDate);
    const supBillNo = pdfText(safeRec.SupplierBillNo);
    const supName = pdfText(safeRec.SupplierName, "Supplier");
    const supPhone = pdfText(safeRec.SupplierPhone);
    const supAddr = pdfText(safeRec.SupplierAddress);
    const supGstin = isGst ? pdfText(safeRec.SupplierGSTIN) : "";
    const supState = isGst ? pdfText(safeRec.SupplierState) : "";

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
      const discLabel = disc > 0 ? (dType === "%" && dVal > 0 ? `${fmtQtyNum(dVal)}% (${disc.toFixed(2)})` : fmtRs(disc)) : "Rs. 0.00";
      const lineNet = it.taxable != null && isGst ? round2(it.taxable) : Math.max(0, round2(gross - disc));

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
        return [String(idx + 1), formatItemDescWithMeta(it), pdfText(it.hsn, "-"), `${fmtQtyNum(qty)} ${unit}`, fmtRs(rate), discLabel, fmtRs(lineNet)];
      }
      const amount = it.total != null ? round2(it.total) : lineNet;
      computedTaxable = round2(computedTaxable + amount);
      return [String(idx + 1), formatItemDescWithMeta(it), `${fmtQtyNum(qty)} ${unit}`, fmtRs(rate), discLabel, fmtRs(amount)];
    });

    const extraDisc = !isGst ? Math.max(0, round2(safeRec.Discount)) : 0;
    const totalDiscount = round2(safeRec.TotalDiscount != null && toNum(safeRec.TotalDiscount) > 0 ? safeRec.TotalDiscount : totalItemDisc + extraDisc);
    let cgst = isGst ? round2(safeRec.CGST) : 0;
    let sgst = isGst ? round2(safeRec.SGST) : 0;
    let igst = isGst ? round2(safeRec.IGST) : 0;
    const isIgstHint = isGst && igst > 0.004 && cgst <= 0.004 && sgst <= 0.004;
    const purAdjs = isNote ? [] : extractPdfAdjustments(extra, isGst, isIgstHint);
    const purTaxAdjs = purAdjs.filter((a) => a.applyGst);
    const purPostAdjs = purAdjs.filter((a) => !a.applyGst);
    const purAdjTaxableNet = round2(purTaxAdjs.reduce((a, r) => a + r.sign * r.amount, 0));
    const purAdjCgstNet = round2(purTaxAdjs.reduce((a, r) => a + r.cgst, 0));
    const purAdjSgstNet = round2(purTaxAdjs.reduce((a, r) => a + r.sgst, 0));
    const purAdjIgstNet = round2(purTaxAdjs.reduce((a, r) => a + r.igst, 0));
    const purPostAdjNet = round2(purPostAdjs.reduce((a, r) => a + r.sign * r.amount, 0));
    const subTotal = isGst
      ? (toNum(safeRec.TaxableAmount) > 0 ? round2(safeRec.TaxableAmount) : round2(computedTaxable + purAdjTaxableNet))
      : (toNum(safeRec.SubTotal) > 0 ? round2(safeRec.SubTotal) : computedTaxable);
    if (isGst && cgst === 0 && sgst === 0 && igst === 0 && (computedTax > 0 || purTaxAdjs.length > 0)) {
      cgst = round2(computedTax / 2 + purAdjCgstNet);
      sgst = round2((computedTax - round2(computedTax / 2)) + purAdjSgstNet);
      igst = round2(purAdjIgstNet);
    }
    const isIgst = isGst && igst > 0.004 && cgst <= 0.004 && sgst <= 0.004;
    const totalTaxAmt = isGst ? round2(cgst + sgst + igst) : 0;
    const roundOff = isGst ? round2(safeRec.RoundOff) : 0;
    if (isGst && purTaxAdjs.length > 0) {
      mergeAdjIntoHsnMap(hsnMap, purTaxAdjs);
    }
    const grandTotal = toNum(safeRec.GrandTotal) > 0 ? round2(safeRec.GrandTotal) : isGst ? Math.round(Math.max(0, subTotal + totalTaxAmt + purPostAdjNet)) : Math.max(0, round2(subTotal - extraDisc + purPostAdjNet));
    const paidOut = safeRec.PaidAmount !== undefined && safeRec.PaidAmount !== null && safeRec.PaidAmount !== "" ? round2(safeRec.PaidAmount) : round2(safeRec.PaidAtCreation);
    const balanceDue = safeRec.BalanceDue !== undefined && safeRec.BalanceDue !== null && safeRec.BalanceDue !== "" ? Math.max(0, round2(safeRec.BalanceDue)) : Math.max(0, round2(grandTotal - paidOut));

    // NEVER generate shop UPI QR on Purchase or Purchase Return PDFs
    const [logoInfo, websiteQrDataUrl] = await Promise.all([
      measureLogo(safeSettings.LogoDataURL),
      showBrand && cfg.WebsiteURL ? generateQrDataUrl(cfg.WebsiteURL) : Promise.resolve("")
    ]);

    let y = drawCorporateHeader(doc, safeSettings, logoInfo, M_TOP);

    // Title strip
    const stripH = 8.5;
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.35);
    doc.rect(M_L, y, W, stripH);
    if (isGst && safeSettings.GSTIN) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.4);
      doc.setTextColor(...C.navy);
      doc.text(`GSTIN: ${pdfText(safeSettings.GSTIN)}`, M_L + 3, y + 5.4);
    }
    const heading = isReturnDebit
      ? "DEBIT NOTE / PURCHASE RETURN"
      : isChargeCredit
      ? "CREDIT NOTE / EXTRA CHARGE"
      : "PURCHASE BILL";
    doc.setFont("helvetica", "bold");
    doc.setFontSize(isNote ? 10.5 : 12);
    doc.setTextColor(...(isReturnDebit ? C.emerald : isChargeCredit ? [180, 83, 9] : C.indigo));
    doc.text(heading, M_L + W / 2, y + 5.7, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.4);
    doc.setTextColor(...C.slate);
    doc.text("INTERNAL RECORD", PAGE_W - M_R - 3, y + 5.4, { align: "right" });
    y += stripH;

    // 2-Column Supplier & Meta Box
    const colW = W / 2;
    const supRows = [["Supplier", supName]];
    if (supAddr) supRows.push(["Address", supAddr]);
    if (supPhone) supRows.push(["Phone", supPhone]);
    if (isGst && supGstin) supRows.push(["GSTIN", supGstin]);
    if (isGst && supState) supRows.push(["Place of Supply", supState]);

    const metaRows = isNote
      ? [["Note No.", docNo], ["Note Date", docDate]]
      : [["Purchase No.", docNo], ["Purchase Date", docDate]];
    if (supBillNo) metaRows.push(["Supplier Bill No.", supBillNo]);
    if (isNote) {
      if (safeRec.OriginalPurchaseNo) metaRows.push(["Original Pur. No.", pdfText(safeRec.OriginalPurchaseNo)]);
      if (safeRec.Reason) metaRows.push(["Reason", pdfText(safeRec.Reason)]);
    } else {
      if (extra.ChallanNo) metaRows.push(["Challan / LR No.", pdfText(extra.ChallanNo)]);
      if (extra.Transport) metaRows.push(["Transport", pdfText(extra.Transport)]);
      if (extra.VehicleNo || extra.TransportID) metaRows.push(["Vehicle / ID", pdfText(extra.VehicleNo || extra.TransportID)]);
    }

    doc.setFontSize(8);
    let leftNeeded = 8.8;
    supRows.forEach(([, v]) => { leftNeeded += Math.max(4.1, doc.splitTextToSize(v, colW - 28).length * 3.4 + 0.8); });
    let rightNeeded = 3.0;
    metaRows.forEach(([, v]) => { rightNeeded += Math.max(4.0, doc.splitTextToSize(v, colW - 32).length * 3.3 + 0.7); });
    const metaBoxH = Math.max(22, leftNeeded, rightNeeded);

    doc.setDrawColor(...C.border);
    doc.rect(M_L, y, W, metaBoxH);
    doc.line(M_L + colW, y, M_L + colW, y + metaBoxH);
    doc.setFillColor(...C.tint);
    doc.rect(M_L + 0.2, y + 0.2, colW - 0.4, 5.8, "F");
    doc.line(M_L, y + 6.0, M_L + colW, y + 6.0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(...C.navy);
    doc.text("Supplier Detail", M_L + colW / 2, y + 4.2, { align: "center" });

    let cy = y + 9.6;
    supRows.forEach(([k, v], i) => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(...C.slate);
      doc.text(k, M_L + 2.5, cy); doc.text(":", M_L + 24, cy);
      doc.setFont("helvetica", i === 0 ? "bold" : "normal"); doc.setFontSize(i === 0 ? 8.3 : 7.8); doc.setTextColor(...C.navy);
      const lines = doc.splitTextToSize(v, colW - 28.5);
      doc.text(lines, M_L + 26.2, cy);
      cy += Math.max(4.2, lines.length * 3.6 + 0.8);
    });

    let ry = y + 4.4;
    const rx = M_L + colW + 3;
    metaRows.forEach(([k, v], i) => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(7.4); doc.setTextColor(...C.slate);
      doc.text(k, rx, ry); doc.text(":", rx + 25.5, ry);
      doc.setFont("helvetica", i === 0 ? "bold" : "normal"); doc.setFontSize(i === 0 ? 8.4 : 7.6); doc.setTextColor(...C.navy);
      const lines = doc.splitTextToSize(v, colW - 32.5);
      doc.text(lines, rx + 28, ry);
      ry += Math.max(4.0, lines.length * 3.3 + 0.7);
    });
    y += metaBoxH;

    // Items table
    const gstWidths = [10, 58, 19, 20, 27, 25, 31];
    const nonGstWidths = [12, 74, 22, 27, 25, 30];
    const colWidths = isGst ? gstWidths : nonGstWidths;
    const headCols = isGst
      ? [["Sr.\nNo.", "Name of Product / Service", "HSN / SAC", "Qty", "Rate", "Disc", "Taxable Value"]]
      : [["Sr.\nNo.", "Name of Product / Service", "Qty", "Rate", "Disc", "Amount"]];
    const colStyles = isGst
      ? { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 58 }, 2: { cellWidth: 19, halign: "center" }, 3: { cellWidth: 20, halign: "right" }, 4: { cellWidth: 27, halign: "right" }, 5: { cellWidth: 25, halign: "right" }, 6: { cellWidth: 31, halign: "right", fontStyle: "bold" } }
      : { 0: { cellWidth: 12, halign: "center" }, 1: { cellWidth: 74 }, 2: { cellWidth: 22, halign: "right" }, 3: { cellWidth: 27, halign: "right" }, 4: { cellWidth: 25, halign: "right" }, 5: { cellWidth: 30, halign: "right", fontStyle: "bold" } };

    const tableTopY = y;
    doc.autoTable({
      startY: tableTopY,
      margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 },
      head: headCols,
      body: itemTableRows.length > 0 ? itemTableRows : [isGst ? ["-", "No items recorded", "-", "-", "-", "-", "-"] : ["-", "No items recorded", "-", "-", "-", "-"]],
      theme: "plain",
      styles: { font: "helvetica", fontSize: 7.7, cellPadding: { top: 2.3, right: 2.0, bottom: 2.3, left: 2.0 }, textColor: C.navy, valign: "top", lineWidth: 0 },
      headStyles: { fillColor: C.tint, textColor: C.navy, fontStyle: "bold", fontSize: 7.5, halign: "center", valign: "middle", lineColor: C.border, lineWidth: 0.25 },
      columnStyles: colStyles,
      didDrawPage: (data) => {
        const start = data.pageNumber === 1 ? tableTopY : data.settings.margin.top;
        doc.setDrawColor(...C.border); doc.setLineWidth(0.3);
        doc.rect(M_L, start, W, data.cursor.y - start);
        let cxLine = M_L;
        for (let i = 0; i < colWidths.length - 1; i += 1) {
          cxLine += colWidths[i];
          doc.setDrawColor(...C.lineLight); doc.setLineWidth(0.2);
          doc.line(cxLine, start, cxLine, data.cursor.y);
        }
      }
    });
    y = doc.lastAutoTable.finalY;

    const estHsnH = isGst ? 14 + Math.max(1, hsnMap.size) * 5.2 + 7.5 : 0;
    const maxSafeBottom = PAGE_H - FOOTER_RESERVE - (22 + 12 + 11.5 + estHsnH + 34);
    const targetBottom = Math.min(maxSafeBottom, tableTopY + (isGst ? 46 : 70));
    if (doc.internal.getNumberOfPages() === 1 && y < targetBottom) {
      doc.setDrawColor(...C.border); doc.setLineWidth(0.3);
      doc.rect(M_L, y, W, targetBottom - y);
      let cxLine = M_L;
      for (let i = 0; i < colWidths.length - 1; i += 1) {
        cxLine += colWidths[i];
        doc.setDrawColor(...C.lineLight); doc.setLineWidth(0.2);
        doc.line(cxLine, y, cxLine, targetBottom);
      }
      y = targetBottom;
    }

    const breakupLines = [];
    if (isGst) {
      if (purTaxAdjs.length > 0) {
        breakupLines.push(["Items Taxable", fmtRs(computedTaxable), false]);
        purTaxAdjs.forEach((adj) => {
          const isAdd = adj.type === "add";
          const hsnTag = adj.hsn ? ` [${adj.hsn}]` : "";
          breakupLines.push([`${adj.remark}${hsnTag} (${isAdd ? "Add" : "Less"} ${adj.gstPct}% GST)`, `${isAdd ? "+" : "-"} ${fmtRs(adj.amount)}`, !isAdd]);
        });
      }
      breakupLines.push(["Taxable Amount", fmtRs(subTotal), false]);
      if (isIgst) breakupLines.push(["Add: IGST", fmtRs(igst), false]);
      else { breakupLines.push(["Add: CGST", fmtRs(cgst), false]); breakupLines.push(["Add: SGST", fmtRs(sgst), false]); }
      purPostAdjs.forEach((adj) => {
        const isAdd = adj.type === "add";
        breakupLines.push([`${adj.remark} (${isAdd ? "Add" : "Less"})`, `${isAdd ? "+" : "-"} ${fmtRs(adj.amount)}`, !isAdd]);
      });
    } else {
      breakupLines.push(["Sub Total", fmtRs(subTotal), false]);
      if (extraDisc > 0.004) breakupLines.push(["Less: Extra Discount", `- ${fmtRs(extraDisc)}`, true]);
      purPostAdjs.forEach((adj) => {
        const isAdd = adj.type === "add";
        breakupLines.push([`${adj.remark} (${isAdd ? "Add" : "Less"})`, `${isAdd ? "+" : "-"} ${fmtRs(adj.amount)}`, !isAdd]);
      });
    }
    if (isGst && Math.abs(roundOff) >= 0.005) {
      breakupLines.push(["Round Off", `${roundOff >= 0 ? "+" : "-"}${fmtRs(Math.abs(roundOff))}`, false]);
    }
    const breakupH = breakupLines.length * 4.3 + 2.8;
    y = ensureSpace(doc, y, breakupH + 14);
    doc.setDrawColor(...C.border); doc.rect(M_L, y, W, breakupH);
    if (safeRec.Notes) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(7.2); doc.setTextColor(...C.slate);
      doc.text("Note:", M_L + 3, y + 4.4);
      doc.setFont("helvetica", "normal");
      doc.text(doc.splitTextToSize(pdfText(safeRec.Notes), 104).slice(0, 2), M_L + 11.5, y + 4.4);
    }
    const lblRightX = PAGE_W - M_R - colWidths[colWidths.length - 1] - 4;
    let byLine = y + 4.2;
    breakupLines.forEach(([lbl, val, isGreen]) => {
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.7); doc.setTextColor(...(isGreen ? C.emerald : C.dark));
      doc.text(lbl, lblRightX, byLine, { align: "right" });
      doc.setFont("helvetica", "bold"); doc.text(val, PAGE_W - M_R - 2.2, byLine, { align: "right" });
      byLine += 4.3;
    });
    y += breakupH;

    // Total Row
    doc.setFillColor(...C.tealSoft); doc.setDrawColor(...C.border); doc.rect(M_L, y, W, 7.4, "FD");
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.2); doc.setTextColor(...C.navy);
    doc.text("Total", M_L + colWidths[0] + 2, y + 4.9);
    doc.setFontSize(7.5);
    const qtyRX = isGst ? M_L + 10 + 58 + 19 + 20 - 2 : M_L + 12 + 74 + 22 - 2;
    const discRX = isGst ? M_L + 10 + 58 + 19 + 20 + 27 + 25 - 2 : M_L + 12 + 74 + 22 + 27 + 25 - 2;
    doc.text(fmtQtyNum(totalQty), qtyRX, y + 4.9, { align: "right" });
    doc.text(fmtRs(totalDiscount), discRX, y + 4.9, { align: "right" });
    doc.setFontSize(9.0); doc.setTextColor(...C.indigo);
    doc.text(fmtRs(grandTotal), PAGE_W - M_R - 2.2, y + 5.0, { align: "right" });
    y += 7.4;

    // Status / Impact Strip (NO shop UPI QR)
    doc.setFillColor(...C.tintSoft); doc.rect(M_L, y, W, 5.2, "FD");
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.3);
    if (isNote) {
      doc.setTextColor(...(isReturnDebit ? C.emerald : [180, 83, 9]));
      const impact = isReturnDebit
        ? `Accounting Impact: Reduces payable to ${supName} by ${fmtRs(grandTotal)}`
        : `Accounting Impact: Increases payable to ${supName} by ${fmtRs(grandTotal)}`;
      doc.text(doc.splitTextToSize(impact, W - 6)[0], M_L + 3, y + 3.6);
    } else {
      doc.setTextColor(...C.emerald);
      doc.text(`Paid Out: ${fmtRs(paidOut)}`, M_L + 3, y + 3.6);
      doc.setTextColor(...(balanceDue > 0.004 ? C.red : C.emerald));
      doc.text(`Balance Payable: ${fmtRs(balanceDue)}`, PAGE_W - M_R - 3, y + 3.6, { align: "right" });
    }
    y += 5.2;

    // Words Box
    const wordsUpper = numberToUpperIndianRupeesWords(grandTotal);
    const wordLines = doc.splitTextToSize(wordsUpper, W - 26);
    const wordsBoxH = Math.max(10.0, 5.8 + wordLines.length * 3.5);
    y = ensureSpace(doc, y, wordsBoxH + 8);
    doc.setDrawColor(...C.border); doc.rect(M_L, y, W, wordsBoxH);
    doc.setFont("helvetica", "normal"); doc.setFontSize(6.9); doc.setTextColor(...C.muted);
    doc.text("Total in words", M_L + 3, y + 3.7);
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.9); doc.setTextColor(...C.navy);
    doc.text(wordLines, M_L + 3, y + 7.5);
    y += wordsBoxH;

    // GST HSN Summary (GST mode only)
    if (isGst && hsnMap.size > 0) {
      y = ensureSpace(doc, y, 26);
      const hsnGroups = Array.from(hsnMap.values()).sort((a, b) => a.hsn.localeCompare(b.hsn));
      const hsnHead = isIgst
        ? [["HSN / SAC", "Taxable Value", "IGST %", "IGST Amt", "Total Tax"]]
        : [["HSN / SAC", "Taxable Value", "CGST %", "CGST Amt", "SGST %", "SGST Amt", "Total Tax"]];
      let sTax = 0, sCg = 0, sSg = 0, sIg = 0, sAll = 0;
      const hsnBody = hsnGroups.map((g) => {
        const rates = Array.from(g.rates);
        const rLbl = rates.length === 1 ? rates[0] : null;
        sTax = round2(sTax + g.taxable); sAll = round2(sAll + g.tax);
        if (isIgst) { sIg = round2(sIg + g.tax); return [g.hsn, fmtRs(g.taxable), rLbl != null ? `${rLbl}%` : "Mix", fmtRs(g.tax), fmtRs(g.tax)]; }
        const gc = round2(g.tax / 2), gs = round2(g.tax - gc);
        sCg = round2(sCg + gc); sSg = round2(sSg + gs);
        return [g.hsn, fmtRs(g.taxable), rLbl != null ? `${rLbl / 2}%` : "Mix", fmtRs(gc), rLbl != null ? `${rLbl / 2}%` : "Mix", fmtRs(gs), fmtRs(g.tax)];
      });
      const hsnFoot = isIgst
        ? [["Total", fmtRs(sTax), "-", fmtRs(sIg), fmtRs(sAll)]]
        : [["Total", fmtRs(sTax), "-", fmtRs(sCg), "-", fmtRs(sSg), fmtRs(sAll)]];
      doc.autoTable({
        startY: y, margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 }, tableWidth: W,
        head: hsnHead, body: hsnBody, foot: hsnFoot, theme: "grid",
        styles: { font: "helvetica", fontSize: 7.2, cellPadding: 1.9, textColor: C.navy, lineColor: C.borderSoft, lineWidth: 0.2, halign: "right" },
        headStyles: { fillColor: C.tint, textColor: C.navy, fontStyle: "bold", halign: "center", lineColor: C.border, lineWidth: 0.25 },
        footStyles: { fillColor: C.tintSoft, textColor: C.navy, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
        columnStyles: isIgst
          ? { 0: { cellWidth: 34, halign: "center" }, 1: { cellWidth: 44 }, 2: { cellWidth: 24, halign: "center" }, 3: { cellWidth: 44 }, 4: { cellWidth: 44, fontStyle: "bold" } }
          : { 0: { cellWidth: 26, halign: "center" }, 1: { cellWidth: 36 }, 2: { cellWidth: 16, halign: "center" }, 3: { cellWidth: 31 }, 4: { cellWidth: 16, halign: "center" }, 5: { cellWidth: 31 }, 6: { cellWidth: 34, fontStyle: "bold" } }
      });
      y = doc.lastAutoTable.finalY;
    }

    // Compact Signatory Box (NO UPI QR)
    y = ensureSpace(doc, y, 26);
    doc.setDrawColor(...C.border);
    doc.rect(M_L, y, W, 24);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.4); doc.setTextColor(...C.slate);
    doc.text(isNote ? "Internal purchase adjustment record — no payment requested." : "Internal purchase record for accounting & stock tracking.", M_L + 3, y + 6);
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.2); doc.setTextColor(...C.indigo);
    doc.text(`For ${bizName.toUpperCase()}`, PAGE_W - M_R - 4, y + 6, { align: "right" });
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.6); doc.setTextColor(...C.navy);
    doc.text("Verified / Authorised Signatory", PAGE_W - M_R - 4, y + 20.5, { align: "right" });

    drawAdminFooterBar(doc, cfg, websiteQrDataUrl, true);
    const safeNo = sanitizeFilename(docNo, isNote ? "PN" : "PUR");
    const safeSup = sanitizeFilename(supName, "Supplier");
    doc.save(`${safeNo}_${safeSup}.pdf`);
  }

  async function downloadPurchasePDF(purchase = {}, settings = {}, mode = "GST", platformConfig = null) {
    await drawPurchaseDocPDF(purchase, settings, mode, platformConfig, { isNote: false });
  }

  async function downloadPurchaseNotePDF(note = {}, settings = {}, mode = "GST", platformConfig = null) {
    const safeNote = note && typeof note === "object" ? note : {};
    const noteType = String(safeNote.NoteType || "Debit").toLowerCase() === "credit" ? "Credit" : "Debit";
    await drawPurchaseDocPDF(safeNote, settings, mode, platformConfig, { isNote: true, noteType });
  }

  async function downloadSupplierStatementPDF(supplier = {}, data = {}, settings = {}, mode = "GST", platformConfig = null) {
    const isGst = mode === "GST";
    const sup = supplier && typeof supplier === "object" ? supplier : {};
    const d = data && typeof data === "object" ? data : {};
    const s = settings && typeof settings === "object" ? settings : {};
    const rows = Array.isArray(d.timeline) ? d.timeline : Array.isArray(d.rows) ? d.rows : [];
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";

    const doc = createPdfDoc();
    const bizName = pdfText(s.BusinessName, "Business Name");
    const sName = pdfText(sup.Name, "Supplier");
    const sPhone = pdfText(sup.Phone);
    const sAddr = pdfText(sup.Address);
    const sGstin = isGst ? pdfText(sup.GSTIN) : "";

    const opening = cleanZero(d.openingBalance ?? sup.OpeningBalance ?? 0);
    const purchased = cleanZero(d.totalPurchased ?? 0);
    const charges = cleanZero(d.totalExtraCharges ?? 0);
    const returns = cleanZero(d.totalPurchaseReturns ?? 0);
    const paidOut = cleanZero(d.totalPaidOut ?? 0);
    const jvSupNetAdj = cleanZero((d.jvSupplierCr ?? 0) - (d.jvSupplierDr ?? 0));
    const netPayable = cleanZero(d.netPayable ?? (opening + purchased + charges + jvSupNetAdj - returns - paidOut));

    // NO shop UPI QR on Supplier Statement PDF
    const [logoInfo, websiteQrDataUrl] = await Promise.all([
      measureLogo(s.LogoDataURL),
      showBrand && cfg.WebsiteURL ? generateQrDataUrl(cfg.WebsiteURL) : Promise.resolve("")
    ]);

    let y = drawCorporateHeader(doc, s, logoInfo, M_TOP);
    doc.setDrawColor(...C.border); doc.rect(M_L, y, W, 8.5);
    if (isGst && s.GSTIN) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(7.4); doc.setTextColor(...C.navy);
      doc.text(`GSTIN: ${pdfText(s.GSTIN)}`, M_L + 3, y + 5.4);
    }
    doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(...C.indigo);
    doc.text("SUPPLIER ACCOUNT STATEMENT", M_L + W / 2, y + 5.7, { align: "center" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...C.slate);
    doc.text(`Date: ${fmtDateDisplay(new Date().toISOString().slice(0, 10))}`, PAGE_W - M_R - 3, y + 5.4, { align: "right" });
    y += 8.5;

    const detLines = [sPhone ? `Phone: ${sPhone}` : "", sAddr ? `Address: ${sAddr}` : "", sGstin ? `GSTIN: ${sGstin}` : ""].filter(Boolean);
    const pBoxH = Math.max(15, 9 + (detLines.length ? 3.8 : 0));
    doc.setFillColor(...C.tintSoft); doc.rect(M_L, y, W, pBoxH, "FD");
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.1); doc.setTextColor(...C.tealDark);
    doc.text("SUPPLIER ACCOUNT", M_L + 3, y + 4.3);
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(...C.navy);
    doc.text(sName, M_L + 3, y + 9.0);
    if (detLines.length) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.7); doc.setTextColor(...C.slate);
      doc.text(detLines.join("   |   "), M_L + 3, y + 13.3);
    }
    y += pBoxH;

    const hasSupJv = Math.abs(jvSupNetAdj) > 0.004;
    const stats = [
      ["OPENING", fmtRs(opening), C.navy],
      ["PURCHASED", fmtRs(purchased), C.navy],
      ["CHARGES (+)", fmtRs(charges), [180, 83, 9]],
      ["RETURNS (-)", fmtRs(returns), C.emerald],
      ["PAID OUT (-)", fmtRs(paidOut), C.emerald],
      ...(hasSupJv ? [["JV ADJ", `${jvSupNetAdj >= 0 ? "+" : "-"}${fmtRs(Math.abs(jvSupNetAdj))}`, [91, 33, 182]]] : []),
      ["NET PAYABLE", `${fmtRs(Math.abs(netPayable))}${netPayable < -0.004 ? " Adv" : ""}`, netPayable > 0.004 ? C.red : C.emerald]
    ];
    const boxW = W / stats.length;
    doc.setFillColor(...C.white); doc.setDrawColor(...C.border); doc.rect(M_L, y, W, 15, "FD");
    for (let i = 1; i < stats.length; i += 1) doc.line(M_L + boxW * i, y, M_L + boxW * i, y + 15);
    stats.forEach(([lbl, val, col], idx) => {
      const cx = M_L + boxW * idx + boxW / 2;
      doc.setFont("helvetica", "bold"); doc.setFontSize(hasSupJv ? 5.3 : 5.8); doc.setTextColor(...C.muted);
      doc.text(lbl, cx, y + 5.0, { align: "center" });
      doc.setFontSize(hasSupJv ? 6.8 : 7.6); doc.setTextColor(...col);
      doc.text(val, cx, y + 11.2, { align: "center" });
    });
    y += 18;

    const bodyRows = rows.map((row) => {
      const title = pdfText(row.title);
      const sub = pdfText(row.subtitle);
      const bal = cleanZero(row.runningBalance);
      const addAmt = cleanZero(row.debit);  // Payable +
      const lessAmt = cleanZero(row.credit); // Paid / Return -
      return [
        row.date ? fmtDateDisplay(row.date) : "Opening",
        sub ? `${title}\n${sub}` : title || "-",
        addAmt > 0 ? fmtRs(addAmt) : "-",
        lessAmt > 0 ? fmtRs(lessAmt) : "-",
        `${fmtRs(Math.abs(bal))}${bal > 0.004 ? " Pay" : bal < -0.004 ? " Adv" : ""}`
      ];
    });

    doc.autoTable({
      startY: y, margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 },
      head: [["Date", "Particulars", "Payable (+)", "Paid / Ret (-)", "Balance"]],
      body: bodyRows.length > 0 ? bodyRows : [["-", "No transactions recorded yet.", "-", "-", fmtRs(0)]],
      theme: "grid",
      styles: { font: "helvetica", fontSize: 7.9, cellPadding: 2.3, textColor: C.navy, lineColor: C.borderSoft, lineWidth: 0.2 },
      headStyles: { fillColor: C.tealSoft, textColor: C.indigo, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
      columnStyles: { 0: { cellWidth: 23, halign: "center" }, 1: { cellWidth: 79 }, 2: { cellWidth: 28, halign: "right" }, 3: { cellWidth: 28, halign: "right", textColor: C.emerald }, 4: { cellWidth: 32, halign: "right", fontStyle: "bold" } }
    });

    y = ensureSpace(doc, doc.lastAutoTable.finalY + 8, 28);
    doc.setFont("helvetica", "bold"); doc.setFontSize(9);
    doc.setTextColor(...(netPayable > 0.004 ? C.red : C.emerald));
    doc.text(netPayable > 0.004 ? `Net Payable: ${fmtRs(netPayable)}` : netPayable < -0.004 ? `Advance Given: ${fmtRs(Math.abs(netPayable))}` : "Account Settled", M_L, y + 10);

    const sigX = PAGE_W - M_R - 30;
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...C.indigo);
    doc.text(doc.splitTextToSize(`For ${bizName.toUpperCase()}`, 56)[0], sigX, y + 6, { align: "center" });
    doc.setDrawColor(...C.borderSoft); doc.line(PAGE_W - M_R - 54, y + 22, PAGE_W - M_R - 6, y + 22);
    doc.setFontSize(7.8); doc.setTextColor(...C.navy);
    doc.text("Authorised Signatory", sigX, y + 26.2, { align: "center" });

    drawAdminFooterBar(doc, cfg, websiteQrDataUrl, true);
    doc.save(`Supplier_Statement_${sanitizeFilename(sName, "Supplier")}.pdf`);
  }

  /* ---------------------------------------------------------
     EXPENSE VOUCHER & JOURNAL VOUCHER (JV) A4 PDFs
     (Clean bordered corporate A4 — NO shop UPI QR)
     --------------------------------------------------------- */
  async function downloadExpensePDF(expense = {}, settings = {}, mode = "GST", platformConfig = null) {
    const isGst = mode === "GST";
    const exp = expense && typeof expense === "object" ? expense : {};
    const s = settings && typeof settings === "object" ? settings : {};
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";

    const doc = createPdfDoc();
    const bizName = pdfText(s.BusinessName, "Business Name");
    const expNo = pdfText(exp.ExpenseNo || exp.ExpenseID, "EXP");
    const expDate = fmtDateDisplay(exp.ExpenseDate);
    const title = pdfText(exp.Title, "Expense");
    const category = pdfText(exp.Category, "Other");
    const paidTo = pdfText(exp.PaidTo, "-");
    const payMode = pdfText(exp.PaymentMode, "Cash");
    const refNo = pdfText(exp.ReferenceNo);
    const vendorGstin = isGst ? pdfText(exp.VendorGSTIN) : "";
    const notes = pdfText(exp.Notes);
    const taxable = round2(isGst ? (exp.TaxableAmount ?? exp.Amount ?? exp.GrandTotal) : (exp.GrandTotal ?? exp.Amount));
    const gstRate = isGst ? toNum(exp.GSTRate) : 0;
    const gstAmt = isGst ? round2(exp.GSTAmount) : 0;
    const grandTotal = round2(toNum(exp.GrandTotal) > 0 ? exp.GrandTotal : taxable + gstAmt);

    const [logoInfo, websiteQrDataUrl] = await Promise.all([
      measureLogo(s.LogoDataURL),
      showBrand && cfg.WebsiteURL ? generateQrDataUrl(cfg.WebsiteURL) : Promise.resolve("")
    ]);

    let y = drawCorporateHeader(doc, s, logoInfo, M_TOP);
    doc.setDrawColor(...C.border); doc.setLineWidth(0.35);
    doc.rect(M_L, y, W, 9);
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...C.indigo);
    doc.text("EXPENSE VOUCHER", M_L + W / 2, y + 6, { align: "center" });
    doc.setFontSize(7.5); doc.setTextColor(...C.slate);
    doc.text("INTERNAL RECORD", PAGE_W - M_R - 3, y + 5.7, { align: "right" });
    y += 9;

    // Meta 2-col box
    const colW = W / 2;
    const leftRows = [["Paid To", paidTo], ["Category", category], ["Payment Mode", payMode]];
    if (isGst && vendorGstin) leftRows.push(["Vendor GSTIN", vendorGstin]);
    const rightRows = [["Expense No.", expNo], ["Expense Date", expDate]];
    if (refNo) rightRows.push(["Bill / Ref No.", refNo]);
    const boxH = Math.max(24, Math.max(leftRows.length, rightRows.length) * 5.2 + 7);
    doc.rect(M_L, y, W, boxH);
    doc.line(M_L + colW, y, M_L + colW, y + boxH);
    let ly = y + 6;
    leftRows.forEach(([k, v]) => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...C.slate);
      doc.text(`${k}:`, M_L + 3, ly);
      doc.setFont("helvetica", "normal"); doc.setTextColor(...C.navy);
      doc.text(doc.splitTextToSize(v, colW - 32)[0], M_L + 29, ly);
      ly += 5.1;
    });
    let ry = y + 6;
    rightRows.forEach(([k, v], i) => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...C.slate);
      doc.text(`${k}:`, M_L + colW + 3, ry);
      doc.setFont("helvetica", i === 0 ? "bold" : "normal"); doc.setTextColor(...C.navy);
      doc.text(doc.splitTextToSize(v, colW - 32)[0], M_L + colW + 29, ry);
      ry += 5.1;
    });
    y += boxH;

    // Expense Table
    const head = isGst
      ? [["#", "Expense Description", "Category", "Amount", "GST %", "GST Amt", "Total"]]
      : [["#", "Expense Description", "Category", "Payment Mode", "Amount"]];
    const body = isGst
      ? [["1", title, category, fmtRs(taxable), `${gstRate}%`, fmtRs(gstAmt), fmtRs(grandTotal)]]
      : [["1", title, category, payMode, fmtRs(grandTotal)]];
    doc.autoTable({
      startY: y, margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 }, tableWidth: W,
      head, body, theme: "grid",
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: 3.2, textColor: C.navy, lineColor: C.borderSoft, lineWidth: 0.25 },
      headStyles: { fillColor: C.tint, textColor: C.navy, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
      columnStyles: isGst
        ? { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 66 }, 2: { cellWidth: 30 }, 3: { cellWidth: 24, halign: "right" }, 4: { cellWidth: 16, halign: "center" }, 5: { cellWidth: 20, halign: "right" }, 6: { cellWidth: 24, halign: "right", fontStyle: "bold" } }
        : { 0: { cellWidth: 12, halign: "center" }, 1: { cellWidth: 82 }, 2: { cellWidth: 36 }, 3: { cellWidth: 28, halign: "center" }, 4: { cellWidth: 32, halign: "right", fontStyle: "bold" } }
    });
    y = doc.lastAutoTable.finalY;

    // Total + Words
    doc.setFillColor(...C.tealSoft); doc.setDrawColor(...C.border);
    doc.rect(M_L, y, W, 8.2, "FD");
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...C.indigo);
    doc.text("Total Expense", M_L + 3, y + 5.5);
    doc.text(fmtRs(grandTotal), PAGE_W - M_R - 3, y + 5.5, { align: "right" });
    y += 8.2;

    const words = numberToUpperIndianRupeesWords(grandTotal);
    const wLines = doc.splitTextToSize(words, W - 8);
    const wH = Math.max(10, wLines.length * 3.8 + 5.5);
    doc.rect(M_L, y, W, wH);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(...C.muted);
    doc.text("Amount in words", M_L + 3, y + 3.8);
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...C.navy);
    doc.text(wLines, M_L + 3, y + 7.8);
    y += wH;

    if (notes) {
      const nLines = doc.splitTextToSize(`Notes: ${notes}`, W - 6);
      const nH = Math.max(10, nLines.length * 3.8 + 4);
      doc.rect(M_L, y, W, nH);
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.8); doc.setTextColor(...C.dark);
      doc.text(nLines, M_L + 3, y + 5);
      y += nH;
    }

    y = ensureSpace(doc, y + 4, 28);
    doc.setDrawColor(...C.border); doc.rect(M_L, y, W, 24);
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.6); doc.setTextColor(...C.slate);
    doc.text("Receiver's Signature", M_L + 4, y + 20);
    doc.setFontSize(8.2); doc.setTextColor(...C.indigo);
    doc.text(`For ${bizName.toUpperCase()}`, PAGE_W - M_R - 4, y + 6.5, { align: "right" });
    doc.setFontSize(7.6); doc.setTextColor(...C.navy);
    doc.text("Authorised Signatory", PAGE_W - M_R - 4, y + 20, { align: "right" });

    drawAdminFooterBar(doc, cfg, websiteQrDataUrl, true);
    doc.save(`${sanitizeFilename(expNo, "EXP")}_${sanitizeFilename(category, "Expense")}.pdf`);
  }

  async function downloadJournalVoucherPDF(jv = {}, settings = {}, mode = "GST", platformConfig = null) {
    const safeJv = jv && typeof jv === "object" ? jv : {};
    const s = settings && typeof settings === "object" ? settings : {};
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";
    let entries = [];
    if (Array.isArray(safeJv.EntriesJSON)) entries = safeJv.EntriesJSON;
    else if (typeof safeJv.EntriesJSON === "string" && safeJv.EntriesJSON.trim()) {
      try { const p = JSON.parse(safeJv.EntriesJSON); if (Array.isArray(p)) entries = p; } catch (_e) {}
    }

    const doc = createPdfDoc();
    const bizName = pdfText(s.BusinessName, "Business Name");
    const vNo = pdfText(safeJv.VoucherNo || safeJv.VoucherID, "JV");
    const vDate = fmtDateDisplay(safeJv.VoucherDate);
    const jvType = pdfText(safeJv.JVType, "Adjustment");
    const refNo = pdfText(safeJv.ReferenceBillNo);
    const narration = pdfText(safeJv.Narration);

    let totalDr = 0;
    let totalCr = 0;
    const rows = entries.map((e, idx) => {
      const isDr = String(e.side || "Dr").toLowerCase() === "dr";
      const amt = round2(e.amount);
      if (isDr) totalDr = round2(totalDr + amt);
      else totalCr = round2(totalCr + amt);
      const acct = `${pdfText(e.accountName, "-")}${e.accountType ? ` (${pdfText(e.accountType)})` : ""}`;
      return [
        String(idx + 1),
        e.lineNote ? `${acct}\n${pdfText(e.lineNote)}` : acct,
        isDr ? "Dr" : "Cr",
        isDr ? fmtRs(amt) : "-",
        !isDr ? fmtRs(amt) : "-"
      ];
    });

    const [logoInfo, websiteQrDataUrl] = await Promise.all([
      measureLogo(s.LogoDataURL),
      showBrand && cfg.WebsiteURL ? generateQrDataUrl(cfg.WebsiteURL) : Promise.resolve("")
    ]);

    let y = drawCorporateHeader(doc, s, logoInfo, M_TOP);
    doc.setDrawColor(...C.border); doc.setLineWidth(0.35);
    doc.rect(M_L, y, W, 9);
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...C.indigo);
    doc.text("JOURNAL VOUCHER", M_L + W / 2, y + 6, { align: "center" });
    doc.setFontSize(7.4); doc.setTextColor(...C.slate);
    doc.text(mode === "GST" ? "GST BOOKS" : "BOOKS", PAGE_W - M_R - 3, y + 5.7, { align: "right" });
    y += 9;

    // Meta row
    const colW = W / 2;
    const metaH = 15;
    doc.rect(M_L, y, W, metaH);
    doc.line(M_L + colW, y, M_L + colW, y + metaH);
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...C.slate);
    doc.text("Voucher No.:", M_L + 3, y + 5.5);
    doc.setTextColor(...C.navy); doc.text(vNo, M_L + 28, y + 5.5);
    doc.setTextColor(...C.slate); doc.text("JV Type:", M_L + 3, y + 11.2);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...C.navy); doc.text(jvType, M_L + 28, y + 11.2);

    doc.setFont("helvetica", "bold"); doc.setTextColor(...C.slate);
    doc.text("Date:", M_L + colW + 3, y + 5.5);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...C.navy); doc.text(vDate, M_L + colW + 24, y + 5.5);
    if (refNo) {
      doc.setFont("helvetica", "bold"); doc.setTextColor(...C.slate);
      doc.text("Ref No.:", M_L + colW + 3, y + 11.2);
      doc.setFont("helvetica", "normal"); doc.setTextColor(...C.navy); doc.text(refNo, M_L + colW + 24, y + 11.2);
    }
    y += metaH;

    // Debit / Credit table
    doc.autoTable({
      startY: y, margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 }, tableWidth: W,
      head: [["#", "Particulars / Account", "Dr/Cr", "Debit (Rs.)", "Credit (Rs.)"]],
      body: rows.length > 0 ? rows : [["-", "No entries recorded", "-", "-", "-"]],
      foot: [["", "Total", "", fmtRs(totalDr), fmtRs(totalCr)]],
      theme: "grid",
      styles: { font: "helvetica", fontSize: 8.2, cellPadding: 2.8, textColor: C.navy, lineColor: C.borderSoft, lineWidth: 0.25 },
      headStyles: { fillColor: C.tint, textColor: C.navy, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
      footStyles: { fillColor: C.tealSoft, textColor: C.indigo, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 96, halign: "left" },
        2: { cellWidth: 16, halign: "center", fontStyle: "bold" },
        3: { cellWidth: 34, halign: "right" },
        4: { cellWidth: 34, halign: "right" }
      }
    });
    y = doc.lastAutoTable.finalY;

    // Narration box
    const narrLines = doc.splitTextToSize(`Narration: ${narration || "-"}`, W - 6);
    const nH = Math.max(12, narrLines.length * 4 + 6);
    y = ensureSpace(doc, y, nH + 30);
    doc.setDrawColor(...C.border); doc.rect(M_L, y, W, nH);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.2); doc.setTextColor(...C.dark);
    doc.text(narrLines, M_L + 3, y + 5.5);
    y += nH;

    // Words + Signatory
    const words = numberToUpperIndianRupeesWords(Math.max(totalDr, totalCr));
    doc.rect(M_L, y, W, 9.5);
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.6); doc.setTextColor(...C.navy);
    doc.text(doc.splitTextToSize(`Total in words: ${words}`, W - 6)[0], M_L + 3, y + 6);
    y += 9.5;

    doc.rect(M_L, y, W, 24);
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.6); doc.setTextColor(...C.slate);
    doc.text("Prepared By", M_L + 4, y + 20);
    doc.setFontSize(8.2); doc.setTextColor(...C.indigo);
    doc.text(`For ${bizName.toUpperCase()}`, PAGE_W - M_R - 4, y + 6.5, { align: "right" });
    doc.setFontSize(7.6); doc.setTextColor(...C.navy);
    doc.text("Authorised Signatory", PAGE_W - M_R - 4, y + 20, { align: "right" });

    drawAdminFooterBar(doc, cfg, websiteQrDataUrl, true);
    doc.save(`${sanitizeFilename(vNo, "JV")}_Journal_Voucher.pdf`);
  }

  /* ---------------------------------------------------------
     DELIVERY CHALLAN A4 PDF (GST & Non-GST, Qty-Only / With Prices, 1 or 3 Copies)
     NEVER prints Bank Details or Shop UPI QR!
     --------------------------------------------------------- */
  async function downloadChallanPDF(bill = {}, extra = null, settings = {}, mode = "GST", platformConfig = null, options = {}) {
    const isGst = mode === "GST";
    const safeBill = bill && typeof bill === "object" ? bill : {};
    const parsedBillExtra = parseExtra(safeBill.ExtraJSON);
    const passedExtra = extra && typeof extra === "object" ? extra : parseExtra(extra);
    const ex = { ...parsedBillExtra, ...passedExtra };
    const s = settings && typeof settings === "object" ? settings : {};
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";
    const showPrices = Boolean(options.showPrices === true);
    const reqCopy = String(options.copyType || "ORIGINAL FOR CONSIGNEE").trim();
    const copyLabels = reqCopy === "ALL 3 COPIES (3 Pages PDF)"
      ? ["ORIGINAL FOR CONSIGNEE", "DUPLICATE FOR TRANSPORTER", "TRIPLICATE FOR CONSIGNOR"]
      : [reqCopy || "ORIGINAL FOR CONSIGNEE"];

    const pickEx = (camel, pascal) => pdfText(ex[camel] !== undefined && ex[camel] !== "" ? ex[camel] : ex[pascal]);
    const challanNo = pickEx("challanNo", "ChallanNo") || pdfText(safeBill.BillNo, "CH");
    const challanDate = fmtDateDisplay(pickEx("challanDate", "ChallanDate") || safeBill.BillDate || new Date().toISOString().slice(0, 10));
    const refBillNo = pdfText(safeBill.BillNo || safeBill.BillID);
    const refBillDate = fmtDateDisplay(safeBill.BillDate);
    const transport = pickEx("transport", "Transport");
    const lrNo = pickEx("lrNo", "LRNo");
    const vehicleNo = pickEx("vehicleNo", "VehicleNo") || pickEx("transportId", "TransportID");
    const ewayBillNo = isGst ? pickEx("ewayBillNo", "EWayBillNo") : "";
    const packages = pickEx("packages", "Packages");
    const deliveryAddr = pickEx("deliveryAddress", "DeliveryAddress") || pdfText(safeBill.PartyAddress);
    const challanNotes = pickEx("challanNotes", "ChallanNotes");

    const partyName = pdfText(safeBill.PartyName, "Customer");
    const partyPhone = pdfText(safeBill.PartyPhone);
    const partyGstin = isGst ? pdfText(safeBill.PartyGSTIN) : "";
    const partyState = isGst ? pdfText(safeBill.PartyState) : "";
    const bizName = pdfText(s.BusinessName, "BUSINESS NAME");

    const rawItems = parseItems(safeBill.ItemsJSON);
    const items = rawItems.map((it) => {
      const qty = Math.max(0, toNum(it.qty));
      const rate = Math.max(0, toNum(it.rate));
      const unit = pdfText(it.unit, "NOS").toUpperCase() || "NOS";
      const gross = round2(qty * rate);
      const discType = it.discountType === "Rs" ? "Rs" : "%";
      const discVal = Math.max(0, toNum(it.discountValue ?? (discType === "Rs" ? it.discount : 0)));
      const discAmt = it.discount !== undefined && it.discount !== ""
        ? Math.min(gross, Math.max(0, round2(it.discount)))
        : (discType === "%" ? Math.min(gross, round2((gross * discVal) / 100)) : Math.min(gross, round2(discVal)));
      const taxable = Math.max(0, round2(gross - discAmt));
      const gstRate = isGst ? Math.max(0, toNum(it.gstRate)) : 0;
      const taxAmt = isGst ? round2((taxable * gstRate) / 100) : 0;
      return {
        name: formatItemDescWithMeta(it),
        hsn: isGst ? pdfText(it.hsn) : "",
        qty,
        unit,
        rate,
        discVal,
        discType,
        discAmt,
        taxable,
        gstRate,
        taxAmt,
        lineTotal: isGst ? round2(taxable + taxAmt) : taxable,
        remarks: pdfText(it.remarks || it.note)
      };
    });

    // Total quantity & unit-wise summary (e.g., "25 NOS, 10 MTR")
    const totalQtyNum = round2(items.reduce((acc, it) => acc + it.qty, 0));
    const unitMap = new Map();
    items.forEach((it) => {
      unitMap.set(it.unit, round2((unitMap.get(it.unit) || 0) + it.qty));
    });
    const unitSummaryStr = [...unitMap.entries()]
      .map(([u, q]) => `${Number.isInteger(q) ? q : q.toFixed(2)} ${u}`)
      .join(", ");

    const sumTaxable = round2(items.reduce((s0, it) => s0 + it.taxable, 0));
    const sumDisc = round2(items.reduce((s0, it) => s0 + it.discAmt, 0));
    const extraBillDisc = !isGst ? Math.max(0, round2(safeBill.Discount)) : 0;
    const billCgst = isGst ? round2(safeBill.CGST) : 0;
    const billSgst = isGst ? round2(safeBill.SGST) : 0;
    const billIgst = isGst ? round2(safeBill.IGST) : 0;
    const itemTaxSum = isGst ? round2(items.reduce((s0, it) => s0 + it.taxAmt, 0)) : 0;
    const isIgst = isGst && billIgst > 0.004 && billCgst <= 0.004 && billSgst <= 0.004;
    const chAdjs = showPrices ? extractPdfAdjustments(ex, isGst, isIgst) : [];
    const chTaxAdjs = chAdjs.filter((a) => a.applyGst);
    const chPostAdjs = chAdjs.filter((a) => !a.applyGst);
    const chTaxAdjNet = round2(chTaxAdjs.reduce((a, r) => a + r.sign * r.amount, 0));
    const chTaxAdjCgst = round2(chTaxAdjs.reduce((a, r) => a + r.cgst, 0));
    const chTaxAdjSgst = round2(chTaxAdjs.reduce((a, r) => a + r.sgst, 0));
    const chTaxAdjIgst = round2(chTaxAdjs.reduce((a, r) => a + r.igst, 0));
    const chPostAdjNet = round2(chPostAdjs.reduce((a, r) => a + r.sign * r.amount, 0));
    const chTotalTaxable = isGst ? round2(sumTaxable + chTaxAdjNet) : sumTaxable;
    const finalCgst = isGst && !isIgst ? (billCgst > 0 ? billCgst : round2(round2(itemTaxSum / 2) + chTaxAdjCgst)) : 0;
    const finalSgst = isGst && !isIgst ? (billSgst > 0 ? billSgst : round2(round2(itemTaxSum - round2(itemTaxSum / 2)) + chTaxAdjSgst)) : 0;
    const finalIgst = isGst && isIgst ? (billIgst > 0 ? billIgst : round2(chTaxAdjIgst)) : 0;
    const declaredValue = showPrices
      ? (toNum(safeBill.GrandTotal) > 0
        ? round2(safeBill.GrandTotal)
        : (isGst ? round2(Math.max(0, chTotalTaxable + finalCgst + finalSgst + finalIgst + chPostAdjNet)) : Math.max(0, round2(sumTaxable - extraBillDisc + chPostAdjNet))))
      : 0;

    const fmtDisc = (it) => {
      if (it.discAmt <= 0.004) return "-";
      if (it.discType === "%" && it.discVal > 0) return `${it.discVal}%\n(${it.discAmt.toFixed(2)})`;
      return it.discAmt.toFixed(2);
    };

    // Load Logo & optional Admin Website QR (NO shop UPI QR!)
    const [logoInfo, websiteQrDataUrl] = await Promise.all([
      measureLogo(s.LogoDataURL),
      showBrand && cfg.WebsiteURL ? generateQrDataUrl(cfg.WebsiteURL) : Promise.resolve("")
    ]);

    const doc = createPdfDoc();

    copyLabels.forEach((copyLabel, copyIdx) => {
      if (copyIdx > 0) doc.addPage();
      let y = drawCorporateHeader(doc, s, logoInfo, M_TOP);

      // Top bordered title strip
      const stripH = 11;
      doc.setDrawColor(...C.border);
      doc.setLineWidth(0.35);
      doc.rect(M_L, y, W, stripH);

      // Left: GSTIN / PAN (GST mode ONLY — strictly hidden in Non-GST mode)
      if (isGst) {
        const leftId = [
          s.GSTIN ? `GSTIN: ${pdfText(s.GSTIN)}` : "",
          s.PAN ? `PAN: ${pdfText(s.PAN)}` : ""
        ].filter(Boolean);
        if (leftId.length) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.0);
          doc.setTextColor(...C.navy);
          doc.text(leftId.slice(0, 2), M_L + 2.8, y + (leftId.length === 1 ? 6.4 : 4.6));
        }
      }

      // Center: DELIVERY CHALLAN + subtle subtitle
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(...C.indigo);
      doc.text("DELIVERY CHALLAN", M_L + W / 2, y + 5.3, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.8);
      doc.setTextColor(...C.slate);
      doc.text(
        isGst ? "Goods Dispatch / Delivery Slip  •  Not a Tax Invoice" : "Goods Dispatch / Delivery Slip",
        M_L + W / 2,
        y + 9.0,
        { align: "center" }
      );

      // Right: Copy Label
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.8);
      doc.setTextColor(...C.tealDark);
      doc.text(copyLabel, PAGE_W - M_R - 2.8, y + 6.4, { align: "right" });
      y += stripH;

      // 2-Column Consignee & Challan Meta Box
      const colW = W / 2;
      const partyRows = [["M/S", partyName]];
      if (deliveryAddr) partyRows.push(["Deliver To", deliveryAddr]);
      if (partyPhone) partyRows.push(["Phone", partyPhone]);
      if (isGst && partyGstin) partyRows.push(["GSTIN", partyGstin]);
      if (isGst && partyState) partyRows.push(["State", partyState]);

      const metaRows = [
        ["Challan No.", challanNo],
        ["Challan Date", challanDate]
      ];
      if (refBillNo) metaRows.push(["Ref. Bill No.", refBillNo]);
      if (refBillDate) metaRows.push(["Ref. Bill Date", refBillDate]);
      if (transport) metaRows.push(["Transport", transport]);
      if (lrNo) metaRows.push(["LR / Bilty No.", lrNo]);
      if (vehicleNo) metaRows.push(["Vehicle No.", vehicleNo]);
      if (isGst && ewayBillNo) metaRows.push(["E-Way Bill No.", ewayBillNo]);
      if (packages) metaRows.push(["Packages", packages]);

      doc.setFontSize(7.8);
      let leftNeed = 9.0;
      partyRows.forEach(([, v]) => { leftNeed += Math.max(4.1, doc.splitTextToSize(v, colW - 26).length * 3.5 + 0.8); });
      let rightNeed = 4.0;
      metaRows.forEach(([, v]) => { rightNeed += Math.max(4.1, doc.splitTextToSize(v, colW - 31).length * 3.4 + 0.7); });
      const metaH = Math.max(24, leftNeed, rightNeed);

      doc.setDrawColor(...C.border);
      doc.rect(M_L, y, W, metaH);
      doc.line(M_L + colW, y, M_L + colW, y + metaH);
      doc.setFillColor(...C.tint);
      doc.rect(M_L + 0.2, y + 0.2, colW - 0.4, 5.8, "F");
      doc.line(M_L, y + 6.0, M_L + colW, y + 6.0);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.0);
      doc.setTextColor(...C.navy);
      doc.text("Consignee / Deliver To", M_L + colW / 2, y + 4.2, { align: "center" });

      let py = y + 9.6;
      partyRows.forEach(([k, v], idx) => {
        doc.setFont("helvetica", "bold"); doc.setFontSize(7.3); doc.setTextColor(...C.slate);
        doc.text(k, M_L + 2.5, py); doc.text(":", M_L + 21.5, py);
        doc.setFont("helvetica", idx === 0 ? "bold" : "normal"); doc.setFontSize(idx === 0 ? 8.3 : 7.6); doc.setTextColor(...C.navy);
        const lines = doc.splitTextToSize(v, colW - 26);
        doc.text(lines, M_L + 23.8, py);
        py += Math.max(4.1, lines.length * 3.5 + 0.8);
      });

      let my = y + 5.3;
      metaRows.forEach(([k, v], idx) => {
        doc.setFont("helvetica", "bold"); doc.setFontSize(7.3); doc.setTextColor(...C.slate);
        doc.text(k, M_L + colW + 2.5, my); doc.text(":", M_L + colW + 27.5, my);
        doc.setFont("helvetica", idx === 0 ? "bold" : "normal"); doc.setFontSize(7.7); doc.setTextColor(...C.navy);
        const lines = doc.splitTextToSize(v, colW - 32);
        doc.text(lines, M_L + colW + 29.8, my);
        my += Math.max(4.0, lines.length * 3.4 + 0.7);
      });
      y += metaH;

      // Items Table
      let head;
      let body;
      let colStyles;
      if (!showPrices) {
        head = isGst
          ? [["Sr.", "Description of Goods", "HSN/SAC", "Qty", "Unit", "Remarks"]]
          : [["Sr.", "Description of Goods", "Qty", "Unit", "Remarks"]];
        body = items.length > 0
          ? items.map((it, idx) => isGst
            ? [String(idx + 1), it.name, it.hsn || "-", Number.isInteger(it.qty) ? String(it.qty) : it.qty.toFixed(2), it.unit, it.remarks || ""]
            : [String(idx + 1), it.name, Number.isInteger(it.qty) ? String(it.qty) : it.qty.toFixed(2), it.unit, it.remarks || ""])
          : [isGst ? ["-", "No items", "-", "-", "-", ""] : ["-", "No items", "-", "-", ""]];
        colStyles = isGst
          ? { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 84 }, 2: { cellWidth: 24, halign: "center" }, 3: { cellWidth: 18, halign: "right", fontStyle: "bold" }, 4: { cellWidth: 18, halign: "center" }, 5: { cellWidth: 36 } }
          : { 0: { cellWidth: 12, halign: "center" }, 1: { cellWidth: 98 }, 2: { cellWidth: 20, halign: "right", fontStyle: "bold" }, 3: { cellWidth: 20, halign: "center" }, 4: { cellWidth: 40 } };
      } else {
        head = isGst
          ? [["Sr.", "Description of Goods", "HSN/SAC", "Qty", "Unit", "Rate", "Disc", "GST%", "Amount"]]
          : [["Sr.", "Description of Goods", "Qty", "Unit", "Rate", "Disc", "Amount"]];
        body = items.length > 0
          ? items.map((it, idx) => isGst
            ? [String(idx + 1), it.name, it.hsn || "-", Number.isInteger(it.qty) ? String(it.qty) : it.qty.toFixed(2), it.unit, it.rate.toFixed(2), fmtDisc(it), `${it.gstRate}%`, it.taxable.toFixed(2)]
            : [String(idx + 1), it.name, Number.isInteger(it.qty) ? String(it.qty) : it.qty.toFixed(2), it.unit, it.rate.toFixed(2), fmtDisc(it), it.taxable.toFixed(2)])
          : [isGst ? ["-", "No items", "-", "-", "-", "-", "-", "-", "-"] : ["-", "No items", "-", "-", "-", "-", "-"]];
        colStyles = isGst
          ? { 0: { cellWidth: 9, halign: "center" }, 1: { cellWidth: 55 }, 2: { cellWidth: 19, halign: "center" }, 3: { cellWidth: 13, halign: "right" }, 4: { cellWidth: 14, halign: "center" }, 5: { cellWidth: 19, halign: "right" }, 6: { cellWidth: 20, halign: "right" }, 7: { cellWidth: 14, halign: "center" }, 8: { cellWidth: 27, halign: "right", fontStyle: "bold" } }
          : { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 74 }, 2: { cellWidth: 16, halign: "right" }, 3: { cellWidth: 16, halign: "center" }, 4: { cellWidth: 23, halign: "right" }, 5: { cellWidth: 23, halign: "right" }, 6: { cellWidth: 28, halign: "right", fontStyle: "bold" } };
      }

      doc.autoTable({
        startY: y,
        margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 },
        tableWidth: W,
        head,
        body,
        theme: "grid",
        styles: { font: "helvetica", fontSize: 7.8, cellPadding: 2.3, textColor: C.navy, lineColor: C.borderSoft, lineWidth: 0.22 },
        headStyles: { fillColor: C.tealSoft, textColor: C.indigo, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
        columnStyles: colStyles
      });

      const tableEndY = doc.lastAutoTable.finalY;
      // Full-height clean border box feel (keep single page neat without overflow)
      const desiredMinTableBottom = showPrices ? 196 : 210;
      if (tableEndY < desiredMinTableBottom && tableEndY < PAGE_H - FOOTER_RESERVE - 44) {
        doc.setDrawColor(...C.border);
        doc.setLineWidth(0.3);
        doc.rect(M_L, tableEndY, W, desiredMinTableBottom - tableEndY);
        y = desiredMinTableBottom;
      } else {
        y = tableEndY;
      }

      // Summary Footer Row
      if (!showPrices) {
        doc.setFillColor(...C.tint);
        doc.setDrawColor(...C.border);
        doc.rect(M_L, y, W, 10, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.8);
        doc.setTextColor(...C.indigo);
        const qtyDisp = Number.isInteger(totalQtyNum) ? String(totalQtyNum) : totalQtyNum.toFixed(2);
        doc.text(`Total Qty: ${qtyDisp}${unitSummaryStr ? `  (${unitSummaryStr})` : ""}`, M_L + 3, y + 6.4);
        if (packages) {
          doc.setFontSize(8.2);
          doc.setTextColor(...C.navy);
          doc.text(`Packages: ${packages}`, PAGE_W - M_R - 3, y + 6.4, { align: "right" });
        }
        y += 10;
      } else {
        // Summary strip with Total Qty + Value breakup (NO bank/UPI QR)
        const valRows = [];
        if (isGst) {
          if (chTaxAdjs.length > 0) {
            valRows.push(["Items Taxable", fmtRs(sumTaxable)]);
            chTaxAdjs.forEach((adj) => {
              const isAdd = adj.type === "add";
              const hsnTag = adj.hsn ? ` [${adj.hsn}]` : "";
              valRows.push([`${adj.remark}${hsnTag} (${isAdd ? "Add" : "Less"} ${adj.gstPct}%)`, `${isAdd ? "+" : "-"} ${fmtRs(adj.amount)}`]);
            });
          }
          valRows.push(["Taxable Value", fmtRs(chTotalTaxable)]);
          if (isIgst) {
            valRows.push(["IGST", fmtRs(finalIgst)]);
          } else {
            valRows.push(["CGST", fmtRs(finalCgst)]);
            valRows.push(["SGST", fmtRs(finalSgst)]);
          }
        } else if (extraBillDisc > 0.004) {
          valRows.push(["Sub Total", fmtRs(sumTaxable)]);
          valRows.push(["Discount", `- ${fmtRs(extraBillDisc)}`]);
        }
        chPostAdjs.forEach((adj) => {
          const isAdd = adj.type === "add";
          valRows.push([`${adj.remark} (${isAdd ? "Add" : "Less"})`, `${isAdd ? "+" : "-"} ${fmtRs(adj.amount)}`]);
        });
        const sumH = Math.max(12, valRows.length * 4.5 + 9);
        doc.setDrawColor(...C.border);
        doc.rect(M_L, y, W, sumH);
        const splitX = M_L + 114;
        doc.line(splitX, y, splitX, y + sumH);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.0);
        doc.setTextColor(...C.navy);
        const qtyDisp = Number.isInteger(totalQtyNum) ? String(totalQtyNum) : totalQtyNum.toFixed(2);
        doc.text(`Total Qty: ${qtyDisp}${unitSummaryStr ? ` (${unitSummaryStr})` : ""}`, M_L + 3, y + 5.5);
        if (packages) {
          doc.setFont("helvetica", "normal"); doc.setFontSize(7.6); doc.setTextColor(...C.slate);
          doc.text(`Packages: ${packages}`, M_L + 3, y + 10.2);
        }
        if (sumDisc > 0.004) {
          doc.setFont("helvetica", "normal"); doc.setFontSize(7.3); doc.setTextColor(...C.slate);
          doc.text(`Item Discount: ${fmtRs(sumDisc)}`, M_L + 3, y + (packages ? 14.5 : 10.2));
        }

        let vy = y + 4.8;
        valRows.forEach(([lbl, val]) => {
          doc.setFont("helvetica", "normal"); doc.setFontSize(7.6); doc.setTextColor(...C.slate);
          doc.text(lbl, splitX + 3, vy);
          doc.setFont("helvetica", "bold"); doc.setTextColor(...C.navy);
          doc.text(val, PAGE_W - M_R - 3, vy, { align: "right" });
          vy += 4.3;
        });

        doc.setFillColor(...C.tealSoft);
        doc.rect(splitX, y + sumH - 7.5, PAGE_W - M_R - splitX, 7.5, "FD");
        doc.setFont("helvetica", "bold"); doc.setFontSize(8.2); doc.setTextColor(...C.indigo);
        doc.text("Declared / Approx Value", splitX + 3, y + sumH - 2.6);
        doc.text(fmtRs(declaredValue), PAGE_W - M_R - 3, y + sumH - 2.6, { align: "right" });
        y += sumH;

        const words = numberToUpperIndianRupeesWords(declaredValue);
        const wLines = doc.splitTextToSize(words, W - 8);
        const wH = Math.max(9.5, wLines.length * 3.6 + 5.2);
        doc.rect(M_L, y, W, wH);
        doc.setFont("helvetica", "normal"); doc.setFontSize(6.7); doc.setTextColor(...C.muted);
        doc.text("Declared Value in words", M_L + 3, y + 3.5);
        doc.setFont("helvetica", "bold"); doc.setFontSize(7.8); doc.setTextColor(...C.navy);
        doc.text(wLines, M_L + 3, y + 7.2);
        y += wH;
      }

      // Bottom Remarks + Declaration + Receiver & Authorised Signatory
      y = ensureSpace(doc, y, 36);
      const declLines = [
        ...(challanNotes ? [`Remarks: ${challanNotes}`] : []),
        "Received the above goods in good order and condition."
      ];
      const remH = challanNotes ? 12 : 7.5;
      doc.setDrawColor(...C.border);
      doc.rect(M_L, y, W, remH);
      doc.setFont("helvetica", challanNotes ? "normal" : "italic");
      doc.setFontSize(7.6);
      doc.setTextColor(...C.dark);
      doc.text(doc.splitTextToSize(declLines.join("   |   "), W - 6), M_L + 3, y + 4.8);
      y += remH;

      const sigH = 26;
      doc.rect(M_L, y, W, sigH);
      doc.line(M_L + colW, y, M_L + colW, y + sigH);

      // Left: Receiver's Signature & Stamp
      doc.setFont("helvetica", "bold"); doc.setFontSize(7.8); doc.setTextColor(...C.navy);
      doc.text("Receiver's Signature & Stamp", M_L + 4, y + 20.5);
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.2); doc.setTextColor(...C.slate);
      doc.text("Date / Time: _______________________", M_L + 4, y + 24.0);

      // Right: For Business / Authorised Signatory
      doc.setFont("helvetica", "bold"); doc.setFontSize(8.3); doc.setTextColor(...C.indigo);
      doc.text(doc.splitTextToSize(`For ${bizName.toUpperCase()}`, colW - 8)[0], PAGE_W - M_R - 4, y + 6.5, { align: "right" });
      doc.setFontSize(7.8); doc.setTextColor(...C.navy);
      doc.text("Authorised Signatory", PAGE_W - M_R - 4, y + 22.5, { align: "right" });
    });

    drawAdminFooterBar(doc, cfg, websiteQrDataUrl, true);
    doc.save(`Challan_${sanitizeFilename(challanNo, "CH")}_${sanitizeFilename(partyName, "Customer")}.pdf`);
  }

  /* ---------------------------------------------------------
     INVENTORY / STOCK REPORT A4 PDF (GST & Non-GST, NO UPI QR)
     --------------------------------------------------------- */
  async function downloadStockReportPDF(items = [], settings = {}, mode = "GST", platformConfig = null) {
    const isGst = mode === "GST";
    const list = Array.isArray(items) ? items : [];
    const s = settings && typeof settings === "object" ? settings : {};
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";

    const [logoInfo, websiteQrDataUrl] = await Promise.all([
      measureLogo(s.LogoDataURL),
      showBrand && cfg.WebsiteURL ? generateQrDataUrl(cfg.WebsiteURL) : Promise.resolve("")
    ]);

    const doc = createPdfDoc();
    const bizName = pdfText(s.BusinessName, "BUSINESS NAME");
    let y = drawCorporateHeader(doc, s, logoInfo, M_TOP);

    // Title strip
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.35);
    doc.rect(M_L, y, W, 9.5);
    if (isGst && s.GSTIN) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(7.2); doc.setTextColor(...C.navy);
      doc.text(`GSTIN: ${pdfText(s.GSTIN)}`, M_L + 3, y + 6.0);
    }
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...C.indigo);
    doc.text("STOCK SUMMARY REPORT", M_L + W / 2, y + 6.1, { align: "center" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.2); doc.setTextColor(...C.slate);
    doc.text(`As on: ${fmtDateDisplay(new Date().toISOString().slice(0, 10))}`, PAGE_W - M_R - 3, y + 6.0, { align: "right" });
    y += 9.5;

    let goodsCount = 0;
    let lowCount = 0;
    let outCount = 0;
    let totalValue = 0;

    const rows = list.map((it, idx) => {
      const isService = String(it.ItemType || "Goods").toLowerCase() === "service";
      const cur = round2(it.CurrentStock);
      const minAlert = round2(it.MinStockAlert ?? 5);
      const buyRate = round2(it.PurchaseRate);
      const saleRate = round2(it.SaleRate);
      const valRate = buyRate > 0 ? buyRate : saleRate;
      const stockVal = isService ? 0 : round2(Math.max(0, cur) * valRate);
      if (!isService) {
        goodsCount += 1;
        if (cur <= 0) outCount += 1;
        else if (cur <= minAlert) lowCount += 1;
        totalValue = round2(totalValue + stockVal);
      }
      const stockTxt = isService ? "Service" : (Number.isInteger(cur) ? String(cur) : cur.toFixed(2));
      return isGst
        ? [
            String(idx + 1),
            pdfText(it.SKU, "-"),
            pdfText(it.Name, "Item"),
            pdfText(it.Category, "-"),
            pdfText(it.HSN, "-"),
            pdfText(it.Unit, "NOS"),
            stockTxt,
            buyRate.toFixed(2),
            saleRate.toFixed(2),
            isService ? "-" : stockVal.toFixed(2)
          ]
        : [
            String(idx + 1),
            pdfText(it.SKU, "-"),
            pdfText(it.Name, "Item"),
            pdfText(it.Category, "-"),
            pdfText(it.Unit, "NOS"),
            stockTxt,
            buyRate.toFixed(2),
            saleRate.toFixed(2),
            isService ? "-" : stockVal.toFixed(2)
          ];
    });

    // KPI Summary Strip
    const stats = [
      ["TOTAL ITEMS", String(list.length), C.navy],
      ["GOODS TRACKED", String(goodsCount), C.navy],
      ["LOW STOCK", String(lowCount), [180, 83, 9]],
      ["OUT OF STOCK", String(outCount), C.red],
      ["EST. STOCK VALUE", fmtRs(totalValue), C.emerald]
    ];
    const boxW = W / stats.length;
    doc.setFillColor(...C.tintSoft);
    doc.setDrawColor(...C.border);
    doc.rect(M_L, y, W, 14, "FD");
    for (let i = 1; i < stats.length; i += 1) doc.line(M_L + boxW * i, y, M_L + boxW * i, y + 14);
    stats.forEach(([lbl, val, col], idx) => {
      const cx = M_L + boxW * idx + boxW / 2;
      doc.setFont("helvetica", "bold"); doc.setFontSize(6.2); doc.setTextColor(...C.muted);
      doc.text(lbl, cx, y + 4.8, { align: "center" });
      doc.setFontSize(idx === 4 ? 8.0 : 9.0); doc.setTextColor(...col);
      doc.text(val, cx, y + 10.6, { align: "center" });
    });
    y += 17;

    const head = isGst
      ? [["Sr", "Item Code", "Item Name", "Category", "HSN", "Unit", "Current Stock", "Buy Rate", "Sale Rate", "Est. Stock Value"]]
      : [["Sr", "Item Code", "Item Name", "Category", "Unit", "Current Stock", "Buy Rate", "Sale Rate", "Est. Stock Value"]];
    const foot = isGst
      ? [["", "", "Total Stock Valuation", "", "", "", "", "", "", fmtRs(totalValue)]]
      : [["", "", "Total Stock Valuation", "", "", "", "", "", fmtRs(totalValue)]];

    doc.autoTable({
      startY: y,
      margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 },
      tableWidth: W,
      head,
      body: rows.length ? rows : [isGst ? ["-", "-", "No items in inventory", "-", "-", "-", "-", "-", "-", "-"] : ["-", "-", "No items in inventory", "-", "-", "-", "-", "-", "-"]],
      foot,
      theme: "grid",
      styles: { font: "helvetica", fontSize: 7.2, cellPadding: 2.0, textColor: C.navy, lineColor: C.borderSoft, lineWidth: 0.2 },
      headStyles: { fillColor: C.tealSoft, textColor: C.indigo, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
      footStyles: { fillColor: C.tint, textColor: C.indigo, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
      columnStyles: isGst
        ? {
            0: { cellWidth: 8, halign: "center" },
            1: { cellWidth: 18 },
            2: { cellWidth: 40 },
            3: { cellWidth: 20 },
            4: { cellWidth: 15, halign: "center" },
            5: { cellWidth: 11, halign: "center" },
            6: { cellWidth: 18, halign: "right", fontStyle: "bold" },
            7: { cellWidth: 18, halign: "right" },
            8: { cellWidth: 18, halign: "right" },
            9: { cellWidth: 24, halign: "right", fontStyle: "bold" }
          }
        : {
            0: { cellWidth: 9, halign: "center" },
            1: { cellWidth: 20 },
            2: { cellWidth: 47 },
            3: { cellWidth: 23 },
            4: { cellWidth: 13, halign: "center" },
            5: { cellWidth: 20, halign: "right", fontStyle: "bold" },
            6: { cellWidth: 18, halign: "right" },
            7: { cellWidth: 18, halign: "right" },
            8: { cellWidth: 22, halign: "right", fontStyle: "bold" }
          }
    });

    y = ensureSpace(doc, doc.lastAutoTable.finalY + 8, 24);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.2); doc.setTextColor(...C.slate);
    doc.text("Note: Est. Stock Value = max(0, Current Stock) x (Purchase Rate or Sale Rate).", M_L, y + 6);
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.2); doc.setTextColor(...C.indigo);
    doc.text(`For ${bizName.toUpperCase()}`, PAGE_W - M_R - 3, y + 6, { align: "right" });
    doc.setFontSize(7.4); doc.setTextColor(...C.navy);
    doc.text("Authorised Signatory", PAGE_W - M_R - 3, y + 18, { align: "right" });

    drawAdminFooterBar(doc, cfg, websiteQrDataUrl, true);
    doc.save(`Stock_Report_${sanitizeFilename(bizName, "Shop")}_${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  /* ---------------------------------------------------------
     STRICT GST-ONLY "SEND TO CA" SUMMARY A4 PDF
     NEVER includes Non-GST, passwords, stock logs, bank/UPI details, or shop UPI QR
     --------------------------------------------------------- */
  async function downloadCASummaryPDF(caPackage = {}, settings = {}, platformConfig = null) {
    const pkg = caPackage && typeof caPackage === "object" ? caPackage : {};
    const s = settings && typeof settings === "object" ? settings : {};
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";
    const meta = pkg.meta && typeof pkg.meta === "object" ? pkg.meta : {};
    const sum = pkg.summary && typeof pkg.summary === "object" ? pkg.summary : {};

    const bizName = pdfText(meta.BusinessName || s.BusinessName, "BUSINESS NAME");
    const gstin = pdfText(meta.GSTIN || s.GSTIN, "-");
    const pan = pdfText(meta.PAN || s.PAN, "-");
    const fromDate = pdfText(meta.fromDate || pkg.fromDate, "");
    const toDate = pdfText(meta.toDate || pkg.toDate, "");
    const periodLabel = fromDate && toDate ? `${fmtDateDisplay(fromDate)} to ${fmtDateDisplay(toDate)}` : "Selected Period";

    // NO shop logo or UPI QR required — privacy-clean CA summary (optional Admin footer QR only)
    const websiteQrDataUrl = showBrand && cfg.WebsiteURL ? await generateQrDataUrl(cfg.WebsiteURL) : "";

    const doc = createPdfDoc();
    let y = M_TOP;

    // Header Banner
    doc.setFillColor(...C.indigo);
    doc.rect(M_L, y, W, 20, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(255, 255, 255);
    doc.text(doc.splitTextToSize(bizName.toUpperCase(), W - 12)[0], M_L + 4, y + 8.5);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(220, 235, 255);
    doc.text("GST FILING SUMMARY FOR CHARTERED ACCOUNTANT (GST-ONLY)", M_L + 4, y + 14.5);
    y += 20;

    // Meta box
    doc.setDrawColor(...C.border); doc.setLineWidth(0.3);
    doc.setFillColor(...C.tintSoft); doc.rect(M_L, y, W, 14, "FD");
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.0); doc.setTextColor(...C.navy);
    doc.text(`GSTIN: ${gstin}`, M_L + 3, y + 5.5);
    doc.text(`PAN: ${pan}`, M_L + 75, y + 5.5);
    doc.text(`Period: ${periodLabel}`, PAGE_W - M_R - 3, y + 5.5, { align: "right" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.4); doc.setTextColor(...C.slate);
    doc.text(`Generated on: ${fmtDateDisplay(new Date().toISOString().slice(0, 10))}`, M_L + 3, y + 10.8);
    if (s.CAName) doc.text(`Prepared for: ${pdfText(s.CAName)}`, PAGE_W - M_R - 3, y + 10.8, { align: "right" });
    y += 18;

    // Compact Tax Summary Table
    const nVal = (v) => round2(toNum(v));
    const salesB2B = Array.isArray(pkg.salesB2B) ? pkg.salesB2B : [];
    const salesB2C = Array.isArray(pkg.salesB2C) ? pkg.salesB2C : [];
    const salesNotes = Array.isArray(pkg.salesNotes) ? pkg.salesNotes : [];
    const purchases = Array.isArray(pkg.purchases) ? pkg.purchases : [];
    const purNotes = Array.isArray(pkg.purchaseNotes) ? pkg.purchaseNotes : [];
    const gstExp = Array.isArray(pkg.gstExpenses) ? pkg.gstExpenses : [];

    const sumCols = (arr) => arr.reduce((a, r) => ({
      count: a.count + 1,
      taxable: round2(a.taxable + nVal(r.TaxableAmount ?? r.taxable ?? r.Taxable)),
      cgst: round2(a.cgst + nVal(r.CGST ?? r.cgst)),
      sgst: round2(a.sgst + nVal(r.SGST ?? r.sgst)),
      igst: round2(a.igst + nVal(r.IGST ?? r.igst)),
      total: round2(a.total + nVal(r.GrandTotal ?? r.total ?? r.Total))
    }), { count: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });

    const sB2B = sum.salesB2B || sumCols(salesB2B);
    const sB2C = sum.salesB2C || sumCols(salesB2C);
    const sCN = sum.salesCN || sumCols(salesNotes.filter((n) => String(n.NoteType).toLowerCase() === "credit"));
    const sDN = sum.salesDN || sumCols(salesNotes.filter((n) => String(n.NoteType).toLowerCase() === "debit"));
    const sPur = sum.purchases || sumCols(purchases);
    const sPRN = sum.purchaseReturns || sumCols(purNotes.filter((n) => String(n.NoteType).toLowerCase() === "debit"));
    const sPCN = sum.purchaseCharges || sumCols(purNotes.filter((n) => String(n.NoteType).toLowerCase() === "credit"));
    const sExp = sum.gstExpenses || {
      count: gstExp.length,
      taxable: round2(gstExp.reduce((a, r) => a + nVal(r.TaxableAmount ?? r.Amount), 0)),
      cgst: round2(gstExp.reduce((a, r) => a + nVal(r.GSTAmount) / 2, 0)),
      sgst: round2(gstExp.reduce((a, r) => a + nVal(r.GSTAmount) / 2, 0)),
      igst: 0,
      total: round2(gstExp.reduce((a, r) => a + nVal(r.GrandTotal), 0))
    };

    const outputGst = sum.outputGst !== undefined
      ? nVal(sum.outputGst)
      : round2((sB2B.cgst + sB2B.sgst + sB2B.igst) + (sB2C.cgst + sB2C.sgst + sB2C.igst) - (sCN.cgst + sCN.sgst + sCN.igst) + (sDN.cgst + sDN.sgst + sDN.igst));
    const inputGst = sum.inputGst !== undefined
      ? nVal(sum.inputGst)
      : round2((sPur.cgst + sPur.sgst + sPur.igst) - (sPRN.cgst + sPRN.sgst + sPRN.igst) + (sPCN.cgst + sPCN.sgst + sPCN.igst) + (sExp.cgst + sExp.sgst + sExp.igst));
    const netGst = round2(outputGst - inputGst);

    const rowOf = (lbl, o) => [lbl, String(o.count || 0), nVal(o.taxable).toFixed(2), nVal(o.cgst).toFixed(2), nVal(o.sgst).toFixed(2), nVal(o.igst).toFixed(2), nVal(o.total).toFixed(2)];
    const taxBody = [
      rowOf("Sales B2B (GSTIN)", sB2B),
      rowOf("Sales B2C (Unregistered)", sB2C),
      rowOf("Sales Credit Notes (-)", sCN),
      rowOf("Sales Debit Notes (+)", sDN),
      rowOf("Purchases (GSTR-2B)", sPur),
      rowOf("Purchase Returns / DN (-)", sPRN),
      rowOf("Purchase Charges / CN (+)", sPCN)
    ];
    if ((sExp.count || 0) > 0 || nVal(sExp.total) > 0) {
      taxBody.push(rowOf("GST Expenses (ITC Est.)", sExp));
    }

    doc.autoTable({
      startY: y,
      margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 },
      tableWidth: W,
      head: [["Particulars", "Docs", "Taxable (Rs.)", "CGST (Rs.)", "SGST (Rs.)", "IGST (Rs.)", "Total (Rs.)"]],
      body: taxBody,
      theme: "grid",
      styles: { font: "helvetica", fontSize: 7.8, cellPadding: 2.3, textColor: C.navy, lineColor: C.borderSoft, lineWidth: 0.2 },
      headStyles: { fillColor: C.tealSoft, textColor: C.indigo, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
      columnStyles: {
        0: { cellWidth: 56 },
        1: { cellWidth: 14, halign: "center" },
        2: { cellWidth: 26, halign: "right" },
        3: { cellWidth: 22, halign: "right" },
        4: { cellWidth: 22, halign: "right" },
        5: { cellWidth: 22, halign: "right" },
        6: { cellWidth: 28, halign: "right", fontStyle: "bold" }
      }
    });
    y = doc.lastAutoTable.finalY + 5;

    // Output vs Input vs Net GST strip
    const estBox = [
      ["EST. OUTPUT GST", fmtRs(outputGst), C.navy],
      ["EST. INPUT GST (ITC)", fmtRs(inputGst), C.emerald],
      [netGst >= 0 ? "EST. NET GST PAYABLE" : "EST. EXCESS ITC", fmtRs(Math.abs(netGst)), netGst >= 0 ? C.red : C.emerald]
    ];
    const ew = W / 3;
    doc.setFillColor(...C.white); doc.setDrawColor(...C.border); doc.rect(M_L, y, W, 15, "FD");
    doc.line(M_L + ew, y, M_L + ew, y + 15);
    doc.line(M_L + ew * 2, y, M_L + ew * 2, y + 15);
    estBox.forEach(([lbl, val, col], i) => {
      const cx = M_L + ew * i + ew / 2;
      doc.setFont("helvetica", "bold"); doc.setFontSize(6.6); doc.setTextColor(...C.muted);
      doc.text(lbl, cx, y + 5.0, { align: "center" });
      doc.setFontSize(9.5); doc.setTextColor(...col);
      doc.text(val, cx, y + 11.2, { align: "center" });
    });
    y += 20;

    // Optional HSN Summary Table
    const hsnRows = Array.isArray(pkg.hsnSummary) ? pkg.hsnSummary : [];
    if (hsnRows.length > 0) {
      y = ensureSpace(doc, y, 28);
      doc.setFont("helvetica", "bold"); doc.setFontSize(9.2); doc.setTextColor(...C.indigo);
      doc.text("HSN-wise Sales Summary", M_L, y);
      y += 3;
      doc.autoTable({
        startY: y,
        margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 4 },
        tableWidth: W,
        head: [["HSN/SAC", "Unit", "Total Qty", "Taxable (Rs.)", "GST %", "CGST", "SGST", "IGST", "Total Tax"]],
        body: hsnRows.map((h) => [
          pdfText(h.HSN || h.hsn, "-"),
          pdfText(h.Unit || h.unit, "NOS"),
          String(round2(h.TotalQty ?? h.qty)),
          nVal(h.TaxableAmount ?? h.taxable).toFixed(2),
          `${nVal(h.GSTRate ?? h.gstRate)}%`,
          nVal(h.CGST ?? h.cgst).toFixed(2),
          nVal(h.SGST ?? h.sgst).toFixed(2),
          nVal(h.IGST ?? h.igst).toFixed(2),
          nVal(h.TotalTax ?? (nVal(h.CGST ?? h.cgst) + nVal(h.SGST ?? h.sgst) + nVal(h.IGST ?? h.igst))).toFixed(2)
        ]),
        theme: "grid",
        styles: { font: "helvetica", fontSize: 7.2, cellPadding: 2.0, textColor: C.navy, lineColor: C.borderSoft, lineWidth: 0.2 },
        headStyles: { fillColor: C.tint, textColor: C.navy, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
        columnStyles: { 0: { cellWidth: 22, halign: "center" }, 1: { cellWidth: 14, halign: "center" }, 2: { cellWidth: 18, halign: "right" }, 3: { cellWidth: 28, halign: "right" }, 4: { cellWidth: 15, halign: "center" }, 5: { cellWidth: 22, halign: "right" }, 6: { cellWidth: 22, halign: "right" }, 7: { cellWidth: 22, halign: "right" }, 8: { cellWidth: 27, halign: "right", fontStyle: "bold" } }
      });
      y = doc.lastAutoTable.finalY + 6;
    }

    // Privacy & Verification Disclaimer Box
    y = ensureSpace(doc, y, 22);
    doc.setFillColor(...C.tintSoft); doc.setDrawColor(...C.border);
    doc.rect(M_L, y, W, 16, "FD");
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.6); doc.setTextColor(...C.indigo);
    doc.text("Privacy & Filing Verification Note:", M_L + 3, y + 5.2);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.4); doc.setTextColor(...C.dark);
    doc.text("No Non-GST or private stock/password data included. Please cross-verify with GSTR-2B/portal before filing.", M_L + 3, y + 10.6);

    drawAdminFooterBar(doc, cfg, websiteQrDataUrl, true);
    doc.save(`CA_GST_Summary_${sanitizeFilename(bizName, "Shop")}_${sanitizeFilename(fromDate || "from", "from")}_to_${sanitizeFilename(toDate || "to", "to")}.pdf`);
  }

  /* =========================================================
     DAMAGE / WASTAGE / EXPIRY LOSS REPORT PDF (A4)
     ========================================================= */
  async function downloadStockLossPDF(movements = [], periodLabel = "All Time", settings = {}, mode = "GST", platformConfig = null) {
    const safeSettings = settings && typeof settings === "object" ? settings : {};
    const cfg = getStoredPlatformConfig(platformConfig);
    const showBrand = String(cfg.ShowBrandingOnPDF || "Yes").trim().toLowerCase() === "yes";
    const rows = Array.isArray(movements) ? movements : [];
    const doc = createPdfDoc();
    const bizName = pdfText(safeSettings.BusinessName, "Business Name");
    const [logoInfo, websiteQrDataUrl] = await Promise.all([
      measureLogo(safeSettings.LogoDataURL),
      showBrand && cfg.WebsiteURL ? generateQrDataUrl(cfg.WebsiteURL) : Promise.resolve("")
    ]);

    let y = drawCorporateHeader(doc, safeSettings, logoInfo, M_TOP);
    doc.setDrawColor(...C.border);
    doc.setFillColor(254, 242, 242);
    doc.rect(M_L, y, W, 9.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(153, 27, 27);
    doc.text("DAMAGE & WASTAGE LOSS REPORT", M_L + W / 2, y + 6.2, { align: "center" });
    doc.setFontSize(7.4);
    doc.setTextColor(...C.slate);
    doc.text(pdfText(periodLabel, "All Time"), PAGE_W - M_R - 3, y + 6.2, { align: "right" });
    doc.text(mode === "GST" ? "GST Workspace" : "Non-GST Workspace", M_L + 3, y + 6.2);
    y += 12;

    const LOSS_LABELS = {
      DAMAGE: "Damage / Breakage",
      WASTAGE: "Wastage / Cutting",
      EXPIRED: "Expired / Spoiled",
      THEFT_LOSS: "Missing / Shortage",
      SAMPLE_FREE: "Free Sample / Use"
    };
    let totalQty = 0;
    let totalLoss = 0;
    const bodyRows = rows.map((m) => {
      const qty = Math.abs(toNum(m.QtyChange ?? m.Qty ?? 0));
      const unitCost = Math.max(0, round2(toNum(m.UnitCost ?? 0)));
      const lossVal = Math.max(0, round2(toNum(m.LossAmount ?? (qty * unitCost))));
      totalQty = round2(totalQty + qty);
      totalLoss = round2(totalLoss + lossVal);
      const tKey = String(m.MovementType || m.LossType || "DAMAGE").toUpperCase();
      return [
        fmtDateDisplay(m.MovementDate),
        pdfText(m.ItemName, "-"),
        LOSS_LABELS[tKey] || tKey,
        fmtQtyNum(qty),
        pdfText(m.Unit, "NOS"),
        fmtRs(unitCost),
        fmtRs(lossVal),
        pdfText(m.Note, "-")
      ];
    });

    doc.autoTable({
      startY: y,
      margin: { left: M_L, right: M_R, bottom: FOOTER_RESERVE + 6 },
      tableWidth: W,
      head: [["Date", "Item", "Loss Type", "Qty", "Unit", "Unit Cost", "Loss Value", "Remark"]],
      body: bodyRows.length ? bodyRows : [["-", "No loss entries for selected period.", "-", "-", "-", "-", fmtRs(0), "-"]],
      foot: [["Total", `${rows.length} Entries`, "-", fmtQtyNum(totalQty), "-", "-", fmtRs(totalLoss), ""]],
      theme: "grid",
      styles: { font: "helvetica", fontSize: 7.4, cellPadding: 2.0, textColor: C.navy, lineColor: C.borderSoft, lineWidth: 0.2 },
      headStyles: { fillColor: [254, 226, 226], textColor: [153, 27, 27], fontStyle: "bold", halign: "center", lineColor: C.border, lineWidth: 0.25 },
      footStyles: { fillColor: C.tintSoft, textColor: C.navy, fontStyle: "bold", lineColor: C.border, lineWidth: 0.25 },
      columnStyles: {
        0: { cellWidth: 20, halign: "center" },
        1: { cellWidth: 38 },
        2: { cellWidth: 28 },
        3: { cellWidth: 14, halign: "right" },
        4: { cellWidth: 14, halign: "center" },
        5: { cellWidth: 22, halign: "right" },
        6: { cellWidth: 24, halign: "right", fontStyle: "bold" },
        7: { cellWidth: 30 }
      }
    });

    const fy = doc.lastAutoTable.finalY + 5;
    if (fy + 10 < PAGE_H - FOOTER_RESERVE) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.setTextColor(...C.slate);
      doc.text("Note: Loss value is tracked separately for visibility (already included in Purchase cost, not double-counted in Expenses).", M_L, fy);
    }

    drawAdminFooterBar(doc, cfg, websiteQrDataUrl, true);
    doc.save(`Loss_Report_${sanitizeFilename(bizName, "Shop")}_${sanitizeFilename(periodLabel, "All")}.pdf`);
  }

  global.BillingPDF = {
    downloadBillPDF,
    downloadNotePDF,
    downloadPartyStatementPDF,
    downloadPurchasePDF,
    downloadPurchaseNotePDF,
    downloadSupplierStatementPDF,
    downloadExpensePDF,
    downloadJournalVoucherPDF,
    downloadChallanPDF,
    downloadStockReportPDF,
    downloadStockLossPDF,
    downloadCASummaryPDF,
    generateUpiQrDataUrl,
    buildUpiUri,
    numberToIndianWords,
    numberToUpperIndianRupeesWords
  };
})(window);
