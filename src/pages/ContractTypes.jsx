import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import ReactDOM from "react-dom";
import axios from "axios";
import { Search, MoreVertical, X, RotateCcw } from "lucide-react"; // ⬅️ removed Sun/Moon
import { useUser } from "../Context/UserContext";
import { API_CREDENTIALS } from "../config/api";

/** Contract Types — Active/Deleted views + relies on GLOBAL dark mode */

const api = axios.create({ headers: { "Content-Type": "application/json" } });
const ACTION_FLAG = Object.freeze({ INSERT: 1, UPDATE: 2, DELETE: 3, ACTIVATE: 4 });

/* -------------------------------- Portal ---------------------------------- */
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
      data-portal-menu="contracttype"
      className="fixed z-[100000] bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg shadow-2xl border border-slate-200 dark:border-slate-700"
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

/* ------------------------------- Utilities -------------------------------- */
function getClientMeta(clientIp = "") {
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
  return { FromDevice, NetworkType, ClientIp: clientIp || "" };
}

function toNumber(v, fb = undefined) {
  if (v == null || v === "") return fb;
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
}

function extractId(item) {
  const keys = ["ContractId", "ContractID", "Id", "ID"];
  for (const k of keys) {
    const c = item?.[k];
    if (c == null || c === "") continue;
    const n = Number(c);
    if (!Number.isNaN(n) && n > 0) return n;
    return String(c);
  }
  return null;
}

