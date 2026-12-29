/* =========================================================
   VyaparFlow — A4 PDF & UPI QR Generation Module (pdf.js)
   Requires: html2pdf.js & qrcodejs loaded via CDN
   ========================================================= */
(function (global) {
  "use strict";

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

  function fmtINR(amount, decimals = 2) {
    const val = round2(amount);
    const abs = Math.abs(val) < 0.005 ? 0 : val;
    return "₹" + abs.toLocaleString("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function fmtQty(q) {
    const n = toNum(q);
    if (Math.abs(n - Math.round(n)) < 0.0001) return String(Math.round(n));
    return n.toLocaleString("en-IN", { maximumFractionDigits: 3 });
  }

  function fmtDateDisplay(val) {
    if (!val) return "-";
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split("-");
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

  function parseItems(itemsRaw) {
    if (Array.isArray(itemsRaw)) return itemsRaw;
    if (typeof itemsRaw === "string" && itemsRaw.trim()) {
      try {
        const parsed = JSON.parse(itemsRaw);
        return Array.isArray(parsed) ? parsed : [];
      } catch (_e) {
        return [];
      }
    }
    return [];
  }

  /* ---------------------------------------------------------
     Indian Number-to-Words Converter (Crore / Lakh / Thousand)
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
    if (rest) out += (out ? " " : "") + twoDigitsToWords(rest);
    return out;
  }

  function integerToIndianWords(num) {
    let n = Math.floor(Math.abs(num));
    if (n === 0) return "Zero";

    const parts = [];
    const crore = Math.floor(n / 10000000);
    n %= 10000000;
    const lakh = Math.floor(n / 100000);
    n %= 100000;
    const thousand = Math.floor(n / 1000);
    n %= 1000;

    if (crore) {
      parts.push((crore >= 100 ? integerToIndianWords(crore) : twoDigitsToWords(crore)) + " Crore");
    }
    if (lakh) parts.push(twoDigitsToWords(lakh) + " Lakh");
    if (thousand) parts.push(twoDigitsToWords(thousand) + " Thousand");
    if (n) parts.push(threeDigitsToWords(n));

    return parts.join(" ").trim();
  }

  function numberToIndianWords(amount) {
    const val = Math.abs(round2(amount));
    const rupees = Math.floor(val);
    const paise = Math.round((val - rupees) * 100);

    let result = "Rupees " + integerToIndianWords(rupees);
    if (paise > 0) {
      result += " and " + twoDigitsToWords(paise) + " Paise";
    }
    return result + " Only";
  }

  /* ---------------------------------------------------------
     UPI QR Code Generator -> PNG Data URL
     --------------------------------------------------------- */
  function generateUpiQrDataUrl(upiId, businessName, amount) {
    const pa = String(upiId || "").trim();
    if (!pa || typeof global.QRCode === "undefined") return "";

    const pn = String(businessName || "Merchant").trim().slice(0, 60);
    const params = new URLSearchParams();
    params.set("pa", pa);
    params.set("pn", pn);
    const amt = round2(amount);
    if (amt > 0) params.set("am", amt.toFixed(2));
    params.set("cu", "INR");
    const upiUri = "upi://pay?" + params.toString();

    const temp = document.createElement("div");
    temp.style.position = "fixed";
    temp.style.left = "-9999px";
    temp.style.top = "-9999px";
    document.body.appendChild(temp);

    try {
      new global.QRCode(temp, {
        text: upiUri,
        width: 192,
        height: 192,
        colorDark: "#0F172A",
        colorLight: "#FFFFFF",
        correctLevel: global.QRCode.CorrectLevel.M
      });
      const canvas = temp.querySelector("canvas");
      if (canvas && typeof canvas.toDataURL === "function") {
        return canvas.toDataURL("image/png");
      }
      const img = temp.querySelector("img");
      if (img && img.src) return img.src;
      return "";
    } catch (_err) {
      return "";
    } finally {
      if (temp.parentNode) temp.parentNode.removeChild(temp);
    }
  }

  function sanitizeFilename(name) {
    return String(name || "document")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 64) || "document";
  }

  /* ---------------------------------------------------------
     GST TAX INVOICE HTML BUILDER
     --------------------------------------------------------- */
  function buildGstInvoiceHtml(bill, party, settings) {
    const s = settings || {};
    const p = party || {};
    const items = parseItems(bill.ItemsJSON);

    const bizName = s.BusinessName || "Your Business";
    const bizStateLabel = s.State
      ? `${s.State}${s.StateCode ? ` (${String(s.StateCode).padStart(2, "0")})` : ""}`
      : (s.StateCode ? `Code ${String(s.StateCode).padStart(2, "0")}` : "-");

    const partyName = bill.PartyName || p.Name || "-";
    const partyPhone = bill.PartyPhone || p.Phone || "";
    const partyAddress = p.Address || "";
    const partyGstin = bill.PartyGSTIN || p.GSTIN || "";
    const partyState = bill.PartyState || (p.State ? `${p.State}${p.StateCode ? ` (${String(p.StateCode).padStart(2, "0")})` : ""}` : "");

    const taxableAmt = round2(bill.TaxableAmount);
    const cgst = round2(bill.CGST);
    const sgst = round2(bill.SGST);
    const igst = round2(bill.IGST);
    const roundOff = round2(bill.RoundOff);
    const grandTotal = round2(bill.GrandTotal);
    const paidAtCreation = round2(bill.PaidAtCreation);
    const balanceDue = Math.max(0, round2(grandTotal - paidAtCreation));
    const isInterState = igst > 0 && cgst === 0 && sgst === 0;

    // HSN Summary grouping
    const hsnMap = new Map();
    items.forEach((item) => {
      const hsn = String(item.hsn || "-").trim() || "-";
      const rate = toNum(item.gstRate);
      const key = `${hsn}__${rate}`;
      const prev = hsnMap.get(key) || { hsn, gstRate: rate, taxable: 0, tax: 0 };
      prev.taxable = round2(prev.taxable + toNum(item.taxable));
      prev.tax = round2(prev.tax + toNum(item.taxAmount));
      hsnMap.set(key, prev);
    });
    const hsnRows = Array.from(hsnMap.values());

    const qrAmount = balanceDue > 0 ? balanceDue : 0;
    const qrDataUrl = s.UPI_ID ? generateUpiQrDataUrl(s.UPI_ID, bizName, qrAmount) : "";

    const itemRowsHtml = items.length
      ? items.map((item, idx) => `
        <tr>
          <td class="pdf-center">${idx + 1}</td>
          <td><strong>${esc(item.name || "-")}</strong></td>
          <td class="pdf-center">${esc(item.hsn || "-")}</td>
          <td class="pdf-right">${esc(fmtQty(item.qty))}</td>
          <td class="pdf-right">${esc(fmtINR(item.rate, 2))}</td>
          <td class="pdf-center">${esc(String(toNum(item.gstRate)))}%</td>
          <td class="pdf-right">${esc(fmtINR(item.taxAmount, 2))}</td>
          <td class="pdf-right"><strong>${esc(fmtINR(item.total, 2))}</strong></td>
        </tr>
      `).join("")
      : `<tr><td colspan="8" class="pdf-center" style="padding:18px;color:#64748B;">No line items</td></tr>`;

    const hsnSummaryHtml = hsnRows.length
      ? `
        <div class="pdf-hsn-wrap">
          <div class="pdf-section-label">HSN / SAC Tax Summary</div>
          <table class="pdf-table" style="font-size:10px;border:1px solid #CBD5E1;">
            <thead>
              <tr>
                <th>HSN / SAC</th>
                <th class="pdf-right">Taxable Value</th>
                ${isInterState
                  ? `<th class="pdf-center">IGST Rate</th><th class="pdf-right">IGST Amt</th>`
                  : `<th class="pdf-center">CGST Rate</th><th class="pdf-right">CGST Amt</th><th class="pdf-center">SGST Rate</th><th class="pdf-right">SGST Amt</th>`
                }
                <th class="pdf-right">Total Tax</th>
              </tr>
            </thead>
            <tbody>
              ${hsnRows.map((h) => {
                const halfRate = round2(h.gstRate / 2);
                const halfTax = round2(h.tax / 2);
                const otherHalfTax = round2(h.tax - halfTax);
                return `
                  <tr>
                    <td>${esc(h.hsn)}</td>
                    <td class="pdf-right">${esc(fmtINR(h.taxable, 2))}</td>
                    ${isInterState
                      ? `<td class="pdf-center">${esc(h.gstRate)}%</td><td class="pdf-right">${esc(fmtINR(h.tax, 2))}</td>`
                      : `<td class="pdf-center">${esc(halfRate)}%</td><td class="pdf-right">${esc(fmtINR(halfTax, 2))}</td><td class="pdf-center">${esc(halfRate)}%</td><td class="pdf-right">${esc(fmtINR(otherHalfTax, 2))}</td>`
                    }
                    <td class="pdf-right"><strong>${esc(fmtINR(h.tax, 2))}</strong></td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      `
      : "";

    const taxLinesHtml = isInterState
      ? `
        <div class="pdf-total-line"><span>IGST</span><span>${esc(fmtINR(igst, 2))}</span></div>
      `
      : `
        <div class="pdf-total-line"><span>CGST</span><span>${esc(fmtINR(cgst, 2))}</span></div>
        <div class="pdf-total-line"><span>SGST</span><span>${esc(fmtINR(sgst, 2))}</span></div>
      `;

    const payStatusLabel = bill.Status || (balanceDue === 0 ? "Paid" : (paidAtCreation > 0 ? "Partial" : "Unpaid"));

    return `
      <div class="pdf-sheet">
        <div class="pdf-border-box">
          <div class="pdf-top-banner pdf-gst-accent">
            <span>TAX INVOICE</span>
            <span>ORIGINAL FOR RECIPIENT</span>
          </div>

          <div class="pdf-header-grid">
            <div style="flex:1;min-width:0;">
              <h1 class="pdf-biz-name">${esc(bizName)}</h1>
              ${s.Address ? `<div class="pdf-biz-meta">${esc(s.Address)}</div>` : ""}
              ${s.Phone ? `<div class="pdf-biz-meta"><strong>Phone:</strong> ${esc(s.Phone)}</div>` : ""}
              ${s.GSTIN ? `<div class="pdf-biz-meta"><strong>GSTIN:</strong> ${esc(s.GSTIN)}</div>` : ""}
              <div class="pdf-biz-meta"><strong>State:</strong> ${esc(bizStateLabel)}</div>
            </div>
            <div class="pdf-inv-meta">
              <div class="pdf-inv-title" style="color:#1D4ED8;">INVOICE</div>
              <div><strong>Invoice No:</strong> ${esc(bill.BillNo || "-")}</div>
              <div><strong>Invoice Date:</strong> ${esc(fmtDateDisplay(bill.BillDate))}</div>
              <div><strong>Supply Type:</strong> ${isInterState ? "Inter-State (IGST)" : "Intra-State (CGST+SGST)"}</div>
              <div><strong>Status:</strong> ${esc(payStatusLabel)}</div>
            </div>
          </div>

          <div class="pdf-billto-row">
            <div class="pdf-billto-col">
              <div class="pdf-section-label">Bill To</div>
              <div style="font-size:13.5px;font-weight:800;margin-bottom:2px;">${esc(partyName)}</div>
              ${partyAddress ? `<div class="pdf-biz-meta">${esc(partyAddress)}</div>` : ""}
              ${partyPhone ? `<div class="pdf-biz-meta"><strong>Phone:</strong> ${esc(partyPhone)}</div>` : ""}
              ${partyGstin ? `<div class="pdf-biz-meta"><strong>GSTIN:</strong> ${esc(partyGstin)}</div>` : `<div class="pdf-biz-meta"><strong>GSTIN:</strong> Unregistered</div>`}
            </div>
            <div class="pdf-billto-col">
              <div class="pdf-section-label">Place of Supply</div>
              <div style="font-weight:700;font-size:12px;">${esc(partyState || bizStateLabel)}</div>
              ${bill.PaymentMode ? `<div style="margin-top:8px;"><span class="pdf-section-label" style="display:inline;">Payment Mode:</span> <strong>${esc(bill.PaymentMode)}</strong></div>` : ""}
              ${bill.Notes ? `<div style="margin-top:8px;"><div class="pdf-section-label">Notes</div><div class="pdf-biz-meta">${esc(bill.Notes)}</div></div>` : ""}
            </div>
          </div>

          <table class="pdf-table">
            <thead>
              <tr>
                <th class="pdf-center" style="width:30px;">#</th>
                <th>Item Description</th>
                <th class="pdf-center" style="width:74px;">HSN/SAC</th>
                <th class="pdf-right" style="width:52px;">Qty</th>
                <th class="pdf-right" style="width:78px;">Rate</th>
                <th class="pdf-center" style="width:50px;">GST %</th>
                <th class="pdf-right" style="width:78px;">Tax Amt</th>
                <th class="pdf-right" style="width:90px;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${itemRowsHtml}
            </tbody>
          </table>

          <div class="pdf-middle-summary">
            <div class="pdf-words-col">
              <div>
                <div class="pdf-section-label">Grand Total (in Words)</div>
                <div style="font-weight:700;font-size:11.8px;color:#0F172A;">${esc(numberToIndianWords(grandTotal))}</div>
              </div>
              ${paidAtCreation > 0 ? `
                <div style="font-size:11px;color:#334155;padding-top:6px;border-top:1px dashed #CBD5E1;">
                  <strong>Paid at Billing:</strong> ${esc(fmtINR(paidAtCreation, 2))}${bill.PaymentMode ? ` (${esc(bill.PaymentMode)})` : ""}
                  &nbsp;&bull;&nbsp;
                  <strong>Balance on Bill:</strong> ${esc(fmtINR(balanceDue, 2))}
                </div>
              ` : `
                <div style="font-size:11px;color:#B91C1C;padding-top:6px;border-top:1px dashed #CBD5E1;">
                  <strong>Payment Status:</strong> ${esc(payStatusLabel)} &bull; Due: ${esc(fmtINR(grandTotal, 2))}
                </div>
              `}
            </div>
            <div class="pdf-totals-col">
              <div class="pdf-total-line"><span>Taxable Value</span><span>${esc(fmtINR(taxableAmt, 2))}</span></div>
              ${taxLinesHtml}
              <div class="pdf-total-line"><span>Round Off</span><span>${roundOff >= 0 ? "+" : ""}${esc(roundOff.toFixed(2))}</span></div>
              <div class="pdf-total-line pdf-grand-line">
                <span>Grand Total</span>
                <span style="color:#1D4ED8;">${esc(fmtINR(grandTotal, 2))}</span>
              </div>
            </div>
          </div>

          ${hsnSummaryHtml}

          <div class="pdf-bottom-row">
            <div class="pdf-pay-block">
              ${qrDataUrl ? `
                <div class="pdf-qr-box">
                  <img src="${qrDataUrl}" alt="UPI QR" />
                  <div class="pdf-qr-caption">${balanceDue > 0 ? `Scan to Pay<br/>${esc(fmtINR(balanceDue, 2))}` : "UPI QR"}</div>
                </div>
              ` : ""}
              <div style="font-size:11px;color:#334155;flex:1;">
                ${(s.BankDetails || s.UPI_ID) ? `<div class="pdf-section-label">Bank / Payment Details</div>` : ""}
                ${s.UPI_ID ? `<div style="margin-bottom:4px;"><strong>UPI ID:</strong> ${esc(s.UPI_ID)}</div>` : ""}
                ${s.BankDetails ? `<div style="white-space:pre-line;">${esc(s.BankDetails)}</div>` : ""}
              </div>
            </div>
            <div class="pdf-sign-col">
              <div style="font-size:11px;font-weight:700;">For ${esc(bizName)}</div>
              <div>
                <div style="border-top:1px solid #475569;margin-top:46px;padding-top:4px;font-size:10.5px;font-weight:700;color:#334155;">
                  Authorized Signatory
                </div>
              </div>
            </div>
          </div>

          ${s.Terms ? `
            <div class="pdf-terms">
              <div class="pdf-section-label" style="margin-bottom:2px;">Terms &amp; Conditions</div>${esc(s.Terms)}
            </div>
          ` : ""}
        </div>
        <div class="pdf-footer-note">This is a computer-generated Tax Invoice.</div>
      </div>
    `;
  }

  /* ---------------------------------------------------------
     NON-GST ESTIMATE / BILL HTML BUILDER
     (Zero mention of GST, Tax, HSN, GSTIN, CGST, SGST, IGST)
     --------------------------------------------------------- */
  function buildNonGstInvoiceHtml(bill, party, settings) {
    const s = settings || {};
    const p = party || {};
    const items = parseItems(bill.ItemsJSON);

    const bizName = s.BusinessName || "Your Business";
    const partyName = bill.PartyName || p.Name || "-";
    const partyPhone = bill.PartyPhone || p.Phone || "";
    const partyAddress = p.Address || "";

    const subTotal = round2(bill.SubTotal != null ? bill.SubTotal : bill.GrandTotal);
    const discount = round2(bill.Discount);
    const grandTotal = round2(bill.GrandTotal);
    const paidAtCreation = round2(bill.PaidAtCreation);
    const balanceDue = Math.max(0, round2(grandTotal - paidAtCreation));
    const payStatusLabel = bill.Status || (balanceDue === 0 ? "Paid" : (paidAtCreation > 0 ? "Partial" : "Unpaid"));

    const qrAmount = balanceDue > 0 ? balanceDue : 0;
    const qrDataUrl = s.UPI_ID ? generateUpiQrDataUrl(s.UPI_ID, bizName, qrAmount) : "";

    const itemRowsHtml = items.length
      ? items.map((item, idx) => `
        <tr>
          <td class="pdf-center">${idx + 1}</td>
          <td><strong>${esc(item.name || "-")}</strong></td>
          <td class="pdf-right">${esc(fmtQty(item.qty))}</td>
          <td class="pdf-right">${esc(fmtINR(item.rate, 2))}</td>
          <td class="pdf-right"><strong>${esc(fmtINR(item.total, 2))}</strong></td>
        </tr>
      `).join("")
      : `<tr><td colspan="5" class="pdf-center" style="padding:18px;color:#64748B;">No items listed</td></tr>`;

    return `
      <div class="pdf-sheet">
        <div class="pdf-border-box">
          <div class="pdf-top-banner pdf-nongst-accent">
            <span>ESTIMATE / BILL</span>
            <span>CASH / CREDIT MEMO</span>
          </div>

          <div class="pdf-header-grid">
            <div style="flex:1;min-width:0;">
              <h1 class="pdf-biz-name">${esc(bizName)}</h1>
              ${s.Address ? `<div class="pdf-biz-meta">${esc(s.Address)}</div>` : ""}
              ${s.Phone ? `<div class="pdf-biz-meta"><strong>Phone:</strong> ${esc(s.Phone)}</div>` : ""}
            </div>
            <div class="pdf-inv-meta">
              <div class="pdf-inv-title" style="color:#047857;">BILL</div>
              <div><strong>Bill No:</strong> ${esc(bill.BillNo || "-")}</div>
              <div><strong>Date:</strong> ${esc(fmtDateDisplay(bill.BillDate))}</div>
              <div><strong>Status:</strong> ${esc(payStatusLabel)}</div>
            </div>
          </div>

          <div class="pdf-billto-row">
            <div class="pdf-billto-col">
              <div class="pdf-section-label">Bill To</div>
              <div style="font-size:13.5px;font-weight:800;margin-bottom:2px;">${esc(partyName)}</div>
              ${partyAddress ? `<div class="pdf-biz-meta">${esc(partyAddress)}</div>` : ""}
              ${partyPhone ? `<div class="pdf-biz-meta"><strong>Phone:</strong> ${esc(partyPhone)}</div>` : ""}
            </div>
            <div class="pdf-billto-col">
              ${bill.PaymentMode ? `<div class="pdf-section-label">Payment Mode</div><div style="font-weight:700;font-size:12px;">${esc(bill.PaymentMode)}</div>` : ""}
              ${bill.Notes ? `<div style="${bill.PaymentMode ? "margin-top:8px;" : ""}"><div class="pdf-section-label">Notes</div><div class="pdf-biz-meta">${esc(bill.Notes)}</div></div>` : ""}
              ${!bill.PaymentMode && !bill.Notes ? `<div class="pdf-section-label">Remarks</div><div class="pdf-biz-meta">-</div>` : ""}
            </div>
          </div>

          <table class="pdf-table">
            <thead>
              <tr>
                <th class="pdf-center" style="width:38px;">#</th>
                <th>Item</th>
                <th class="pdf-right" style="width:78px;">Qty</th>
                <th class="pdf-right" style="width:110px;">Rate</th>
                <th class="pdf-right" style="width:124px;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${itemRowsHtml}
            </tbody>
          </table>

          <div class="pdf-middle-summary">
            <div class="pdf-words-col">
              <div>
                <div class="pdf-section-label">Amount in Words</div>
                <div style="font-weight:700;font-size:12px;color:#0F172A;">${esc(numberToIndianWords(grandTotal))}</div>
              </div>
              <div style="font-size:11px;color:#334155;padding-top:6px;border-top:1px dashed #CBD5E1;">
                <strong>Paid:</strong> ${esc(fmtINR(paidAtCreation, 2))}
                &nbsp;&bull;&nbsp;
                <strong style="color:${balanceDue > 0 ? "#DC2626" : "#047857"};">Balance Due:</strong> ${esc(fmtINR(balanceDue, 2))}
              </div>
            </div>
            <div class="pdf-totals-col">
              <div class="pdf-total-line"><span>SubTotal</span><span>${esc(fmtINR(subTotal, 2))}</span></div>
              ${discount > 0 ? `<div class="pdf-total-line"><span>Discount</span><span>- ${esc(fmtINR(discount, 2))}</span></div>` : ""}
              <div class="pdf-total-line pdf-grand-line">
                <span>Grand Total</span>
                <span style="color:#047857;">${esc(fmtINR(grandTotal, 2))}</span>
              </div>
              <div class="pdf-total-line" style="margin-top:4px;font-size:10.8px;">
                <span>Paid Amount</span><span>${esc(fmtINR(paidAtCreation, 2))}</span>
              </div>
              <div class="pdf-total-line" style="font-size:11px;font-weight:700;color:${balanceDue > 0 ? "#DC2626" : "#047857"};">
                <span>Balance Due</span><span>${esc(fmtINR(balanceDue, 2))}</span>
              </div>
            </div>
          </div>

          <div class="pdf-bottom-row">
            <div class="pdf-pay-block">
              ${qrDataUrl ? `
                <div class="pdf-qr-box">
                  <img src="${qrDataUrl}" alt="UPI QR" />
                  <div class="pdf-qr-caption">${balanceDue > 0 ? `Scan to Pay<br/>${esc(fmtINR(balanceDue, 2))}` : "UPI QR"}</div>
                </div>
              ` : ""}
              <div style="font-size:11px;color:#334155;flex:1;">
                ${s.UPI_ID ? `
                  <div class="pdf-section-label">Pay via UPI</div>
                  <div><strong>UPI ID:</strong> ${esc(s.UPI_ID)}</div>
                ` : ""}
              </div>
            </div>
            <div class="pdf-sign-col">
              <div style="font-size:11px;font-weight:700;">For ${esc(bizName)}</div>
              <div>
                <div style="border-top:1px solid #475569;margin-top:46px;padding-top:4px;font-size:10.5px;font-weight:700;color:#334155;">
                  Authorized Signatory
                </div>
              </div>
            </div>
          </div>

          ${s.Terms ? `
            <div class="pdf-terms">
              <div class="pdf-section-label" style="margin-bottom:2px;">Terms &amp; Conditions</div>${esc(s.Terms)}
            </div>
          ` : ""}
        </div>
        <div class="pdf-footer-note">Thank you for your business!</div>
      </div>
    `;
  }

  /* ---------------------------------------------------------
     PARTY LEDGER STATEMENT A4 HTML BUILDER
     --------------------------------------------------------- */
  function buildPartyStatementHtml(party, ledger, settings, mode) {
    const isGST = mode === "GST";
    const s = settings || {};
    const accentClass = isGST ? "pdf-gst-accent" : "pdf-nongst-accent";
    const accentColor = isGST ? "#1D4ED8" : "#047857";
    const bizName = s.BusinessName || "Your Business";
    const todayStr = fmtDateDisplay(new Date().toISOString().slice(0, 10));

    const opening = round2(ledger.openingBalance);
    const totalBilled = round2(ledger.totalBilled);
    const totalPaid = round2(ledger.totalPaid);
    const closing = round2(ledger.outstanding);
    const rows = Array.isArray(ledger.timeline) ? ledger.timeline : [];

    const qrDataUrl = (s.UPI_ID && closing > 0)
      ? generateUpiQrDataUrl(s.UPI_ID, bizName, closing)
      : "";

    const rowsHtml = rows.length
      ? rows.map((entry) => {
        const debitStr = entry.debit > 0 ? fmtINR(entry.debit, 2) : "-";
        const creditStr = entry.credit > 0 ? fmtINR(entry.credit, 2) : "-";
        const balStr = fmtINR(entry.runningBalance, 2) + (entry.runningBalance < -0.005 ? " Cr" : (entry.runningBalance > 0.005 ? " Dr" : ""));
        return `
          <tr>
            <td style="white-space:nowrap;">${esc(fmtDateDisplay(entry.date))}</td>
            <td><strong>${esc(entry.title)}</strong>${entry.subtitle ? `<div style="font-size:9.8px;color:#475569;">${esc(entry.subtitle)}</div>` : ""}</td>
            <td class="pdf-right" style="color:#B91C1C;font-weight:${entry.debit > 0 ? "700" : "400"};">${esc(debitStr)}</td>
            <td class="pdf-right" style="color:#047857;font-weight:${entry.credit > 0 ? "700" : "400"};">${esc(creditStr)}</td>
            <td class="pdf-right" style="font-weight:700;">${esc(balStr)}</td>
          </tr>
        `;
      }).join("")
      : `<tr><td colspan="5" class="pdf-center" style="padding:20px;color:#64748B;">No ledger transactions recorded yet.</td></tr>`;

    return `
      <div class="pdf-sheet">
        <div class="pdf-border-box">
          <div class="pdf-top-banner ${accentClass}">
            <span>PARTY ACCOUNT STATEMENT</span>
            <span>GENERATED: ${esc(todayStr)}</span>
          </div>

          <div class="pdf-header-grid">
            <div style="flex:1;min-width:0;">
              <h1 class="pdf-biz-name">${esc(bizName)}</h1>
              ${s.Address ? `<div class="pdf-biz-meta">${esc(s.Address)}</div>` : ""}
              ${s.Phone ? `<div class="pdf-biz-meta"><strong>Phone:</strong> ${esc(s.Phone)}</div>` : ""}
              ${isGST && s.GSTIN ? `<div class="pdf-biz-meta"><strong>GSTIN:</strong> ${esc(s.GSTIN)}</div>` : ""}
            </div>
            <div class="pdf-inv-meta">
              <div class="pdf-section-label">Party Details</div>
              <div style="font-size:13.5px;font-weight:800;color:#0F172A;">${esc(party.Name || "-")}</div>
              ${party.Phone ? `<div>${esc(party.Phone)}</div>` : ""}
              ${party.Address ? `<div style="font-size:10.5px;color:#475569;">${esc(party.Address)}</div>` : ""}
              ${isGST && party.GSTIN ? `<div><strong>GSTIN:</strong> ${esc(party.GSTIN)}</div>` : ""}
            </div>
          </div>

          <div class="pdf-stmt-kpi-row">
            <div class="pdf-stmt-kpi">
              <div class="pdf-stmt-kpi-label">Opening Balance</div>
              <div class="pdf-stmt-kpi-val">${esc(fmtINR(opening, 2))}</div>
            </div>
            <div class="pdf-stmt-kpi">
              <div class="pdf-stmt-kpi-label">Total Billed (Debit)</div>
              <div class="pdf-stmt-kpi-val" style="color:#B91C1C;">${esc(fmtINR(totalBilled, 2))}</div>
            </div>
            <div class="pdf-stmt-kpi">
              <div class="pdf-stmt-kpi-label">Total Paid (Credit)</div>
              <div class="pdf-stmt-kpi-val" style="color:#047857;">${esc(fmtINR(totalPaid, 2))}</div>
            </div>
            <div class="pdf-stmt-kpi" style="background:${closing > 0 ? "#FEF2F2" : "#ECFDF5"};">
              <div class="pdf-stmt-kpi-label">Closing Balance</div>
              <div class="pdf-stmt-kpi-val" style="color:${closing > 0 ? "#DC2626" : "#047857"};">${esc(fmtINR(closing, 2))}</div>
            </div>
          </div>

          <table class="pdf-table">
            <thead>
              <tr>
                <th style="width:86px;">Date</th>
                <th>Particulars / Reference</th>
                <th class="pdf-right" style="width:105px;">Debit (+)</th>
                <th class="pdf-right" style="width:105px;">Credit (-)</th>
                <th class="pdf-right" style="width:118px;">Balance</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="pdf-middle-summary">
            <div class="pdf-words-col">
              <div class="pdf-section-label">Closing Outstanding Status</div>
              <div style="font-size:12px;font-weight:700;color:${closing > 0 ? "#DC2626" : "#047857"};">
                ${closing > 0
                  ? `Pending Payable: ${esc(numberToIndianWords(closing))}`
                  : (closing < -0.005
                      ? `Advance Balance: ${esc(numberToIndianWords(Math.abs(closing)))}`
                      : "Account Settled — Zero Balance Due")}
              </div>
            </div>
            <div class="pdf-totals-col">
              <div class="pdf-total-line pdf-grand-line" style="border-top:none;margin-top:0;">
                <span>Closing Balance</span>
                <span style="color:${closing > 0 ? "#DC2626" : accentColor};">${esc(fmtINR(closing, 2))}</span>
              </div>
            </div>
          </div>

          <div class="pdf-bottom-row">
            <div class="pdf-pay-block">
              ${qrDataUrl ? `
                <div class="pdf-qr-box">
                  <img src="${qrDataUrl}" alt="UPI QR" />
                  <div class="pdf-qr-caption">Pay Pending<br/>${esc(fmtINR(closing, 2))}</div>
                </div>
              ` : ""}
              <div style="font-size:11px;color:#334155;">
                ${s.UPI_ID && closing > 0 ? `<div class="pdf-section-label">Quick UPI Payment</div><div><strong>UPI ID:</strong> ${esc(s.UPI_ID)}</div>` : ""}
                ${isGST && s.BankDetails ? `<div style="margin-top:6px;white-space:pre-line;">${esc(s.BankDetails)}</div>` : ""}
              </div>
            </div>
            <div class="pdf-sign-col">
              <div style="font-size:11px;font-weight:700;">For ${esc(bizName)}</div>
              <div style="border-top:1px solid #475569;margin-top:46px;padding-top:4px;font-size:10.5px;font-weight:700;color:#334155;">
                Authorized Signatory
              </div>
            </div>
          </div>
        </div>
        <div class="pdf-footer-note">Statement generated from ${esc(bizName)}. Please notify any discrepancy within 7 days.</div>
      </div>
    `;
  }

  /* ---------------------------------------------------------
     HTML2PDF Capture Runner (Mobile-safe 794px A4 stage)
     --------------------------------------------------------- */
  function waitForImages(container) {
    const imgs = Array.from(container.querySelectorAll("img"));
    return Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((resolve) => {
          img.addEventListener("load", resolve, { once: true });
          img.addEventListener("error", resolve, { once: true });
          setTimeout(resolve, 2000);
        });
      })
    );
  }

  async function renderAndDownloadPdf(htmlContent, filename) {
    if (typeof global.html2pdf === "undefined") {
      throw new Error("PDF library failed to load. Please check your internet connection and retry.");
    }

    const stage = document.getElementById("pdf-stage");
    if (!stage) throw new Error("PDF staging element not found.");

    const prevScrollY = window.scrollY || window.pageYOffset || 0;
    stage.innerHTML = htmlContent;
    stage.classList.remove("hidden");

    try {
      await waitForImages(stage);
      // Wait a tick for layout & webfont metrics
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      const sheet = stage.firstElementChild || stage;
      const safeName = sanitizeFilename(filename) + ".pdf";

      const opt = {
        margin: 0,
        filename: safeName,
        image: { type: "jpeg", quality: 0.96 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: "#FFFFFF",
          scrollX: 0,
          scrollY: 0,
          windowWidth: 794
        },
        jsPDF: {
          unit: "mm",
          format: "a4",
          orientation: "portrait"
        },
        pagebreak: { mode: ["avoid-all", "css", "legacy"] }
      };

      await global.html2pdf().set(opt).from(sheet).save();
      return true;
    } finally {
      stage.classList.add("hidden");
      stage.innerHTML = "";
      if (typeof window.scrollTo === "function") {
        window.scrollTo(0, prevScrollY);
      }
    }
  }

  async function downloadBillPDF(bill, party, settings, mode) {
    const isGST = mode === "GST";
    const html = isGST
      ? buildGstInvoiceHtml(bill, party, settings)
      : buildNonGstInvoiceHtml(bill, party, settings);
    const label = bill.BillNo || (isGST ? "Invoice" : "Bill");
    const partySlug = (bill.PartyName || (party && party.Name) || "Party").slice(0, 24);
    await renderAndDownloadPdf(html, `${label}_${partySlug}`);
  }

  async function downloadStatementPDF(party, ledger, settings, mode) {
    const html = buildPartyStatementHtml(party, ledger, settings, mode);
    const partySlug = (party && party.Name ? party.Name : "Party").slice(0, 28);
    const tag = mode === "GST" ? "Statement_GST" : "Statement";
    await renderAndDownloadPdf(html, `${tag}_${partySlug}`);
  }

  global.BillingPDF = {
    downloadBillPDF,
    downloadStatementPDF,
    numberToIndianWords,
    buildGstInvoiceHtml,
    buildNonGstInvoiceHtml,
    buildPartyStatementHtml
  };
})(window);
