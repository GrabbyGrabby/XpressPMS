// src/pages/RateType.jsx
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import ReactDOM from "react-dom";
import axios from "axios";
import { Search, MoreVertical, X } from "lucide-react";
import { API_CREDENTIALS } from "../config/api";
import { useUser } from "../Context/UserContext.jsx";

/** --------------------------------------------------------------------------
 *  RoomRateType — Active & Deleted views (Dark theme + Show Deleted/Show Active)
 *  - Active list: /api/get_room_rate_type_list.php
 *  - Deleted list: /api/get_room_rate_type_list_deleted.php
 *  - Save/Update/Delete/Activate: /api/save_room_rate_type.php
 *  - Fields: Name, Alias (auto from name), Display Index, Rate Type, Qty, Description
 *  - F2 = Save (inside modal), Esc = Cancel (close modal / confirm if dirty)
 *  --------------------------------------------------------------------------*/

// Uppercase the first letter of every word (keeps the rest as typed)
const capitalizeWords = (str) =>
  String(str).replace(/\b([a-z])/gi, (_, ch) => ch.toUpperCase());

const isServerId = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0;
};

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
      data-portal-menu="ratetype"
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

const EMPTY_FORM = {
  name: "",
  alias: "",
  displayIndex: "",
  rateType: "",
  quantity: "",
  description: "",
};

// Map API → UI model
function extractIdFromApiRecord(r) {
  const candidates = [r?.RoomRateID];
  for (const c of candidates) {
    if (c == null || c === "") continue;
    const n = Number(c);
    if (!Number.isNaN(n) && n > 0) return n;
    return String(c);
  }
  return null;
}

