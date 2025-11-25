// src/pages/RoomType.jsx
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import ReactDOM from "react-dom";
import axios from "axios";
import { Search, MoreVertical, X } from "lucide-react";
import { useUser } from "../Context/UserContext";
import { API_CREDENTIALS } from "../config/api";

/**
 * Debug toggle. You can add conditional logs if needed.
 */
const DEBUG = process.env.NODE_ENV !== "production";

/**
 * Shared Axios instance for JSON APIs via Vite proxy (/api/*).
 * We keep this generic and stateless.
 */
const api = axios.create({
  headers: { "Content-Type": "application/json" },
});

/* -----------------------------------------------------------------------------
 * PortalMenu
 * ---------------------------------------------------------------------------*/
function PortalMenu({ anchorRect, children, width = 136, onClose }) {
  if (!anchorRect) return null;

  const PAD = 8;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // Compute position with viewport clamping
  let left = Math.min(anchorRect.right - width, vw - width - PAD);
  let top = Math.min(anchorRect.bottom + 6, vh - 120 - PAD);
  left = Math.max(left, PAD);
  top = Math.max(top, PAD);

  const node = (
    <div
      data-portal-menu="roomtype"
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
 * RoomType Page
 * ---------------------------------------------------------------------------*/
export default function RoomType() {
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

  const [roomTypes, setRoomTypes] = useState([]);
  const [loading, setLoading] = useState(false);

  const [errors, setErrors] = useState({});
  const [toast, setToast] = useState(null);
  const [aliasManual, setAliasManual] = useState(false);

  const initialFormRef = useRef(null);
  const [unsavedConfirm, setUnsavedConfirm] = useState(false);

  const [viewDeleted, setViewDeleted] = useState(false);
  const [deletedRoomTypes, setDeletedRoomTypes] = useState([]);
  const [loadingDeleted, setLoadingDeleted] = useState(false);

  const [confirm, setConfirm] = useState({ open: false, id: null, name: "" });

  const [clientIp, setClientIp] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    alias: "",
    displayIndex: "",
    baseAdult: "",
    baseChild: "",
    maxAdult: "",
    maxChild: "",
    noOfRooms: "",
    description: "",
  });

  const ACTION_FLAG = Object.freeze({ SAVE: 1, UPDATE: 2, DELETE: 3, ACTIVE: 4 });

  /* ------------------------------ Helpers ------------------------------------ */
  const capitalizeFirst = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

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

  function computeAliasFromName(name) {
    if (!name) return "";
    const initials = name
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/[^A-Za-z0-9]/g, ""))
      .filter(Boolean)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("");
    return initials.slice(0, 3);
  }

  function extractIdFromApiRecord(r) {
    const candidates = [r?.RoomTypeID];
    for (const c of candidates) {
      if (c == null || c === "") continue;
      const n = Number(c);
      if (!Number.isNaN(n) && n > 0) return n;
      return String(c);
    }
    return null;
  }

  const NUMBER_FIELDS = new Set([
    "displayIndex",
    "baseAdult",
    "baseChild",
    "maxAdult",
    "maxChild",
    "noOfRooms",
  ]);
  const isNonNegIntStr = (v) => {
    const s = String(v ?? "").trim();
    return s !== "" && /^[0-9]+$/.test(s);
  };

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

  const readRooms = (obj) => obj?.NumberOfRomms ?? "";

  /* ------------------------------ Load room types (active) ------------------- */
  const loadRoomTypes = useCallback(async () => {
    try {
      setLoading(true);

      const { FromDevice, NetworkType, ClientIp } = getClientMeta();
      const { HotelId, UserId } = getSessionIds();

      const body = {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy: UserId,
      };

      const res = await api.post("/api/get_room_type_list.php", body);
      const result = res?.data?.result || [];

      const mapped = result.map((r) => {
        const id = extractIdFromApiRecord(r);
        const displayIndex = r?.DisplayIndex ?? "";
        return {
          id,
          name: r?.RTypeName ?? "",
          alias: r?.RTypeAlise ?? "",
          displayIndex,
          baseAdult: r?.BaseAdultQty ?? "",
          baseChild: r?.BasChildQty ?? "",
          maxAdult: r?.MaxAdultQty ?? "",
          maxChild: r?.MaxChildQty ?? "",
          noOfRooms: readRooms(r),
          description: r?.RTDiscription ?? "",
        };
      });

      mapped.sort((a, b) => {
        const ai = Number(a.displayIndex) || 0;
        const bi = Number(b.displayIndex) || 0;
        if (ai !== bi) return ai - bi;
        return String(a.name).localeCompare(String(b.name));
      });

      setRoomTypes(mapped);
    } catch (err) {
      console.error("GetRoomTypes API error:", err?.response?.data || err);
      showToast("Could Not Load Room Categories (Check API/Proxy).");
    } finally {
      setLoading(false);
    }
  }, [user, clientIp]);

  /* ------------------------------ Load room types (deleted) ------------------ */
  const loadDeletedRoomTypes = useCallback(async () => {
    try {
      setLoadingDeleted(true);

      const { FromDevice, NetworkType, ClientIp } = getClientMeta();
      const { HotelId, UserId } = getSessionIds();

      const body = {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy: UserId,
      };

      const res = await api.post("/api/get_room_type_list_deleted.php", body);
      const result = res?.data?.result || [];

      const mapped = result.map((r) => {
        const id = extractIdFromApiRecord(r);
        const displayIndex = r?.DisplayIndex ?? "";
        return {
          id,
          name: r?.RTypeName ?? "",
          alias: r?.RTypeAlise ?? "",
          displayIndex,
          baseAdult: r?.BaseAdultQty ?? "",
          baseChild: r?.BasChildQty ?? "",
          maxAdult: r?.MaxAdultQty ?? "",
          maxChild: r?.MaxChildQty ?? "",
          noOfRooms: readRooms(r),
          description: r?.RTDiscription ?? "",
        };
      });

      mapped.sort((a, b) => {
        const ai = Number(a.displayIndex) || 0;
        const bi = Number(b.displayIndex) || 0;
        if (ai !== bi) return ai - bi;
        return String(a.name).localeCompare(String(b.name));
      });

      setDeletedRoomTypes(mapped);
    } catch (err) {
      console.error("GetDeletedRoomTypes API error:", err?.response?.data || err);
      showToast("Could Not Load Deleted Room Categories (Check API/Proxy).");
    } finally {
      setLoadingDeleted(false);
    }
  }, [user, clientIp]);

  /* --------------------- Initial loads / view toggles ------------------------ */
  useEffect(() => {
    if (user) loadRoomTypes();
  }, [user, loadRoomTypes]);

  useEffect(() => {
    if (!user) return;
    if (viewDeleted) loadDeletedRoomTypes();
  }, [user, viewDeleted, loadDeletedRoomTypes]);

  /* --------------------- Modal scroll lock (UX nicety) ----------------------- */
  useEffect(() => {
    if (!formVisible) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [formVisible]);

  /* --------------------- Modal open (Create) + next DisplayIndex ------------- */
  const openNewModal = async () => {
    try {
      setEditingId(null);

      const init = {
        name: "",
        alias: "",
        displayIndex: "",
        baseAdult: "",
        baseChild: "",
        maxAdult: "",
        maxChild: "",
        noOfRooms: "",
        description: "",
      };
      setFormData(init);
      initialFormRef.current = init;
      setAliasManual(false);
      setErrors({});
      setFormVisible(true);

      const { FromDevice, NetworkType, ClientIp } = getClientMeta();
      const { HotelId, UserId } = getSessionIds();
      const req = {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy: UserId,
        DisplayIndexFlag: 1,
      };
      const res = await api.post("/api/get_combo_boxes.php", req);
      const nextIndex = res?.data?.display_index?.display_index?.[0]?.DisplayIndex ?? "";

      if (nextIndex !== "") {
        setFormData((prev) => ({ ...prev, displayIndex: nextIndex }));
      } else {
        showToast("No Display Index returned from API");
      }
    } catch (err) {
      console.error("Fetch DisplayIndex API error:", err?.response?.data || err);
      showToast("Could not fetch Display Index from API");
    }
  };

  /* --------------------- Modal open (Edit) ----------------------------------- */
  function EditData(id) {
    const r = roomTypes.find((rt) => String(rt.id) === String(id));
    if (!r) return showToast("Record Not Found.");

    setEditingId(r.id);

    const init = {
      name: r.name ?? "",
      alias: r.alias ?? "",
      displayIndex: r.displayIndex ?? "",
      baseAdult: r.baseAdult ?? "",
      baseChild: r.baseChild ?? "",
      maxAdult: r.maxAdult ?? "",
      maxChild: r.maxChild ?? "",
      noOfRooms: r.noOfRooms ?? "",
      description: r.description ?? "",
    };

    setFormData(init);
    initialFormRef.current = init;
    setAliasManual(true);
    setErrors({});
    setFormVisible(true);
  }

  /* ----------------------- Modal close handlers ------------------------------ */
  const actuallyCloseModal = useCallback(() => {
    setFormVisible(false);
    setEditingId(null);
    setErrors({});
    setUnsavedConfirm(false);
  }, []);

  const requestCloseModal = useCallback(() => {
    if (isDirty) {
      setUnsavedConfirm(true);
    } else {
      actuallyCloseModal();
    }
  }, [isDirty, actuallyCloseModal]);

  const firstInputRef = useRef(null);
  useEffect(() => {
    if (formVisible) setTimeout(() => firstInputRef.current?.focus(), 60);
  }, [formVisible]);

  /* ---------------------------- Form handlers -------------------------------- */
  const handleInputChange = (e) => {
    const { name } = e.target;
    let { value } = e.target;

    if (NUMBER_FIELDS.has(name)) value = value.replace(/[^\d]/g, "");

    const formatted =
      ["name", "alias"].includes(name) && value ? capitalizeFirst(value) : value;

    if (name === "name") {
      const trimmed = String(formatted || "").trim().toLowerCase();
      const duplicate = roomTypes.some(
        (r) =>
          String(r.name || "").toLowerCase() === trimmed &&
          (editingId === null || String(r.id) !== String(editingId))
      );
      setErrors((prev) => ({
        ...prev,
        name: duplicate ? "⚠ Room Name Already Exists !" : "",
      }));
    }

    setFormData((prev) => {
      const next = { ...prev, [name]: formatted };
      if (name === "alias") setAliasManual(true);
      if (name === "name" && !aliasManual) next.alias = computeAliasFromName(formatted);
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

  const validateForm = (flag) => {
    const newErrors = {};

    if (!formData.name?.trim()) newErrors.name = "Name is required";

    const trimmed = (formData.name || "").trim().toLowerCase();
    const duplicate = roomTypes.some(
      (r) =>
        String(r.name || "").toLowerCase() === trimmed &&
        (flag !== ACTION_FLAG.UPDATE || String(r.id) !== String(editingId))
    );
    if (duplicate) newErrors.name = "⚠ Room name already exists";

    if (!formData.alias?.trim()) newErrors.alias = "Alias is required";

    for (const k of NUMBER_FIELDS) {
      const v = formData[k];
      if (String(v).trim() === "") newErrors[k] = `${k} is required`;
      else if (!isNonNegIntStr(v)) newErrors[k] = "Must be an integer ≥ 0";
    }

    if (
      !newErrors.baseAdult &&
      !newErrors.maxAdult &&
      Number(formData.baseAdult) > Number(formData.maxAdult)
    )
      newErrors.baseAdult = "Base Adult cannot exceed Max Adult";

    if (
      !newErrors.baseChild &&
      !newErrors.maxChild &&
      Number(formData.baseChild) > Number(formData.maxChild)
    )
      newErrors.baseChild = "Base Child cannot exceed Max Child";

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const isCreateMode = editingId === null;
  const isDuplicateName =
    isCreateMode &&
    formData.name?.trim()?.length > 0 &&
    roomTypes.some(
      (r) =>
        String(r.name || "").toLowerCase() ===
        String(formData.name || "").trim().toLowerCase()
    );

  async function SaveData(flag, targetId = null) {
    try {
      if (flag !== ACTION_FLAG.DELETE && flag !== ACTION_FLAG.ACTIVE) {
        if (isCreateMode && isDuplicateName) {
          showToast("Room name already exists");
          return;
        }
        const ok = validateForm(flag);
        if (!ok) return showToast("Fix validation errors first");
      }

      const { FromDevice, NetworkType, ClientIp } = getClientMeta();
      const { HotelId, UserId } = getSessionIds();

      const payload = {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        action_flag: flag,
        CreatedBy: UserId,
        FromDevice,
        NetworkType,
        ClientIp,
      };

      const roomsInt = Number(formData.noOfRooms);
      if (flag === ACTION_FLAG.SAVE || flag === ACTION_FLAG.UPDATE) {
        Object.assign(payload, {
          RTypeAlise: formData.alias,
          DisplayIndex: Number(formData.displayIndex),
          NumberOfRomms: roomsInt,
          NumberOfRooms: roomsInt,
          RTypeName: formData.name,
          RTDiscription: formData.description,
          BaseAdultQty: Number(formData.baseAdult),
          BasChildQty: Number(formData.baseChild),
          MaxAdultQty: Number(formData.maxAdult),
          MaxChildQty: Number(formData.maxChild),
        });
      }

      if (
        flag === ACTION_FLAG.UPDATE ||
        flag === ACTION_FLAG.DELETE ||
        flag === ACTION_FLAG.ACTIVE
      ) {
        const idToSend = targetId ?? editingId;
        if (idToSend == null) return showToast("Missing record id.");
        Object.assign(payload, { RoomTypeID: idToSend });
      }

      const res = await api.post("/api/save_room_type.php", payload);

      const result = res?.data?.result?.[0];
      if (result?.Success) {
        const doneMsg =
          result.Message ||
          (flag === ACTION_FLAG.DELETE
            ? "Deleted"
            : flag === ACTION_FLAG.ACTIVE
            ? "Restored"
            : "Saved");
        showToast(doneMsg);

        setFormVisible(false);
        setEditingId(null);
        setErrors({});
        setUnsavedConfirm(false);

        await loadRoomTypes();
        if (viewDeleted) await loadDeletedRoomTypes();
      } else {
        const msg = result?.Error || "API returned an error";
        setErrors((p) => ({ ...p, _server: msg }));
        showToast(msg);
      }
    } catch (err) {
      console.error("SaveData API error:", err?.response?.data || err);
      setErrors((p) => ({ ...p, _server: "Network/API error" }));
      showToast("Network/API error");
    }
  }

  const onSaveClick = async () => {
    if (isCreateMode && isDuplicateName) return;
    const flag = editingId == null ? ACTION_FLAG.SAVE : ACTION_FLAG.UPDATE;
    await SaveData(flag, editingId || undefined);
  };
  async function onDeleteClick(id) {
    await SaveData(ACTION_FLAG.DELETE, id);
  }
  async function onRestoreClick(id) {
    await SaveData(ACTION_FLAG.ACTIVE, id);
  }

  /* ------------------------------ Export CSV ---------------------------------- */
  function ExportData() {
    if (!roomTypes.length) return showToast("No data to export");

    const headers = [
      "Sr No",
      "Room Name",
      "Alias",
      "Display Index",
      "No of Rooms",
      "Base Adult",
      "Base Child",
      "Max Adult",
      "Max Child",
    ];

    const rows = roomTypes.map((r, i) => [
      i + 1,
      r.name,
      r.alias,
      r.displayIndex,
      r.noOfRooms,
      r.baseAdult,
      r.baseChild,
      r.maxAdult,
      r.maxChild,
    ]);

    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "room_types.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported CSV");
  }

  /* ------------------------------- Derived UI -------------------------------- */
  const filteredRoomTypes = roomTypes.filter(
    (r) =>
      String(r.name ?? "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      String(r.alias ?? "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const rowColorPalette = [{ hover: "hover:bg-emerald-100 dark:hover:bg-slate-700" }];

  /* ---------------------- Global listeners (menu/esc) ------------------------ */
  useEffect(() => {
    const onDocMouseDown = (e) => {
      const isInsidePortal = e.target.closest?.('[data-portal-menu="roomtype"]');
      if (isInsidePortal) return;
      setMenuOpenId(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setMenuOpenId(null);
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
  }, []);

  /* ---------------------- Keyboard shortcuts inside modal -------------------- */
  useEffect(() => {
    function onKey(e) {
      if (!formVisible) return;

      if (e.key === "F2") {
        e.preventDefault();
        setTimeout(() => {
          if (!(isCreateMode && isDuplicateName)) onSaveClick();
        }, 0);
      }

      if (e.key === "Escape") {
        e.preventDefault();
        requestCloseModal();
      }

      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        setTimeout(() => {
          if (!(isCreateMode && isDuplicateName)) onSaveClick();
        }, 0);
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [formVisible, isCreateMode, isDuplicateName, requestCloseModal, onSaveClick]);

  /* ------------------------------- Auth gate --------------------------------- */
  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-slate-950 flex items-center justify-center text-gray-600 dark:text-slate-300">
        Please log in to view Room Types.
      </div>
    );
  }

  const REQUIRED_FIELDS = new Set([
    "name",
    "alias",
    "displayIndex",
    "noOfRooms",
    "baseAdult",
    "baseChild",
    "maxAdult",
    "maxChild",
  ]);
  const labelNode = (label, name) => (
    <span>
      {label} {REQUIRED_FIELDS.has(name) && <span className="text-red-500">*</span>}
    </span>
  );

  const displayInt = (v) => (String(v) === "0" ? "" : v);

  // Header theme (mirror RoomMaster)
  const headBg = viewDeleted ? "bg-red-700 dark:bg-red-800" : "bg-cyan-800 dark:bg-cyan-900";
  const headBorder = viewDeleted
    ? "border-red-600/40 dark:border-red-700/60"
    : "border-cyan-700/40 dark:border-cyan-700/60";

  /* --------------------------------- Render ---------------------------------- */
  return (
    <div
      className="min-h-screen flex flex-col bg-gray-50 dark:bg-slate-950"
      style={{ paddingLeft: "var(--sidebar-w, 0px)" }}
    >
      {/* Sticky Header / Controls */}
      <div className="flex flex-col sm:flex-row items-center justify-between shadow-sm border-b border-gray-200 dark:border-slate-800 px-4 py-3 sticky top-0 z-20 bg-white dark:bg-slate-900">
        <h1
          className={[
            "text-lg font-semibold",
            viewDeleted ? "text-red-700 dark:text-red-400" : "text-gray-800 dark:text-slate-100",
          ].join(" ")}
        >
          {viewDeleted ? "Deleted Room Types" : "Room Category"}
        </h1>

        {/* Search + Actions */}
        <div className="flex items-center gap-3 w-full sm:w-auto mt-3 sm:mt-0">
          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 text-gray-400 dark:text-slate-400" size={18} />
            <input
              type="search"
              placeholder="Search by name or alias..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={[
                "w-full pl-10 pr-3 py-2 border rounded-lg text-sm",
                "focus:ring-cyan-800 focus:border-cyan-800",
                "bg-white dark:bg-slate-900",
                "text-slate-900 dark:text-slate-100",
                "border-gray-200 dark:border-slate-700",
              ].join(" ")}
            />
          </div>

          {/* Buttons — match RoomMaster */}
          <div className="flex gap-2 ml-auto">
            <button
              onClick={openNewModal}
              disabled={viewDeleted}
              className={[
                "px-4 py-2 rounded-lg text-sm",
                viewDeleted
                  ? "bg-cyan-500/40 text-white cursor-not-allowed"
                  : "bg-cyan-600 text-white hover:bg-cyan-700",
              ].join(" ")}
            >
              Add Room Category
            </button>

            <button
              onClick={() => setViewDeleted((v) => !v)}
              type="button"
              className={[
                "px-4 py-2 rounded-lg text-sm border transition",
                viewDeleted
                  ? "bg-red-600 text-white border-red-600 hover:bg-red-700"
                  : "bg-white text-red-700 border-red-600 hover:bg-red-50 dark:bg-slate-900 dark:hover:bg-slate-800",
              ].join(" ")}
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

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="px-4 py-4">
          <div className="border border-gray-300 dark:border-slate-800 rounded-lg overflow-hidden">
            {/* Active table */}
            {!viewDeleted ? (
              <table className="w-full border-collapse table-auto min-w-full">
                <thead className={headBg}>
                  <tr>
                    {[
                      "Sr No",
                      "Room Name",
                      "Alias",
                      "Display Index",
                      "No of Rooms",
                      "Base Adult",
                      "Base Child",
                      "Max Adult",
                      "Max Child",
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
                      <td
                        colSpan={10}
                        className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400"
                      >
                        Loading...
                      </td>
                    </tr>
                  ) : filteredRoomTypes.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400"
                      >
                        No room types found.
                      </td>
                    </tr>
                  ) : (
                    filteredRoomTypes.map((r, idx) => {
                      const palette = rowColorPalette[idx % rowColorPalette.length];
                      const hasId = r.id !== null && r.id !== undefined && r.id !== "";
                      return (
                        <tr
                          key={r.id ?? `row-${idx}`}
                          className={[
                            "transition-colors duration-200 cursor-pointer",
                            "odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800",
                            palette.hover,
                          ].join(" ")}
                        >
                          <td className="px-4 py-3 text-center">{idx + 1}</td>
                          <td className="px-4 py-3 text-slate-900 dark:text-slate-100">{r.name}</td>
                          <td className="px-4 py-3 text-slate-900 dark:text-slate-100">{r.alias}</td>
                          <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                            {displayInt(r.displayIndex)}
                          </td>
                          <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                            {displayInt(r.noOfRooms)}
                          </td>
                          <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                            {displayInt(r.baseAdult)}
                          </td>
                          <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                            {displayInt(r.baseChild)}
                          </td>
                          <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                            {displayInt(r.maxAdult)}
                          </td>
                          <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                            {displayInt(r.maxChild)}
                          </td>
                          <td className="px-4 py-3 text-right">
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
                                    onClose={() => setMenuOpenId(null)}
                                  >
                                    <button
                                      onClick={() => {
                                        EditData(r.id);
                                        setMenuOpenId(null);
                                      }}
                                      className="block w-full text-center px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm text-slate-800 dark:text-slate-200"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={() => {
                                        setMenuOpenId(null);
                                        setConfirm({ open: true, id: r.id, name: r.name || "" });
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
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              /* Deleted table */
              <table className="w-full border-collapse min-w-full table-auto">
                <thead className={headBg}>
                  <tr>
                    {[
                      "Sr No",
                      "Room Name",
                      "Alias",
                      "Display Index",
                      "No of Rooms",
                      "Base Adult",
                      "Base Child",
                      "Max Adult",
                      "Max Child",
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
                      <td
                        colSpan={10}
                        className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400"
                      >
                        Loading...
                      </td>
                    </tr>
                  ) : deletedRoomTypes.filter(
                      (r) =>
                        String(r.name ?? "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                        String(r.alias ?? "").toLowerCase().includes(searchTerm.toLowerCase())
                    ).length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400"
                      >
                        No deleted room types found.
                      </td>
                    </tr>
                  ) : (
                    deletedRoomTypes
                      .filter(
                        (r) =>
                          String(r.name ?? "")
                            .toLowerCase()
                            .includes(searchTerm.toLowerCase()) ||
                          String(r.alias ?? "")
                            .toLowerCase()
                            .includes(searchTerm.toLowerCase())
                      )
                      .map((r, idx) => {
                        const hasId = r.id !== null && r.id !== undefined && r.id !== "";
                        return (
                          <tr
                            key={r.id ?? `del-row-${idx}`}
                            className="transition-colors duration-200 cursor-pointer odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800 hover:bg-rose-100 dark:hover:bg-slate-700"
                          >
                            <td className="px-4 py-3 text-center">{idx + 1}</td>
                            <td className="px-4 py-3 text-slate-900 dark:text-slate-100">{r.name}</td>
                            <td className="px-4 py-3 text-slate-900 dark:text-slate-100">{r.alias}</td>
                            <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                              {displayInt(r.displayIndex)}
                            </td>
                            <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                              {displayInt(r.noOfRooms)}
                            </td>
                            <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                              {displayInt(r.baseAdult)}
                            </td>
                            <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                              {displayInt(r.baseChild)}
                            </td>
                            <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                              {displayInt(r.maxAdult)}
                            </td>
                            <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">
                              {displayInt(r.maxChild)}
                            </td>
                            <td className="px-4 py-3 text-right">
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
                                      onClose={() => setMenuOpenId(null)}
                                    >
                                      <button
                                        onClick={async () => {
                                          setMenuOpenId(null);
                                          await onRestoreClick(r.id);
                                        }}
                                        className="block w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm text-emerald-700 dark:text-emerald-300"
                                      >
                                        Restore
                                      </button>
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
            )}
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {formVisible && (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/40">
          <div
            className="rounded-2xl shadow-2xl w-[95%] sm:w-[860px] flex flex-col animate-scaleIn bg-white dark:bg-slate-900"
            role="dialog"
            aria-modal="true"
          >
            {/* Header */}
            <div className="px-6 pt-6 pb-2 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-semibold text-gray-800 dark:text-slate-100">
                  {editingId !== null ? "Edit Room Type" : "Add New Room Category"}
                </h2>
                {errors._server && (
                  <div className="text-sm text-red-500 mt-2">{errors._server}</div>
                )}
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
            <div className="px-6 pb-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSaveClick();
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-4"
              >
                {[
                  { name: "name", label: "Room Name", type: "text" },
                  { name: "alias", label: "Alias", type: "text" },
                  { name: "displayIndex", label: "Display Index", type: "number" },
                  { name: "noOfRooms", label: "No Of Rooms", type: "number" },
                  { name: "baseAdult", label: "Base Adult", type: "number" },
                  { name: "baseChild", label: "Base Child", type: "number" },
                  { name: "maxAdult", label: "Max Adult", type: "number" },
                  { name: "maxChild", label: "Max Child", type: "number" },
                ].map((f, i) => (
                  <div key={f.name} className="flex flex-col">
                    <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">
                      {labelNode(f.label, f.name)}
                    </label>
                    <input
                      ref={i === 0 ? firstInputRef : undefined}
                      name={f.name}
                      value={formData[f.name]}
                      onChange={(e) => {
                        if (f.name === "alias") setAliasManual(true);
                        handleInputChange(e);
                      }}
                      onKeyDown={handleKeyDownInput}
                      type={f.type}
                      inputMode={f.type === "number" ? "numeric" : undefined}
                      pattern={f.type === "number" ? "[0-9]*" : undefined}
                      min={f.type === "number" ? 0 : undefined}
                      step={f.type === "number" ? "1" : undefined}
                      className={[
                        "px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-700",
                        "bg-white dark:bg-slate-900",
                        "text-slate-900 dark:text-slate-100",
                        errors[f.name] ? "border-red-500" : "border-gray-200 dark:border-slate-700",
                      ].join(" ")}
                    />
                    {errors[f.name] && (
                      <span className="text-xs text-red-500 mt-1">{errors[f.name]}</span>
                    )}
                    {f.name === "name" && isCreateMode && isDuplicateName && (
                      <span className="text-[11px] text-red-500 mt-1"></span>
                    )}
                  </div>
                ))}

                {/* Description (optional) */}
                <div className="sm:col-span-3">
                  <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">Description</label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDownInput}
                    rows={3}
                    maxLength={500}
                    placeholder="Optional notes (max 500 chars)"
                    className={[
                      "w-full px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-700",
                      "bg-white dark:bg-slate-900",
                      "text-slate-900 dark:text-slate-100",
                      errors.description ? "border-red-500" : "border-gray-200 dark:border-slate-700",
                    ].join(" ")}
                  />
                </div>
              </form>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 flex items-center justify-end gap-4 border-t border-gray-200 dark:border-slate-800">
              <span className="text-xs text-gray-500 dark:text-slate-400 select-none">
                Press F2 to save, Esc to cancel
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
                  disabled={isCreateMode && isDuplicateName}
                  className={[
                    "px-4 py-2 rounded-lg text-sm text-white",
                    isCreateMode && isDuplicateName
                      ? "bg-cyan-500 cursor-not-allowed"
                      : "bg-cyan-600 hover:bg-cyan-700",
                  ].join(" ")}
                  title={isCreateMode && isDuplicateName ? "Duplicate room name" : undefined}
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
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">Delete Room Category?</h3>
              <button
                onClick={() => setConfirm({ open: false, id: null, name: "" })}
                className="text-gray-500 hover:text-red-500 text-lg"
                aria-label="Close confirm"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300">
              This will delete the room type
              {confirm.name ? <strong> “{confirm.name}”</strong> : null}. You can’t undo this action here.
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