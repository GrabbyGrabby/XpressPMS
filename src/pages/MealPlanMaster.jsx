// src/pages/MealPlanMaster.jsx
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import ReactDOM from "react-dom";
import axios from "axios";
import { Search, MoreVertical, X } from "lucide-react";
import { API_CREDENTIALS } from "../config/api";
import { useUser } from "../Context/UserContext.jsx";

/** ----------------------------------------------------------------------------
 * MealPlanMaster — Active & Deleted lists
 * Single endpoint save via /api/save_mealplan.php with action_flag 1|2|3|4
 * Fields: name, alias, displayIndex, description
 * Columns: Sr No, Meal Plan, Alias, Display Index, Description, Actions
 * Keyboard:
 *   F2   - Save form
 *   ESC  - Cancel form
 *   Enter- Next field (skips textarea)
 * Dark mode: tailwind 'dark:' variants throughout.
 * ----------------------------------------------------------------------------*/

const EMPTY_FORM = { name: "", alias: "", displayIndex: "", description: "" };

const isServerId = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0;
};

const capitalizeWords = (str) =>
  String(str).replace(/\b([a-z])/gi, (_, ch) => ch.toUpperCase());

function PortalMenu({ anchorRect, children, width = 180, onClose }) {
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
      data-portal-menu="mealplan"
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
      <div className="py-1">{children}</div>
    </div>
  );
  return ReactDOM.createPortal(node, document.body);
}

function getIdsFromUser(user) {
  if (!user) return { hotelId: null, userId: null };
  const hotelId =
    user.hotelId ??
    user.HotelId ??
    user.hotel_id ??
    user?.profile?.hotelId ??
    null;
  const userId =
    user.userId ??
    user.UserId ??
    user.user_id ??
    user?.profile?.userId ??
    null;
  const toNum = (v) => (v == null ? null : Number(v) || null);
  return { hotelId: toNum(hotelId), userId: toNum(userId) };
}

function getClientMeta() {
  const ua = navigator.userAgent ?? "";
  const FromDevice = /Mobi|Android/i.test(ua)
    ? "mobile"
    : /Tablet|iPad/i.test(ua)
    ? "tablet"
    : "web";

  const connectionType = navigator.connection?.effectiveType?.toLowerCase();
  const NetworkType = connectionType ?? "wifi";

  return { FromDevice, NetworkType, ClientIp: "" };
}

function normalizeMealPlanRow(r) {
  const id =
    r?.MealplanId ??
    r?.MealPlanId ??
    r?.MealPlanID ??
    r?.MealplanID ??
    r?.id ??
    null;
  const Name = r?.Name ?? r?.MealPlanName ?? r?.MealPlan ?? r?.name ?? "";
  const Alias = r?.Alise ?? r?.Alias ?? r?.MealPlanAlias ?? r?.alias ?? "";
  const DisplayIndex =
    r?.DisplayIndex ?? r?.displayIndex ?? r?.Index ?? r?.index ?? 0;
  const Description = r?.Discription ?? r?.Description ?? "";

  return {
    id: id != null ? (Number(id) || String(id)) : null,
    name: String(Name || "").trim(),
    alias: String(Alias || "").trim(),
    displayIndex: Number.isFinite(Number(DisplayIndex))
      ? Number(DisplayIndex)
      : 0,
    description: String(Description || "").trim(),
  };
}

function validate(form) {
  const e = {};
  const name = String(form.name || "").trim();
  const displayIndexNum = Number(form.displayIndex);
  if (!name) e.name = "Meal Plan is required";
  if (!Number.isFinite(displayIndexNum) || displayIndexNum < 0) {
    e.displayIndex = "Display Index must be a non-negative number";
  }
  return e;
}

async function callSaveMealPlan(payload) {
  try {
    const res = await axios.post("/api/save_mealplan.php", payload, {
      headers: { "Content-Type": "application/json" },
    });
    const block = Array.isArray(res?.data?.result) ? res.data.result[0] : res?.data?.result || null;
    if (!block) return { ok: false, message: "Unexpected API response" };
    if (block?.Error) return { ok: false, message: block.Error };
    if (block?.Success)
      return { ok: true, message: block?.Message || "Success" };
    return { ok: false, message: block?.Message || "Failed" };
  } catch (err) {
    console.error("SaveMealPlan API error:", err);
    return {
      ok: false,
      message: "Network/API error calling save_mealplan.php",
    };
  }
}