function aliasFromName(name) {
  return String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

// pull ids from user session in various shapes
function getIdsFromUser(user) {
  if (!user) return { hotelId: null, userId: null };
  const hotelId =
    user.hotelId ?? user.HotelId ?? user.hotel_id ?? user?.profile?.hotelId ?? null;
  const userId =
    user.userId ?? user.UserId ?? user.user_id ?? user?.profile?.userId ?? null;
  const toNum = (v) => (v == null ? null : Number(v) || null);
  return { hotelId: toNum(hotelId), userId: toNum(userId) };
}

export default function RoomRateType() {
  const { user } = useUser();
  const { hotelId, userId } = getIdsFromUser(user);

  // ── Sidebar width sync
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

  // ── UI State
  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [menuAnchorRect, setMenuAnchorRect] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");

  const [rows, setRows] = useState([]); // ACTIVE (server)
  const [deletedRows, setDeletedRows] = useState([]); // DELETED (server)
  const [loading, setLoading] = useState(false);
  const [loadingDeleted, setLoadingDeleted] = useState(false);
  const [errors, setErrors] = useState({});
  const [toast, setToast] = useState(null);
  const [viewDeleted, setViewDeleted] = useState(false);

  const [formData, setFormData] = useState(EMPTY_FORM);
  const [aliasManual, setAliasManual] = useState(false);
  const firstInputRef = useRef(null);

  // For change detection baseline
  const initialFormRef = useRef(null);
  // Close confirm state
  const [confirmClose, setConfirmClose] = useState({ open: false });

  // ── Toast
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 6000);
  };

  // ── Client meta (for API payload)
  const [clientIp, setClientIp] = useState("");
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

  // Guards
  function ensureSessionIds() {
    if (!hotelId || !userId) {
      showToast("Missing session (HotelId/UserId). Please sign in.");
      return false;
    }
    return true;
  }

  // ── Helpers: validation and closing
  function validate(d) {
    const e = {};
    const name = String(d.name || "").trim();
    const alias = String(d.alias || "").trim();
    const rateType = String(d.rateType || "").trim();
    const displayIndexNum = Number(d.displayIndex);
    const quantityNum = Number(d.quantity);

    if (!name) e.name = "Name is required";
    if (!alias) e.alias = "Alias is required";
    if (!rateType) e.rateType = "Rate Type is required";

    if (!Number.isFinite(displayIndexNum) || displayIndexNum < 0) {
      e.displayIndex = "Display Index must be a non-negative number";
    }
    if (!Number.isFinite(quantityNum) || quantityNum < 1 || !Number.isInteger(quantityNum)) {
      e.quantity = "Qty must be an integer of at least 1";
    }
    return e;
  }

  function closeModal() {
    setFormVisible(false);
    setEditingId(null);
    setAliasManual(false);
    setErrors({});
    initialFormRef.current = null;
  }

  // ── ACTIVE LIST (server)
  const refreshActive = useCallback(async () => {
    setLoading(true);
    try {
      if (!ensureSessionIds()) return;
      const { FromDevice, NetworkType, ClientIp } = getClientMeta();

      const res = await axios.post("/api/get_room_rate_type_list.php", {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId: hotelId,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy: userId,
      });

      const result = res?.data?.result || [];
      const mapped = result
        .filter((r) => !r?.Error)
        .map((r) => {
          const id = extractIdFromApiRecord(r);
          return {
            id: id ?? null,
            name: r?.RoomRateName ?? r?.RRateName ?? "",
            alias:
              r?.Alise ??
              r?.Alias ??
              r?.RoomRateAlise ??
              r?.RRateAlise ??
              aliasFromName(r?.RoomRateName ?? r?.RRateName ?? ""),
            displayIndex: r?.DisplayIndex ?? "",
            rateType: r?.RRateType ?? "",
            quantity: r?.RRateTypeQty ?? "",
            description: r?.RoomRateDiscription ?? r?.RRateDiscription ?? r?.Discription ?? "",
          };
        })
        .sort((a, b) => {
          const ai = Number(a.displayIndex);
          const bi = Number(b.displayIndex);
          if (ai !== bi) return ai - bi;
          return String(a.name).localeCompare(String(b.name));
        });

      setRows(mapped);

      const errorBlock = result.find((r) => r?.Error);
      if (errorBlock?.Error) showToast(errorBlock.Error);
    } catch (err) {
      console.error("GetActiveRoomRateTypes API error:", err);
      showToast("Could not load active rate types (check proxy/API).");
    } finally {
      setLoading(false);
    }
  }, [clientIp, hotelId, userId]);

  // ── DELETED LIST (server)
  const refreshDeleted = useCallback(async () => {
    setLoadingDeleted(true);
    try {
      if (!ensureSessionIds()) return;
      const { FromDevice, NetworkType, ClientIp } = getClientMeta();

      const res = await axios.post("/api/get_room_rate_type_list_deleted.php", {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId: hotelId,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy: userId,
      });

      const result = res?.data?.result || [];
      const mapped = result
        .filter((r) => !r?.Error)
        .map((r) => ({
          id: extractIdFromApiRecord(r),
          name: r?.RoomRateName ?? "",
          alias: r?.Alise ?? "",
          displayIndex: r?.DisplayIndex ?? "",
          rateType: r?.RRateType ?? "",
          quantity: r?.RRateTypeQty ?? "",
          description: r?.Discription ?? "",
        }))
        .sort((a, b) => {
          const ai = Number(a.displayIndex) || 0;
          const bi = Number(b.displayIndex) || 0;
          if (ai !== bi) return ai - bi;
          return String(a.name).localeCompare(String(b.name));
        });

      setDeletedRows(mapped);

      const errorBlock = result.find((r) => r?.Error);
      if (errorBlock?.Error) showToast(errorBlock.Error);
    } catch (err) {
      console.error("GetDeletedRoomRateTypes API error:", err);
      showToast("Could not load deleted rate types (check proxy/API).");
    } finally {
      setLoadingDeleted(false);
    }
  }, [clientIp, hotelId, userId]);

  useEffect(() => {
    refreshActive();
  }, [refreshActive]);

  useEffect(() => {
    if (viewDeleted) refreshDeleted();
  }, [viewDeleted, refreshDeleted, hotelId, userId]);

  // ── Modal: scroll lock
  useEffect(() => {
    if (!formVisible) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [formVisible]);

  // Focus first input when modal opens
  useEffect(() => {
    if (!formVisible) return;
    const t = setTimeout(() => firstInputRef.current?.focus(), 100);
    return () => clearTimeout(t);
  }, [formVisible]);

  // ── Keyboard shortcuts (single effect): F2 save, Esc cancel
  function hasFormChanged() {
    const baseline = initialFormRef.current ?? { ...EMPTY_FORM, aliasManual: false, editingId: null };
    const cur = { ...formData, aliasManual: !!aliasManual, editingId: editingId ?? null };
    return JSON.stringify(cur) !== JSON.stringify(baseline);
  }
  useEffect(() => {
    function onKey(e) {
      if (!formVisible) return;
      if (e.key === "F2") {
        e.preventDefault();
        onSaveClick();
      } else if (e.key === "Escape") {
        e.preventDefault();
        if (hasFormChanged()) setConfirmClose({ open: true });
        else closeModal();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [formVisible, formData, aliasManual, editingId]);

  // ── Modal open
  const openNewModal = async () => {
    if (!ensureSessionIds()) return;

    try {
      // Reset form state
      setEditingId(null);
      const init = { ...EMPTY_FORM, displayIndex: "" };
      setFormData(init);
      initialFormRef.current = { ...init, aliasManual: false, editingId: null };
      setAliasManual(false);
      setErrors({});
      setFormVisible(true);

      // Fetch next Display Index from API
      const { FromDevice, NetworkType, ClientIp } = getClientMeta();

      const res = await axios.post("/api/get_combo_boxes.php", {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId: hotelId,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy: userId,
        DisplayIndexFlag: 2,
      });

      // Try multiple possible response shapes
      let nextIndex = null;
      const candidates = [
        res?.data?.display_index?.display_index?.[0]?.DisplayIndex,
        res?.data?.display_index?.[0]?.DisplayIndex,
        res?.data?.DisplayIndex,
        res?.data?.result?.[0]?.DisplayIndex,
      ];

      for (const candidate of candidates) {
        if (candidate != null && candidate !== "") {
          const num = Number(candidate);
          if (Number.isFinite(num)) {
            nextIndex = num;
            break;
          }
        }
      }

      if (nextIndex != null) {
        setFormData((prev) => ({ ...prev, displayIndex: String(nextIndex) }));
      } else {
        // Fallback: use local max + 1
        const localMax = rows.reduce((max, r) => {
          const n = Number(r.displayIndex);
          return Number.isFinite(n) ? Math.max(max, n) : max;
        }, 0);
        const fallbackIndex = localMax + 1;
        setFormData((prev) => ({ ...prev, displayIndex: String(fallbackIndex) }));
        showToast("Display Index API unavailable — using local next index");
      }
    } catch (err) {
      console.error("Fetch DisplayIndex API error:", err);
      const localMax = rows.reduce((max, r) => {
        const n = Number(r.displayIndex);
        return Number.isFinite(n) ? Math.max(max, n) : max;
      }, 0);
      const fallbackIndex = localMax + 1;
      setFormData((prev) => ({ ...prev, displayIndex: String(fallbackIndex) }));
      showToast("Could not fetch Display Index from API — using local fallback");
    }
  };

  // ── API: SaveRoomRateType
  async function callSaveRoomRateType(payload) {
    try {
      const res = await axios.post("/api/save_room_rate_type.php", payload);
      const block = Array.isArray(res?.data?.result) ? res.data.result[0] : null;
      if (block?.Error) {
        return { ok: false, message: block.Error };
      }
      return { ok: !!block?.Success, message: block?.Message || "Succeeded" };
    } catch (err) {
      console.error("SaveRoomRateType API error:", err);
      return { ok: false, message: "Network/API error calling save_room_rate_type.php" };
    }
  }

  function buildBasePayload() {
    if (!ensureSessionIds()) return null;
    const { FromDevice, NetworkType, ClientIp } = getClientMeta();
    return {
      ApiUser: API_CREDENTIALS.ApiUser,
      ApiPass: API_CREDENTIALS.ApiPass,
      HotelId: hotelId,
      FromDevice,
      NetworkType,
      ClientIp,
      CreatedBy: userId,
    };
  }

  // ── Save/Update
  async function onSaveClick() {
    // ensure alias auto-population if empty
    if (!String(formData.alias || "").trim() && String(formData.name || "").trim()) {
      setFormData((p) => ({ ...p, alias: aliasFromName(p.name) }));
    }

    const v = validate({ ...formData, alias: formData.alias || aliasFromName(formData.name) });
    setErrors(v);
    if (Object.keys(v).length) {
      showToast("Fix validation errors first");
      return;
    }

    const payloadForUI = {
      name: capitalizeWords(formData.name.trim()),
      alias: formData.alias.trim(),
      displayIndex: Number(formData.displayIndex),
      rateType: formData.rateType.trim(),
      quantity: Number(formData.quantity),
      description: (formData.description || "").trim(),
    };

    const base = buildBasePayload();
    if (!base) return;

    const isUpdate = isServerId(editingId);
    const apiPayload = {
      ...base,
      action_flag: isUpdate ? 2 : 1, // 1=Insert, 2=Update
      ...(isUpdate ? { RoomRateID: editingId } : {}),
      Alise: payloadForUI.alias,
      RoomRateName: payloadForUI.name,
      RRateType: payloadForUI.rateType,
      RRateTypeQty: payloadForUI.quantity,
      Discription: payloadForUI.description,
      DisplayIndex: payloadForUI.displayIndex,
      RoomRateStatus: 1,
    };

    setLoading(true);
    try {
      const { ok, message } = await callSaveRoomRateType(apiPayload);
      if (!ok) {
        setErrors((e) => ({ ...e, _server: message || "Failed to save" }));
        showToast(message || "Failed to save");
        return;
      }

      showToast(message || (isUpdate ? "Updated" : "Saved"));
      await refreshActive();
      setFormVisible(false);
      setEditingId(null);
      setErrors({});
    } catch (e) {
      console.error(e);
      showToast("Failed to save");
    } finally {
      setLoading(false);
    }
  }

  // ── Delete
  async function onDeleteClick(id) {
    if (!id) return;
    if (!isServerId(id)) {
      showToast("This row hasn't been saved to the server yet; nothing to delete.");
      return;
    }

    const base = buildBasePayload();
    if (!base) return;

    const apiPayload = { ...base, action_flag: 3, RoomRateID: id }; // soft delete
    setLoading(true);
    try {
      const { ok, message } = await callSaveRoomRateType(apiPayload);
      if (!ok) {
        showToast(message || "Failed to delete");
        return;
      }
      showToast(message || "Deleted");
      await refreshActive();
    } catch (e) {
      console.error(e);
      showToast("Failed to delete");
    } finally {
      setLoading(false);
    }
  }

  // ── Activate from deleted
  async function onActivateClick(id) {
    if (!id) return;
    const base = buildBasePayload();
    if (!base) return;

    const apiPayload = { ...base, action_flag: 4, RoomRateID: id }; // activate
    setLoadingDeleted(true);
    try {
      const { ok, message } = await callSaveRoomRateType(apiPayload);
      if (!ok) {
        showToast(message || "Failed to activate");
        return;
      }
      showToast(message || "Activated");
      await refreshDeleted();
      await refreshActive();
      setViewDeleted(false);
    } catch (e) {
      console.error(e);
      showToast("Failed to activate");
    } finally {
      setLoadingDeleted(false);
    }
  }

  // ── Edit handler
  function EditData(id, sourceArray) {
    const r = sourceArray.find((x) => String(x.id) === String(id));
    if (!r) return showToast("Record not found");
    setEditingId(r.id);
    const init = {
      name: r.name ?? "",
      alias: r.alias ?? "",
      displayIndex: String(r.displayIndex ?? ""),
      rateType: r.rateType ?? "",
      quantity: String(r.quantity ?? ""),
      description: r.description ?? "",
    };
    setFormData(init);
    setAliasManual(true);
    setErrors({});
    setFormVisible(true);
    initialFormRef.current = { ...init, aliasManual: true, editingId: r.id };
  }

  // ── Search filters
  const filteredActive = useMemo(() => {
    const s = searchTerm.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r) =>
      [r.name, r.alias, r.rateType, r.description, r.displayIndex, r.quantity]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(s))
    );
  }, [rows, searchTerm]);

  const filteredDeleted = useMemo(() => {
    const s = searchTerm.trim().toLowerCase();
    if (!s) return deletedRows;
    return deletedRows.filter((r) =>
      [r.name, r.alias, r.description, r.displayIndex]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(s))
    );
  }, [deletedRows, searchTerm]);

  // ── Export CSV (active list)
  function ExportData() {
    if (!rows.length) {
      return showToast("No data to export");
    }

    const headers = ["Sr No", "Name", "Alias", "Display Index", "Rate Type", "Qty", "Description"];

    const data = rows.map((r, i) => [
      i + 1,
      r.name ?? "",
      r.alias ?? "",
      r.displayIndex ?? "",
      r.rateType ?? "",
      r.quantity ?? "",
      r.description ?? "",
    ]);

    const csvContent = [headers, ...data]
      .map((row) =>
        row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "rate_types.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast("Exported CSV successfully!");
  }

  // ── Inputs / Enter-to-next + Alias auto-fill
  const handleInputChange = (e) => {
    const { name, value } = e.target;

    setFormData((p) => {
      let next = { ...p, [name]: value };
      if (name === "name") {
        // Capitalize first letter of every word
        next.name = value
          .split(" ")
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
          .join(" ");

        if (!aliasManual) {
          next.alias = aliasFromName(next.name);
        }
      }

      if (name === "alias") {
        setAliasManual(true);
        if (value.trim() === "") setAliasManual(false);
      }

      return next;
    });
  };

  const handleKeyDownInput = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const form = e.target.form;
    if (!form) return;
    const elements = Array.from(form.elements).filter(
      (el) => !el.disabled && el.type !== "hidden"
    );
    const idx = elements.indexOf(e.target);
    if (idx >= 0 && idx < elements.length - 1) elements[idx + 1].focus();
  };

  // ── Delete confirmation state
  const [confirm, setConfirm] = useState({ open: false, id: null, name: "" });

  // ── Action menu closing
  useEffect(() => {
    const onDocMouseDown = (e) => {
      const isInside = e.target.closest?.('[data-portal-menu="ratetype"]');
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

  // Header theme helpers
  const headBg = viewDeleted ? "bg-red-700 dark:bg-red-800" : "bg-cyan-800 dark:bg-cyan-900";
  const headBorder = viewDeleted
    ? "border-red-600/40 dark:border-red-700/60"
    : "border-cyan-700/40 dark:border-cyan-700/60";
  const rowColorPalette = [{ hover: "hover:bg-emerald-100 dark:hover:bg-slate-700" }];

  // ── Render
  return (
    <div className="relative min-h-screen overflow-hidden flex flex-col pl-[var(--sidebar-w,0px)] bg-gray-50 dark:bg-slate-950">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-center justify-between bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 shadow-sm px-4 py-3 sticky top-0 z-20">
        <h1 className={`text-lg font-semibold ${viewDeleted ? "text-red-700 dark:text-red-400" : "text-gray-800 dark:text-slate-100"}`}>
          {viewDeleted ? "Deleted Room Rate Types" : "Room Rate Type"}
        </h1>
        <div className="flex items-center gap-3 w-full sm:w-auto mt-3 sm:mt-0">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 text-gray-400 dark:text-slate-400" size={18} />
            <input
              type="search"
              placeholder={viewDeleted ? "Search deleted name, alias..." : "Search by name, alias, rate type..."}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-gray-200 dark:border-slate-700"
            />
          </div>

          <div className="flex gap-2 ml-auto">
            <button
              onClick={openNewModal}
              disabled={viewDeleted}
              className={`px-4 py-2 rounded-lg text-sm ${viewDeleted ? "bg-cyan-500/40 text-white cursor-not-allowed" : "bg-cyan-600 text-white hover:bg-cyan-700"}`}
              title={viewDeleted ? "Disabled while viewing deleted list" : "Add Rate Type"}
            >
              Add Rate Type
            </button>

            {/* Show Deleted / Show Active toggle */}
            <button
              onClick={() => setViewDeleted((v) => !v)}
              className={`px-4 py-2 rounded-lg text-sm border transition ${viewDeleted ? "bg-red-600 text-white border-red-600 hover:bg-red-700" : "bg-white text-red-700 border-red-600 hover:bg-red-50 dark:bg-slate-900 dark:hover:bg-slate-800"}`}
              title={viewDeleted ? "Show Active" : "Show Deleted Rate Types"}
              aria-pressed={viewDeleted}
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

      {/* Tables */}
      <div className="flex-1 overflow-auto no-scrollbar">
        {!viewDeleted ? (
          // ===== ACTIVE LIST =====
          <table className="w-full border-collapse min-w-full table-auto">
            <thead className={headBg}>
              <tr>
                {["Sr No", "Name", "Alias", "Display Index", "Rate Type", "Qty", "Description", "Actions"].map((h) => (
                  <th
                    key={h}
                    className={`px-4 py-3 text-center text-xs font-medium text-white uppercase border-b ${headBorder}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : filteredActive.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    No records found.
                  </td>
                </tr>
              ) : (
                filteredActive.map((r, idx) => {
                  const palette = rowColorPalette[idx % rowColorPalette.length];
                  const hasServerId = isServerId(r.id);
                  return (
                    <tr
                      key={r.id ?? `row-${idx}`}
                      className={`transition-colors duration-200 odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800 ${palette.hover}`}
                    >
                      <td className="px-4 py-3 text-center">{idx + 1}</td>
                      <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.name}</td>
                      <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.alias}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.displayIndex}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.rateType}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.quantity}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.description}</td>
                      <td className="px-2 py-2 text-right w-0">
                        <div className="relative inline-block z-[2000]">
                          <button
                            aria-label="Open actions"
                            className="p-1 rounded hover:bg-gray-300/50 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-200"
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
                                  EditData(r.id, rows);
                                  setMenuOpenId(null);
                                }}
                                className="block w-full text-center px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm text-slate-800 dark:text-slate-200"
                              >
                                Edit
                              </button>

                              <button
                                disabled={!hasServerId}
                                onClick={() => {
                                  if (!hasServerId) return;
                                  setMenuOpenId(null);
                                  setConfirm({ open: true, id: r.id, name: r.name || "" });
                                }}
                                className={`block w-full text-center px-3 py-2 text-sm ${
                                  hasServerId
                                    ? "hover:bg-gray-100 dark:hover:bg-slate-800 text-red-600"
                                    : "opacity-50 cursor-not-allowed text-red-400"
                                }`}
                              >
                                Delete
                              </button>

                              {!hasServerId && (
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
          // ===== DELETED LIST =====
          <table className="w-full border-collapse min-w-full table-auto">
            <thead className={headBg}>
              <tr>
                {["Sr No", "Name", "Alias", "Display Index", "Rate Type", "Qty", "Description", "Actions"].map((h) => (
                  <th
                    key={h}
                    className={`px-4 py-3 text-center text-xs font-medium text-white uppercase border-b ${headBorder}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
              {loadingDeleted ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : filteredDeleted.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    No deleted rate types found.
                  </td>
                </tr>
              ) : (
                filteredDeleted.map((r, idx) => {
                  const hasServerId = isServerId(r.id);
                  return (
                    <tr
                      key={r.id ?? `del-row-${idx}`}
                      className="transition-colors duration-200 odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800 hover:bg-rose-100 dark:hover:bg-slate-700/60"
                    >
                      <td className="px-4 py-3 text-center">{idx + 1}</td>
                      <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.name}</td>
                      <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.alias}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.displayIndex}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.rateType}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.quantity}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.description}</td>
                      <td className="px-2 py-2 text-right w-0">
                        <div className="relative inline-block z-[2000]">
                          <button
                            aria-label="Open actions"
                            className="p-1 rounded hover:bg-gray-300/50 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-200"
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
                                disabled={!hasServerId}
                                onClick={() => {
                                  if (!hasServerId) return;
                                  setMenuOpenId(null);
                                  onActivateClick(r.id);
                                }}
                                className={`block w-full text-left px-3 py-2 text-sm ${
                                  hasServerId
                                    ? "hover:bg-gray-100 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300"
                                    : "opacity-50 cursor-not-allowed"
                                }`}
                                title="Restore this Room Rate Type"
                              >
                                Restore
                              </button>
                              {!hasServerId && (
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

      {/* Create / Edit Modal */}
      {formVisible && (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/40">
          <div
            className="rounded-2xl shadow-2xl w-[95%] sm:w-[860px] flex flex-col animate-scaleIn bg-white dark:bg-slate-900"
            role="dialog"
            aria-modal="true"
          >
            <div className="px-6 pt-6 pb-2 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-semibold text-gray-800 dark:text-slate-100">
                  {editingId !== null ? "Edit Rate Type" : "Add New Rate Type"}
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
                {[
                  { name: "name", label: "Name", type: "text" },
                  { name: "alias", label: "Alias", type: "text" },
                  { name: "displayIndex", label: "Display Index", type: "number" },
                  { name: "rateType", label: "Rate Type", type: "text" },
                  { name: "quantity", label: "Qty", type: "number" },
                ].map((f, i) => (
                  <div key={f.name} className="flex flex-col">
                    <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">
                      {f.label}{" "}
                      {["name", "alias", "displayIndex", "rateType", "quantity"].includes(f.name) && (
                        <span className="text-red-500">*</span>
                      )}
                    </label>

                    <input
                      ref={i === 0 ? firstInputRef : undefined}
                      name={f.name}
                      value={formData[f.name]}
                      onChange={handleInputChange}
                      onKeyDown={handleKeyDownInput}
                      type={f.type}
                      inputMode={f.type === "number" ? "numeric" : undefined}
                      min={f.name === "quantity" ? 1 : 0}
                      step="1"
                      className={`px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 ${
                        errors[f.name] ? "border-red-500" : "border-gray-200 dark:border-slate-700"
                      }`}
                    />
                    {errors[f.name] && (
                      <span className="text-xs text-red-500 mt-1">{errors[f.name]}</span>
                    )}
                  </div>
                ))}

                <div className="sm:col-span-3">
                  <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">Description</label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDownInput}
                    rows={3}
                    placeholder="Optional notes"
                    className="w-full px-3 py-2 border rounded-lg text-sm focus:ring-cyan-500 focus:border-cyan-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-gray-200 dark:border-slate-700"
                  />
                </div>
              </form>
            </div>

            {/* Modal footer — F2/Esc hint immediately left of Cancel */}
            <div className="px-6 py-4 flex justify-end gap-3 border-t items-center border-gray-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 dark:text-slate-400 select-none">
                  Press <span className="font-medium">F2</span> to save, <span className="font-medium">Esc</span> to cancel
                </span>
                <button
                  onClick={() => {
                    if (hasFormChanged()) setConfirmClose({ open: true });
                    else closeModal();
                  }}
                  className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm text-slate-800 dark:text-slate-100"
                >
                  Cancel
                </button>
              </div>

              <button
                onClick={onSaveClick}
                className="px-4 py-2 rounded-lg text-sm text-white bg-cyan-600 hover:bg-cyan-700"
              >
                {editingId !== null ? "Update" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close-confirm modal */}
      {confirmClose.open && (
        <div className="fixed inset-0 z-[7000] flex items-center justify-center bg-black/40">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-[95%] sm:w-[420px] p-5 animate-scaleIn">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">Discard changes?</h3>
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

      {/* Delete Confirm Modal */}
      {confirm.open && (
        <div className="fixed inset-0 z-[7000] flex items-center justify-center bg-black/40">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-[95%] sm:w-[420px] p-5 animate-scaleIn">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">Delete Rate Type?</h3>
              <button
                onClick={() => setConfirm({ open: false, id: null, name: "" })}
                className="text-gray-500 hover:text-red-500 text-lg"
                aria-label="Close confirm"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300">
              This will delete{confirm.name ? <strong> “{confirm.name}”</strong> : null}. You can't undo this action here.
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
      `}</style>
    </div>
  );
}