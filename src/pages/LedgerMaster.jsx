// src/pages/LedgerMaster.jsx
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import ReactDOM from "react-dom";
import axios from "axios";
import { Search, MoreVertical, X } from "lucide-react";
import { useUser } from "../Context/UserContext";
import { API_CREDENTIALS } from "../config/api";

/** Debug toggle */
const DEBUG = process.env.NODE_ENV !== "production";

/** Shared Axios instance for JSON APIs via Vite proxy (/api/*). */
const api = axios.create({ headers: { "Content-Type": "application/json" } });

/* Field helpers */
const PERCENT_FIELDS = ["commission_per", "igst_per", "sgst_per", "cgst_per", "tcs_per", "tds_per"];
const NUMBER_FIELDS = new Set([
  "group_id",
  "account_grp_id",
  "account_subgrp_id",
  "designation_id",
  "commission_per",
  "igst_per",
  "sgst_per",
  "cgst_per",
  "tcs_per",
  "tds_per",
  "service_fee",
  "opening_balance",
  "displayIndex",
]);
const INTEGER_FIELDS = new Set(["group_id", "account_grp_id", "account_subgrp_id", "designation_id", "displayIndex"]);
const DECIMAL_FIELDS = new Set([...NUMBER_FIELDS].filter((field) => !INTEGER_FIELDS.has(field)));

const snapshotForm = (obj) => JSON.parse(JSON.stringify(obj));

/* -----------------------------------------------------------------------------
 * PortalMenu (like RoomType/Floor) — with dark mode
 * ---------------------------------------------------------------------------*/
function PortalMenu({ anchorRect, children, width = 136, onClose }) {
  if (!anchorRect) return null;

  const PAD = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = Math.min(anchorRect.right - width, vw - width - PAD);
  let top = Math.min(anchorRect.bottom + 6, vh - 120 - PAD);
  left = Math.max(left, PAD);
  top = Math.max(top, PAD);

  const node = (
    <div
      data-portal-menu="ledger"
      className="fixed z-[100000] rounded-lg shadow-2xl border bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700"
      style={{ left, top, width }}
      role="menu"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose?.();
        e.stopPropagation();
      }}
    >
      {children}
    </div>
  );
  return ReactDOM.createPortal(node, document.body);
}

/* -----------------------------------------------------------------------------
 * Ledger Master Page
 * ---------------------------------------------------------------------------*/