/* -------------------------------- Component -------------------------------- */
export default function ContractTypes() {
  const { user } = useUser();

  /* Sidebar padding sync */
  useEffect(() => {
    const root = document.documentElement;
    const sel = "[data-app-sidebar]";
    const el = document.querySelector(sel);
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

  /* UI state */
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [errors, setErrors] = useState({});
  const [toast, setToast] = useState(null);
  const [clientIp, setClientIp] = useState("");

  const [menuOpenId, setMenuOpenId] = useState(null);
  const [menuAnchorRect, setMenuAnchorRect] = useState(null);

  const [formData, setFormData] = useState({ Name: "", DisplayIndex: "" });
  const initialFormRef = useRef(null);
  const [unsavedConfirm, setUnsavedConfirm] = useState(false);

  const [showDeleted, setShowDeleted] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 6000);
  };

  const isDirty = useMemo(() => {
    if (!formVisible) return false;
    const init = initialFormRef.current;
    if (!init) return false;
    return JSON.stringify(init) !== JSON.stringify(formData);
  }, [formVisible, formData]);

  function getSessionIds() {
    const HotelId = Number(
      user?.hotelId ?? user?.HotelId ?? user?.hotel_id ?? user?.profile?.hotelId
    );
    const UserId = user?.id ?? user?.userId ?? user?.UserId ?? user?.username ?? 0;
    return { HotelId, UserId };
  }

  /* Fetch public IP (best effort) */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("https://api.ipify.org?format=json", { cache: "no-store" });
        if (r.ok) {
          const j = await r.json();
          if (!cancelled && j?.ip) return setClientIp(j.ip);
        }
      } catch {}
      try {
        const r2 = await fetch("https://ifconfig.me/ip", { cache: "no-store" });
        if (r2.ok) {
          const t = (await r2.text()).trim();
          if (!cancelled && t) return setClientIp(t);
        }
      } catch {}
      if (!cancelled) setClientIp("");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /* ----------------------- Load (active or deleted) list -------------------- */
  const loadContracts = useCallback(async () => {
    try {
      setLoading(true);
      const { FromDevice, NetworkType, ClientIp } = getClientMeta(clientIp);
      const { HotelId } = getSessionIds();
      if (!HotelId || Number.isNaN(Number(HotelId))) {
        showToast("Missing HotelId in session");
        return;
      }

      const common = {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        FromDevice,
        NetworkType,
        ClientIp,
      };

      let res;

      if (showDeleted) {
        try {
          res = await api.post("/api/get_contract_list_deleted.php", common);
        } catch (e) {
          res = await api.post("/api/get_contract_list.php", { ...common, ShowDeleted: 1 });
        }
      } else {
        res = await api.post("/api/get_contract_list.php", { ...common, ShowDeleted: 0 });
      }

      const list = Array.isArray(res?.data?.result) ? res.data.result : [];
      const mapped = list
        .filter((row) => !row?.Error)
        .map((it) => ({
          id: extractId(it),
          Name: it?.Name ?? it?.ContractName ?? "",
          DisplayIndex: it?.DisplayIndex ?? "",
          CreatedDateTime: it?.CreatedDateTime ?? "",
        }))
        .sort((a, b) => {
          const ai = Number(a.DisplayIndex) || 0;
          const bi = Number(b.DisplayIndex) || 0;
          if (ai !== bi) return ai - bi;
          return String(a.Name).localeCompare(String(b.Name));
        });

      setContracts(mapped);

      const errorBlock = (res?.data?.result ?? []).find((r) => r?.Error);
      if (errorBlock?.Error) showToast(errorBlock.Error);
    } catch (err) {
      console.error("get_contract_list error", err?.response?.data || err);
      showToast("Could not load contract types (check API/Proxy)");
    } finally {
      setLoading(false);
    }
  }, [clientIp, user, showDeleted]);

  useEffect(() => {
    if (user) loadContracts();
  }, [user, loadContracts]);

  useEffect(() => {
    if (user) loadContracts();
  }, [showDeleted]); // eslint-disable-line react-hooks/exhaustive-deps

  /* --------------------------- Prefill DisplayIndex ------------------------- */
  const prefillDisplayIndex = useCallback(async () => {
    try {
      const { FromDevice, NetworkType, ClientIp } = getClientMeta(clientIp);
      const { HotelId, UserId } = getSessionIds();
      if (!HotelId || Number.isNaN(Number(HotelId))) return;

      const res = await api.post("/api/get_combo_boxes.php", {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy: UserId,
        DisplayIndexFlag: 2, // Contract Types
      });

      let nextIndex = null;
      const candidates = [
        res?.data?.display_index?.display_index?.[0]?.DisplayIndex,
        res?.data?.display_index?.[0]?.DisplayIndex,
        res?.data?.DisplayIndex,
        res?.data?.result?.[0]?.DisplayIndex,
      ];
      for (const c of candidates) {
        if (c != null && c !== "" && Number.isFinite(Number(c))) {
          nextIndex = Number(c);
          break;
        }
      }
      if (nextIndex != null) {
        setFormData((p) => ({ ...p, DisplayIndex: String(nextIndex) }));
      } else {
        showToast("Display Index API didn’t return a value");
      }
    } catch (err) {
      console.error("prefill DisplayIndex error:", err);
      showToast("Could not fetch Display Index from API");
    }
  }, [clientIp, user]);

  /* ------------------------------ Modal openers ----------------------------- */
  const openNewModal = async () => {
    if (showDeleted) {
      showToast("Switch to Active to add a new contract type.");
      return;
    }
    const init = { Name: "", DisplayIndex: "" };
    setFormData(init);
    initialFormRef.current = init;
    setErrors({});
    setFormVisible(true);
    await prefillDisplayIndex();
  };

  const openEditModal = (id) => {
    const r = contracts.find((c) => String(c.id) === String(id));
    if (!r) return showToast("Record Not Found.");
    const init = { Name: r.Name ?? "", DisplayIndex: r.DisplayIndex ?? "" };
    setFormData(init);
    initialFormRef.current = init;
    setErrors({});
    setFormVisible(true);
    setEditingId(r.id);
  };

  /* ------------------------------ Modal closing ----------------------------- */
  const actuallyCloseModal = useCallback(() => {
    setFormVisible(false);
    setEditingId(null);
    setErrors({});
    setUnsavedConfirm(false);
  }, []);

  const requestCloseModal = useCallback(() => {
    if (isDirty) setUnsavedConfirm(true);
    else actuallyCloseModal();
  }, [isDirty, actuallyCloseModal]);

  /* --------------------------------- Form ---------------------------------- */
  const NUMBER_FIELDS = new Set(["DisplayIndex"]);
  const handleInputChange = (e) => {
    const { name } = e.target;
    let { value } = e.target;
    if (NUMBER_FIELDS.has(name)) value = value.replace(/[^\d]/g, "");
    setFormData((p) => ({ ...p, [name]: value }));
  };

  const validate = (isUpdate) => {
    const errs = {};
    const name = String(formData.Name ?? "").trim();
    if (!name) errs.Name = "Name is required";

    if (!isUpdate && !showDeleted) {
      const exists = contracts.some(
        (c) => String(c?.Name ?? "").trim().toLowerCase() === name.toLowerCase()
      );
      if (exists) errs.Name = "⚠️ Contract name already exists";
    }

    const di = formData.DisplayIndex;
    if (di !== "" && Number.isNaN(Number(di))) {
      errs.DisplayIndex = "Display Index must be a number";
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  /* ---------------------------- Mutations (API) ----------------------------- */
  async function mutate(flag, targetId = null) {
    try {
      const isUpdate = flag === ACTION_FLAG.UPDATE;
      setErrors({});

      if (![ACTION_FLAG.DELETE, ACTION_FLAG.ACTIVATE].includes(flag) && !validate(isUpdate)) {
        showToast("Fix validation errors first");
        return;
      }

      const { FromDevice, NetworkType, ClientIp } = getClientMeta(clientIp);
      const { HotelId, UserId } = getSessionIds();
      if (!HotelId || Number.isNaN(Number(HotelId))) {
        showToast("Missing HotelId in session");
        return;
      }

      const actorId = Number.isFinite(Number(UserId)) ? Number(UserId) : UserId;
      const nameTrim = String(formData.Name).trim();
      const di = toNumber(formData.DisplayIndex, undefined);

      const payload = {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        action_flag: flag,
        FromDevice,
        NetworkType,
        ClientIp,
        ...(flag === ACTION_FLAG.INSERT || flag === ACTION_FLAG.UPDATE
          ? {
              Name: nameTrim,
              ContractName: nameTrim,
              ...(di !== undefined ? { DisplayIndex: di } : {}),
            }
          : {}),
        ...(flag === ACTION_FLAG.INSERT ? { CreatedBy: actorId } : {}),
        ...(flag === ACTION_FLAG.UPDATE ? { ModifiedBy: actorId } : {}),
        ...(flag === ACTION_FLAG.DELETE ? { DeletedBy: actorId } : {}),
        ...(flag === ACTION_FLAG.ACTIVATE ? { ActivatedBy: actorId } : {}),
      };

      if (flag !== ACTION_FLAG.INSERT) {
        const id = targetId ?? editingId;
        if (id == null) return showToast("Missing record id");
        payload.ContractId = id;
      }

      const res = await api.post("/api/save_contract.php", payload);
      const result = Array.isArray(res?.data?.result)
        ? res.data.result[0]
        : res?.data?.result;

      const ok =
        result?.Success === true ||
        result?.Success === "true" ||
        result?.Success === 1 ||
        result?.Success === "1";

      if (!ok) {
        const msg = result?.Message || result?.Error || "API error";
        setErrors((p) => ({ ...p, _server: msg }));
        throw new Error(msg);
      }

      const successMsg =
        result?.Message ||
        (flag === ACTION_FLAG.DELETE ? "Archived" : flag === ACTION_FLAG.ACTIVATE ? "Restored" : "Saved");
      showToast(successMsg);

      if (flag === ACTION_FLAG.DELETE) {
        actuallyCloseModal();
        setSearchTerm("");
        setShowDeleted(true);
        return;
      }

      if (flag === ACTION_FLAG.ACTIVATE) {
        setShowDeleted(false);
        return;
      }

      actuallyCloseModal();
      await loadContracts();
    } catch (err) {
      console.error("save_contract error", err?.response?.data || err);
      showToast(err?.message || "Network/API error");
    }
  }

  const onSave = async () => {
    if (editingId == null) await mutate(ACTION_FLAG.INSERT);
    else await mutate(ACTION_FLAG.UPDATE, editingId);
  };

  const onDelete = async (id) => {
    if (id == null) return showToast("This row has no server id; nothing to delete.");
    await mutate(ACTION_FLAG.DELETE, id);
  };

  const onActivate = async (id) => {
    await mutate(ACTION_FLAG.ACTIVATE, id);
  };

  const filtered = contracts.filter((c) =>
    String(c.Name ?? "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  /* ----------------------- Menu close + keyboard saves ---------------------- */
  useEffect(() => {
    const onDocMouseDown = (e) => {
      const inside = e.target.closest?.('[data-portal-menu="contracttype"]');
      if (!inside) setMenuOpenId(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setMenuOpenId(null);
      if (formVisible) {
        if (e.key === "F2") {
          e.preventDefault();
          document.activeElement?.blur();
          onSave();
        }
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          document.activeElement?.blur();
          onSave();
        }
      }
    };
    const onScrollOrResize = () => setMenuOpenId(null);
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
  }, [formVisible, onSave]);

  const firstInputRef = useRef(null);
  useEffect(() => {
    if (formVisible) setTimeout(() => firstInputRef.current?.focus(), 60);
  }, [formVisible]);

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-slate-900 dark:text-slate-100 flex items-center justify-center">
        Please log in to manage Contract Types.
      </div>
    );
  }

  const REQUIRED = new Set(["Name"]);
  const labelNode = (label, name) => (
    <span>
      {label} {REQUIRED.has(name) && <span className="text-red-500">*</span>}
    </span>
  );

  const headBg = showDeleted ? "bg-red-700" : "bg-cyan-800";
  const headBorder = showDeleted ? "border-red-600/40" : "border-cyan-700/40";

  return (
    <div
      className="min-h-screen bg-gray-50 dark:bg-slate-900 dark:text-slate-100 flex flex-col"
      style={{ paddingLeft: "var(--sidebar-w, 0px)" }}
    >
      {/* Sticky header */}
      <div className="flex flex-col sm:flex-row items-center justify-between shadow-sm border-b border-gray-200 dark:border-slate-700 px-4 py-3 sticky top-0 z-20 bg-white dark:bg-slate-800">
        <h1
          className={`text-lg font-semibold ${
            showDeleted ? "text-red-700 dark:text-red-400" : "text-gray-800 dark:text-slate-100"
          }`}
        >
          {showDeleted ? "Deleted Contract Types" : "Contract Types"}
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
              className="w-full pl-10 pr-3 py-2 border rounded-lg text-sm
                         bg-white dark:bg-slate-900
                         text-slate-900 dark:text-slate-100
                         border-slate-200 dark:border-slate-700
                         placeholder-slate-400
                         focus:ring-2 focus:ring-cyan-800 focus:border-cyan-800"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-2 ml-auto">
            {/* (Dark mode button removed) */}
            <button
              type="button"
              onClick={openNewModal}
              disabled={showDeleted}
              aria-disabled={showDeleted}
              title={showDeleted ? "Switch to Active to add a new contract type" : "Add Contract Type"}
              className={`px-4 py-2 rounded-lg text-sm ${
                showDeleted
                  ? "bg-cyan-600 text-white opacity-50 cursor-not-allowed"
                  : "bg-cyan-600 text-white hover:bg-cyan-700"
              }`}
            >
              Add Contract Type
            </button>

            <button
              type="button"
              onClick={loadContracts}
              className="px-4 py-2 rounded-lg text-sm border
                         border-cyan-900/40 dark:border-cyan-700/50
                         bg-white dark:bg-slate-800
                         text-cyan-900 dark:text-cyan-300
                         flex items-center gap-2 hover:bg-cyan-50 dark:hover:bg-slate-700"
              title="Refresh"
            >
              <RotateCcw size={16} /> Refresh
            </button>

            {/* Show Deleted toggle */}
            <button
              type="button"
              onClick={() => setShowDeleted((v) => !v)}
              className={`px-4 py-2 rounded-lg text-sm border transition ${
                showDeleted
                  ? "bg-red-600 text-white border-red-600 hover:bg-red-700"
                  : "bg-white dark:bg-transparent text-red-700 dark:text-red-400 border-red-600 dark:border-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
              }`}
              aria-pressed={showDeleted}
              title={showDeleted ? "Show Active" : "Show Deleted"}
            >
              {showDeleted ? "Show Active" : "Show Deleted"}
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="px-4 py-4">
          <div className="border border-gray-300 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-800">
            <table className="w-full border-collapse table-auto">
              <colgroup>
                <col style={{ width: "72px" }} />
                <col />
                <col style={{ width: "140px" }} />
                <col style={{ width: "110px" }} />
              </colgroup>

              <thead className={headBg}>
                <tr>
                  <th className={`sticky top-0 z-10 ${headBg} px-4 py-3 text-center text-xs font-medium text-white uppercase border-b ${headBorder}`}>
                    No.
                  </th>
                  <th className={`sticky top-0 z-10 ${headBg} px-4 py-3 text-left text-xs font-medium text-white uppercase border-b ${headBorder}`}>
                    Contract Name
                  </th>
                  <th className={`sticky top-0 z-10 ${headBg} px-4 py-3 text-center text-xs font-medium text-white uppercase border-b ${headBorder}`}>
                    Display Index
                  </th>
                  <th className={`sticky top-0 z-10 ${headBg} px-4 py-3 text-left text-xs font-medium text-white uppercase border-b ${headBorder}`}>
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-200 dark:divide-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                      Loading...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                      No contract types found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r, idx) => (
                    <tr
                      key={r.id ?? `row-${idx}`}
                      className="transition-colors duration-200 cursor-pointer
                                 odd:bg-gray-100 even:bg-gray-200 hover:bg-emerald-100
                                 dark:odd:bg-slate-800 dark:even:bg-slate-800/80
                                 dark:hover:bg-slate-700 dark:text-slate-100"
                    >
                      <td className="px-4 py-3 text-center">{idx + 1}</td>
                      <td className="px-4 py-3">{r.Name}</td>
                      <td className="px-4 py-3 text-center">{r.DisplayIndex || ""}</td>
                      <td className="px-4 py-3">
                        <div className="relative inline-block z-[2000]">
                          <MoreVertical
                            size={18}
                            className="cursor-pointer inline-block text-slate-700 dark:text-slate-200"
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              setMenuAnchorRect(rect);
                              setMenuOpenId((prev) => (prev === r.id ? null : r.id));
                            }}
                          />
                          {menuOpenId === r.id && (
                            <PortalMenu anchorRect={menuAnchorRect} onClose={() => setMenuOpenId(null)}>
                              <button
                                onClick={() => {
                                  openEditModal(r.id);
                                  setMenuOpenId(null);
                                }}
                                className="block w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-700 text-sm"
                              >
                                Edit
                              </button>
                              {showDeleted ? (
                                <button
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    onActivate(r.id);
                                  }}
                                  className="block w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-700 text-sm text-emerald-700 dark:text-emerald-300"
                                >
                                  Restore
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    onDelete(r.id);
                                  }}
                                  className="block w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-700 text-sm text-red-600 dark:text-red-400"
                                >
                                  Delete
                                </button>
                              )}
                            </PortalMenu>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal */}
      {formVisible && (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/40">
          <div
            className="bg-white dark:bg-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl w-[95%] sm:w-[720px] flex flex-col animate-scaleIn border border-slate-200 dark:border-slate-700"
            role="dialog"
            aria-modal="true"
          >
            {/* Header */}
            <div className="px-6 pt-6 pb-2 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-semibold text-gray-800 dark:text-slate-100">
                  {editingId !== null ? "Edit Contract Type" : "Add New Contract Type"}
                </h2>
                {errors._server && (
                  <div className="text-sm text-red-500 mt-2">{errors._server}</div>
                )}
              </div>
              <button
                onClick={requestCloseModal}
                className="text-gray-500 dark:text-slate-400 hover:text-red-500 text-xl"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {/* Body */}
            <div className="px-6 pb-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSave();
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                {[
                  { name: "Name", label: "Contract Name", type: "text" },
                  { name: "DisplayIndex", label: "Display Index", type: "number" },
                ].map((f, i) => (
                  <div key={f.name} className="flex flex-col">
                    <label className="text-sm text-gray-700 dark:text-slate-300 mb-1">
                      {labelNode(f.label, f.name)}
                    </label>
                    <input
                      ref={i === 0 ? firstInputRef : undefined}
                      name={f.name}
                      value={formData[f.name]}
                      onChange={handleInputChange}
                      type={f.type}
                      inputMode={f.type === "number" ? "numeric" : undefined}
                      pattern={f.type === "number" ? "[0-9]*" : undefined}
                      min={f.type === "number" ? 0 : undefined}
                      step={f.type === "number" ? "1" : undefined}
                      className={`px-3 py-2 border rounded-lg text-sm
                                  bg-white dark:bg-slate-900
                                  text-slate-900 dark:text-slate-100
                                  border-slate-200 dark:border-slate-700
                                  focus:ring-2 focus:ring-cyan-800 focus:border-cyan-700
                                  ${errors[f.name] ? "border-red-500" : ""}`}
                    />
                    {errors[f.name] && (
                      <span className="text-xs text-red-500 mt-1">{errors[f.name]}</span>
                    )}
                  </div>
                ))}
              </form>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 flex items-center justify-end gap-4 border-t border-slate-200 dark:border-slate-700">
              <span className="text-xs text-gray-500 dark:text-slate-400 select-none">
                press F2 to save and Esc to cancel
              </span>
              <button
                onClick={requestCloseModal}
                className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-sm dark:text-slate-100"
              >
                Cancel
              </button>
              <button
                onClick={onSave}
                className="px-4 py-2 rounded-lg text-sm text-white bg-cyan-600 hover:bg-cyan-700"
              >
                {editingId !== null ? "Update" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved confirm */}
      {unsavedConfirm && (
        <div className="fixed inset-0 z-[6500] flex items-center justify-center bg-black/40">
          <div className="bg-white dark:bg-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl w-[95%] sm:w-[420px] p-5 animate-scaleIn border border-slate-200 dark:border-slate-700">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">Discard changes?</h3>
              <button
                onClick={() => setUnsavedConfirm(false)}
                className="text-gray-500 dark:text-slate-400 hover:text-red-500 text-lg"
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
                className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-sm dark:text-slate-100"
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

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 left-4 bg-yellow-400 dark:bg-amber-400 text-black px-4 py-2 rounded shadow-lg animate-slideIn flex items-center gap-2 z-[8000]">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="ml-2" aria-label="Close toast">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Utilities */}
      <style>{`
        @keyframes scaleIn {0%{opacity:0;transform:translateY(6px) scale(0.99);}100%{opacity:1;transform:translateY(0) scale(1);} }
        .animate-scaleIn { animation: scaleIn 180ms cubic-bezier(.2,.9,.2,1) forwards; }
        @keyframes slideIn {0%{opacity:0;transform:translateX(-20px);}100%{opacity:1;transform:translateX(0);} }
        .animate-slideIn { animation: slideIn 250ms ease forwards; }
      `}</style>
    </div>
  );
}