export default function MealPlanMaster({
  listApi = "/api/get_mealplan_list.php",
  listDeletedApi = "/api/get_mealplan_list_deleted.php",
}) {
  const { user } = useUser();
  const { hotelId, userId } = getIdsFromUser(user);

  // keep content padded for sidebar width
  const SIDEBAR_SELECTOR = "[data-app-sidebar]";
  useEffect(() => {
    const root = document.documentElement;
    const el = document.querySelector(SIDEBAR_SELECTOR);
    if (!el) {
      root.style.setProperty("--sidebar-w", "0px");
      return;
    }
    const setWidth = () =>
      root.style.setProperty(
        "--sidebar-w",
        `${el.getBoundingClientRect().width || 0}px`
      );
    setWidth();
    const ro = new ResizeObserver(setWidth);
    ro.observe(el);
    window.addEventListener("resize", setWidth);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", setWidth);
    };
  }, []);

  const [rows, setRows] = useState([]);
  const [deletedRows, setDeletedRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingDeleted, setLoadingDeleted] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [showDeleted, setShowDeleted] = useState(false); // <-- same UX as Contract Types
  const [searchTerm, setSearchTerm] = useState("");
  const [toast, setToast] = useState(null);

  const [menuOpenId, setMenuOpenId] = useState(null);
  const [menuAnchorRect, setMenuAnchorRect] = useState(null);

  const firstInputRef = useRef(null);
  const aliasInputRef = useRef(null);
  const displayIndexInputRef = useRef(null);
  const descriptionInputRef = useRef(null);
  const initialFormRef = useRef(null);
  const [confirmClose, setConfirmClose] = useState({ open: false });
  const [confirm, setConfirm] = useState({ open: false, id: null, name: "" });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  };

  function ensureSession() {
    if (!hotelId || !userId) {
      showToast("Missing session (HotelId/UserId). Please sign in.");
      return null;
    }
    return { HotelId: hotelId, UserId: userId };
  }

  const refreshActive = useCallback(async () => {
    setLoading(true);
    try {
      if (!ensureSession()) return;
      const res = await axios.post(listApi, {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId: String(hotelId ?? ""),
        CreatedBy: String(userId ?? ""),
      });
      const list = Array.isArray(res?.data?.result) ? res.data.result : [];
      const mapped = list
        .filter((r) => !r?.Error)
        .map(normalizeMealPlanRow)
        .sort((a, b) => {
          const ai = Number(a.displayIndex) || 0;
          const bi = Number(b.displayIndex) || 0;
          if (ai !== bi) return ai - bi;
          return String(a.name).localeCompare(String(b.name));
        });
      setRows(mapped);
      const errorBlock = list.find((r) => r?.Error);
      if (errorBlock?.Error) showToast(errorBlock.Error);
    } catch (err) {
      console.error("GetMealPlans ACTIVE error:", err);
      showToast("Could not load meal plans (check proxy/API).");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [listApi, hotelId, userId]);

  const refreshDeleted = useCallback(async () => {
    setLoadingDeleted(true);
    try {
      if (!ensureSession()) return;
      const res = await axios.post(listDeletedApi, {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId: String(hotelId ?? ""),
        CreatedBy: String(userId ?? ""),
      });
      const list = Array.isArray(res?.data?.result) ? res.data.result : [];
      const mapped = list
        .filter((r) => !r?.Error)
        .map(normalizeMealPlanRow)
        .sort((a, b) => {
          const ai = Number(a.displayIndex) || 0;
          const bi = Number(b.displayIndex) || 0;
          if (ai !== bi) return ai - bi;
          return String(a.name).localeCompare(String(b.name));
        });
      setDeletedRows(mapped);
      const errorBlock = list.find((r) => r?.Error);
      if (errorBlock?.Error) showToast(errorBlock.Error);
    } catch (err) {
      console.error("GetMealPlans DELETED error:", err);
      showToast("Could not load deleted meal plans (check proxy/API).");
      setDeletedRows([]);
    } finally {
      setLoadingDeleted(false);
    }
  }, [listDeletedApi, hotelId, userId]);

  useEffect(() => {
    refreshActive();
  }, [refreshActive]);

  useEffect(() => {
    if (showDeleted) refreshDeleted();
  }, [showDeleted, refreshDeleted]);

  function openNewModal() {
    if (!ensureSession()) return;
    setEditingId(null);
    const init = {
      ...EMPTY_FORM,
      displayIndex: nextDisplayIndex(rows),
    };
    setFormData(init);
    setErrors({});
    setFormVisible(true);
    initialFormRef.current = { ...init, editingId: null };
  }

  function nextDisplayIndex(list) {
    const max = (list || []).reduce((m, r) => {
      const n = Number(r.displayIndex);
      return Number.isFinite(n) ? Math.max(m, n) : m;
    }, 0);
    return String(max + 1);
  }

  useEffect(() => {
    if (!formVisible) return;
    const t = setTimeout(() => firstInputRef.current?.focus(), 120);
    return () => clearTimeout(t);
  }, [formVisible]);

  function closeModal() {
    setFormVisible(false);
    setEditingId(null);
    setErrors({});
    initialFormRef.current = null;
  }

  function hasFormChanged() {
    const baseline = initialFormRef.current ?? {
      ...EMPTY_FORM,
      editingId: null,
    };
    const cur = { ...formData, editingId: editingId ?? null };
    return JSON.stringify(cur) !== JSON.stringify(baseline);
  }

  async function onSaveClick() {
    const toSend = {
      name: String(formData.name || "").trim(),
      alias: String(formData.alias || "").trim(),
      displayIndex: Number(formData.displayIndex || 0),
      description: String(formData.description || "").trim(),
    };

    const v = validate({ ...toSend });
    setErrors(v);
    if (Object.keys(v).length) {
      showToast("Fix validation errors first");
      return;
    }

    const sess = ensureSession();
    if (!sess) return;
    const { FromDevice, NetworkType, ClientIp } = getClientMeta();

    const isUpdate = isServerId(editingId);
    const payload = {
      ApiUser: API_CREDENTIALS.ApiUser,
      ApiPass: API_CREDENTIALS.ApiPass,
      HotelId: String(sess.HotelId ?? ""),
      action_flag: String(isUpdate ? 2 : 1),
      MealplanId: isUpdate ? String(editingId) : "",
      Name: toSend.name,
      Alise: toSend.alias,
      Discription: toSend.description,
      DisplayIndex: String(toSend.displayIndex),
      ...(isUpdate
        ? { ModifiedBy: String(sess.UserId ?? "") }
        : { CreatedBy: String(sess.UserId ?? "") }),
      NetworkType,
      ClientIp,
      FromDevice,
    };

    const { ok, message } = await callSaveMealPlan(payload);
    if (!ok) {
      setErrors((e) => ({ ...e, _server: message || "Failed to save" }));
      showToast(message || "Failed to save");
      return;
    }

    showToast(message || (isUpdate ? "Updated" : "Saved"));
    await refreshActive();
    closeModal();
  }

  async function onDeleteClick(id) {
    if (!isServerId(id)) {
      showToast("This row hasn't been saved yet; nothing to delete.");
      return;
    }
    const sess = ensureSession();
    if (!sess) return;
    const { FromDevice, NetworkType, ClientIp } = getClientMeta();

    const payload = {
      ApiUser: API_CREDENTIALS.ApiUser,
      ApiPass: API_CREDENTIALS.ApiPass,
      HotelId: String(sess.HotelId ?? ""),
      action_flag: "3",
      MealplanId: String(id),
      DeletedBy: String(sess.UserId ?? ""),
      NetworkType,
      ClientIp,
      FromDevice,
    };

    const { ok, message } = await callSaveMealPlan(payload);
    if (!ok) return showToast(message || "Failed to delete");
    showToast(message || "Deleted");
    await refreshActive();
  }

  async function onActivateClick(id) {
    const sess = ensureSession();
    if (!sess) return;
    const { FromDevice, NetworkType, ClientIp } = getClientMeta();

    const payload = {
      ApiUser: API_CREDENTIALS.ApiUser,
      ApiPass: API_CREDENTIALS.ApiPass,
      HotelId: String(sess.HotelId ?? ""),
      action_flag: "4",
      MealplanId: String(id),
      NetworkType,
      ClientIp,
      FromDevice,
    };

    const { ok, message } = await callSaveMealPlan(payload);
    if (!ok) return showToast(message || "Failed to activate");
    showToast(message || "Activated");
    await refreshDeleted();
    await refreshActive();
    setShowDeleted(false);
  }

  function onEditRow(r, sourceArray) {
    const rec = (sourceArray || []).find((x) => String(x.id) === String(r.id));
    if (!rec) return showToast("Record not found");
    setEditingId(rec.id);
    const init = {
      name: rec.name ?? "",
      alias: rec.alias ?? "",
      displayIndex: String(rec.displayIndex ?? ""),
      description: rec.description ?? "",
    };
    setFormData(init);
    setErrors({});
    initialFormRef.current = { ...init, editingId: rec.id };
    setFormVisible(true);
  }

  const filteredActive = useMemo(() => {
    const s = searchTerm.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r) =>
      [r.name, r.alias, r.displayIndex, r.description]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(s))
    );
  }, [rows, searchTerm]);

  const filteredDeleted = useMemo(() => {
    const s = searchTerm.trim().toLowerCase();
    if (!s) return deletedRows;
    return deletedRows.filter((r) =>
      [r.name, r.alias, r.displayIndex, r.description]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(s))
    );
  }, [deletedRows, searchTerm]);

  function exportCsv() {
    if (!rows.length) return showToast("No data to export");

    const headers = [
      "Sr No",
      "Meal Plan",
      "Alias",
      "Display Index",
      "Description",
    ];

    const data = rows.map((r, i) => [
      i + 1,
      r.name ?? "",
      r.alias ?? "",
      r.displayIndex ?? "",
      r.description ?? "",
    ]);

    const csv = [headers, ...data]
      .map((row) =>
        row
          .map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "meal_plans.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Exported CSV successfully!");
  }

  // Global shortcuts for modal
  useEffect(() => {
    if (!formVisible) return;

    const handleKeyDown = (e) => {
      if (e.key === "F2") {
        e.preventDefault();
        onSaveClick();
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        if (hasFormChanged()) {
          setConfirmClose({ open: true });
        } else {
          closeModal();
        }
        return;
      }

      if (e.key === "Enter" && e.target.tagName !== "TEXTAREA") {
        e.preventDefault();
        const currentInput = e.target;

        if (currentInput === firstInputRef.current) {
          aliasInputRef.current?.focus();
        } else if (currentInput === aliasInputRef.current) {
          displayIndexInputRef.current?.focus();
        } else if (currentInput === displayIndexInputRef.current) {
          descriptionInputRef.current?.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [formVisible, formData, editingId]);

  // dismiss action menus
  useEffect(() => {
    const onDocMouseDown = (e) => {
      const isInside = e.target.closest?.('[data-portal-menu="mealplan"]');
      if (isInside) return;
      setMenuOpenId(null);
    };
    const onKey = (e) => e.key === "Escape" && setMenuOpenId(null);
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
  }, []);

  // Header styles switch like Contract Types
  const headBg = showDeleted ? "bg-red-700 dark:bg-red-800" : "bg-cyan-800 dark:bg-cyan-900";
  const headBorder = showDeleted ? "border-red-600/40 dark:border-red-700/60" : "border-cyan-700/40 dark:border-cyan-700/60";

  // shared input styles (avoid template strings spanning lines)
  const inputBase = [
    "px-3 py-2",
    "border rounded-lg text-sm",
    "focus:ring-cyan-800 focus:border-cyan-500",
    "bg-white dark:bg-slate-900",
    "text-slate-900 dark:text-slate-100",
  ];

  const inputOkBorder = "border-gray-200 dark:border-slate-700";
  const inputErrBorder = "border-red-500";

  return (
    <div
      className="relative min-h-screen overflow-hidden flex flex-col bg-gray-50 dark:bg-slate-950"
      style={{ paddingLeft: "var(--sidebar-w,0px)" }}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-center justify-between shadow-sm border-b border-gray-200 dark:border-slate-800 px-4 py-3 sticky top-0 z-20 bg-white dark:bg-slate-900">
        <h1
          className={[
            "text-lg font-semibold",
            showDeleted ? "text-red-700 dark:text-red-400" : "text-gray-800 dark:text-slate-100",
          ].join(" ")}
        >
          {showDeleted ? "Deleted Meal Plans" : "Meal Plan Master"}
        </h1>

        <div className="flex items-center gap-3 w-full sm:w-auto mt-3 sm:mt-0">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 text-gray-400 dark:text-slate-400" size={18} />
            <input
              type="search"
              placeholder={showDeleted ? "Search deleted..." : "Search meal plan or alias"}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={[
                "w-full pl-10 pr-3 py-2 rounded-lg text-sm",
                "border",
                "focus:ring-cyan-800 focus:border-cyan-800",
                "bg-white dark:bg-slate-900",
                "text-slate-900 dark:text-slate-100",
                "border-gray-200 dark:border-slate-700",
              ].join(" ")}
            />
          </div>

          <div className="flex gap-2 ml-auto">
            <button
              onClick={openNewModal}
              disabled={showDeleted}
              className={[
                "px-4 py-2 rounded-lg text-sm",
                showDeleted
                  ? "bg-cyan-500/40 text-white cursor-not-allowed"
                  : "bg-cyan-600 text-white hover:bg-cyan-700",
              ].join(" ")}
              title={showDeleted ? "Disabled while viewing deleted list" : "Add Meal Plan"}
            >
              Add Meal Plan
            </button>

            {/* EXACT same UX as Contract Types */}
            <button
              type="button"
              onClick={() => setShowDeleted((v) => !v)}
              className={[
                "px-4 py-2 rounded-lg text-sm border transition",
                showDeleted
                  ? "bg-red-600 text-white border-red-600 hover:bg-red-700"
                  : "bg-white text-red-700 border-red-600 hover:bg-red-50 dark:bg-slate-900 dark:hover:bg-slate-800",
              ].join(" ")}
              aria-pressed={showDeleted}
              title={showDeleted ? "Show Active" : "Show Deleted"}
            >
              {showDeleted ? "Show Active" : "Show Deleted"}
            </button>

            <button
              onClick={exportCsv}
              className="bg-gray-200 dark:bg-slate-800 text-gray-700 dark:text-slate-100 px-4 py-2 rounded-lg hover:bg-gray-300 dark:hover:bg-slate-700 text-sm"
            >
              Export
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto no-scrollbar">
        {!showDeleted ? (
          <table className="w-full border-collapse min-w-full table-auto">
            <thead className={[headBg].join(" ")}>
              <tr>
                {[
                  "Sr No",
                  "Meal Plan",
                  "Alias",
                  "Display Index",
                  "Description",
                  "Actions",
                ].map((h) => (
                  <th
                    key={h}
                    className={[
                      "px-4 py-3 text-center text-xs font-medium text-white uppercase border-b",
                      headBorder,
                    ].join(" ")}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : filteredActive.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    No records found.
                  </td>
                </tr>
              ) : (
                filteredActive.map((r, idx) => {
                  const hasId = isServerId(r.id);
                  return (
                    <tr
                      key={r.id ?? `row-${idx}`}
                      className="transition-colors duration-200 cursor-pointer odd:bg-gray-100 even:bg-gray-200 hover:bg-emerald-100 dark:odd:bg-slate-900 dark:even:bg-slate-800 dark:hover:bg-slate-700"
                    >
                      <td className="px-4 py-3 text-center">{idx + 1}</td>
                      <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.name}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.alias || "-"}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.displayIndex ?? 0}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.description || "-"}</td>
                      <td className="px-2 py-2 text-right w-0">
                        <div className="relative inline-block z-[2000]">
                          <button
                            aria-label="Open actions"
                            className="p-1 rounded hover:bg-gray-300/50 dark:hover:bg-slate-700/60 text-gray-700 dark:text-slate-200"
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              setMenuAnchorRect(rect);
                              setMenuOpenId((prev) => (prev === r.id ? null : r.id));
                            }}
                          >
                            <MoreVertical size={18} />
                          </button>

                          {menuOpenId === r.id && (
                            <PortalMenu anchorRect={menuAnchorRect} onClose={() => setMenuOpenId(null)}>
                              <button
                                onClick={() => {
                                  onEditRow(r, rows);
                                  setMenuOpenId(null);
                                }}
                                className="block w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm text-slate-800 dark:text-slate-200"
                              >
                                Edit
                              </button>

                              <button
                                disabled={!hasId}
                                onClick={() => {
                                  if (!hasId) return;
                                  setMenuOpenId(null);
                                  setConfirm({ open: true, id: r.id, name: r.name || "" });
                                }}
                                className={[
                                  "block w-full text-left px-3 py-2 text-sm",
                                  hasId
                                    ? "hover:bg-gray-100 dark:hover:bg-slate-800 text-red-600"
                                    : "opacity-50 cursor-not-allowed text-red-400",
                                ].join(" ")}
                              >
                                Delete
                              </button>

                              {!hasId && (
                                <div className="px-3 pt-1 pb-2 text-[11px] text-gray-500 dark:text-slate-400">
                                  This item has no server id yet.
                                </div>
                              )}
                            </PortalMenu>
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
          <table className="w-full border-collapse min-w-full table-auto">
            <thead className={[headBg].join(" ")}>
              <tr>
                {[
                  "Sr No",
                  "Meal Plan",
                  "Alias",
                  "Display Index",
                  "Description",
                  "Actions",
                ].map((h) => (
                  <th
                    key={h}
                    className={[
                      "px-4 py-3 text-center text-xs font-medium text-white uppercase border-b",
                      headBorder,
                    ].join(" ")}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
              {loadingDeleted ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : filteredDeleted.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    No deleted meal plans found.
                  </td>
                </tr>
              ) : (
                filteredDeleted.map((r, idx) => {
                  const hasId = isServerId(r.id);
                  return (
                    <tr
                      key={r.id ?? `del-row-${idx}`}
                      className="transition-colors duration-200 odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800"
                    >
                      <td className="px-4 py-3 text-center">{idx + 1}</td>
                      <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.name}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.alias || "-"}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.displayIndex ?? 0}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.description || "-"}</td>
                      <td className="px-2 py-2 text-right w-0">
                        <div className="relative inline-block z-[2000]">
                          <button
                            aria-label="Open actions"
                            className="p-1 rounded hover:bg-gray-300/50 dark:hover:bg-slate-700/60 text-gray-700 dark:text-slate-200"
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              setMenuAnchorRect(rect);
                              setMenuOpenId((prev) => (prev === r.id ? null : r.id));
                            }}
                          >
                            <MoreVertical size={18} />
                          </button>

                          {menuOpenId === r.id && (
                            <PortalMenu anchorRect={menuAnchorRect} onClose={() => setMenuOpenId(null)}>
                              <button
                                disabled={!hasId}
                                onClick={() => {
                                  if (!hasId) return;
                                  setMenuOpenId(null);
                                  onActivateClick(r.id);
                                }}
                                className={[
                                  "block w-full text-left px-3 py-2 text-sm",
                                  hasId
                                    ? "hover:bg-gray-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                                    : "opacity-50 cursor-not-allowed text-slate-400",
                                ].join(" ")}
                                title="Activate Meal Plan"
                              >
                                Restore
                              </button>
                              {!hasId && (
                                <div className="px-3 pt-1 pb-2 text-[11px] text-gray-500 dark:text-slate-400">
                                  Cannot activate without a server id.
                                </div>
                              )}
                            </PortalMenu>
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

      {/* Modal */}
      {formVisible && (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/40">
          <div
            className="rounded-2xl shadow-2xl w-[95%] sm:w-[720px] flex flex-col animate-scaleIn bg-white dark:bg-slate-900"
            role="dialog"
            aria-modal="true"
          >
            <div className="px-6 pt-6 pb-2 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-semibold text-gray-800 dark:text-slate-100">
                  {editingId !== null ? "Edit Meal Plan" : "Add New Meal Plan"}
                </h2>
                {errors._server && (
                  <div className="text-sm text-red-500 mt-2">{errors._server}</div>
                )}
              </div>
              <button
                onClick={() => {
                  if (hasFormChanged()) setConfirmClose({ open: true });
                  else closeModal();
                }}
                className="text-gray-500 hover:text-red-500 text-xl"
                aria-label="Close"
                title="Close (ESC)"
              >
                ✕
              </button>
            </div>

            <div className="px-6 pb-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSaveClick();
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-4"
              >
                {/* Meal Plan */}
                <div className="flex flex-col">
                  <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">
                    Meal Plan <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={firstInputRef}
                    name="name"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        name: capitalizeWords(e.target.value),
                      }))
                    }
                    type="text"
                    className={[
                      ...inputBase,
                      errors.name ? inputErrBorder : inputOkBorder,
                    ].join(" ")}
                    title="Press Enter to move to Alias field"
                  />
                  {errors.name && (
                    <span className="text-xs text-red-500 mt-1">{errors.name}</span>
                  )}
                </div>

                {/* Alias */}
                <div className="flex flex-col">
                  <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">Alias</label>
                  <input
                    ref={aliasInputRef}
                    name="alias"
                    value={formData.alias}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, alias: e.target.value }))
                    }
                    type="text"
                    className={[...inputBase, inputOkBorder].join(" ")}
                    title="Press Enter to move to Display Index field"
                  />
                </div>

                {/* Display Index */}
                <div className="flex flex-col">
                  <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">
                    Display Index <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={displayIndexInputRef}
                    name="displayIndex"
                    value={formData.displayIndex}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, displayIndex: e.target.value }))
                    }
                    type="number"
                    min={0}
                    step="1"
                    className={[
                      ...inputBase,
                      errors.displayIndex ? inputErrBorder : inputOkBorder,
                    ].join(" ")}
                    placeholder="0"
                    title="Press Enter to move to Description field"
                  />
                  {errors.displayIndex && (
                    <span className="text-xs text-red-500 mt-1">{errors.displayIndex}</span>
                  )}
                </div>

                {/* Description */}
                <div className="flex flex-col sm:col-span-3">
                  <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">Description</label>
                  <textarea
                    ref={descriptionInputRef}
                    name="description"
                    value={formData.description}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, description: e.target.value }))
                    }
                    className={[
                      "min-h-[96px] resize-y",
                      ...inputBase,
                      inputOkBorder,
                    ].join(" ")}
                    placeholder="Add a description for the meal plan"
                  />
                </div>
              </form>
            </div>

            <div className="px-6 py-4 flex justify-end gap-3 border-t border-gray-200 dark:border-slate-800 items-center">
              <button
                onClick={() => {
                  if (hasFormChanged()) setConfirmClose({ open: true });
                  else closeModal();
                }}
                className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm text-slate-800 dark:text-slate-100"
                title="Cancel (ESC)"
              >
                Cancel
              </button>
              <button
                onClick={onSaveClick}
                className="px-4 py-2 rounded-lg text-sm text-white bg-cyan-600 hover:bg-cyan-700"
                title="Save (F2)"
              >
                {editingId !== null ? "Update" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close confirm */}
      {confirmClose.open && (
        <div className="fixed inset-0 z-[7000] flex items-center justify-center bg-black/40">
          <div className="rounded-2xl shadow-2xl w-[95%] sm:w-[420px] p-5 animate-scaleIn bg-white dark:bg-slate-900">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">
                Discard changes?
              </h3>
              <button
                onClick={() => setConfirmClose({ open: false })}
                className="text-gray-500 hover:text-red-500 text-lg"
                aria-label="Close confirm"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300">
              You have unsaved changes. Are you sure you want to discard them?
            </p>

            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setConfirmClose({ open: false })}
                className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm text-slate-800 dark:text-slate-100"
              >
                Continue editing
              </button>
              <button
                onClick={() => {
                  setConfirmClose({ open: false });
                  closeModal();
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm"
              >
                Discard changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {confirm.open && (
        <div className="fixed inset-0 z-[7000] flex items-center justify-center bg-black/40">
          <div className="rounded-2xl shadow-2xl w-[95%] sm:w-[420px] p-5 animate-scaleIn bg-white dark:bg-slate-900">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">
                Delete Meal Plan?
              </h3>
              <button
                onClick={() => setConfirm({ open: false, id: null, name: "" })}
                className="text-gray-500 hover:text-red-500 text-lg"
                aria-label="Close confirm"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300">
              This will delete
              {confirm.name ? <strong> "{confirm.name}"</strong> : null}. You
              can't undo this here.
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

      {/* Utilities */}
      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        @keyframes scaleIn {0%{opacity:0;transform:translateY(6px) scale(0.99);}100%{opacity:1;transform:translateY(0) scale(1);} }
        .animate-scaleIn { animation: scaleIn 180ms cubic-bezier(.2,.9,.2,1) forwards; }
        @keyframes slideIn {0%{opacity:0;transform:translateX(-20px);}100%{opacity:1;transform:translateX(0);} }
        .animate-slideIn { animation: slideIn 250ms ease forwards; }
      `}</style>
    </div>
  );
}