/* =========================================================
   Smart Bill Pro — Master Admin Panel Module (admin.js)
   STRICTLY VISIBLE & ACCESSIBLE ONLY TO role === "Admin"
   ========================================================= */
(function (global) {
  "use strict";

  const adminState = {
    activeTab: "shops", // "shops" | "settings"
    shops: [],
    isLoading: false,
    error: null,
    search: "",
    filter: "all" // "all" | "active" | "expired" | "blocked"
  };

  function app() {
    return global.SaaSApp;
  }

  function esc(str) {
    return app() ? app().esc(str) : String(str == null ? "" : str);
  }

  function getEl(id) {
    return document.getElementById(id);
  }

  function parseDateISO(val) {
    if (!val) return "";
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const dt = new Date(s);
    if (Number.isNaN(dt.getTime())) return "";
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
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

  function normalizeShop(raw) {
    if (!raw || typeof raw !== "object") return null;
    const shopId = String(raw.shopId || raw.ShopID || raw.id || "").trim();
    const shopName = String(raw.shopName || raw.ShopName || "Unnamed Shop").trim();
    const ownerName = String(raw.ownerName || raw.OwnerName || "").trim();
    const phone = String(raw.phone || raw.Phone || raw.ownerPhone || raw.OwnerPhone || raw.mobile || raw.Mobile || "").trim();
    const username = String(raw.username || raw.Username || "").trim();
    const role = String(raw.role || raw.Role || "Owner").trim();
    const planName = String(raw.planName || raw.PlanName || "Free Trial").trim();
    const expiryDate = parseDateISO(raw.expiryDate || raw.ExpiryDate || raw.validTill || raw.ValidTill);
    const daysLeft = computeDaysLeft(expiryDate, raw.daysLeft ?? raw.DaysLeft);
    const rawStatus = String(raw.status || raw.Status || "Active").trim();
    const sheetUrl = String(
      raw.sheetUrl || raw.SheetURL || raw.sheetURL || raw.spreadsheetUrl || raw.SpreadsheetURL || raw.sheetLink || raw.SheetLink || ""
    ).trim();

    let bucket = "active";
    const statusLower = rawStatus.toLowerCase();
    const expiredFlag = raw.isExpired === true || String(raw.isExpired || "").toLowerCase() === "true";
    if (statusLower === "blocked" || statusLower === "suspended" || statusLower === "disabled") {
      bucket = "blocked";
    } else if (expiredFlag || statusLower === "expired" || (daysLeft !== null && daysLeft < 0)) {
      bucket = "expired";
    } else {
      bucket = "active";
    }

    return {
      shopId,
      shopName,
      ownerName,
      phone,
      username,
      role,
      planName,
      expiryDate,
      daysLeft,
      isExpired: expiredFlag || bucket === "expired",
      status: rawStatus,
      bucket,
      sheetUrl,
      raw
    };
  }

  async function fetchShopsFromBackend() {
    // Strictly POST { token, action: "adminGetShops", data: {} } with zero mode param
    const json = await app().apiPost("adminGetShops", {});
    if (json && json.platformConfig) {
      app().setPlatformConfig(json.platformConfig);
    }
    const list = Array.isArray(json && json.shops)
      ? json.shops
      : Array.isArray(json && json.data)
      ? json.data
      : json && json.data && Array.isArray(json.data.shops)
      ? json.data.shops
      : [];
    // Exclude role === "Admin" accounts from customer KPI counts & list
    return list
      .map(normalizeShop)
      .filter((s) => s && String(s.role || "").toLowerCase() !== "admin");
  }

  async function loadShops({ silent = false } = {}) {
    adminState.isLoading = true;
    adminState.error = null;
    if (!silent) render();

    try {
      const shops = await fetchShopsFromBackend();
      adminState.shops = shops;
      adminState.error = null;
    } catch (err) {
      if (err && (err.isAuthLock || err.isUnauthorized)) return;
      adminState.error = (err && err.message) || "Failed to fetch shops.";
    } finally {
      adminState.isLoading = false;
      render();
    }
  }

  async function updateShop(shopId, payload, successMsg, triggerBtn) {
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.dataset.origHtml = triggerBtn.innerHTML;
      triggerBtn.innerHTML = `<span class="spinner spinner-blue"></span>`;
    }
    try {
      const bodyData = { shopId, ...payload };
      await app().apiPost("adminUpdateShop", bodyData);
      app().showToast(successMsg || "Shop updated successfully!", "success");
      await loadShops({ silent: true });
    } catch (err) {
      if (err && (err.isAuthLock || err.isUnauthorized)) return;
      app().showToast((err && err.message) || "Failed to update shop.", "error");
      if (triggerBtn && triggerBtn.isConnected) {
        triggerBtn.disabled = false;
        triggerBtn.innerHTML = triggerBtn.dataset.origHtml || "Retry";
      }
    }
  }

  function openEditShopModal(shop) {
    const isBlocked = shop.bucket === "blocked";
    const statusVal = isBlocked ? "Blocked" : "Active";
    const body = app().openModal({
      title: `Edit Shop — ${shop.shopName}`,
      bodyHtml: `
        <form id="admin-edit-shop-form" class="form-grid" novalidate>
          <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:10px 12px;font-size:13px;">
            <strong>${esc(shop.shopName)}</strong><br/>
            <span class="text-muted">ID: ${esc(shop.shopId || "—")} &bull; User: ${esc(shop.username || "—")} &bull; Phone: ${esc(shop.phone || "—")}</span>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label for="ae-expiry">Custom Expiry Date</label>
              <input id="ae-expiry" type="date" class="input" value="${esc(shop.expiryDate)}" />
            </div>
            <div class="form-field">
              <label for="ae-status">Account Status</label>
              <select id="ae-status" class="select">
                <option value="Active" ${statusVal === "Active" ? "selected" : ""}>Active</option>
                <option value="Blocked" ${statusVal === "Blocked" ? "selected" : ""}>Blocked</option>
              </select>
            </div>
          </div>

          <div class="form-field">
            <label for="ae-plan">Plan Name</label>
            <input id="ae-plan" type="text" class="input" list="ae-plan-presets" value="${esc(shop.planName)}" placeholder="e.g. Monthly Plan, Yearly Plan, Free Trial" />
            <datalist id="ae-plan-presets">
              <option value="Free Trial"></option>
              <option value="Monthly Plan"></option>
              <option value="Yearly Plan"></option>
              <option value="Custom Plan"></option>
            </datalist>
          </div>

          <div class="form-field">
            <label for="ae-password">Reset Password <span class="label-hint">(optional — leave blank to keep current)</span></label>
            <div class="pwd-wrap">
              <input id="ae-password" type="password" class="input input-pwd" placeholder="Enter new password (min 6 chars)" autocomplete="new-password" />
              <button type="button" class="pwd-toggle" data-toggle-pwd="ae-password" aria-label="Show password" aria-pressed="false">${app().getEyeIconHtml(false)}</button>
            </div>
          </div>

          <div id="ae-error" class="form-alert form-alert-error hidden"></div>

          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="ae-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary" id="ae-save">Save Changes</button>
          </div>
        </form>
      `
    });

    body.querySelector("#ae-cancel").addEventListener("click", () => app().closeModal(false));
    const form = body.querySelector("#admin-edit-shop-form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = body.querySelector("#ae-error");
      errEl.classList.add("hidden");

      const expiryDate = body.querySelector("#ae-expiry").value.trim();
      const status = body.querySelector("#ae-status").value;
      const planName = body.querySelector("#ae-plan").value.trim() || shop.planName;
      const newPassword = body.querySelector("#ae-password").value;

      if (newPassword && newPassword.length < 6) {
        errEl.textContent = "Reset password must be at least 6 characters.";
        errEl.classList.remove("hidden");
        return;
      }

      const payload = {
        shopId: shop.shopId,
        planName,
        status
      };
      if (expiryDate) payload.expiryDate = expiryDate;
      if (newPassword) payload.newPassword = newPassword;

      const saveBtn = body.querySelector("#ae-save");
      saveBtn.disabled = true;
      app().setModalLocked(true);
      saveBtn.innerHTML = `<span class="spinner"></span> Saving...`;

      try {
        await app().apiPost("adminUpdateShop", payload);
        app().setModalLocked(false);
        app().closeModal(true);
        app().showToast(
          newPassword ? "Shop updated & password reset!" : "Shop details updated!",
          "success"
        );
        await loadShops({ silent: true });
      } catch (err) {
        app().setModalLocked(false);
        if (err && (err.isAuthLock || err.isUnauthorized)) return;
        saveBtn.disabled = false;
        saveBtn.textContent = "Save Changes";
        errEl.textContent = (err && err.message) || "Failed to update shop.";
        errEl.classList.remove("hidden");
      }
    });
  }

  function formatDaysLeftBadge(shop) {
    if (shop.bucket === "blocked") {
      return `<span class="badge badge-blocked">Blocked</span>`;
    }
    if (/pending\s*payment/i.test(String(shop.planName || ""))) {
      return `<span class="badge badge-warning">Payment Pending</span>`;
    }
    if (shop.daysLeft === null) {
      return `<span class="badge badge-active">${esc(shop.status || "Active")}</span>`;
    }
    if (shop.daysLeft < 0) {
      return `<span class="badge badge-expired">Expired ${Math.abs(shop.daysLeft)}d ago</span>`;
    }
    if (shop.daysLeft === 0) {
      return `<span class="badge badge-warning">Expires Today</span>`;
    }
    if (shop.daysLeft <= 5) {
      return `<span class="badge badge-warning">${shop.daysLeft}d left</span>`;
    }
    return `<span class="badge badge-active">${shop.daysLeft}d left</span>`;
  }

  function renderShopsTab(container) {
    const shops = adminState.shops;
    const total = shops.length;
    const activeCount = shops.filter((s) => s.bucket === "active").length;
    const expiredCount = shops.filter((s) => s.bucket === "expired").length;
    const blockedCount = shops.filter((s) => s.bucket === "blocked").length;

    const q = adminState.search.trim().toLowerCase();
    const filtered = shops.filter((s) => {
      if (adminState.filter !== "all" && s.bucket !== adminState.filter) return false;
      if (!q) return true;
      return (
        s.shopName.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        s.shopId.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q)
      );
    });

    const cardsHtml = filtered
      .map((s) => {
        const waPhone = app().normalizeWhatsAppPhone(s.phone);
        const waMsg = `Hello ${s.ownerName || s.shopName}, regarding your ${app().getPlatformConfig().PlatformName} account (${s.shopName} | ID: ${s.shopId}).`;
        const waHref = waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}` : "";
        const isSafeSheetUrl = s.sheetUrl && /^https?:\/\//i.test(s.sheetUrl);

        return `
          <article class="shop-card" data-shop-id="${esc(s.shopId)}">
            <div class="shop-card-head">
              <div>
                <h3 class="shop-card-title">${esc(s.shopName)}</h3>
                <div class="shop-card-id">ID: ${esc(s.shopId || "—")} ${s.ownerName ? `· ${esc(s.ownerName)}` : ""}</div>
              </div>
              ${formatDaysLeftBadge(s)}
            </div>

            <div class="shop-meta-grid">
              <div class="shop-meta-item">
                <span>Owner Phone</span>
                <div class="shop-phone-row">
                  <strong>${esc(s.phone || "—")}</strong>
                  ${
                    waHref
                      ? `<a href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" class="wa-mini-btn" title="Chat on WhatsApp" aria-label="WhatsApp ${esc(s.shopName)}">
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.47 0 .1 5.37.1 11.96c0 2.11.55 4.17 1.6 5.99L0 24l6.23-1.63a11.94 11.94 0 0 0 5.83 1.49h.01c6.59 0 11.96-5.37 11.96-11.96 0-3.2-1.25-6.21-3.51-8.42zM12.07 21.84h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.7.97.99-3.61-.24-.37a9.88 9.88 0 0 1-1.52-5.28c0-5.46 4.44-9.9 9.9-9.9 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.88-9.93 9.88zm5.43-7.42c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z"/></svg>
                        </a>`
                      : ""
                  }
                </div>
              </div>
              <div class="shop-meta-item">
                <span>Username</span>
                <strong>${esc(s.username || "—")}</strong>
              </div>
              <div class="shop-meta-item">
                <span>Plan</span>
                <strong>${esc(s.planName || "—")}</strong>
              </div>
              <div class="shop-meta-item">
                <span>Expiry Date</span>
                <strong>${esc(s.expiryDate ? app().fmtDate(s.expiryDate) : "—")}</strong>
              </div>
            </div>

            ${
              isSafeSheetUrl
                ? `<div><a href="${esc(s.sheetUrl)}" target="_blank" rel="noopener noreferrer" class="btn-link" style="display:inline-flex;align-items:center;gap:4px;">Open Sheet &nearr;</a></div>`
                : ""
            }

            <div class="shop-card-actions">
              <button type="button" class="btn btn-outline-blue btn-sm" data-admin-action="extend30" data-shop-id="${esc(s.shopId)}">+1 Month</button>
              <button type="button" class="btn btn-emerald btn-sm" data-admin-action="extend365" data-shop-id="${esc(s.shopId)}">+1 Year</button>
              <button type="button" class="btn btn-secondary btn-sm" data-admin-action="edit" data-shop-id="${esc(s.shopId)}">Edit / Reset Pass</button>
              <button type="button" class="btn btn-secondary btn-sm" data-admin-action="restore" data-shop-id="${esc(s.shopId)}">Restore Backup</button>
            </div>
          </article>
        `;
      })
      .join("");

    container.innerHTML = `
      <div class="admin-kpi-grid">
        <div class="admin-kpi-card">
          <div class="admin-kpi-label">Total Shops</div>
          <div class="admin-kpi-val">${total}</div>
        </div>
        <div class="admin-kpi-card kpi-green">
          <div class="admin-kpi-label">Active Paid/Trial</div>
          <div class="admin-kpi-val">${activeCount}</div>
        </div>
        <div class="admin-kpi-card kpi-amber">
          <div class="admin-kpi-label">Expired Shops</div>
          <div class="admin-kpi-val">${expiredCount}</div>
        </div>
        <div class="admin-kpi-card kpi-red">
          <div class="admin-kpi-label">Blocked Shops</div>
          <div class="admin-kpi-val">${blockedCount}</div>
        </div>
      </div>

      <div class="toolbar">
        <div class="search-wrap">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input id="admin-search-input" type="search" class="input" placeholder="Search Shop Name, Phone, Username, Shop ID..." value="${esc(adminState.search)}" />
        </div>
        <div class="filter-pills">
          ${[
            ["all", `All (${total})`],
            ["active", `Active (${activeCount})`],
            ["expired", `Expired (${expiredCount})`],
            ["blocked", `Blocked (${blockedCount})`]
          ]
            .map(
              ([val, label]) =>
                `<button type="button" class="pill-btn ${adminState.filter === val ? "active" : ""}" data-admin-filter="${val}">${label}</button>`
            )
            .join("")}
        </div>
      </div>

      ${
        adminState.isLoading
          ? `<div class="loading-state"><span class="spinner spinner-lg"></span><span>Loading shops...</span></div>`
          : adminState.error
          ? `<div class="empty-state"><h3>Unable to load shops</h3><p>${esc(adminState.error)}</p><button type="button" class="btn btn-primary" id="admin-retry-btn">Retry</button></div>`
          : shops.length === 0
          ? `<div class="empty-state"><h3>No customer shops yet</h3><p>New shops that sign up will appear here for activation and renewal management.</p></div>`
          : filtered.length === 0
          ? `<div class="empty-state"><h3>No matching shops</h3><p>Try clearing your search or switching the filter pill.</p></div>`
          : `<div class="admin-shop-list">${cardsHtml}</div>`
      }
    `;

    // Bind events
    const searchInput = container.querySelector("#admin-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        adminState.search = e.target.value;
        const pos = e.target.selectionStart;
        renderShopsTab(container);
        const nextInput = container.querySelector("#admin-search-input");
        if (nextInput) {
          nextInput.focus();
          if (typeof pos === "number") nextInput.setSelectionRange(pos, pos);
        }
      });
    }

    container.querySelectorAll("[data-admin-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        adminState.filter = btn.dataset.adminFilter;
        renderShopsTab(container);
      });
    });

    const retryBtn = container.querySelector("#admin-retry-btn");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => loadShops());
    }

    container.querySelectorAll("[data-admin-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const shopId = btn.dataset.shopId;
        const shop = adminState.shops.find((s) => s.shopId === shopId);
        if (!shop) return;
        const act = btn.dataset.adminAction;
        if (act === "extend30") {
          updateShop(
            shop.shopId,
            { extendDays: 30, planName: "Monthly Plan", status: "Active" },
            `${shop.shopName} extended by +1 Month!`,
            btn
          );
        } else if (act === "extend365") {
          updateShop(
            shop.shopId,
            { extendDays: 365, planName: "Yearly Plan", status: "Active" },
            `${shop.shopName} extended by +1 Year!`,
            btn
          );
        } else if (act === "edit") {
          openEditShopModal(shop);
        } else if (act === "restore") {
          openAdminRestoreModal(shop);
        }
      });
    });
  }

  function openAdminRestoreModal(shop) {
    let parsedBackup = null;
    let parsedInfo = null;

    const body = app().openModal({
      title: `Restore Backup — ${shop.shopName}`,
      bodyHtml: `<div id="ar-root"></div>`
    });

    function renderModal() {
      const root = body.querySelector("#ar-root");
      if (!root) return;
      const isMismatch = Boolean(
        parsedInfo &&
          parsedInfo.valid &&
          parsedInfo.shopId &&
          shop.shopId &&
          parsedInfo.shopId !== shop.shopId
      );

      root.innerHTML = `
        <div class="backup-panel">
          <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:10px 12px;font-size:13px;">
            <span class="text-muted">Target Customer:</span><br/>
            <strong>${esc(shop.shopName)}</strong> &bull; <strong>${esc(shop.shopId || "—")}</strong>
          </div>

          <label class="backup-file-picker" for="ar-file-input">
            <strong>${parsedInfo && parsedInfo.valid ? "Choose a different .json backup file" : "Select Customer .json Backup File"}</strong>
            <small>Recovers GST &amp; Non-GST sheets (recreates Google Sheet if deleted)</small>
            <input id="ar-file-input" type="file" accept=".json,application/json" class="hidden" />
          </label>

          <div id="ar-err" class="form-alert form-alert-error hidden" role="alert"></div>

          ${parsedInfo && parsedInfo.valid ? app().renderBackupPreviewHtml(parsedInfo) : ""}

          ${
            isMismatch
              ? `<div class="form-alert form-alert-error" role="alert">Shop ID mismatch! This backup belongs to <strong>${esc(parsedInfo.shopName || "another shop")} (${esc(parsedInfo.shopId)})</strong>, not <strong>${esc(shop.shopName)} (${esc(shop.shopId)})</strong>. Cannot overwrite a different customer's sheet.</div>`
              : ""
          }

          <div class="backup-warn-box">
            Restoring will replace all current GST &amp; Non-GST records for <strong>${esc(shop.shopName)}</strong>. If the Google Sheet was deleted or trashed, a fresh sheet will be created and linked automatically.
          </div>

          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="ar-cancel">Cancel</button>
            <button type="button" class="btn btn-danger-solid" id="ar-submit" ${!parsedInfo || !parsedInfo.valid || isMismatch ? "disabled" : ""}>Restore Customer Backup</button>
          </div>
        </div>
      `;

      root.querySelector("#ar-cancel").addEventListener("click", () => app().closeModal(false));

      root.querySelector("#ar-file-input").addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const obj = JSON.parse(String(reader.result || ""));
            const info = app().inspectBackupJson(obj);
            if (!info.valid) {
              parsedBackup = null;
              parsedInfo = null;
              renderModal();
              const nextErr = body.querySelector("#ar-err");
              if (nextErr) {
                nextErr.textContent = info.error;
                nextErr.classList.remove("hidden");
              }
              return;
            }
            parsedBackup = obj;
            parsedInfo = info;
            renderModal();
          } catch (_e) {
            parsedBackup = null;
            parsedInfo = null;
            renderModal();
            const nextErr = body.querySelector("#ar-err");
            if (nextErr) {
              nextErr.textContent = "Invalid JSON file. Please select a Smart Bill backup (.json).";
              nextErr.classList.remove("hidden");
            }
          }
        };
        reader.readAsText(file);
      });

      const submitBtn = root.querySelector("#ar-submit");
      if (submitBtn) {
        submitBtn.addEventListener("click", async () => {
          if (!parsedBackup || !parsedInfo || !parsedInfo.valid || isMismatch) return;
          const errEl = root.querySelector("#ar-err");
          if (errEl) errEl.classList.add("hidden");
          submitBtn.disabled = true;
          app().setModalLocked(true);
          submitBtn.innerHTML = `<span class="spinner"></span> Restoring...`;

          try {
            const res = await app().apiPost("adminRestoreShopBackup", {
              targetShopId: shop.shopId,
              backup: parsedBackup
            });
            const recreated = Boolean(res.restoreResult && res.restoreResult.sheetRecreated);
            app().setModalLocked(false);
            app().closeModal(true);
            app().showToast(
              recreated
                ? `${shop.shopName}: New Google Sheet created & all data recovered!`
                : `${shop.shopName}: Backup restored successfully!`,
              "success"
            );
            await loadShops({ silent: true });
          } catch (err) {
            app().setModalLocked(false);
            if (err && (err.isAuthLock || err.isUnauthorized)) return;
            submitBtn.disabled = false;
            submitBtn.textContent = "Restore Customer Backup";
            if (errEl) {
              if (err && err.code === "SHOP_ID_MISMATCH") {
                const bShop =
                  (err.payload && (err.payload.backupShopName || err.payload.backupShopId)) ||
                  (parsedInfo && (parsedInfo.shopName || parsedInfo.shopId)) ||
                  "another shop";
                errEl.textContent = `SHOP ID MISMATCH: This backup file belongs to ${bShop}. Cannot overwrite ${shop.shopName} (${shop.shopId}).`;
              } else {
                errEl.textContent = (err && err.message) || "Failed to restore customer backup.";
              }
              errEl.classList.remove("hidden");
            }
          }
        });
      }
    }

    renderModal();
  }

  function renderSettingsTab(container) {
    const cfg = app().getPlatformConfig();
    container.innerHTML = `
      <div class="admin-settings-grid">
        <div class="card">
          <div class="card-head">
            <h2>Platform Settings</h2>
            <span class="badge badge-warning">Live Public Config</span>
          </div>
          <form id="admin-platform-form" class="form-grid" novalidate>
            <div class="form-field">
              <label for="ps-name">Platform Name *</label>
              <input id="ps-name" type="text" class="input" value="${esc(cfg.PlatformName)}" required />
            </div>
            <div class="form-row-2">
              <div class="form-field">
                <label for="ps-upi">Owner UPI ID *</label>
                <input id="ps-upi" type="text" class="input" value="${esc(cfg.OwnerUPI)}" placeholder="name@okicici" required />
              </div>
              <div class="form-field">
                <label for="ps-payee">Owner Payee Name *</label>
                <input id="ps-payee" type="text" class="input" value="${esc(cfg.OwnerPayeeName)}" required />
              </div>
            </div>
            <div class="form-field">
              <label for="ps-wa">Owner WhatsApp Number <span class="label-hint">(with country code, e.g. 917014101311)</span> *</label>
              <input id="ps-wa" type="tel" class="input" value="${esc(cfg.OwnerWhatsApp)}" placeholder="91XXXXXXXXXX" required />
            </div>
            <div class="form-row-2">
              <div class="form-field">
                <label for="ps-trial">Free Trial Days *</label>
                <input id="ps-trial" type="number" min="0" max="365" class="input" value="${esc(cfg.TrialDays)}" required />
              </div>
              <div class="form-field">
                <label for="ps-monthly">Monthly Price (₹) *</label>
                <input id="ps-monthly" type="number" min="1" class="input" value="${esc(cfg.MonthlyPrice)}" required />
              </div>
            </div>
            <div class="form-field">
              <label for="ps-yearly">Yearly Price (₹) *</label>
              <input id="ps-yearly" type="number" min="1" class="input" value="${esc(cfg.YearlyPrice)}" required />
            </div>

            <div class="settings-section-label" style="color:#B45309;">PDF Branding &amp; Website QR Code</div>

            <div class="form-field">
              <label for="ps-powered-by">Powered By Text <span class="label-hint">(shown on PDF footer)</span></label>
              <input id="ps-powered-by" type="text" class="input" value="${esc(cfg.PoweredByText || "")}" placeholder="e.g. Powered by Smart Bill Pro" />
            </div>
            <div class="form-row-2">
              <div class="form-field">
                <label for="ps-website-url">Website URL <span class="label-hint">(auto QR on PDF)</span></label>
                <input id="ps-website-url" type="url" class="input" value="${esc(cfg.WebsiteURL || "")}" placeholder="https://mybillingwebsite.com" />
              </div>
              <div class="form-field">
                <label for="ps-show-branding">Show Branding on PDF</label>
                <select id="ps-show-branding" class="select">
                  <option value="Yes" ${String(cfg.ShowBrandingOnPDF || "Yes").toLowerCase() !== "no" ? "selected" : ""}>Yes — Show Footer &amp; QR</option>
                  <option value="No" ${String(cfg.ShowBrandingOnPDF || "Yes").toLowerCase() === "no" ? "selected" : ""}>No — Hide Branding</option>
                </select>
              </div>
            </div>

            <div id="ps-error" class="form-alert form-alert-error hidden"></div>

            <button type="submit" id="ps-save-btn" class="btn btn-primary btn-lg">
              Save Platform Settings
            </button>
          </form>
        </div>

        <div class="card">
          <div class="card-head">
            <h3>Live Pricing &amp; PDF Footer Preview</h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div style="padding:14px;border-radius:12px;background:#0F172A;color:#FFFFFF;">
              <div style="font-size:11px;color:#FCD34D;font-weight:800;letter-spacing:0.05em;">WEBSITE BRANDING</div>
              <div id="ps-prev-name" style="font-size:20px;font-weight:800;margin-top:2px;">${esc(cfg.PlatformName)}</div>
              <div style="font-size:13px;color:#CBD5E1;margin-top:4px;">
                <span id="ps-prev-trial">${esc(cfg.TrialDays)}</span>-Day Free Trial
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <div style="padding:12px;border-radius:12px;border:1px solid #E2E8F0;background:#F8FAFC;text-align:center;">
                <div style="font-size:12px;color:#64748B;font-weight:700;">Monthly</div>
                <div style="font-size:22px;font-weight:800;color:#0F172A;">₹<span id="ps-prev-mo">${esc(cfg.MonthlyPrice)}</span></div>
              </div>
              <div style="padding:12px;border-radius:12px;border:2px solid #F59E0B;background:#FFFBEB;text-align:center;">
                <div style="font-size:12px;color:#B45309;font-weight:700;">Yearly</div>
                <div style="font-size:22px;font-weight:800;color:#0F172A;">₹<span id="ps-prev-yr">${esc(cfg.YearlyPrice)}</span></div>
              </div>
            </div>
            <div style="padding:12px;border-radius:12px;border:1px solid #E2E8F0;background:#F8FAFC;font-size:13px;">
              <div><strong>UPI ID:</strong> <span id="ps-prev-upi">${esc(cfg.OwnerUPI)}</span></div>
              <div><strong>Payee:</strong> <span id="ps-prev-payee">${esc(cfg.OwnerPayeeName)}</span></div>
              <div><strong>WhatsApp:</strong> <span id="ps-prev-wa">${esc(cfg.OwnerWhatsApp)}</span></div>
            </div>
            <div style="padding:12px;border-radius:12px;border:1px solid #CBD5E1;background:#FFFFFF;font-size:12.5px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <strong style="font-size:11px;color:#64748B;letter-spacing:0.04em;">PDF FOOTER PREVIEW</strong>
                <span id="ps-prev-brand-pill" class="badge ${String(cfg.ShowBrandingOnPDF || "Yes").toLowerCase() === "no" ? "badge-unpaid" : "badge-paid"}">${String(cfg.ShowBrandingOnPDF || "Yes").toLowerCase() === "no" ? "Hidden" : "Shown"}</span>
              </div>
              <div style="color:#475569;">Thank you for shopping with us!</div>
              <div id="ps-prev-powered" style="font-weight:700;color:#0F172A;margin-top:2px;">${esc(cfg.PoweredByText || "—")}</div>
              <div id="ps-prev-web" style="font-size:11.5px;color:#0D9488;margin-top:2px;word-break:break-all;">${esc(cfg.WebsiteURL || "No website QR URL set")}</div>
            </div>
          </div>
        </div>
      </div>
    `;

    const bindPreview = (id, prevId, fallback = "") => {
      const inp = container.querySelector(`#${id}`);
      const prev = container.querySelector(`#${prevId}`);
      if (inp && prev) {
        inp.addEventListener("input", () => {
          prev.textContent = inp.value || fallback;
        });
      }
    };
    bindPreview("ps-name", "ps-prev-name");
    bindPreview("ps-trial", "ps-prev-trial");
    bindPreview("ps-monthly", "ps-prev-mo");
    bindPreview("ps-yearly", "ps-prev-yr");
    bindPreview("ps-upi", "ps-prev-upi");
    bindPreview("ps-payee", "ps-prev-payee");
    bindPreview("ps-wa", "ps-prev-wa");
    bindPreview("ps-powered-by", "ps-prev-powered", "—");
    bindPreview("ps-website-url", "ps-prev-web", "No website QR URL set");

    const showBrandSel = container.querySelector("#ps-show-branding");
    const brandPill = container.querySelector("#ps-prev-brand-pill");
    if (showBrandSel && brandPill) {
      showBrandSel.addEventListener("change", () => {
        const yes = showBrandSel.value === "Yes";
        brandPill.textContent = yes ? "Shown" : "Hidden";
        brandPill.className = `badge ${yes ? "badge-paid" : "badge-unpaid"}`;
      });
    }

    const form = container.querySelector("#admin-platform-form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = container.querySelector("#ps-error");
      errEl.classList.add("hidden");

      const nextCfg = {
        PlatformName: container.querySelector("#ps-name").value.trim(),
        OwnerUPI: container.querySelector("#ps-upi").value.trim(),
        OwnerPayeeName: container.querySelector("#ps-payee").value.trim(),
        OwnerWhatsApp: container.querySelector("#ps-wa").value.replace(/[^\d]/g, ""),
        TrialDays: Math.max(0, Math.floor(Number(container.querySelector("#ps-trial").value) || 0)),
        MonthlyPrice: Math.max(1, Math.round(Number(container.querySelector("#ps-monthly").value) || 0)),
        YearlyPrice: Math.max(1, Math.round(Number(container.querySelector("#ps-yearly").value) || 0)),
        PoweredByText: container.querySelector("#ps-powered-by").value.trim(),
        WebsiteURL: container.querySelector("#ps-website-url").value.trim(),
        ShowBrandingOnPDF: container.querySelector("#ps-show-branding").value === "No" ? "No" : "Yes"
      };

      if (!nextCfg.PlatformName || !nextCfg.OwnerUPI || !nextCfg.OwnerWhatsApp) {
        errEl.textContent = "Platform Name, Owner UPI ID, and WhatsApp number are required.";
        errEl.classList.remove("hidden");
        return;
      }

      const btn = container.querySelector("#ps-save-btn");
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner"></span> Saving Settings...`;

      try {
        const res = await app().apiPost("adminSavePlatformConfig", nextCfg);
        const saved = (res && res.platformConfig) || nextCfg;
        app().setPlatformConfig(saved);
        app().showToast("Platform settings saved & applied live!", "success");
      } catch (err) {
        if (err && (err.isAuthLock || err.isUnauthorized)) return;
        errEl.textContent = (err && err.message) || "Failed to save platform settings.";
        errEl.classList.remove("hidden");
      } finally {
        btn.disabled = false;
        btn.textContent = "Save Platform Settings";
      }
    });
  }

  function render() {
    const content = getEl("admin-content");
    if (!content) return;
    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.adminTab === adminState.activeTab);
    });
    if (adminState.activeTab === "settings") {
      renderSettingsTab(content);
    } else {
      renderShopsTab(content);
    }
  }

  function initAdminBindings() {
    const refreshBtn = getEl("admin-refresh-btn");
    if (refreshBtn && !refreshBtn.dataset.bound) {
      refreshBtn.dataset.bound = "1";
      refreshBtn.addEventListener("click", () => {
        if (adminState.activeTab === "shops") loadShops();
        else render();
      });
    }
    const installBtn = getEl("admin-install-btn");
    if (installBtn && !installBtn.dataset.bound) {
      installBtn.dataset.bound = "1";
      installBtn.addEventListener("click", () => app().openInstallAppModal());
    }
    const pwdBtn = getEl("admin-password-btn");
    if (pwdBtn && !pwdBtn.dataset.bound) {
      pwdBtn.dataset.bound = "1";
      pwdBtn.addEventListener("click", () => app().openChangePasswordModal());
    }
    const logoutBtn = getEl("admin-logout-btn");
    if (logoutBtn && !logoutBtn.dataset.bound) {
      logoutBtn.dataset.bound = "1";
      logoutBtn.addEventListener("click", () => app().handleLogout());
    }
    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        adminState.activeTab = btn.dataset.adminTab;
        render();
      });
    });
  }

  function open() {
    const user = app().getAuthUser();
    if (!user || String(user.role || "").toLowerCase() !== "admin") {
      app().showToast("Admin access only.", "error");
      return;
    }
    initAdminBindings();
    const pName = app().getPlatformConfig().PlatformName || "Smart Bill Pro";
    document.title = `${pName} — Master Admin Panel`;
    adminState.activeTab = "shops";
    app().showScreen("admin-screen");
    loadShops();
  }

  global.AdminPanel = { open, reload: () => loadShops() };
})(window);
