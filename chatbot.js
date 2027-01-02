/* =========================================================
   Lakhdatar Billing App — Support & Onboarding Chatbot (chatbot.js)
   Modular | Zero Dependencies | Isolated try/catch | Hinglish KB
   Saves unmatched tickets to Google Sheets (submitSupportQuery)
   ========================================================= */
(function (global) {
  "use strict";

  const FALLBACK_API_URL =
    "https://script.google.com/macros/s/AKfycbxia696Sx02aLRveOqcSHHCCIxDCPmS8tfpzaRDIqAtL7zNNBF950b2XQzuRRoAJIvJAg/exec";

  const TOPICS = [
    "New Account / Trial",
    "Payment / Renewal",
    "Billing / Ledger",
    "Backup / Recovery",
    "App Install / Bug",
    "Other"
  ];

  const state = {
    isOpen: false,
    initialized: false,
    lastAuthState: null,
    submitting: false
  };

  function safeReadLS(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_e) {
      return fallback;
    }
  }

  function getApiUrl() {
    return (global.SaaSApp && global.SaaSApp.API_URL) || FALLBACK_API_URL;
  }

  function getAuthToken() {
    try {
      if (global.SaaSApp && typeof global.SaaSApp.getToken === "function") {
        return String(global.SaaSApp.getToken() || "").trim();
      }
      return String(localStorage.getItem("authToken") || "").trim();
    } catch (_e) {
      return "";
    }
  }

  function getAuthUser() {
    try {
      if (global.SaaSApp && typeof global.SaaSApp.getAuthUser === "function") {
        return global.SaaSApp.getAuthUser();
      }
      return safeReadLS("authUser", null);
    } catch (_e) {
      return null;
    }
  }

  function getPlatformConfig() {
    const def = {
      PlatformName: "Lakhdatar Billing App",
      AppThemeColor: "#1D4ED8",
      PlatformLogoDataURL: "",
      OwnerWhatsApp: "",
      TrialDays: 7,
      MonthlyPrice: 149,
      YearlyPrice: 999
    };
    try {
      const cfg =
        global.SaaSApp && typeof global.SaaSApp.getPlatformConfig === "function"
          ? global.SaaSApp.getPlatformConfig()
          : safeReadLS("platformConfig", {});
      return { ...def, ...(cfg || {}) };
    } catch (_e) {
      return def;
    }
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizePhoneWA(raw) {
    const d = String(raw || "").replace(/\D/g, "");
    if (!d) return "";
    if (d.length === 10) return "91" + d;
    if (d.length === 11 && d.startsWith("0")) return "91" + d.slice(1);
    return d;
  }

  function buildWhatsAppLink(text) {
    const cfg = getPlatformConfig();
    const wa = normalizePhoneWA(cfg.OwnerWhatsApp);
    const enc = encodeURIComponent(String(text || ""));
    return wa ? `https://wa.me/${wa}?text=${enc}` : `https://wa.me/?text=${enc}`;
  }

  function isLoggedIn() {
    return Boolean(getAuthToken() && getAuthUser());
  }

  function isAdmin() {
    const u = getAuthUser();
    const roleAdmin = Boolean(u && String(u.role || "").toLowerCase() === "admin");
    const adminScreen = document.getElementById("admin-screen");
    const onAdminScreen = Boolean(adminScreen && !adminScreen.classList.contains("hidden"));
    return roleAdmin || onAdminScreen;
  }

  function applyThemeVars() {
    const cfg = getPlatformConfig();
    const color = /^#[0-9a-fA-F]{6}$/.test(String(cfg.AppThemeColor || ""))
      ? cfg.AppThemeColor
      : "#1D4ED8";
    document.documentElement.style.setProperty("--lba-brand", color);
    const titleEl = document.getElementById("lbaChatTitle");
    if (titleEl) titleEl.textContent = `${cfg.PlatformName} Helper`;
    const logoEl = document.getElementById("lbaChatLogo");
    if (logoEl) {
      const src = String(cfg.PlatformLogoDataURL || "").trim();
      logoEl.src = src && (src.startsWith("data:image/") || /^https?:\/\//i.test(src))
        ? src
        : "./icon-192.png";
    }
  }

  /* ---------------------------------------------------------
     HINGLISH KNOWLEDGE BASE (11 TOPICS + TYPO ALIASES)
     --------------------------------------------------------- */
  function buildFaqTopics(cfg) {
    const trialDays = Math.max(0, Number(cfg.TrialDays) || 7);
    const monthly = Math.max(1, Number(cfg.MonthlyPrice) || 149);
    const yearly = Math.max(1, Number(cfg.YearlyPrice) || 999);
    const savings = Math.max(0, monthly * 12 - yearly);
    const pName = cfg.PlatformName || "Lakhdatar Billing App";

    return [
      {
        id: "trial_signup",
        title: `${trialDays}-Day Free Trial & New Account Signup`,
        keywords: [
          "free trial", "trial", "tryl", "new account", "signup", "sign up", "register",
          "create shop", "account kaise banaye", "naya account", "naya shop", "demo", "start"
        ],
        text: `1. Login page par "Create New Shop" tab kholein.\n2. "Free Trial (₹0)" select karein.\n3. Shop Name, Owner Name, 10-digit Mobile, Username (lowercase, bina space) aur Password bharein.\n4. "Start Free Trial" dabayein — 10-15 sec me aapki private Google Sheet auto ban jayegi.`,
        dos: [
          "Unique 10-digit mobile number aur simple lowercase username dalein.",
          "Signup ke baad pehle Settings me Shop Logo, Address, Bank/UPI save karein."
        ],
        donts: [
          "Username me space ya capital letters mat daalein.",
          "Duplicate mobile number se baar-baar signup mat karein."
        ],
        topic: "New Account / Trial"
      },
      {
        id: "pricing_paid",
        title: "Plans, Pricing & Direct Paid Activation",
        keywords: [
          "price", "pricing", "plan", "plans", "monthly", "yearly", "cost", "rate", "fees",
          "charge", "paymet", "payment activation", "activate", "buy", "renew", "renewal",
          "subscription", "upi qr", "qr", "kitna", "rupee", "paisa"
        ],
        text: `• Free Trial: ₹0 (${trialDays} din full GST + Non-GST access)\n• Monthly Plan: ₹${monthly}/mo\n• Yearly Plan: ₹${yearly}/yr (₹${savings}/yr ki bachat!)\n\nDirect paid plan lene par signup ke baad UPI QR payment screen khulegi. Pay karke screenshot WhatsApp bhejein — Admin activate karne ke baad "Already Paid? Refresh Status" dabayein.`,
        dos: [
          "UPI payment ke baad screenshot seedha WhatsApp button se bhejein (Shop ID auto likha hoga).",
          "Activation confirm hote hi 'Already Paid? Refresh Status' dabayein."
        ],
        donts: [
          "Bina screenshot bheje payment ka wait mat karein — activation turant screenshot se hota hai."
        ],
        showWhatsApp: true,
        topic: "Payment / Renewal"
      },
      {
        id: "gst_vs_nongst",
        title: "GST vs Non-GST Workspace & First-Time Settings",
        keywords: [
          "gst vs non gst", "gst", "non gst", "nongst", "difference", "alag", "workspace",
          "switch software", "settings", "first time", "copy", "sync settings", "logo", "shop logo",
          "bank", "upi", "prefix", "tagline", "pan"
        ],
        text: `GST Billing (Blue) aur Non-GST Billing (Green) dono bilkul alag workspace hain — alag party list, bill series, ledger aur settings.\n\nPehli baar kisi bhi ek mode ki Settings me Shop Name, Logo, Address, Phone aur Bank/UPI save karne par common details dusre mode me auto-copy ho jati hain! Uske baad future edits dono me alag-alag rehte hain.`,
        dos: [
          "Settings me 'Switch Software' se dono workspace me kabhi bhi switch karein.",
          "Apna Shop Logo PNG/JPG upload karein — app auto compress karke PDF par lagata hai."
        ],
        donts: [
          "Non-GST estimate bill ko GST Tax Invoice workspace me mix mat karein."
        ],
        topic: "Billing / Ledger"
      },
      {
        id: "bill_edit_discount",
        title: "Bill Banana, Edit, Discount (% / ₹) & Default 5% GST",
        keywords: [
          "bill", "invoice", "bill edit", "edit bill", "update bill", "new bill", "discount",
          "diconut", "disc", "5%", "gst %", "unit", "hsn", "qty", "rate", "bill kaise banaye",
          "purana bill", "change bill"
        ],
        text: `1. 'New Bill' me Party aur Items daalein.\n2. GST mode me har naye item par default 5% GST lagta hai (dropdown se 0/5/12/18/28% badal sakte hain).\n3. Discount '%'' ya '₹' toggle se lagayein (GST discount ke baad taxable amount par calculate hota hai).\n4. Unit dropdown se NOS/PCS/KG/MTR ya 'Other (Custom)' chunein.\n5. Purana bill badalne ke liye Bills History / Ledger me 'Edit' dabayein aur 'Update Bill' karein — same bill number update hoga.`,
        dos: [
          "Purane bill ko update karne ke liye hamesha 'Edit' -> 'Update Bill' use karein.",
          "Transport/Challan details chahiye toh GST New Bill me accordion kholein."
        ],
        donts: [
          "Edit karne ke liye purana bill delete karke naya bill mat banayein — numbering toot jayegi."
        ],
        topic: "Billing / Ledger"
      },
      {
        id: "payment_advance",
        title: "Payment Entry, Bill Adjustment & Advance Carry-Forward",
        keywords: [
          "advance", "adjust", "arjest", "adjustment", "udhar", "udhaar", "outstanding",
          "receive payment", "partial", "unpaid", "paid", "unadjusted", "50000", "ledger",
          "payment entry", "edit payment", "double"
        ],
        text: `'Receive Payment' me Party choose karein:\n• Agar bina bill tick kiye ₹50,000 save karein, toh wo 'Unadjusted (Advance)' bankar ledger me jama rehta hai.\n• Agli baar usi party ke 'Receive Payment' me 'Use Advance' tick karein (Amount Received 0 rakh sakte hain) — bill 'Paid' ho jayega aur bacha balance advance me hi rahega.\n• Purani payment row par 'Edit' / 'Adjust Bills' button se adjustment baad me bhi badal sakte hain.`,
        dos: [
          "'Auto-Adjust (Oldest First)' button se jaldi purane bills clear karein.",
          "Paid/Partial/Unpaid status auto calculate hota hai — double counting nahi hoti."
        ],
        donts: [
          "Purane advance se bill clear karte waqt naya cash amount dobara mat daalein."
        ],
        topic: "Billing / Ledger"
      },
      {
        id: "credit_debit_note",
        title: "Credit Note (CN) & Debit Note (DN) Kab Banaye?",
        keywords: [
          "credit note", "debit note", "cn", "dn", "sales return", "maal wapas", "return",
          "damaged", "rate difference", "freight", "extra charge", "post sale discount", "note"
        ],
        text: `• Credit Note (-) [Green]: Maal wapas aaye (Sales Return), damaged goods ho, ya bill ke baad extra discount dena ho -> Party ka udhaar KAM karta hai.\n• Debit Note (+) [Amber]: Rate kam lag gaya ho, ya extra freight/charge lagana ho -> Party ka udhaar BADHATA hai.\n\nBills screen me 'Credit / Debit Notes' tab ya kisi bhi bill card ke 'CN / DN' button se seedha Original Bill link karke banayein ('Copy Items from Bill' bhi milega).`,
        dos: [
          "Closed/shared invoice ke baad changes ke liye hamesha Credit Note ya Debit Note issue karein.",
          "Credit Note PDF me shop Bank/UPI QR nahi aata (customer ko pay nahi karna hota)."
        ],
        donts: [
          "Accounting close hone ke baad purane sent invoice ko overwrite mat karein."
        ],
        topic: "Billing / Ledger"
      },
      {
        id: "backup_restore",
        title: "Backup & Restore (Sheet Delete Recovery)",
        keywords: [
          "backup", "beackp", "bakup", "restore", "restor", "sheet", "delete", "deleted",
          "trash", "sheet missing", "recover", "recovery", "data loss", "json", "download backup",
          "data safe"
        ],
        text: `Launcher header (ya Settings) -> 'Backup & Restore' -> 'Download Backup File' (.json). Is ek file me aapki shop ka poora GST + Non-GST data (Parties, Bills, Payments, Notes, Settings & Logo) safe rehta hai.\n\nAgar Google Sheet galti se Delete/Trash ho jaye toh 'Restore From Backup' me apni .json file upload karein — nayi sheet auto bankar poora data recover ho jayega!`,
        dos: [
          "Hafte me ek baar .json backup file Google Drive, Phone Downloads ya WhatsApp par save rakhein."
        ],
        donts: [
          "Dusri shop ki backup file upload na karein — security lock reject kar dega."
        ],
        topic: "Backup / Recovery"
      },
      {
        id: "login_password_expired",
        title: "Login, Password & Expired / Blocked Account",
        keywords: [
          "login", "log in", "signin", "pasword", "password", "forgot", "bhool", "reset password",
          "expired", "khatam", "blocked", "block", "band", "unlock", "unauthorized", "open nahi"
        ],
        text: `Login screen par apna Username ya 10-digit Mobile Number + Password daal kar sign in karein.\n• Password bhool gaye? WhatsApp Support par Shop Name/ID bhej kar Admin se reset karwayein.\n• Account Expired? UPI QR se renew karke screenshot WhatsApp bhejein, phir 'Already Paid? Refresh Status' dabayein.\n• Account Blocked? WhatsApp Support se Admin se contact karein.`,
        dos: [
          "Login karte waqt username lowercase aur bina extra space ke dalein."
        ],
        donts: [
          "Password kisi unknown person ke saath share mat karein."
        ],
        showWhatsApp: true,
        topic: "Payment / Renewal"
      },
      {
        id: "app_install",
        title: "App Install Problem (Asli App Ki Tarah)",
        keywords: [
          "install", "instol", "instal", "app install", "home screen", "shortcut", "download app",
          "chrome", "safari", "iphone", "android", "pwa", "install button", "nahi aa raha"
        ],
        text: `• Android: Link ko seedha Google Chrome me kholein (WhatsApp/Instagram ke andar nahi) -> Login page par 'Install App' dabayein, ya Chrome ke 3 Dots (⋮) -> 'Install app' / 'Add to Home screen'.\n• iPhone: Safari me kholein -> Share icon -> 'Add to Home Screen'.\n• 'Install App' button sirf Login page par tabhi dikhta hai jab app pehle se install na ho.`,
        dos: [
          "Real app drawer icon ke liye hamesha Chrome (Android) ya Safari (iPhone) browser use karein."
        ],
        donts: [
          "WhatsApp ya Instagram ke in-app browser se install karne ki koshish mat karein."
        ],
        topic: "App Install / Bug"
      },
      {
        id: "pdf_logo_qr",
        title: "PDF Download, Shop Logo & UPI QR Help",
        keywords: [
          "pdf", "dulode", "download", "print", "a4", "blank pdf", "upi", "shop qr",
          "statement", "whatsapp share", "share", "invoice pdf"
        ],
        text: `Settings me apna Business Name, Logo, Bank Details aur UPI ID daal kar Save karein — har A4 Tax Invoice, Estimate, Debit Note aur Party Statement PDF par logo aur scannable UPI QR auto print hoga.\n\nPDF download na ho raha ho toh Chrome me pop-up / automatic downloads allow karein aur page refresh karein.`,
        dos: [
          "A4 print ya WhatsApp PDF share ke liye 'Download A4 PDF' dabayein.",
          "UPI ID sahi format me daalein (jaise name@okicici / 98xxxxxxxx@ybl)."
        ],
        donts: [
          "Logo bahut bhari mat rakhein — app auto compress karke 25KB se chhota kar deta hai."
        ],
        topic: "App Install / Bug"
      },
      {
        id: "common_errors",
        title: "Common Errors (Invalid mode, Server busy, Purani Design)",
        keywords: [
          "error", "invalid mode", "server busy", "session expired", "purani design", "old design",
          "cache", "refresh", "stuck", "loading", "bug", "kaam nahi", "nahi khul", "crash", "slow"
        ],
        text: `• Purani design dikh rahi ho / button kaam na kare: PC par 'Ctrl + Shift + R' dabayein, phone me browser tab band karke link dobara kholein.\n• 'Server busy' / slow response: Google Sheets 2 sec me free ho jata hai — thoda ruk kar Retry karein.\n• 'Session expired': Ek baar Logout karke dobara Login karein.`,
        dos: [
          "Kisi bhi update ke baad ek baar hard refresh zaroor karein.",
          "Issue persist kare toh neeche 'Direct Support / Problem Bhejein' se ticket bana dein."
        ],
        donts: [
          "Save karte waqt baar-baar double tap mat karein — duplicate entry ban sakti hai."
        ],
        topic: "App Install / Bug"
      },
      {
        id: "purchase_module",
        title: "Purchase Bill, Supplier Payment & Purchase Return",
        keywords: [
          "purchase", "purchases", "supplier", "vendor", "khareed", "kharid", "maal aaya",
          "pay supplier", "purchase return", "input gst", "itc", "payable", "supplier bill",
          "advance paid", "debit note purchase", "credit note purchase"
        ],
        text: `1. Supplier jodein: Parties -> 'Suppliers (Pay)' -> '+ Add Supplier'.\n2. Purchase Bill dalne ke liye Dashboard par '+ Purchase Bill' (ya New Bill -> 'Purchase Bill') kholein, Supplier Bill No dalein aur save karein.\n3. Payment dene ke liye 'Pay Supplier' kholein — bina bill tick kiye save karein toh 'Advance Paid' jama rehta hai; baad me 'Use Advance' tick karke bill clear karein.\n4. Maal wapas bhejne par 'Debit Note / Purchase Return (-)' banayein (payable kam hota hai). GST mode me Dashboard par Output vs Input GST summary bhi dikhta hai.`,
        dos: [
          "Vendor invoice match karne ke liye hamesha 'Supplier Bill No' bharein.",
          "Purane advance paid se bill adjust karte waqt Amount Paid 0 rakh sakte hain."
        ],
        donts: [
          "Sales aur Purchase parties ko ek dusre me mix mat karein."
        ],
        topic: "Billing / Ledger"
      },
      {
        id: "shop_category",
        title: "Apni dukaan ki category (Saree/Granite/Kirana) kaise set karein?",
        keywords: [
          "category", "shop category", "business category", "saree", "textile", "granite",
          "marble", "tiles", "sqft", "sq ft", "kirana", "grocery", "expiry", "batch", "mrp",
          "electronics", "mobile", "imei", "serial", "warranty", "hardware", "dukaan category", "design no"
        ],
        text: `1. Signup ke waqt 'Shop / Business Category' dropdown se apni category chunein (General, Saree/Textile, Granite/Marble/Tiles, Kirana/Grocery, Mobile/Electronics, Hardware).\n2. Baad me badalne ke liye Workspace -> Settings -> 'Business Profile' -> 'Shop / Business Category' select karein aur Save karein.\n3. 'Customize Category Features' se aap SQFT L×W Calculator, Design/Color/Cut, MRP/Batch/Expiry ya IMEI/Serial & Warranty individually ON/OFF kar sakte hain.`,
        dos: [
          "Granite/Tiles me Item card par 'L × W Calc' kholkar exact SQFT auto-calculate karein.",
          "Kirana me Batch & Expiry date daalne se 30 din pehle 'Expiring Soon' alert milta hai."
        ],
        donts: [
          "Faltu features ON mat rakhein — sirf apni dukaan ke liye zaroori options ON rakhein taaki billing fast rahe."
        ],
        topic: "Settings / Category"
      },
      {
        id: "damage_wastage_loss",
        title: "Damage / Wastage / Expired item ki entry kaise karein?",
        keywords: [
          "damage", "wastage", "expired", "expiry loss", "breakage", "toot", "kharab", "cutting loss",
          "theft", "shortage", "missing", "sample", "stock loss", "loss entry", "nuksan", "nuksaan"
        ],
        text: `1. Bills -> 'Stock' tab kholein (Settings me Inventory/Stock Tracking ON hona chahiye).\n2. '+ Add Item' ke bagal me red 'Damage / Wastage' button (ya kisi bhi item card par 'Loss') dabayein.\n3. Loss Type chunein (Damage, Wastage, Expired, Shortage/Theft ya Free Sample), Qty aur Unit Cost dalein — Estimated Loss Value aur updated stock turant dikhega.\n4. 'Save Loss & Deduct Stock' dabate hi stock minus ho jayega aur 'Damage / Wastage Log' me entry save hogi (jahan se PDF bhi download kar sakte hain).`,
        dos: [
          "Galti se entry ban jaye toh 'Damage / Wastage Log' me 'Delete & Restore Stock' dabayein."
        ],
        donts: [
          "Damage/Wastage ko Expenses me alag se mat daalein — yeh already Purchase cost me included hai (double count na ho)."
        ],
        topic: "Inventory / Loss"
      },
      {
        id: "expenses_jv",
        title: "Expenses (Kharcha) & Journal Voucher (JV)",
        keywords: [
          "expense", "expenses", "kharcha", "rent", "salary", "bijli", "electricity",
          "journal", "jv", "journal voucher", "double entry", "dr cr", "debit credit",
          "write off", "discount writeoff", "party transfer", "contra", "profit", "net profit", "p&l"
        ],
        text: `1. Expenses (Kharcha): Bills -> 'Expenses' -> '+ Add Expense'. Rent, Bijli, Salary, Transport wagairah record karein — Dashboard par Total Expenses aur Est. Net Profit auto calculate hoga.\n2. Journal Voucher (JV): Bills -> 'JV' -> '+ New JV'. Ye double-entry (Dr = Cr) adjustment ke liye hai:\n   • Party-to-Party Transfer: Dr Supplier / Cr Customer (bina cash ghumaye dono settle!).\n   • Discount / Write-off: Dr Expense / Cr Customer (chhota bacha udhaar maaf karne ke liye).`,
        dos: [
          "JV Save karne se pehle Total Debit = Total Credit ('Balanced ✓') check karein.",
          "Kharcha aur JV dono ke clean A4 PDF print/download kar sakte hain."
        ],
        donts: [
          "Normal Sale ya Purchase bill ki jagah JV mat banayein."
        ],
        topic: "Billing / Ledger"
      },
      {
        id: "delivery_challan",
        title: "Delivery Challan kaise nikale?",
        keywords: [
          "challan", "delivery challan", "chalan", "dispatch", "bilty", "lr no",
          "vehicle no", "tempo copy", "3 copy", "three copies", "without price", "qty only", "packages", "nag"
        ],
        text: `Kisi bhi Sale Bill par 'Challan' button dabayein (Bills History, Dashboard Recent Bills, Party Ledger, ya Bill Saved popup me).\n• Auto Challan No. (CH26-001 / CH-001), Transport, LR/Bilty, Vehicle No., Packages, Delivery Address bharein.\n• Price Toggle: Default OFF rehta hai ('Without Prices — Quantity Only' tempo/driver ke liye). ON karne par Rate & Declared Value aata hai.\n• Copy Label: Original, Duplicate, Triplicate, ya 'ALL 3 COPIES (3 Pages PDF)' ek saath download karein!`,
        dos: [
          "Dispatch details WhatsApp par bhejne ke liye 'Share Dispatch on WhatsApp' dabayein.",
          "Challan Prefix Settings modal me GST aur Non-GST ke liye alag set kar sakte hain."
        ],
        donts: [
          "Delivery Challan ko Tax Invoice ya Bank/UPI payment slip ke roop me use na karein."
        ],
        topic: "PDF / Dispatch"
      },
      {
        id: "inventory_stock",
        title: "Inventory / Stock kaise track karein?",
        keywords: [
          "inventory", "stock", "items", "product", "catalog", "sku", "barcode",
          "low stock", "out of stock", "opening stock", "adjust stock", "stock ledger",
          "stock report", "service", "goods", "stock value", "stock movement", "maal kitna bacha"
        ],
        text: `Bills -> 'Stock' tab (ya Dashboard -> 'Stock / Items') khol kar apna item catalog banayein:\n• Goods (Track Stock) vs Service (No Stock): Goods par Bills se stock (-), Purchases se stock (+), aur Return Notes ('Add/Deduct stock' tick) se stock auto-update hota hai.\n• Bill banate waqt item name box me type karte hi catalog dropdown khulega — tap karte hi Rate, Unit, HSN aur GST % auto-fill ho jayega!\n• Manual Adjust: kisi bhi item par 'Adjust' dabakar Stock In (+), Stock Out (-), ya Set Exact Count karein.\n• Low Stock Alert: Min level se kam hote hi Dashboard par amber/red badge dikhta hai.`,
        dos: [
          "GST aur Non-GST dono ka stock alag-alag rehta hai.",
          "Valuation aur summary ke liye 'Stock Report PDF' download karein."
        ],
        donts: [
          "Service items (labour/delivery charge) ke liye Goods mat chunein — unhe Service rakhein."
        ],
        topic: "Inventory / Stock"
      },
      {
        id: "catalog_no_stock",
        title: "Bina stock track kiye item list kaise rakhein?",
        keywords: [
          "bina stock", "without stock", "catalog only", "rate list", "track inventory",
          "track stock", "off stock", "disable stock", "stock off", "item list only"
        ],
        text: `Agar aap sirf Item Name, Rate, Unit, HSN aur GST % save karna chahte hain (bina quantity track kiye):\n• Puri shop ke liye: Settings -> 'Enable Inventory / Stock Tracking' ko OFF ('No') kar dein. Tab 'Stock' tab 'Items' ban jayega aur saare low-stock alerts hide ho jayenge — bill par auto-fill chalta rahega!\n• Kisi ek item ke liye: Item Edit/Add me 'Track Stock Quantity for this item' uncheck karein (us par 'Catalog Only' badge dikhega).`,
        dos: [
          "GST aur Non-GST me ye setting alag-alag set hoti hai."
        ],
        donts: [
          "Auto-fill ke liye items delete mat karein — sirf Track Stock OFF karein."
        ],
        topic: "Inventory / Stock"
      },
      {
        id: "send_to_ca",
        title: "CA ko GST data kaise bhejein?",
        keywords: [
          "ca", "send to ca", "chartered accountant", "gstr", "gstr 1", "gstr 2b", "gstr 3b",
          "gst filing", "gst return", "excel", "xlsx", "hsn summary", "ca ko bheje", "ca data"
        ],
        text: `GST Workspace Dashboard -> 'Send to CA' (ya GST Settings -> 'CA / GST Filing Export') kholein:\n• Period chunein (default: Last Month) aur sirf wahi sections tick karein jo CA ne maange hain.\n• 'Download CA Excel (.xlsx)' ya 'Download CA Summary PDF' dabayein.\n• 'Send Summary on WhatsApp' se summary bhej kar downloaded Excel/PDF attach kar dein.\n• Privacy guarantee: Non-GST bills, passwords, stock logs, bank/UPI details & shop logo kabhi export nahi hote!`,
        dos: [
          "GSTR filing se pehle figures ko GSTR-2B portal se verify kar lein."
        ],
        donts: [
          "Apna Google Sheet link ya full .json Backup file CA ko kabhi mat bhejein!"
        ],
        topic: "GST Filing / CA"
      }
    ];
  }

  function levenshtein(a, b) {
    const m = a.length;
    const n = b.length;
    if (Math.abs(m - n) > 2) return 99;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
      }
    }
    return dp[m][n];
  }

  function matchFaq(queryText) {
    const q = String(queryText || "")
      .toLowerCase()
      .replace(/[^a-z0-9%\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!q) return null;

    const cfg = getPlatformConfig();
    const faqs = buildFaqTopics(cfg);
    const tokens = q.split(" ").filter((t) => t.length >= 2);

    let best = null;
    let bestScore = 0;

    for (const faq of faqs) {
      let score = 0;
      for (const kw of faq.keywords) {
        if (q.includes(kw)) {
          score += kw.includes(" ") ? 10 : kw.length >= 5 ? 6 : 4;
        } else if (kw.length >= 4 && !kw.includes(" ")) {
          for (const tk of tokens) {
            if (tk.length >= 4 && levenshtein(tk, kw) <= 1) {
              score += 5;
              break;
            }
          }
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = faq;
      }
    }
    return bestScore >= 4 ? best : null;
  }

  /* ---------------------------------------------------------
     DOM CONSTRUCTION & CHAT RENDERING
     --------------------------------------------------------- */
  function getChipsForContext() {
    const cfg = getPlatformConfig();
    const trialDays = Math.max(0, Number(cfg.TrialDays) || 7);
    if (isLoggedIn()) {
      return [
        { label: "Bill kaise banaye / Edit karein?", faqId: "bill_edit_discount" },
        { label: "Payment Adjustment & Advance", faqId: "payment_advance" },
        { label: "Credit / Debit Note kab banaye?", faqId: "credit_debit_note" },
        { label: "Purchase Bill & Supplier Pay", faqId: "purchase_module" },
        { label: "Expenses & Journal (JV)", faqId: "expenses_jv" },
        { label: "Delivery Challan kaise nikale?", faqId: "delivery_challan" },
        { label: "Inventory / Stock help", faqId: "inventory_stock" },
        { label: "Bina stock item list", faqId: "catalog_no_stock" },
        { label: "CA ko GST data kaise bhejein?", faqId: "send_to_ca" },
        { label: "Settings & Shop Logo", faqId: "gst_vs_nongst" },
        { label: "Backup & Restore", faqId: "backup_restore" },
        { label: "Sheet Delete ho gayi", faqId: "backup_restore" },
        { label: "App Install / PDF help", faqId: "pdf_logo_qr" },
        { label: "WhatsApp Support", action: "whatsapp" }
      ];
    }
    return [
      { label: `${trialDays}-Day Free Trial kaise lein?`, faqId: "trial_signup" },
      { label: "Plans & Pricing", faqId: "pricing_paid" },
      { label: "App Install nahi ho raha", faqId: "app_install" },
      { label: "Login / Password problem", faqId: "login_password_expired" },
      { label: "GST vs Non-GST kya hai?", faqId: "gst_vs_nongst" },
      { label: "Payment / Activation help", faqId: "pricing_paid" },
      { label: "WhatsApp Support", action: "whatsapp" }
    ];
  }

  function ensureDom() {
    if (document.getElementById("lbaChatBtn")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "lbaChatBtn";
    btn.setAttribute("aria-label", "Open Support Helper");
    btn.innerHTML = `
      <span class="lba-btn-dot" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
      </span>
      <span>Help</span>
    `;

    const panel = document.createElement("section");
    panel.id = "lbaChatPanel";
    panel.className = "hidden";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Support & Onboarding Helper");
    panel.innerHTML = `
      <header class="lba-head">
        <div class="lba-head-left">
          <img id="lbaChatLogo" src="./icon-192.png" alt="Logo" class="lba-head-logo" />
          <div style="min-width:0;">
            <div class="lba-head-title" id="lbaChatTitle">Lakhdatar Helper</div>
            <div class="lba-head-sub"><span class="lba-online-dot"></span>Instant Hinglish Support</div>
          </div>
        </div>
        <button type="button" class="lba-close-btn" id="lbaChatClose" aria-label="Close chat">&times;</button>
      </header>
      <div class="lba-body" id="lbaChatBody"></div>
      <form class="lba-foot-input" id="lbaChatForm" autocomplete="off">
        <input id="lbaChatInput" type="text" placeholder="Apna sawaal likhein (Hinglish/English)..." aria-label="Ask a question" />
        <button type="submit" class="lba-send-btn">Send</button>
      </form>
      <div class="lba-foot-link-bar">
        <button type="button" class="lba-direct-link" id="lbaDirectTicketBtn">Direct Support / Problem Bhejein</button>
        <button type="button" class="lba-reset-link" id="lbaResetChatBtn">Reset</button>
      </div>
    `;

    document.body.appendChild(btn);
    document.body.appendChild(panel);

    btn.addEventListener("click", () => {
      if (state.isOpen) close();
      else open();
    });
    panel.querySelector("#lbaChatClose").addEventListener("click", close);
    panel.querySelector("#lbaDirectTicketBtn").addEventListener("click", () => {
      appendTicketForm("", "Other");
    });
    panel.querySelector("#lbaResetChatBtn").addEventListener("click", () => {
      renderWelcome();
    });
    panel.querySelector("#lbaChatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = panel.querySelector("#lbaChatInput");
      const text = inp.value.trim();
      if (!text) return;
      inp.value = "";
      handleUserQuery(text);
    });

    applyThemeVars();
  }

  function scrollBottom() {
    const body = document.getElementById("lbaChatBody");
    if (body) body.scrollTop = body.scrollHeight;
  }

  function appendUserBubble(text) {
    const body = document.getElementById("lbaChatBody");
    if (!body) return;
    const div = document.createElement("div");
    div.className = "lba-msg lba-msg-user";
    div.textContent = text;
    body.appendChild(div);
    scrollBottom();
  }

  function appendBotFaq(faq) {
    const body = document.getElementById("lbaChatBody");
    if (!body) return;
    const cfg = getPlatformConfig();
    const user = getAuthUser() || {};
    const waText = `Hello ${cfg.PlatformName} Support, mujhe "${faq.title}" ke baare me help chahiye.${user.shopId ? `\nShop ID: ${user.shopId}` : ""}`;

    const div = document.createElement("div");
    div.className = "lba-msg lba-msg-bot";
    div.innerHTML = `
      <div class="lba-msg-title">${esc(faq.title)}</div>
      <div class="lba-msg-text">${esc(faq.text).replace(/\n/g, "<br/>")}</div>
      ${
        faq.dos && faq.dos.length
          ? `<div class="lba-box lba-box-do"><strong>Kya Karein</strong><ul>${faq.dos.map((d) => `<li>${esc(d)}</li>`).join("")}</ul></div>`
          : ""
      }
      ${
        faq.donts && faq.donts.length
          ? `<div class="lba-box lba-box-dont"><strong>Kya Na Karein</strong><ul>${faq.donts.map((d) => `<li>${esc(d)}</li>`).join("")}</ul></div>`
          : ""
      }
      <div class="lba-action-row">
        <a href="${esc(buildWhatsAppLink(waText))}" target="_blank" rel="noopener noreferrer" class="lba-act-btn wa">Open WhatsApp</a>
        <button type="button" class="lba-act-btn" data-lba-open-ticket="${esc(faq.topic || "Other")}">Create Ticket</button>
      </div>
    `;
    div.querySelector("[data-lba-open-ticket]").addEventListener("click", (e) => {
      appendTicketForm("", e.currentTarget.dataset.lbaOpenTicket);
    });
    body.appendChild(div);
    scrollBottom();
  }

  function appendTicketForm(prefillMsg, prefillTopic) {
    const body = document.getElementById("lbaChatBody");
    if (!body) return;
    const user = getAuthUser() || {};
    const cfg = getPlatformConfig();

    const card = document.createElement("div");
    card.className = "lba-ticket-card";
    const defaultName = user.ownerName || user.shopName || "";
    const defaultPhone = String(user.phone || "").replace(/\D/g, "").slice(-10);

    card.innerHTML = `
      <h4>Direct Support Request</h4>
      <div class="lba-tfield">
        <label>Aapka Naam *</label>
        <input type="text" class="lba-tk-name" value="${esc(defaultName)}" placeholder="e.g. Rajesh Kumar" />
      </div>
      <div class="lba-tfield">
        <label>10-Digit Mobile Number *</label>
        <input type="tel" class="lba-tk-phone" inputmode="numeric" maxlength="10" value="${esc(defaultPhone)}" placeholder="9876543210" />
      </div>
      <div class="lba-tfield">
        <label>Topic</label>
        <select class="lba-tk-topic">
          ${TOPICS.map((t) => `<option value="${esc(t)}" ${t === prefillTopic ? "selected" : ""}>${esc(t)}</option>`).join("")}
        </select>
      </div>
      <div class="lba-tfield">
        <label>Problem / Message *</label>
        <textarea class="lba-tk-msg" placeholder="Apni problem detail me likhein...">${esc(prefillMsg || "")}</textarea>
      </div>
      <div class="lba-ticket-err hidden"></div>
      <button type="button" class="lba-act-btn primary lba-tk-submit" style="width:100%;padding:10px;">Send Help Request</button>
    `;

    const submitBtn = card.querySelector(".lba-tk-submit");
    const errEl = card.querySelector(".lba-ticket-err");

    submitBtn.addEventListener("click", async () => {
      if (state.submitting) return;
      errEl.classList.add("hidden");
      const name = card.querySelector(".lba-tk-name").value.trim();
      const phone = card.querySelector(".lba-tk-phone").value.replace(/\D/g, "");
      const topic = card.querySelector(".lba-tk-topic").value;
      const message = card.querySelector(".lba-tk-msg").value.trim();

      if (!name) {
        errEl.textContent = "Kripya apna naam likhein.";
        errEl.classList.remove("hidden");
        return;
      }
      if (phone.length !== 10) {
        errEl.textContent = "Kripya sahi 10-digit mobile number dalein.";
        errEl.classList.remove("hidden");
        return;
      }
      if (!message) {
        errEl.textContent = "Kripya apni problem likhein.";
        errEl.classList.remove("hidden");
        return;
      }

      state.submitting = true;
      submitBtn.disabled = true;
      submitBtn.textContent = "Sending...";

      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 20000) : null;
      try {
        const res = await fetch(getApiUrl(), {
          method: "POST",
          redirect: "follow",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            token: getAuthToken() || "",
            action: "submitSupportQuery",
            data: { name, phone, topic, message }
          }),
          ...(ctrl ? { signal: ctrl.signal } : {})
        });
        if (timer) clearTimeout(timer);
        const json = await res.json();
        if (!json || json.status !== "success") {
          throw new Error((json && (json.message || json.error)) || "Request save nahi hui. WhatsApp par send karein.");
        }

        const ticketId = String(
          json.ticketId || json.TicketID || (json.data && (json.data.ticketId || json.data.TicketID)) || `TKT-${Date.now().toString().slice(-5)}`
        );
        const shopIdPart = user.shopId ? `\nShop ID: ${user.shopId}` : "";
        const waMsg = `Hello ${cfg.PlatformName} Support,\nTicket ID: *${ticketId}*\nName: ${name}\nPhone: ${phone}${shopIdPart}\nTopic: ${topic}\nProblem: ${message}`;

        card.innerHTML = `
          <div class="lba-ticket-ok">
            <div><strong>Request mil gayi! Ticket ID: ${esc(ticketId)}</strong></div>
            <div>Jaldi reply ke liye neeche green button se WhatsApp par bhej dein.</div>
            <a href="${esc(buildWhatsAppLink(waMsg))}" target="_blank" rel="noopener noreferrer" class="lba-act-btn wa" style="width:100%;padding:10px;box-sizing:border-box;">Send on WhatsApp</a>
          </div>
        `;
        scrollBottom();
      } catch (err) {
        const shopIdPart = user.shopId ? `\nShop ID: ${user.shopId}` : "";
        const waMsg = `Hello ${cfg.PlatformName} Support,\nName: ${name}\nPhone: ${phone}${shopIdPart}\nTopic: ${topic}\nProblem: ${message}`;
        const msg =
          err && err.name === "AbortError"
            ? "Request timeout ho gaya. Neeche WhatsApp button se direct bhej dein."
            : (err && err.message) || "Network issue.";
        errEl.innerHTML = `${esc(msg)} <a href="${esc(buildWhatsAppLink(waMsg))}" target="_blank" rel="noopener noreferrer" style="color:#15803D;font-weight:800;">WhatsApp par bhejein &rarr;</a>`;
        errEl.classList.remove("hidden");
        submitBtn.disabled = false;
        submitBtn.textContent = "Send Help Request";
      } finally {
        if (timer) clearTimeout(timer);
        state.submitting = false;
      }
    });

    body.appendChild(card);
    scrollBottom();
  }

  function renderWelcome() {
    const body = document.getElementById("lbaChatBody");
    if (!body) return;
    applyThemeVars();
    const cfg = getPlatformConfig();
    const logged = isLoggedIn();
    state.lastAuthState = logged;

    body.innerHTML = "";

    const welcome = document.createElement("div");
    welcome.className = "lba-msg lba-msg-bot";
    welcome.textContent = `Namaste! Main ${cfg.PlatformName} Helper hoon. Naya account banana ho ya koi dikkat aa rahi ho — neeche button dabayein ya apna sawaal likhein.`;
    body.appendChild(welcome);

    const chipsWrap = document.createElement("div");
    chipsWrap.className = "lba-chips";
    const faqs = buildFaqTopics(cfg);

    getChipsForContext().forEach((chip) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "lba-chip";
      b.textContent = chip.label;
      b.addEventListener("click", () => {
        if (chip.action === "whatsapp") {
          appendUserBubble("WhatsApp Support");
          const u = getAuthUser() || {};
          const waMsg = `Hello ${cfg.PlatformName} Support, mujhe madad chahiye.${u.shopId ? `\nShop ID: ${u.shopId}` : ""}`;
          const div = document.createElement("div");
          div.className = "lba-msg lba-msg-bot";
          div.innerHTML = `
            <div class="lba-msg-text">Direct Admin team se baat karne ke liye neeche green button dabayein:</div>
            <div class="lba-action-row">
              <a href="${esc(buildWhatsAppLink(waMsg))}" target="_blank" rel="noopener noreferrer" class="lba-act-btn wa">Open WhatsApp Support</a>
              <button type="button" class="lba-act-btn" id="lbaWaFallbackTk">Create Ticket</button>
            </div>
          `;
          div.querySelector("#lbaWaFallbackTk").addEventListener("click", () => appendTicketForm("", "Other"));
          body.appendChild(div);
          scrollBottom();
          return;
        }
        appendUserBubble(chip.label);
        const found = faqs.find((f) => f.id === chip.faqId);
        if (found) appendBotFaq(found);
      });
      chipsWrap.appendChild(b);
    });
    body.appendChild(chipsWrap);
    scrollBottom();
  }

  function handleUserQuery(text) {
    appendUserBubble(text);
    const faq = matchFaq(text);
    if (faq) {
      appendBotFaq(faq);
      return;
    }
    const body = document.getElementById("lbaChatBody");
    if (body) {
      const msg = document.createElement("div");
      msg.className = "lba-msg lba-msg-bot";
      msg.innerHTML = `<div class="lba-msg-text" style="margin:0;">Maaf kijiye, mujhe exact jawaab nahi mila. Neeche form bhar kar direct support request bhej dein — hum jaldi reply karenge!</div>`;
      body.appendChild(msg);
    }
    appendTicketForm(text, "Other");
  }

  function open() {
    if (isAdmin()) return;
    ensureDom();
    applyThemeVars();
    const logged = isLoggedIn();
    if (!state.initialized || state.lastAuthState !== logged) {
      renderWelcome();
      state.initialized = true;
    }
    state.isOpen = true;
    document.getElementById("lbaChatPanel").classList.remove("hidden");
    scrollBottom();
  }

  function close() {
    state.isOpen = false;
    const panel = document.getElementById("lbaChatPanel");
    if (panel) panel.classList.add("hidden");
  }

  function syncContext() {
    try {
      ensureDom();
      applyThemeVars();
      const btn = document.getElementById("lbaChatBtn");
      const panel = document.getElementById("lbaChatPanel");
      if (isAdmin()) {
        if (btn) btn.classList.add("hidden");
        if (panel) panel.classList.add("hidden");
        state.isOpen = false;
        return;
      }
      if (btn) btn.classList.remove("hidden");
      const logged = isLoggedIn();
      if (state.initialized && state.lastAuthState !== logged) {
        renderWelcome();
      }
    } catch (_e) {}
  }

  function boot() {
    try {
      ensureDom();
      syncContext();
    } catch (_e) {}
  }

  try {
    global.LbaChatbot = { open, close, syncContext, matchFaq, buildFaqTopics };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot);
    } else {
      boot();
    }
  } catch (_e) {}
})(window);
