// src/pages/AccountGroup.jsx
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import ReactDOM from "react-dom";
import axios from "axios";
import { Search, MoreVertical, X } from "lucide-react";
import { useUser } from "../Context/UserContext";
import { API_CREDENTIALS } from "../config/api";

/** Debug toggle */
const DEBUG = process.env.NODE_ENV !== "production";

/** Shared Axios instance via Vite proxy (/api/*) */
const api = axios.create({ headers: { "Content-Type": "application/json" } });

/* -----------------------------------------------------------------------------
 * PortalMenu (with dark mode)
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
      data-portal-menu="accountgroup"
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
 * Account Group Page – Deleted UI aligned with your other masters
 * ---------------------------------------------------------------------------*/
export default function AccountGroup() {
  const { user } = useUser();

  /* --------------------------- Layout / Sidebar sync --------------------------- */
  const SIDEBAR_SELECTOR = "[data-app-sidebar]";
  useEffect(() => {
    const root = document.documentElement;
    const el = document.querySelector(SIDEBAR_SELECTOR);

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
  const [editingId, setEditingId] = useState(null);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [menuAnchorRect, setMenuAnchorRect] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");

  const [rows, setRows] = useState([]); // active groups
  const [deletedRows, setDeletedRows] = useState([]); // deleted groups
  const [loading, setLoading] = useState(false);
  const [loadingDeleted, setLoadingDeleted] = useState(false);

  const [errors, setErrors] = useState({});
  const [toast, setToast] = useState(null);
  const [viewDeleted, setViewDeleted] = useState(false); // toggle deleted

  const initialFormRef = useRef(null);
  const [unsavedConfirm, setUnsavedConfirm] = useState(false);
  const [confirm, setConfirm] = useState({ open: false, id: null, name: "" });
  const [clientIp, setClientIp] = useState("");

  const initialForm = { name: "", displayIndex: "" };
  const [formData, setFormData] = useState(initialForm);

  const ACTION_FLAG = Object.freeze({ INSERT: 1, UPDATE: 2, DELETE: 3, ACTIVATE: 4 });

  // prevent double submit on F2 / key repeat
  const savingRef = useRef(false);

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

  /* ----------------------------- Load groups --------------------------------- */
  const mapRecord = (r) => ({
    id: r?.AccountGroupId ?? r?.AccountGroupID ?? null,
    name: r?.Name ?? "",
    displayIndex: r?.DisplayIndex ?? "",
  });

  const sortGroups = (arr) => {
    return [...arr].sort((a, b) => {
      const ai = Number(a.displayIndex) || 0;
      const bi = Number(b.displayIndex) || 0;
      if (ai !== bi) return ai - bi;
      return String(a.name).localeCompare(String(b.name));
    });
  };

  const loadGroups = useCallback(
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

        const res = await api.post("/api/get_account_group_list.php", body);
        const list = (res?.data?.result || []).map(mapRecord);
        const sorted = sortGroups(list);

        if (onlyActive === 1) setRows(sorted);
        else if (onlyActive === 0) setDeletedRows(sorted);
      } catch (err) {
        if (DEBUG) {
          console.error("GetAccountGroupList API error:", err?.response?.data || err);
        }
        showToast("Could not load account groups (check API/proxy).");
      } finally {
        if (onlyActive === 1) setLoading(false);
        else setLoadingDeleted(false);
      }
    },
    [user, clientIp]
  );

  useEffect(() => {
    if (user) loadGroups(1);
  }, [user, loadGroups]);

  useEffect(() => {
    if (!user) return;
    if (viewDeleted) loadGroups(0);
  }, [user, viewDeleted, loadGroups]);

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
  const openNewModal = () => {
    setEditingId(null);
    const init = { ...initialForm };

    const maxIndex = Math.max(0, ...rows.map((l) => Number(l.displayIndex) || 0));
    init.displayIndex = String(maxIndex + 1);

    setFormData(init);
    initialFormRef.current = { ...init };
    setErrors({});
    setFormVisible(true);
  };

  /* ----------------------------- Open Edit ----------------------------------- */
  const EditData = (id) => {
    const source = viewDeleted ? deletedRows : rows;
    const r = source.find((x) => String(x.id) === String(id));
    if (!r) return showToast("Record not found");

    const init = {
      name: r.name ?? "",
      displayIndex: r.displayIndex ?? "",
    };

    setEditingId(r.id);
    setFormData(init);
    initialFormRef.current = { ...init };
    setErrors({});
    setFormVisible(true);
  };

  /* ----------------------- Modal close handlers ------------------------------ */
  const actuallyCloseModal = useCallback(() => {
    setFormVisible(false);
    setEditingId(null);
    setErrors({});
    setUnsavedConfirm(false);
    setFormData({ ...initialForm });
    initialFormRef.current = { ...initialForm };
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
  const isNonNegIntStr = (v) => /^\d+$/.test(String(v || ""));

  const validateForm = () => {
    const e = {};
    if (!String(formData.name || "").trim()) e.name = "Name is required";

    const diRaw = String(formData.displayIndex ?? "").trim();
    if (!diRaw) e.displayIndex = "Display Index is required";
    else if (!isNonNegIntStr(diRaw)) e.displayIndex = "Must be an integer";
    else if (Number(diRaw) < 0) e.displayIndex = "Must be ≥ 0";

    const source = viewDeleted ? deletedRows : rows;
    const trimmed = String(formData.name || "").trim().toLowerCase();
    const dup = source.some(
      (r) =>
        String(r.name || "").trim().toLowerCase() === trimmed &&
        String(r.id) !== String(editingId ?? "")
    );
    if (dup) e.name = "Name already exists";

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

    if (name === "displayIndex") {
      value = value.replace(/[^\d]/g, "");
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
      // For insert/update, validate first
      if (flag !== ACTION_FLAG.DELETE && flag !== ACTION_FLAG.ACTIVATE) {
        const ok = validateForm();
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

      if (flag === ACTION_FLAG.INSERT) base.CreatedBy = UserId;
      if (flag === ACTION_FLAG.UPDATE) base.ModifiedBy = UserId;
      if (flag === ACTION_FLAG.DELETE) base.DeletedBy = UserId;
      if (flag === ACTION_FLAG.ACTIVATE) base.ModifiedBy = UserId;

      // Attach id for 2/3/4
      if (flag !== ACTION_FLAG.INSERT) {
        const idToSend = targetId ?? editingId;
        if (idToSend == null) return showToast("Missing record id");
        base.AccountGroupId = Number(idToSend);
      }

      // Body for insert/update
      if (flag === ACTION_FLAG.INSERT || flag === ACTION_FLAG.UPDATE) {
        Object.assign(base, {
          Name: String(formData.name || "").trim(),
          DisplayIndex: Number(formData.displayIndex || 0),
        });
      }

      const res = await api.post("/api/save_account_group.php", base);
      const result = res?.data?.result?.[0];

      if (result?.Success) {
        const msg =
          result?.Message ||
          (flag === ACTION_FLAG.DELETE
            ? "Deleted"
            : flag === ACTION_FLAG.ACTIVATE
            ? "Restored"
            : isCreateMode
            ? "Saved"
            : "Updated");
        showToast(msg);

        // Reset + close
        actuallyCloseModal();

        // Refresh lists
        await loadGroups(1);
        if (viewDeleted) await loadGroups(0);
      } else {
        const errMsg = result?.Error || "API returned an error";
        setErrors((p) => ({ ...p, _server: errMsg }));
        showToast(errMsg);
      }
    } catch (err) {
      if (DEBUG) {
        console.error("SaveAccountGroup API error:", err?.response?.data || err);
      }
      setErrors((p) => ({ ...p, _server: "Network/API error" }));
      showToast("Network/API error");
    }
  }

  const onSaveClick = async () => {
    const flag = editingId == null ? ACTION_FLAG.INSERT : ACTION_FLAG.UPDATE;
    await SaveData(flag, editingId || undefined);
  };
  const onDeleteClick = async (id) => {
    await SaveData(ACTION_FLAG.DELETE, id);
  };
  const onRestoreClick = async (id) => {
    await SaveData(ACTION_FLAG.ACTIVATE, id);
  };

  /* ------------------------------ Export CSV ---------------------------------- */
  const ExportData = () => {
    const rowsToExport = viewDeleted ? deletedRows : rows;
    if (!rowsToExport.length) return showToast("No data to export");

    const headers = ["Sr No", "Name", "Display Index"];
    const data = rowsToExport.map((r, i) => [i + 1, r.name, r.displayIndex]);

    const csv = [headers, ...data]
      .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = viewDeleted ? "account_groups_deleted.csv" : "account_groups.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported CSV");
  };

  /* ------------------------------- Derived UI -------------------------------- */
  const filteredActive = rows.filter((r) =>
    String(r.name ?? "").toLowerCase().includes(searchTerm.toLowerCase())
  );
  const filteredDeleted = deletedRows.filter((r) =>
    String(r.name ?? "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Single-table model
  const list = viewDeleted ? filteredDeleted : filteredActive;
  const isLoading = viewDeleted ? loadingDeleted : loading;

  // Header colors switch when showing deleted
  const headBg = viewDeleted ? "bg-red-700 dark:bg-red-800" : "bg-cyan-800 dark:bg-cyan-900";
  const headBorder = viewDeleted
    ? "border-red-600/40 dark:border-red-700/60"
    : "border-cyan-700/40 dark:border-cyan-700/60";

  /* ---------------------- Global listeners (menu/esc) ------------------------ */
  useEffect(() => {
    const closeMenu = () => {
      setMenuOpenId(null);
      setMenuAnchorRect(null);
    };

    const onDocMouseDown = (e) => {
      const inside = e.target.closest?.('[data-portal-menu="accountgroup"]');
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

      // F2 quick save
      if (e.key === "F2") {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        requestAnimationFrame(async () => {
          await onSaveClick();
          savingRef.current = false;
        });
      }

      // ESC to close
      if (e.key === "Escape") {
        e.preventDefault();
        requestCloseModal();
      }

      // Ctrl/Cmd + Enter quick save
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (savingRef.current) return;
        savingRef.current = true;
        requestAnimationFrame(async () => {
          await onSaveClick();
          savingRef.current = false;
        });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [formVisible, requestCloseModal, onSaveClick]);

  /* ------------------------------- Auth gate --------------------------------- */
  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-slate-950 flex items-center justify-center text-gray-600 dark:text-slate-300">
        Please log in to view Account Groups.
      </div>
    );
  }

  const REQUIRED_FIELDS = new Set(["name", "displayIndex"]);
  const labelNode = (label, name) => (
    <span>
      {label} {REQUIRED_FIELDS.has(name) && <span className="text-red-500">*</span>}
    </span>
  );

  // Table alignment: colgroup to lock widths across views
  const TableColGroup = () => (
    <colgroup>
      <col style={{ width: 90 }} /> {/* Sr No */}
      <col /> {/* Name (flex) */}
      <col style={{ width: 140 }} /> {/* Display Index */}
      <col style={{ width: 120 }} /> {/* Actions */}
    </colgroup>
  );

  /* --------------------------------- Render ---------------------------------- */
  return (
    <div
      className="min-h-screen bg-gray-50 dark:bg-slate-950 flex flex-col"
      style={{ paddingLeft: "var(--sidebar-w, 0px)" }}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-center justify-between shadow-sm border-b border-gray-200 dark:border-slate-800 px-4 py-3 sticky top-0 z-20 bg-white dark:bg-slate-900">
        <h1 className={`text-lg font-semibold ${viewDeleted ? "text-red-700 dark:text-red-400" : "text-gray-800 dark:text-slate-100"}`}>
          {viewDeleted ? "Deleted Account Groups" : "Account Group Master"}
        </h1>

        <div className="flex items-center gap-3 w-full sm:w-auto mt-3 sm:mt-0">
          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 text-gray-400 dark:text-slate-400" size={18} />
            <input
              type="search"
              placeholder="Search by name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-gray-200 dark:border-slate-700"
            />
          </div>

          {/* Buttons */}
          <div className="flex gap-2 ml-auto">
            <button
              onClick={openNewModal}
              disabled={viewDeleted}
              className={`px-4 py-2 rounded-lg text-sm ${viewDeleted ? "bg-cyan-500/40 text-white cursor-not-allowed" : "bg-cyan-600 text-white hover:bg-cyan-700"}`}
            >
              Add Group
            </button>

            <button
              type="button"
              onClick={() => setViewDeleted((v) => !v)}
              className={`px-4 py-2 rounded-lg text-sm border transition ${
                viewDeleted
                  ? "bg-red-600 text-white border-red-600 hover:bg-red-700"
                  : "bg-white text-red-700 border-red-600 hover:bg-red-50 dark:bg-slate-900 dark:hover:bg-slate-800"
              }`}
              aria-pressed={viewDeleted}
              title={viewDeleted ? "Show Active" : "Show Deleted"}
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

      {/* Content: single table with dynamic header */}
      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="px-4 py-4">
          <div className="border border-gray-300 dark:border-slate-800 rounded-lg overflow-hidden">
            <table className="w-full border-collapse table-auto">
              <TableColGroup />
              <thead className={headBg}>
                <tr>
                  <th
                    className={`sticky top-0 z-10 px-4 py-3 text-center text-xs font-medium text-white uppercase border-b ${headBorder}`}
                  >
                    Sr No
                  </th>
                  <th
                    className={`sticky top-0 z-10 px-4 py-3 text-left text-xs font-medium text-white uppercase border-b ${headBorder}`}
                  >
                    Name
                  </th>
                  <th
                    className={`sticky top-0 z-10 px-4 py-3 text-center text-xs font-medium text-white uppercase border-b ${headBorder}`}
                  >
                    Display Index
                  </th>
                  <th
                    className={`sticky top-0 z-10 px-4 py-3 text-left text-xs font-medium text-white uppercase border-b ${headBorder}`}
                  >
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
                {isLoading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                      Loading...
                    </td>
                  </tr>
                ) : list.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                      {viewDeleted ? "No deleted groups found." : "No account groups found."}
                    </td>
                  </tr>
                ) : (
                  list.map((r, idx) => {
                    const hasId = r.id !== null && r.id !== undefined && r.id !== "";
                    const hoverRow = viewDeleted ? "hover:bg-rose-100 dark:hover:bg-slate-700" : "hover:bg-emerald-100 dark:hover:bg-slate-700";

                    return (
                      <tr
                        key={r.id ?? `row-${idx}`}
                        className={`transition-colors duration-200 cursor-pointer odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800 ${hoverRow}`}
                      >
                        <td className="px-4 py-3 text-center tabular-nums font-mono">{idx + 1}</td>
                        <td className="px-4 py-3 whitespace-normal break-words text-slate-900 dark:text-slate-100">{r.name}</td>
                        <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.displayIndex}</td>
                        <td className="px-4 py-3">
                          {hasId ? (
                            <div className="relative inline-block z-[2000]">
                              <MoreVertical
                                size={18}
                                className="cursor-pointer inline-block text-gray-700 dark:text-slate-200"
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
                                  {!viewDeleted ? (
                                    <>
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
                                          setConfirm({ open: true, id: r.id, name: r.name || "" });
                                        }}
                                        className="block w-full text-center px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm text-red-600"
                                      >
                                        Delete
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      onClick={async () => {
                                        setMenuOpenId(null);
                                        setMenuAnchorRect(null);
                                        await onRestoreClick(r.id);
                                      }}
                                      className="block w-full text-center px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm text-emerald-700 dark:text-emerald-300"
                                    >
                                      Restore
                                    </button>
                                  )}
                                </PortalMenu>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-400 dark:text-slate-500 text-sm">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {formVisible && (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/40">
          <div
            className="rounded-2xl shadow-2xl w-[95%] sm:w-[560px] max-h-[92vh] flex flex-col overflow-hidden animate-scaleIn bg-white dark:bg-slate-900"
            role="dialog"
            aria-modal="true"
          >
            {/* Header */}
            <div className="px-6 pt-6 pb-2 flex items-start justify-between border-b border-gray-200 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
              <div>
                <h2 className="text-2xl font-semibold text-gray-800 dark:text-slate-100">
                  {editingId !== null ? "Edit Account Group" : "Add New Account Group"}
                </h2>
                {errors._server && <div className="text-sm text-red-500 mt-2">{errors._server}</div>}
              </div>
              <button
                onClick={requestCloseModal}
                className="text-gray-500 hover:text-red-500 text-xl"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {/* Body / Form */}
            <div className="px-6 pb-4 pt-4 overflow-y-auto">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSaveClick();
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div className="flex flex-col sm:col-span-2">
                  <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">
                    {labelNode("Group Name", "name")}
                  </label>
                  <input
                    ref={firstInputRef}
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDownInput}
                    type="text"
                    className={`px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 ${
                      errors.name ? "border-red-500" : "border-gray-200 dark:border-slate-700"
                    }`}
                    placeholder="e.g., Admin Group"
                  />
                  {errors.name && <span className="text-xs text-red-500 mt-1">{errors.name}</span>}
                </div>

                <div className="flex flex-col">
                  <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">
                    {labelNode("Display Index", "displayIndex")}
                  </label>
                  <input
                    name="displayIndex"
                    value={formData.displayIndex}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDownInput}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step="1"
                    className={`px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 ${
                      errors.displayIndex ? "border-red-500" : "border-gray-200 dark:border-slate-700"
                    }`}
                  />
                  {errors.displayIndex && (
                    <span className="text-xs text-red-500 mt-1">{errors.displayIndex}</span>
                  )}
                </div>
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
              <button
                onClick={() => setUnsavedConfirm(false)}
                className="text-gray-500 hover:text-red-500 text-lg"
                aria-label="Close confirm"
              >
                ✕
              </button>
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
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">Delete Account Group?</h3>
              <button
                onClick={() => setConfirm({ open: false, id: null, name: "" })}
                className="text-gray-500 hover:text-red-500 text-lg"
                aria-label="Close confirm"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300">
              This will delete the group{confirm.name ? <strong> “{confirm.name}”</strong> : null}. You can’t undo this action here.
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