export default function LedgerMaster() {
  const { user } = useUser();

  /* --------------------------- Layout / Sidebar sync --------------------------- */
  useEffect(() => {
    const root = document.documentElement;
    const el = document.querySelector("[data-app-sidebar]");

    if (!el) {
      root.style.setProperty("--sidebar-w", "0px");
      return;
    }

    const setWidth = () =>
      root.style.setProperty("--sidebar-w", `${el.getBoundingClientRect().width || 0}px`);

    setWidth();
    const ro = new ResizeObserver(setWidth);
    ro.observe(el);
    window.addEventListener("resize", setWidth);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", setWidth);
    };
  }, []);

  /* ------------------------------- UI State ---------------------------------- */
  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState(null); // ledger_id when editing
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [menuAnchorRect, setMenuAnchorRect] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");

  const [ledgers, setLedgers] = useState([]);
  const [deletedLedgers, setDeletedLedgers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingDeleted, setLoadingDeleted] = useState(false);

  const [errors, setErrors] = useState({});
  const [toast, setToast] = useState(null);
  const [viewDeleted, setViewDeleted] = useState(false);

  const initialFormRef = useRef(snapshotForm({}));
  const [unsavedConfirm, setUnsavedConfirm] = useState(false);

  const [confirm, setConfirm] = useState({ open: false, id: null, name: "" });

  const [clientIp, setClientIp] = useState("");

  const initialForm = {
    legal_name: "",
    gst_no: "",
    group_id: "",
    address: "",
    email_id: "",
    opening_balance: "",
    opening_date: "",
    payment_term: "",
    account_grp_id: "",
    account_subgrp_id: "",
    pan_no: "",
    bank_acc_no: "",
    bank_name: "",
    ifsc_code: "",
    joining_date: "",
    cr_dr: "CR",
    designation_id: "",
    commission_per: "",
    igst_per: "",
    sgst_per: "",
    cgst_per: "",
    tcs_per: "",
    tds_per: "",
    service_fee: "",
    displayIndex: "",
  };

  const [formData, setFormData] = useState(() => {
    const blank = snapshotForm(initialForm);
    initialFormRef.current = snapshotForm(blank);
    return blank;
  });

  const ACTION_FLAG = Object.freeze({ SAVE: 1, UPDATE: 2, DELETE: 3, ACTIVE: 4 });

  /* ------------------------------ Helpers ------------------------------------ */
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 6000);
  };

  const isDirty = useMemo(() => {
    if (!formVisible) return false;
    const initial = initialFormRef.current;
    if (!initial) return false;
    return JSON.stringify(initial) !== JSON.stringify(formData);
  }, [formVisible, formData]);

  function getClientMeta() {
    const ua = navigator.userAgent;
    let FromDevice = "PC";
    if (/Mobi|Android/i.test(ua)) FromDevice = "Mobile";
    else if (/Tablet|iPad/i.test(ua)) FromDevice = "Tablet";

    let NetworkType = "WiFi";
    if (navigator.connection?.effectiveType) {
      const t = navigator.connection.effectiveType;
      if (t.includes("wifi")) NetworkType = "WiFi";
      else if (["2g", "3g", "4g", "5g"].includes(t)) NetworkType = "MobileData";
      else NetworkType = "LAN";
    }
    const ClientIp = clientIp || "";
    return { FromDevice, NetworkType, ClientIp };
  }

  function getSessionIds() {
    const HotelId = Number(user?.hotelId);
    const UserId = user?.id ?? user?.userId ?? user?.username ?? 0;
    return { HotelId, UserId };
  }

  // Fetch public IP (best-effort)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r1 = await fetch("https://api.ipify.org?format=json", { cache: "no-store" });
        if (r1.ok) {
          const j = await r1.json();
          if (!cancelled && j?.ip) {
            setClientIp(j.ip);
            return;
          }
        }
      } catch {}
      try {
        const r2 = await fetch("https://ifconfig.me/ip", { cache: "no-store" });
        if (r2.ok) {
          const t = (await r2.text()).trim();
          if (!cancelled && t) {
            setClientIp(t);
            return;
          }
        }
      } catch {}
      if (!cancelled) setClientIp("");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /* ----------------------------- Load ledgers -------------------------------- */
  const mapRecord = (r) => ({
    id: r?.ledger_id ?? null,
    legal_name: r?.legal_name ?? "",
    gst_no: r?.gst_no ?? "",
    group_id: r?.group_id ?? "",
    address: r?.address ?? "",
    email_id: r?.email_id ?? "",
    opening_balance: r?.opening_balance ?? "",
    opening_date: r?.opening_date ?? "",
    payment_term: r?.payment_term ?? "",
    account_grp_id: r?.account_grp_id ?? "",
    account_subgrp_id: r?.account_subgrp_id ?? "",
    pan_no: r?.pan_no ?? "",
    bank_acc_no: r?.bank_acc_no ?? "",
    bank_name: r?.bank_name ?? "",
    ifsc_code: r?.ifsc_code ?? "",
    joining_date: r?.joining_date ?? "",
    cr_dr: r?.cr_dr ?? "CR",
    designation_id: r?.designation_id ?? "",
    commission_per: r?.commission_per ?? "",
    igst_per: r?.igst_per ?? "",
    sgst_per: r?.sgst_per ?? "",
    cgst_per: r?.cgst_per ?? "",
    tcs_per: r?.tcs_per ?? "",
    tds_per: r?.tds_per ?? "",
    service_fee: r?.service_fee ?? "",
    displayIndex: r?.DisplayIndex ?? r?.displayIndex ?? "",
    _ledger_name: r?.ledger_name ?? r?.legal_name ?? "",
  });

  const sortLedgers = (arr) => {
    return [...arr].sort((a, b) => {
      const ai = Number(a.displayIndex) || 0;
      const bi = Number(b.displayIndex) || 0;
      if (ai !== bi) return ai - bi;
      return String(a.legal_name).localeCompare(String(b.legal_name));
    });
  };

  const loadLedgers = useCallback(
    async (onlyActive /* 1 active, 0 deleted */) => {
      try {
        if (onlyActive === 1) setLoading(true);
        else setLoadingDeleted(true);

        const { FromDevice, NetworkType, ClientIp } = getClientMeta();
        const { HotelId, UserId } = getSessionIds();

        const body = {
          ApiUser: API_CREDENTIALS.ApiUser,
          ApiPass: API_CREDENTIALS.ApiPass,
          HotelId,
          OnlyActive: onlyActive,
          FromDevice,
          NetworkType,
          ClientIp,
          CreatedBy: UserId,
        };

        const res = await api.post("/api/get_ledger_list.php", body);
        const list = (res?.data?.result || []).map(mapRecord);
        const sorted = sortLedgers(list);

        if (onlyActive === 1) setLedgers(sorted);
        else setDeletedLedgers(sorted);
      } catch (err) {
        if (DEBUG) {
          console.error("GetLedgerList API error:", err?.response?.data || err);
        }
        showToast("Could not load ledgers (check API/proxy).");
      } finally {
        if (onlyActive === 1) setLoading(false);
        else setLoadingDeleted(false);
      }
    },
    [user, clientIp]
  );

  useEffect(() => {
    if (user) loadLedgers(1);
  }, [user, loadLedgers]);

  useEffect(() => {
    if (!user) return;
    if (viewDeleted) loadLedgers(0);
  }, [user, viewDeleted, loadLedgers]);

  /* --------------------- Modal scroll lock (UX nicety) ----------------------- */
  useEffect(() => {
    if (!formVisible) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [formVisible]);

  /* ---------------------- Open Create / Prefill DisplayIndex ----------------- */
  const openNewModal = async () => {
    setEditingId(null);
    const init = snapshotForm(initialForm);

    const maxIndex = Math.max(0, ...ledgers.map((l) => Number(l.displayIndex) || 0));
    init.displayIndex = String(maxIndex + 1);

    setFormData(init);
    initialFormRef.current = snapshotForm(init);
    setErrors({});
    setFormVisible(true);
  };

  /* ----------------------------- Open Edit ----------------------------------- */
  const EditData = (id) => {
    const r = (viewDeleted ? deletedLedgers : ledgers).find((x) => String(x.id) === String(id));
    if (!r) return showToast("Record not found");

    const init = snapshotForm(initialForm);
    Object.keys(initialForm).forEach((k) => {
      init[k] = r[k] ?? initialForm[k];
    });

    setEditingId(r.id);
    setFormData(init);
    initialFormRef.current = snapshotForm(init);
    setErrors({});
    setFormVisible(true);
  };

  /* ----------------------- Modal close handlers ------------------------------ */
  const actuallyCloseModal = useCallback(() => {
    const blank = snapshotForm(initialForm);
    setFormVisible(false);
    setEditingId(null);
    setErrors({});
    setUnsavedConfirm(false);
    setFormData(blank);
    initialFormRef.current = snapshotForm(blank);
  }, []);

  const requestCloseModal = useCallback(() => {
    if (isDirty) setUnsavedConfirm(true);
    else actuallyCloseModal();
  }, [isDirty, actuallyCloseModal]);

  // Autofocus first input
  const firstInputRef = useRef(null);
  useEffect(() => {
    if (formVisible) setTimeout(() => firstInputRef.current?.focus(), 60);
  }, [formVisible]);

  /* ---------------------------- Validation ----------------------------------- */
  const isNonNegNumber = (v) => {
    if (v === "" || v === null || v === undefined) return false;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0;
  };

  const isIntStr = (v) => /^\d+$/.test(String(v || ""));
  const isEmail = (s) =>
    !s || /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(String(s).trim());
  const isGST = (s) =>
    !s || /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(s).trim().toUpperCase());
  const isPAN = (s) => !s || /^[A-Z]{5}\d{4}[A-Z]$/.test(String(s).trim().toUpperCase());
  const isIFSC = (s) => !s || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(s).trim().toUpperCase());
  const isDate = (s) => !s || !Number.isNaN(Date.parse(s));


  const validateForm = () => {
    const e = {};

    for (const k of REQUIRED_FIELDS) {
      const v = formData[k];
      if (String(v ?? "").trim() === "") e[k] = "Required";
    }

    if (!e.email_id && !isEmail(formData.email_id)) e.email_id = "Invalid email";
    if (!e.gst_no && !isGST(formData.gst_no)) e.gst_no = "Invalid GSTIN";
    if (!e.pan_no && !isPAN(formData.pan_no)) e.pan_no = "Invalid PAN";
    if (!e.ifsc_code && !isIFSC(formData.ifsc_code)) e.ifsc_code = "Invalid IFSC";

    if (!e.opening_date && !isDate(formData.opening_date)) e.opening_date = "Invalid date";
    if (!e.joining_date && !isDate(formData.joining_date)) e.joining_date = "Invalid date";

    NUMBER_FIELDS.forEach((k) => {
      if (e[k]) return;
      const raw = formData[k];
      if (String(raw ?? "").trim() === "") return;
      if (!isNonNegNumber(raw)) e[k] = "Must be a non-negative number";
    });

    ["group_id", "account_grp_id", "account_subgrp_id", "designation_id", "displayIndex"].forEach(
      (k) => {
        if (e[k]) return;
        if (String(formData[k] ?? "").trim() === "") return;
        if (!isIntStr(formData[k])) e[k] = "Must be an integer";
      }
    );

    PERCENT_FIELDS.forEach((k) => {
      if (e[k]) return;
      const v = formData[k];
      if (String(v ?? "").trim() === "") return;
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 100) e[k] = "Must be between 0 and 100";
    });

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  /* ---------------------------- Form handlers -------------------------------- */
  const clearFieldError = (name) => {
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const { [name]: _ignore, ...rest } = prev;
      return rest;
    });
  };

  const handleInputChange = (e) => {
    const { name } = e.target;
    let { value } = e.target;

    if (["email_id", "gst_no", "pan_no", "ifsc_code"].includes(name)) value = value.trim();
    if (["gst_no", "pan_no", "ifsc_code", "cr_dr"].includes(name)) value = value.toUpperCase();

    if (INTEGER_FIELDS.has(name)) {
      value = value.replace(/[^\d]/g, "");
    } else if (DECIMAL_FIELDS.has(name)) {
      value = value.replace(/[^0-9.]/g, "");
      const [head, ...rest] = value.split(".");
      if (rest.length > 0) value = `${head}.${rest.join("")}`;
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
    clearFieldError(name);
  };

  const handleKeyDownInput = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const form = e.target.form;
    if (!form) return;
    const elements = Array.from(form.elements).filter((el) => !el.disabled && el.type !== "hidden");
    const idx = elements.indexOf(e.target);
    if (idx >= 0 && idx < elements.length - 1) elements[idx + 1].focus();
  };

  /* ---------------------------- Save/Update/Delete --------------------------- */
  const isCreateMode = editingId === null;

  async function SaveData(flag, targetId = null) {
    try {
      if (flag !== ACTION_FLAG.DELETE && flag !== ACTION_FLAG.ACTIVE) {
        const ok = validateForm(flag);
        if (!ok) return showToast("Fix validation errors first");
      }

      const { FromDevice, NetworkType, ClientIp } = getClientMeta();
      const { HotelId, UserId } = getSessionIds();

      const base = {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        action_flag: flag,
        FromDevice,
        NetworkType,
        ClientIp,
      };

      if (flag === ACTION_FLAG.SAVE) base.CreatedBy = UserId;
      if (flag === ACTION_FLAG.UPDATE) base.ModifiedBy = UserId;
      if (flag === ACTION_FLAG.DELETE) base.DeletedBy = UserId;
      if (flag === ACTION_FLAG.ACTIVE) base.ModifiedBy = UserId;

      if (flag === ACTION_FLAG.UPDATE || flag === ACTION_FLAG.DELETE || flag === ACTION_FLAG.ACTIVE) {
        const idToSend = targetId ?? editingId;
        if (idToSend == null) return showToast("Missing record id");
        base.ledger_id = idToSend;
      }

      if (flag === ACTION_FLAG.SAVE || flag === ACTION_FLAG.UPDATE) {
        Object.assign(base, {
          ledger_name: formData.legal_name,
          ledger_type_id: 0,
          mobile_no: "",

          legal_name: formData.legal_name,
          gst_no: formData.gst_no?.toUpperCase() || "",
          group_id: formData.group_id ? Number(formData.group_id) : 0,
          address: formData.address || "",
          email_id: formData.email_id || "",
          opening_balance: formData.opening_balance === "" ? 0 : Number(formData.opening_balance),
          opening_date: formData.opening_date || "",
          payment_term: formData.payment_term || "",
          account_grp_id: formData.account_grp_id ? Number(formData.account_grp_id) : 0,
          account_subgrp_id: formData.account_subgrp_id ? Number(formData.account_subgrp_id) : 0,
          pan_no: formData.pan_no?.toUpperCase() || "",
          bank_acc_no: formData.bank_acc_no || "",
          bank_name: formData.bank_name || "",
          ifsc_code: formData.ifsc_code?.toUpperCase() || "",
          joining_date: formData.joining_date || "",
          cr_dr: formData.cr_dr || "CR",
          designation_id: formData.designation_id ? Number(formData.designation_id) : 0,
          commission_per: formData.commission_per === "" ? 0 : Number(formData.commission_per),
          igst_per: formData.igst_per === "" ? 0 : Number(formData.igst_per),
          sgst_per: formData.sgst_per === "" ? 0 : Number(formData.sgst_per),
          cgst_per: formData.cgst_per === "" ? 0 : Number(formData.cgst_per),
          tcs_per: formData.tcs_per === "" ? 0 : Number(formData.tcs_per),
          tds_per: formData.tds_per === "" ? 0 : Number(formData.tds_per),
          service_fee: formData.service_fee === "" ? 0 : Number(formData.service_fee),
          DisplayIndex: formData.displayIndex ? Number(formData.displayIndex) : 0,
        });
      }

      const res = await api.post("/api/save_ledger.php", base);
      const result = res?.data?.result?.[0];

      if (result?.Success) {
        const msg =
          result?.Message ||
          (flag === ACTION_FLAG.DELETE
            ? "Deleted"
            : flag === ACTION_FLAG.ACTIVE
            ? "Activated"
            : isCreateMode
            ? "Saved"
            : "Updated");
        showToast(msg);

        const blank = snapshotForm(initialForm);
        setFormVisible(false);
        setEditingId(null);
        setErrors({});
        setUnsavedConfirm(false);
        setFormData(blank);
        initialFormRef.current = snapshotForm(blank);

        await loadLedgers(1);
        if (viewDeleted) await loadLedgers(0);
      } else {
        const errMsg = result?.Error || "API returned an error";
        setErrors((p) => ({ ...p, _server: errMsg }));
        showToast(errMsg);
      }
    } catch (err) {
      if (DEBUG) {
        console.error("SaveLedger API error:", err?.response?.data || err);
      }
      setErrors((p) => ({ ...p, _server: "Network/API error" }));
      showToast("Network/API error");
    }
  }

  const onSaveClick = async () => {
    const flag = editingId == null ? ACTION_FLAG.SAVE : ACTION_FLAG.UPDATE;
    await SaveData(flag, editingId || undefined);
  };
  const onDeleteClick = async (id) => {
    await SaveData(ACTION_FLAG.DELETE, id);
  };
  const onRestoreClick = async (id) => {
    await SaveData(ACTION_FLAG.ACTIVE, id);
  };

  /* ------------------------------ Export CSV ---------------------------------- */
  const ExportData = () => {
    const rows = viewDeleted ? deletedLedgers : ledgers;
    if (!rows.length) return showToast("No data to export");

    const headers = ["Sr No", "Legal Name"];
    const data = rows.map((r, i) => [i + 1, r.legal_name]);

    const csv = [headers, ...data]
      .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = viewDeleted ? "ledgers_deleted.csv" : "ledgers.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported CSV");
  };

  /* ------------------------------- Derived UI -------------------------------- */
  const filteredActive = ledgers.filter((r) =>
    String(r.legal_name ?? "").toLowerCase().includes(searchTerm.toLowerCase())
  );
  const filteredDeleted = deletedLedgers.filter((r) =>
    String(r.legal_name ?? "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  /* ---------------------- Global listeners (menu/esc) ------------------------ */
  useEffect(() => {
    const closeMenu = () => {
      setMenuOpenId(null);
      setMenuAnchorRect(null);
    };

    const onDocMouseDown = (e) => {
      const inside = e.target.closest?.('[data-portal-menu="ledger"]');
      if (inside) return;
      closeMenu();
    };
    const onKey = (e) => {
      if (e.key === "Escape") closeMenu();
    };
    const onScrollOrResize = () => closeMenu();

    document.addEventListener("mousedown", onDocMouseDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, []);

  /* ---------------------- Keyboard shortcuts inside modal -------------------- */
  useEffect(() => {
    function onKey(e) {
      if (!formVisible) return;
      if (e.key === "F2") {
        e.preventDefault();
        setTimeout(() => onSaveClick(), 0);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        requestCloseModal();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        setTimeout(() => onSaveClick(), 0);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [formVisible, requestCloseModal]);

  /* ------------------------------- Auth gate --------------------------------- */
  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-slate-950 flex items-center justify-center text-gray-600 dark:text-slate-300">
        Please log in to view Ledger Master.
      </div>
    );
  }

  const REQUIRED_FIELDS = new Set(["legal_name", "cr_dr", "displayIndex", "opening_balance"]);
  const labelNode = (label, name) => (
    <span>
      {label} {REQUIRED_FIELDS.has(name) && <span className="text-red-500">*</span>}
    </span>
  );

  // Header theme
  const headBg = viewDeleted ? "bg-red-700 dark:bg-red-800" : "bg-cyan-800 dark:bg-cyan-900";
  const headBorder = viewDeleted
    ? "border-red-600/40 dark:border-red-700/60"
    : "border-cyan-700/40 dark:border-cyan-700/60";

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-950 flex flex-col" style={{ paddingLeft: "var(--sidebar-w, 0px)" }}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-center justify-between shadow-sm border-b border-gray-200 dark:border-slate-800 px-4 py-3 sticky top-0 z-20 bg-white dark:bg-slate-900">
        <h1 className={`text-lg font-semibold ${viewDeleted ? "text-red-700 dark:text-red-400" : "text-gray-800 dark:text-slate-100"}`}>
          {viewDeleted ? "Deleted Ledgers" : "Ledger Master"}
        </h1>

        <div className="flex items-center gap-3 w-full sm:w-auto mt-3 sm:mt-0">
          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 text-gray-400 dark:text-slate-400" size={18} />
            <input
              type="search"
              placeholder="Search by legal name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-gray-200 dark:border-slate-700"
            />
          </div>

          {/* Buttons (match RoomType/Floor) */}
          <div className="flex gap-2 ml-auto">
            <button
              onClick={openNewModal}
              disabled={viewDeleted}
              className={`px-4 py-2 rounded-lg text-sm ${viewDeleted ? "bg-cyan-500/40 text-white cursor-not-allowed" : "bg-cyan-600 text-white hover:bg-cyan-700"}`}
            >
              Add Ledger
            </button>

            <button
              onClick={() => setViewDeleted((v) => !v)}
              className={`px-4 py-2 rounded-lg text-sm border transition ${
                viewDeleted
                  ? "bg-red-600 text-white border-red-600 hover:bg-red-700"
                  : "bg-white text-red-700 border-red-600 hover:bg-red-50 dark:bg-slate-900 dark:hover:bg-slate-800"
              }`}
              title={viewDeleted ? "Show Active Ledgers" : "Show Deleted Ledgers"}
            >
              {viewDeleted ? "Show Active" : "Show Deleted"}
            </button>

            <button
              onClick={ExportData}
              className="bg-gray-200 dark:bg-slate-800 text-gray-800 dark:text-slate-100 px-4 py-2 rounded-lg hover:bg-gray-300 dark:hover:bg-slate-700 text-sm"
            >
              Export
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="px-4 py-4">
          <div className="border border-gray-300 dark:border-slate-800 rounded-lg overflow-hidden">
            {!viewDeleted ? (
              // ACTIVE TABLE
              <table className="w-full table-fixed border-collapse">
                <colgroup>
                  <col className="w-[72px]" />
                  <col />
                  <col className="w-[120px]" />
                </colgroup>
                <thead className={headBg}>
                  <tr>
                    <th className={`sticky top-0 z-10 px-4 py-3 text-center text-xs font-medium text-white uppercase border-b ${headBorder}`}>
                      Sr No
                    </th>
                    <th className={`sticky top-0 z-10 px-4 py-3 text-left text-xs font-medium text-white uppercase border-b ${headBorder}`}>
                      Legal Name
                    </th>
                    <th className={`sticky top-0 z-10 px-4 py-3 text-center text-xs font-medium text-white uppercase border-b ${headBorder}`}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
                  {loading ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">Loading...</td>
                    </tr>
                  ) : filteredActive.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">No ledgers found.</td>
                    </tr>
                  ) : (
                    filteredActive.map((r, idx) => {
                      const hasId = r.id !== null && r.id !== undefined && r.id !== "";
                      return (
                        <tr
                          key={r.id ?? `row-${idx}`}
                          className="transition-colors duration-200 cursor-pointer odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-slate-700 align-middle"
                        >
                          <td className="px-4 py-3 text-center tabular-nums font-mono">{idx + 1}</td>
                          <td className="px-4 py-3 text-left text-slate-900 dark:text-slate-100">{r.legal_name}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-center whitespace-nowrap">
                              {hasId ? (
                                <div className="relative inline-flex z-[2000]">
                                  <MoreVertical
                                    size={18}
                                    className="cursor-pointer text-gray-700 dark:text-slate-200"
                                    onClick={(e) => {
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      setMenuAnchorRect(rect);
                                      setMenuOpenId((prev) => (prev === r.id ? null : r.id));
                                    }}
                                    title="Actions"
                                  />
                                  {menuOpenId === r.id && (
                                    <PortalMenu
                                      anchorRect={menuAnchorRect}
                                      onClose={() => {
                                        setMenuOpenId(null);
                                        setMenuAnchorRect(null);
                                      }}
                                    >
                                      <button
                                        onClick={() => {
                                          EditData(r.id);
                                          setMenuOpenId(null);
                                          setMenuAnchorRect(null);
                                        }}
                                        className="block w-full text-center px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm text-slate-800 dark:text-slate-200"
                                      >
                                        Edit
                                      </button>
                                      <button
                                        onClick={() => {
                                          setMenuOpenId(null);
                                          setMenuAnchorRect(null);
                                          setConfirm({ open: true, id: r.id, name: r.legal_name || "" });
                                        }}
                                        className="block w-full text-center px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm text-red-600"
                                      >
                                        Delete
                                      </button>
                                    </PortalMenu>
                                  )}
                                </div>
                              ) : (
                                <span className="text-gray-400 dark:text-slate-500 text-sm">—</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              // DELETED TABLE
              <table className="w-full table-fixed border-collapse">
                <colgroup>
                  <col className="w-[72px]" />
                  <col />
                  <col className="w-[120px]" />
                </colgroup>
                <thead className={headBg}>
                  <tr>
                    <th className={`px-4 py-3 text-center text-xs font-medium text-white uppercase border-b ${headBorder}`}>Sr No</th>
                    <th className={`px-4 py-3 text-left text-xs font-medium text-white uppercase border-b ${headBorder}`}>Legal Name</th>
                    <th className={`px-4 py-3 text-center text-xs font-medium text-white uppercase border-b ${headBorder}`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
                  {loadingDeleted ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">Loading...</td>
                    </tr>
                  ) : filteredDeleted.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">No deleted ledgers found.</td>
                    </tr>
                  ) : (
                    filteredDeleted.map((r, idx) => {
                      const hasId = r.id !== null && r.id !== undefined && r.id !== "";
                      return (
                        <tr
                          key={r.id ?? `del-row-${idx}`}
                          className="transition-colors duration-200 cursor-pointer odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800 hover:bg-rose-100 dark:hover:bg-slate-700 align-middle"
                        >
                          <td className="px-4 py-3 text-center tabular-nums font-mono">{idx + 1}</td>
                          <td className="px-4 py-3 text-left text-slate-900 dark:text-slate-100">{r.legal_name}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-center whitespace-nowrap">
                              {hasId ? (
                                <div className="relative inline-flex z-[2000]">
                                  <MoreVertical
                                    size={18}
                                    className="cursor-pointer text-gray-700 dark:text-slate-200"
                                    onClick={(e) => {
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      setMenuAnchorRect(rect);
                                      setMenuOpenId((prev) => (prev === r.id ? null : r.id));
                                    }}
                                    title="Actions"
                                  />
                                  {menuOpenId === r.id && (
                                    <PortalMenu
                                      anchorRect={menuAnchorRect}
                                      onClose={() => {
                                        setMenuOpenId(null);
                                        setMenuAnchorRect(null);
                                      }}
                                    >
                                      <button
                                        onClick={async () => {
                                          setMenuOpenId(null);
                                          setMenuAnchorRect(null);
                                          await onRestoreClick(r.id);
                                        }}
                                        className="block w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm text-emerald-700 dark:text-emerald-300"
                                      >
                                        Activate
                                      </button>
                                    </PortalMenu>
                                  )}
                                </div>
                              ) : (
                                <span className="text-gray-400 dark:text-slate-500 text-sm">—</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {formVisible && (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/40">
          <div className="rounded-2xl shadow-2xl w-[95%] sm:w-[980px] max-h-[92vh] flex flex-col overflow-hidden animate-scaleIn bg-white dark:bg-slate-900" role="dialog" aria-modal="true">
            {/* Header */}
            <div className="px-6 pt-6 pb-2 flex items-start justify-between border-b border-gray-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
              <div>
                <h2 className="text-2xl font-semibold text-gray-800 dark:text-slate-100">
                  {editingId !== null ? "Edit Ledger" : "Add New Ledger"}
                </h2>
                {errors._server && <div className="text-sm text-red-500 mt-2">{errors._server}</div>}
              </div>
              <button onClick={requestCloseModal} className="text-gray-500 hover:text-red-500 text-xl" aria-label="Close">✕</button>
            </div>

            {/* Body / Form */}
            <div className="px-6 pb-4 pt-4 overflow-y-auto">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSaveClick();
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-4"
              >
                {[
                  { name: "legal_name", label: "Legal Name", type: "text" },
                  { name: "gst_no", label: "GST No", type: "text", placeholder: "27ABCDE1234F1Z5" },
                  { name: "group_id", label: "Group Id", type: "number" },
                  { name: "address", label: "Address", type: "text" },
                  { name: "email_id", label: "Email", type: "email" },
                  { name: "opening_balance", label: "Opening Balance", type: "number", step: "0.01" },
                  { name: "opening_date", label: "Opening Date", type: "date" },
                  { name: "payment_term", label: "Payment Term", type: "text", placeholder: "30 Days" },
                  { name: "account_grp_id", label: "Account Group Id", type: "number" },
                  { name: "account_subgrp_id", label: "Account SubGroup Id", type: "number" },
                  { name: "pan_no", label: "PAN", type: "text", placeholder: "ABCDE1234F" },
                  { name: "bank_acc_no", label: "Bank A/C No", type: "text" },
                  { name: "bank_name", label: "Bank Name", type: "text" },
                  { name: "ifsc_code", label: "IFSC", type: "text", placeholder: "HDFC0001234" },
                  { name: "joining_date", label: "Joining Date", type: "date" },
                  { name: "designation_id", label: "Designation Id", type: "number" },
                  { name: "commission_per", label: "Commission %", type: "number", step: "0.01" },
                  { name: "igst_per", label: "IGST %", type: "number", step: "0.01" },
                  { name: "sgst_per", label: "SGST %", type: "number", step: "0.01" },
                  { name: "cgst_per", label: "CGST %", type: "number", step: "0.01" },
                  { name: "tcs_per", label: "TCS %", type: "number", step: "0.01" },
                  { name: "tds_per", label: "TDS %", type: "number", step: "0.01" },
                  { name: "service_fee", label: "Service Fee", type: "number", step: "0.01" },
                  { name: "displayIndex", label: "Display Index", type: "number" },
                ].map((f, i) =>
                  f.name === "designation_id" ? (
                    <React.Fragment key={`frag-${f.name}`}>
                      <div className="flex flex-col">
                        <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">{labelNode("CR/DR", "cr_dr")}</label>
                        <select
                          name="cr_dr"
                          value={formData.cr_dr}
                          onChange={handleInputChange}
                          onKeyDown={handleKeyDownInput}
                          className={`px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 ${errors.cr_dr ? "border-red-500" : "border-gray-200 dark:border-slate-700"}`}
                        >
                          <option value="CR">CR</option>
                          <option value="DR">DR</option>
                        </select>
                        {errors.cr_dr && <span className="text-xs text-red-500 mt-1">{errors.cr_dr}</span>}
                      </div>

                      <div className="flex flex-col">
                        <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">{labelNode(f.label, f.name)}</label>
                        <input
                          ref={i === 0 ? firstInputRef : undefined}
                          name={f.name}
                          value={formData[f.name]}
                          onChange={handleInputChange}
                          onKeyDown={handleKeyDownInput}
                          type={f.type}
                          inputMode={f.type === "number" ? "decimal" : undefined}
                          step={f.step}
                          className={`px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 ${errors[f.name] ? "border-red-500" : "border-gray-200 dark:border-slate-700"}`}
                          placeholder={f.placeholder}
                        />
                        {errors[f.name] && <span className="text-xs text-red-500 mt-1">{errors[f.name]}</span>}
                      </div>
                    </React.Fragment>
                  ) : (
                    <div key={f.name} className="flex flex-col">
                      <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">{labelNode(f.label, f.name)}</label>
                      <input
                        ref={i === 0 ? firstInputRef : undefined}
                        name={f.name}
                        value={formData[f.name]}
                        onChange={handleInputChange}
                        onKeyDown={handleKeyDownInput}
                        type={f.type}
                        inputMode={f.type === "number" ? "decimal" : undefined}
                        step={f.step}
                        className={`px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 ${errors[f.name] ? "border-red-500" : "border-gray-200 dark:border-slate-700"}`}
                        placeholder={f.placeholder}
                      />
                      {errors[f.name] && <span className="text-xs text-red-500 mt-1">{errors[f.name]}</span>}
                    </div>
                  )
                )}
              </form>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 flex items-center justify-end gap-4 border-t border-gray-200 dark:border-slate-800 sticky bottom-0 bg-white dark:bg-slate-900 z-10">
              <span className="text-xs text-gray-500 dark:text-slate-400 select-none">
                Press F2 or ⌘/Ctrl + Enter to save · Esc to cancel
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={requestCloseModal}
                  className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm text-slate-800 dark:text-slate-100"
                >
                  Cancel
                </button>
              </div>
              <div>
                <button
                  onClick={onSaveClick}
                  className="px-4 py-2 rounded-lg text-sm text-white bg-cyan-600 hover:bg-cyan-700"
                >
                  {editingId !== null ? "Update" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Confirm */}
      {unsavedConfirm && (
        <div className="fixed inset-0 z-[6500] flex items-center justify-center bg-black/40">
          <div className="rounded-2xl shadow-2xl w-[95%] sm:w-[420px] p-5 animate-scaleIn bg-white dark:bg-slate-900">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">Discard changes?</h3>
              <button onClick={() => setUnsavedConfirm(false)} className="text-gray-500 hover:text-red-500 text-lg" aria-label="Close confirm">✕</button>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300">
              You have unsaved changes. If you close now, your input will be lost.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setUnsavedConfirm(false)}
                className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm text-slate-800 dark:text-slate-100"
              >
                Keep Editing
              </button>
              <button
                onClick={actuallyCloseModal}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {confirm.open && (
        <div className="fixed inset-0 z-[7000] flex items-center justify-center bg-black/40">
          <div className="rounded-2xl shadow-2xl w-[95%] sm:w-[420px] p-5 animate-scaleIn bg-white dark:bg-slate-900">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">Delete Ledger?</h3>
              <button onClick={() => setConfirm({ open: false, id: null, name: "" })} className="text-gray-500 hover:text-red-500 text-lg" aria-label="Close confirm">✕</button>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300">
              This will delete the ledger{confirm.name ? <strong> “{confirm.name}”</strong> : null}. You can’t undo this action here.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setConfirm({ open: false, id: null, name: "" })}
                className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm text-slate-800 dark:text-slate-100"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const id = confirm.id;
                  setConfirm({ open: false, id: null, name: "" });
                  await onDeleteClick(id);
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 left-4 bg-yellow-400 text-black px-4 py-2 rounded shadow-lg animate-slideIn flex items-center gap-2 z-[8000]">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="ml-2" aria-label="Close toast">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Utilities: Hide Scrollbars & Animations */}
      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }

        @keyframes scaleIn {0%{opacity:0;transform:translateY(6px) scale(0.99);}100%{opacity:1;transform:translateY(0) scale(1);} }
        .animate-scaleIn { animation: scaleIn 180ms cubic-bezier(.2,.9,.2,1) forwards; }
        @keyframes slideIn {0%{opacity:0;transform:translateX(-20px);}100%{opacity:1;transform:translateX(0);} }
        .animate-slideIn { animation: slideIn 250ms ease forwards; }

        /* Perfect vertical alignment for all cells */
        table th, table td { vertical-align: middle; }
      `}</style>
    </div>
  );
}