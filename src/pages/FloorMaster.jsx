// src/pages/Floor.jsx
import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import ReactDOM from "react-dom";
import axios from "axios";
import { Search, MoreVertical, X } from "lucide-react";
import { useUser } from "../Context/UserContext";
import { API_CREDENTIALS } from "../config/api";

const api = axios.create({
  headers: { "Content-Type": "application/json" },
});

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
      data-portal-menu="floor"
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

const ACTION_FLAG = Object.freeze({
  SAVE: 1,
  UPDATE: 2,
  DELETE: 3,
  ACTIVATE: 4,
});

const NUMBER_FIELDS = new Set(["displayIndex"]);
const DEBUG = process.env.NODE_ENV !== "production";

export default function Floor() {
  const { user } = useUser();

  // Sidebar width sync
  useEffect(() => {
    const root = document.documentElement;
    const sidebar = document.querySelector("[data-app-sidebar]");
    if (!sidebar) {
      root.style.setProperty("--sidebar-w", "0px");
      return;
    }

    const setWidth = () =>
      root.style.setProperty(
        "--sidebar-w",
        `${sidebar.getBoundingClientRect().width || 0}px`
      );

    setWidth();
    const ro = new ResizeObserver(setWidth);
    ro.observe(sidebar);
    window.addEventListener("resize", setWidth);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", setWidth);
    };
  }, []);

  // State
  const [floors, setFloors] = useState([]);
  const [deletedFloors, setDeletedFloors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingDeleted, setLoadingDeleted] = useState(false);

  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [menuOpenId, setMenuOpenId] = useState(null);
  const [menuAnchorRect, setMenuAnchorRect] = useState(null);

  const [searchTerm, setSearchTerm] = useState("");

  const [errors, setErrors] = useState({});
  const [toast, setToast] = useState(null);

  const [viewDeleted, setViewDeleted] = useState(false);
  const [confirm, setConfirm] = useState({ open: false, id: null, name: "" });

  const [clientIp, setClientIp] = useState("");
  const [formData, setFormData] = useState({
    name: "",
    displayIndex: "",
  });

  const initialFormRef = useRef(null);
  const [unsavedConfirm, setUnsavedConfirm] = useState(false);
  const firstInputRef = useRef(null);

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

  const getClientMeta = useCallback(() => {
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
  }, [clientIp]);

  const getSessionIds = useCallback(() => {
    const HotelId = Number(user?.hotelId);
    const UserId = user?.id ?? user?.userId ?? user?.username ?? 0;
    return { HotelId, UserId };
  }, [user]);

  // Fetch public IP
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r1 = await fetch("https://api.ipify.org?format=json", {
          cache: "no-store",
        });
        if (r1.ok) {
          const j = await r1.json();
          if (!cancelled && j?.ip) {
            setClientIp(j.ip);
            return;
          }
        }
      } catch (err) {
        if (DEBUG) console.warn("IP fetch attempt 1 failed", err);
      }

      try {
        const r2 = await fetch("https://ifconfig.me/ip", { cache: "no-store" });
        if (r2.ok) {
          const t = (await r2.text()).trim();
          if (!cancelled && t) {
            setClientIp(t);
            return;
          }
        }
      } catch (err) {
        if (DEBUG) console.warn("IP fetch attempt 2 failed", err);
      }

      if (!cancelled) setClientIp("");
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load active floors
  const loadFloors = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const { FromDevice, NetworkType, ClientIp } = getClientMeta();
      const { HotelId, UserId } = getSessionIds();

      const body = {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        OnlyActive: 1,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy: UserId,
      };

      const res = await api.post("/api/get_floor_list.php", body);
      const result = res?.data?.result ?? [];

      const mapped = result.map((r) => ({
        id: r?.FloorId ?? null,
        name: r?.Name ?? "",
        displayIndex: r?.DisplayIndex ?? "",
      }));

      mapped.sort((a, b) => {
        const ai = Number(a.displayIndex) || 0;
        const bi = Number(b.displayIndex) || 0;
        if (ai !== bi) return ai - bi;
        return String(a.name).localeCompare(String(b.name));
      });

      setFloors(mapped);
    } catch (err) {
      console.error("Load floors error:", err.response?.data || err);
      showToast("Could not load floors. Please check API/Proxy.");
    } finally {
      setLoading(false);
    }
  }, [user, getClientMeta, getSessionIds]);

  // Load deleted floors
  const loadDeletedFloors = useCallback(async () => {
    if (!user) return;
    try {
      setLoadingDeleted(true);
      const { FromDevice, NetworkType, ClientIp } = getClientMeta();
      const { HotelId, UserId } = getSessionIds();

      const body = {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        OnlyActive: 0,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy: UserId,
      };

      const res = await api.post("/api/get_floor_list.php", body);
      const result = res?.data?.result ?? [];

      const mapped = result.map((r) => ({
        id: r?.FloorId ?? null,
        name: r?.Name ?? "",
        displayIndex: r?.DisplayIndex ?? "",
      }));

      mapped.sort((a, b) => {
        const ai = Number(a.displayIndex) || 0;
        const bi = Number(b.displayIndex) || 0;
        if (ai !== bi) return ai - bi;
        return String(a.name).localeCompare(String(b.name));
      });

      setDeletedFloors(mapped);
    } catch (err) {
      console.error("Load deleted floors error:", err.response?.data || err);
      showToast("Could not load deleted floors.");
    } finally {
      setLoadingDeleted(false);
    }
  }, [user, getClientMeta, getSessionIds]);

  useEffect(() => {
    if (user) loadFloors();
  }, [user, loadFloors]);

  useEffect(() => {
    if (user && viewDeleted) loadDeletedFloors();
  }, [user, viewDeleted, loadDeletedFloors]);

  // Modal scroll lock
  useEffect(() => {
    if (!formVisible) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [formVisible]);

  // Open modal (new)
  const openNewModal = () => {
    setEditingId(null);
    const init = { name: "", displayIndex: "" };
    setFormData(init);
    initialFormRef.current = init;
    setErrors({});
    setFormVisible(true);
  };

  // Open modal (edit)
  const editFloor = (id) => {
    const row = floors.find((f) => String(f.id) === String(id));
    if (!row) {
      showToast("Record not found.");
      return;
    }

    const init = {
      name: row.name ?? "",
      displayIndex: row.displayIndex ?? "",
    };

    setEditingId(row.id);
    setFormData(init);
    initialFormRef.current = init;
    setErrors({});
    setFormVisible(true);
  };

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

  // Autofocus first input
  useEffect(() => {
    if (formVisible) {
      const timer = setTimeout(() => firstInputRef.current?.focus(), 60);
      return () => clearTimeout(timer);
    }
  }, [formVisible]);

  // Form handlers
  const handleInputChange = (e) => {
    const { name } = e.target;
    let { value } = e.target;

    if (NUMBER_FIELDS.has(name)) value = value.replace(/[^\d]/g, "");

    setErrors((prev) =>
      name === "name"
        ? { ...prev, name: "" }
        : name === "displayIndex"
        ? { ...prev, displayIndex: "" }
        : prev
    );

    setFormData((prev) => ({ ...prev, [name]: value }));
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
    const trimmedName = (formData.name || "").trim();

    if (!trimmedName) newErrors.name = "Name is required";

    const duplicate = floors.some(
      (f) =>
        String(f.name || "").toLowerCase() === trimmedName.toLowerCase() &&
        (flag !== ACTION_FLAG.UPDATE || String(f.id) !== String(editingId))
    );
    if (duplicate) newErrors.name = "⚠ Floor name already exists";

    const displayVal = String(formData.displayIndex || "").trim();
    if (!displayVal) newErrors.displayIndex = "Display Index is required";
    else if (!/^[0-9]+$/.test(displayVal))
      newErrors.displayIndex = "Must be a non-negative integer";

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Save actions
  const SaveData = async (flag, targetId = null) => {
    try {
      if (flag === ACTION_FLAG.SAVE || flag === ACTION_FLAG.UPDATE) {
        const ok = validateForm(flag);
        if (!ok) {
          showToast("Please fix validation errors first.");
          return;
        }
      }

      const { FromDevice, NetworkType, ClientIp } = getClientMeta();
      const { HotelId, UserId } = getSessionIds();

      const payload = {
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        action_flag: flag,
        FromDevice,
        NetworkType,
        ClientIp,
      };

      if (flag === ACTION_FLAG.SAVE) {
        Object.assign(payload, {
          Name: formData.name.trim(),
          DisplayIndex: Number(formData.displayIndex),
          CreatedBy: UserId,
        });
      }

      if (flag === ACTION_FLAG.UPDATE) {
        const idToSend = targetId ?? editingId;
        if (!idToSend) {
          showToast("Missing FloorId for update.");
          return;
        }
        Object.assign(payload, {
          FloorId: idToSend,
          Name: formData.name.trim(),
          DisplayIndex: Number(formData.displayIndex),
          ModifiedBy: UserId,
        });
      }

      if (flag === ACTION_FLAG.DELETE) {
        const idToSend = targetId ?? editingId;
        if (!idToSend) {
          showToast("Missing FloorId for delete.");
          return;
        }
        Object.assign(payload, {
          FloorId: idToSend,
          DeletedBy: UserId,
        });
      }

      if (flag === ACTION_FLAG.ACTIVATE) {
        const idToSend = targetId ?? editingId;
        if (!idToSend) {
          showToast("Missing FloorId for activation.");
          return;
        }
        Object.assign(payload, {
          FloorId: idToSend,
          ModifiedBy: UserId,
        });
      }

      const res = await api.post("/api/save_floor.php", payload);
      const result = res?.data?.result?.[0];

      if (result?.Success) {
        const message =
          result.Message ||
          (flag === ACTION_FLAG.DELETE
            ? "Floor deleted successfully."
            : flag === ACTION_FLAG.ACTIVATE
            ? "Floor reactivated successfully."
            : editingId
            ? "Floor updated successfully."
            : "Floor created successfully.");

        showToast(message);
        setFormVisible(false);
        setEditingId(null);
        setErrors({});
        setUnsavedConfirm(false);

        await loadFloors();
        if (viewDeleted) await loadDeletedFloors();
      } else {
        const apiError = result?.Error || "API returned an error.";
        setErrors((prev) => ({ ...prev, _server: apiError }));
        showToast(apiError);
      }
    } catch (err) {
      console.error("SaveData error:", err.response?.data || err);
      setErrors((prev) => ({ ...prev, _server: "Network/API error" }));
      showToast("Network/API error");
    }
  };

  const onSaveClick = async () => {
    const flag = editingId == null ? ACTION_FLAG.SAVE : ACTION_FLAG.UPDATE;
    await SaveData(flag, editingId || undefined);
  };

  const onDeleteClick = async (id) => {
    await SaveData(ACTION_FLAG.DELETE, id);
  };

  const onRestoreClick = async (id) => {
    await SaveData(ACTION_FLAG.ACTIVATE, id);
  };

  // Export CSV
  const ExportData = () => {
    if (!floors.length) {
      showToast("No data to export.");
      return;
    }

    const headers = ["Sr No", "Floor Name", "Display Index"];
    const rows = floors.map((f, idx) => [idx + 1, f.name ?? "", f.displayIndex ?? ""]);

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "floors.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported CSV");
  };

  // Filters
  const filteredFloors = floors.filter((f) =>
    String(f.name ?? "").toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const filteredDeleted = deletedFloors.filter((f) =>
    String(f.name ?? "").toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const displayInt = (v) =>
    v === null || v === undefined || v === "" ? "" : v;

  // Global listeners (menu/esc)
  useEffect(() => {
    const onDocMouseDown = (e) => {
      const insidePortal = e.target.closest?.('[data-portal-menu="floor"]');
      if (insidePortal) return;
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

  // Keyboard shortcuts inside modal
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
  }, [formVisible, onSaveClick, requestCloseModal]);

  // Auth gate
  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-slate-950 flex items-center justify-center text-gray-600 dark:text-slate-300">
        Please log in to manage floors.
      </div>
    );
  }

  // Labels & headers
  const REQUIRED_FIELDS = new Set(["name", "displayIndex"]);
  const labelNode = (label, name) => (
    <span>
      {label} {REQUIRED_FIELDS.has(name) && <span className="text-red-500">*</span>}
    </span>
  );

  const tableHeaders = [
    { label: "Sr No", align: "text-center" },
    { label: "Floor Name", align: "text-left" },
    { label: "Display Index", align: "text-center" },
    { label: "Actions", align: "text-right" },
  ];

  // Header theme (same style as RoomType)
  const headBg = viewDeleted ? "bg-red-700 dark:bg-red-800" : "bg-cyan-800 dark:bg-cyan-900";
  const headBorder = viewDeleted
    ? "border-red-600/40 dark:border-red-700/60"
    : "border-cyan-700/40 dark:border-cyan-700/60";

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
          {viewDeleted ? "Deleted Floors" : "Floor Master"}
        </h1>

        {/* Search + Actions */}
        <div className="flex items-center gap-3 w-full sm:w-auto mt-3 sm:mt-0">
          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 text-gray-400 dark:text-slate-400" size={18} />
            <input
              type="search"
              placeholder="Search by floor name..."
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

          {/* Buttons — match RoomType */}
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
              Add Floor
            </button>

            <button
              onClick={() => setViewDeleted((v) => !v)}
              className={[
                "px-4 py-2 rounded-lg text-sm border transition",
                viewDeleted
                  ? "bg-red-600 text-white border-red-600 hover:bg-red-700"
                  : "bg-white text-red-700 border-red-600 hover:bg-red-50 dark:bg-slate-900 dark:hover:bg-slate-800",
              ].join(" ")}
              title={viewDeleted ? "Show Active Floors" : "Show Deleted Floors"}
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
              <table className="w-full border-collapse table-auto">
                <thead className={headBg}>
                  <tr>
                    {tableHeaders.map((h) => (
                      <th
                        key={h.label}
                        className={[
                          "sticky top-0 z-10 px-4 py-3",
                          h.align,
                          "text-xs font-medium text-white uppercase border-b",
                          headBorder,
                        ].join(" ")}
                      >
                        {h.label}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                        Loading...
                      </td>
                    </tr>
                  ) : filteredFloors.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                        No floors found.
                      </td>
                    </tr>
                  ) : (
                    filteredFloors.map((f, idx) => {
                      const hasId = f.id !== null && f.id !== undefined && f.id !== "";
                      return (
                        <tr
                          key={f.id ?? `floor-row-${idx}`}
                          className="transition-colors duration-200 odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-slate-700"
                        >
                          <td className="px-4 py-3 text-center text-sm">{idx + 1}</td>
                          <td className="px-4 py-3 text-left text-sm text-slate-900 dark:text-slate-100">{f.name}</td>
                          <td className="px-4 py-3 text-center text-sm text-slate-700 dark:text-slate-300">
                            {displayInt(f.displayIndex)}
                          </td>
                          <td className="px-4 py-3 text-right text-sm">
                            {hasId ? (
                              <div className="relative inline-block z-[2000]">
                                <MoreVertical
                                  size={18}
                                  className="cursor-pointer inline-block text-gray-700 dark:text-slate-200"
                                  onClick={(e) => {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setMenuAnchorRect(rect);
                                    setMenuOpenId((prev) => (prev === f.id ? null : f.id));
                                  }}
                                  title="Actions"
                                />
                                {menuOpenId === f.id && (
                                  <PortalMenu
                                    anchorRect={menuAnchorRect}
                                    onClose={() => setMenuOpenId(null)}
                                  >
                                    <button
                                      onClick={() => {
                                        editFloor(f.id);
                                        setMenuOpenId(null);
                                      }}
                                      className="block w-full text-center px-3 py-2 hover:bg-gray-100 dark:hover:bg-slate-800 text-sm text-slate-800 dark:text-slate-200"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={() => {
                                        setMenuOpenId(null);
                                        setConfirm({
                                          open: true,
                                          id: f.id,
                                          name: f.name || "",
                                        });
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
              <table className="w-full border-collapse min-w-full table-auto">
                <thead className={headBg}>
                  <tr>
                    {tableHeaders.map((h) => (
                      <th
                        key={h.label}
                        className={[
                          "px-4 py-3",
                          h.align,
                          "text-xs font-medium text-white uppercase border-b",
                          headBorder,
                        ].join(" ")}
                      >
                        {h.label}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
                  {loadingDeleted ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                        Loading...
                      </td>
                    </tr>
                  ) : filteredDeleted.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                        No deleted floors found.
                      </td>
                    </tr>
                  ) : (
                    filteredDeleted.map((f, idx) => {
                      const hasId = f.id !== null && f.id !== undefined && f.id !== "";
                      return (
                        <tr
                          key={f.id ?? `deleted-floor-row-${idx}`}
                          className="transition-colors duration-200 odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800 hover:bg-rose-100 dark:hover:bg-slate-700"
                        >
                          <td className="px-4 py-3 text-center text-sm">{idx + 1}</td>
                          <td className="px-4 py-3 text-left text-sm text-slate-900 dark:text-slate-100">{f.name}</td>
                          <td className="px-4 py-3 text-center text-sm text-slate-700 dark:text-slate-300">
                            {displayInt(f.displayIndex)}
                          </td>
                          <td className="px-4 py-3 text-right text-sm">
                            {hasId ? (
                              <div className="relative inline-block z-[2000]">
                                <MoreVertical
                                  size={18}
                                  className="cursor-pointer inline-block text-gray-700 dark:text-slate-200"
                                  onClick={(e) => {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setMenuAnchorRect(rect);
                                    setMenuOpenId((prev) => (prev === f.id ? null : f.id));
                                  }}
                                  title="Actions"
                                />
                                {menuOpenId === f.id && (
                                  <PortalMenu
                                    anchorRect={menuAnchorRect}
                                    onClose={() => setMenuOpenId(null)}
                                  >
                                    <button
                                      onClick={async () => {
                                        setMenuOpenId(null);
                                        await onRestoreClick(f.id);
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
            className="rounded-2xl shadow-2xl w-[95%] sm:w-[520px] flex flex-col animate-scaleIn bg-white dark:bg-slate-900"
            role="dialog"
            aria-modal="true"
          >
            <div className="px-6 pt-6 pb-2 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-semibold text-gray-800 dark:text-slate-100">
                  {editingId !== null ? "Edit Floor" : "Add New Floor"}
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

            <div className="px-6 pb-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSaveClick();
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                {[
                  { name: "name", label: "Floor Name", type: "text" },
                  { name: "displayIndex", label: "Display Index", type: "number" },
                ].map((field, idx) => (
                  <div key={field.name} className="flex flex-col">
                    <label className="text-sm text-gray-700 dark:text-slate-200 mb-1">
                      {labelNode(field.label, field.name)}
                    </label>
                    <input
                      ref={idx === 0 ? firstInputRef : undefined}
                      name={field.name}
                      value={formData[field.name]}
                      onChange={handleInputChange}
                      onKeyDown={handleKeyDownInput}
                      type={field.type}
                      inputMode={field.type === "number" ? "numeric" : undefined}
                      pattern={field.type === "number" ? "[0-9]*" : undefined}
                      min={field.type === "number" ? 0 : undefined}
                      step={field.type === "number" ? "1" : undefined}
                      className={[
                        "px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-700",
                        "bg-white dark:bg-slate-900",
                        "text-slate-900 dark:text-slate-100",
                        errors[field.name] ? "border-red-500" : "border-gray-200 dark:border-slate-700",
                      ].join(" ")}
                    />
                    {errors[field.name] && (
                      <span className="text-xs text-red-500 mt-1">
                        {errors[field.name]}
                      </span>
                    )}
                  </div>
                ))}
              </form>
            </div>

            <div className="px-6 py-4 flex items-center justify-end gap-4 border-t border-gray-200 dark:border-slate-800">
              <span className="text-xs text-gray-500 dark:text-slate-400 select-none">
                Press F2 or ⌘/Ctrl + Enter to save · Esc to cancel
              </span>
              <button
                onClick={requestCloseModal}
                className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm text-slate-800 dark:text-slate-100"
              >
                Cancel
              </button>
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

      {/* Unsaved Changes Confirm */}
      {unsavedConfirm && (
        <div className="fixed inset-0 z-[6500] flex items-center justify-center bg-black/40">
          <div className="rounded-2xl shadow-2xl w-[95%] sm:w-[420px] p-5 animate-scaleIn bg-white dark:bg-slate-900">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">
                Discard changes?
              </h3>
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
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">
                Delete Floor?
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
              This will soft-delete
              {confirm.name ? <strong> “{confirm.name}”</strong> : null}. You can restore it
              later from Deleted Floors.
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
          <button
            onClick={() => setToast(null)}
            className="ml-2"
            aria-label="Close toast"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Utilities */}
      <style>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }

        @keyframes scaleIn {
          0% { opacity: 0; transform: translateY(6px) scale(0.99); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        .animate-scaleIn { animation: scaleIn 180ms cubic-bezier(.2,.9,.2,1) forwards; }

        @keyframes slideIn {
          0% { opacity: 0; transform: translateX(-20px); }
          100% { opacity: 1; transform: translateX(0); }
        }
        .animate-slideIn { animation: slideIn 250ms ease forwards; }
      `}</style>
    </div>
  );
}