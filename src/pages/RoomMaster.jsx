// src/pages/RoomMaster.jsx
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import ReactDOM from "react-dom";
import { Search, MoreVertical, X } from "lucide-react";
import { API_CREDENTIALS } from "../config/api";
import { useUser } from "../Context/UserContext";

/* ------------------------------- Utils -------------------------------- */
const capitalizeWords = (str) =>
  String(str).replace(/\b([a-z])/gi, (_, ch) => ch.toUpperCase());

const aliasFromName = (s) =>
  String(s || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase()
    .slice(0, 10);

const flagsFor = ({ needFloors, needRoomTypes }) => {
  const f = [];
  if (needFloors) f.push("1");
  if (needRoomTypes) f.push("2");
  return f.length ? f : ["1", "2"];
};

function getClientMeta(clientIp) {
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

function getSessionIds(user) {
  const toInt = (v, fb = null) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : fb;
  };
  const HotelId = toInt(user?.hotelId, null);
  // Only numeric IDs; never fall back to username as a number
  const CreatedBy = toInt(user?.id, null) ?? toInt(user?.userId, null) ?? 101;
  return { HotelId, CreatedBy };
}

/* --------------------- ComboBoxes API --------------------- */
async function fetchComboBoxes({
  flags = ["1", "2"],
  signal,
  ApiUser,
  ApiPass,
  HotelId,
  FromDevice,
  NetworkType,
  ClientIp = "",
  CreatedBy,
  DisplayIndexFlag = 0,
} = {}) {
  const body = {
    ApiUser: ApiUser ?? API_CREDENTIALS?.ApiUser,
    ApiPass: ApiPass ?? API_CREDENTIALS?.ApiPass,
    HotelId: Number(HotelId ?? API_CREDENTIALS?.HotelId ?? 1),
    Flag: flags.join(","), // "1", "2" or "1,2"
    FromDevice,
    NetworkType,
    ClientIp,
    CreatedBy: Number(CreatedBy ?? API_CREDENTIALS?.CreatedBy ?? 101),
    DisplayIndexFlag: Number(DisplayIndexFlag),
  };

  if (typeof fetch !== "function") {
    throw new Error("window.fetch unavailable in this environment");
  }

  let res;
  try {
    res = await fetch("/api/get_combo_boxes.php", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new Error(
      `ComboBoxes request failed to send (network/CORS/proxy): ${err?.message || err}`
    );
  }

  if (!res || typeof res.ok === "undefined") {
    throw new Error("ComboBoxes request returned no Response (check proxy or environment).");
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`ComboBoxes fetch failed (${res.status}): ${text || res.statusText}`);
  }

  let json;
  try {
    json = await res.json();
  } catch {
    const t = await res.text().catch(() => "");
    throw new Error(`Invalid JSON from get_combo_boxes.php: ${t}`);
  }

  const combo = json?.combobox ?? {};
  const floors = Array.isArray(combo.floors) ? combo.floors : [];
  const room_types = Array.isArray(combo.room_types) ? combo.room_types : [];

  const displayIndexPayload = json?.display_index?.display_index;
  const displayIndexValue =
    Array.isArray(displayIndexPayload) && displayIndexPayload.length
      ? Number(displayIndexPayload[0]?.DisplayIndex)
      : null;

  return { floors, room_types, displayIndexValue };
}

/* -------------------- Save Room API (via vite proxy) ------------------- */
const ACTION_FLAG = Object.freeze({ INSERT: 1, UPDATE: 2, DELETE: 3, ACTIVATE: 4 });
const ROOM_ID_FIELD = "RoomID"; // kept for reference/backward compatibility

async function callSaveRoom({ action_flag, values, session, meta }) {
  // Determine status strictly from action when action is DELETE/ACTIVATE
  let effectiveStatus = values.status ? 1 : 0;
  if (Number(action_flag) === ACTION_FLAG.DELETE) effectiveStatus = 0;
  if (Number(action_flag) === ACTION_FLAG.ACTIVATE) effectiveStatus = 1;

  const payload = {
    ApiUser: API_CREDENTIALS?.ApiUser,
    ApiPass: API_CREDENTIALS?.ApiPass,

    // Must be numeric
    HotelId: Number(session.HotelId),
    action_flag: Number(action_flag),

    RoomAlise: values.alias,         // API expects this misspelling
    RoomName: values.roomNameNo,
    RoomTypeId: Number(values.roomTypeId),
    RFloorId: Number(values.floorId),

    // send both keys for compatibility
    RoomStatus: effectiveStatus,
    StatusId: effectiveStatus,

    DisplayIndex: Number(values.displayIndex),

    // both spellings for description
    Discription: values.description || "", // backend misspelling
    Description: values.description || "", // correct spelling

    FromDevice: meta.FromDevice,
    NetworkType: meta.NetworkType,
    ClientIp: meta.ClientIp,
    CreatedBy: Number(session.CreatedBy),
  };

  // Attach numeric IDs for update/delete/activate
  if ([ACTION_FLAG.UPDATE, ACTION_FLAG.DELETE, ACTION_FLAG.ACTIVATE].includes(Number(action_flag))) {
    const idNum = Number(values.id);
    if (Number.isFinite(idNum)) {
      payload[ROOM_ID_FIELD] = idNum; // RoomID
      payload.RoomId = idNum;         // RoomId (some backends expect this)
    } else {
      throw new Error("Missing/invalid room id for update/delete/activate");
    }
  }

  // Final sanity checks (fail fast with clear errors)
  const mustBeInt = ["HotelId", "CreatedBy", "RoomTypeId", "RFloorId", "DisplayIndex"];
  for (const k of mustBeInt) {
    if (!Number.isFinite(payload[k])) {
      throw new Error(`Missing/invalid ${k} in Save Room request`);
    }
  }

  const res = await fetch("/api/save_room.php", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`save_room.php failed (${res.status}): ${text || res.statusText}`);
  }

  const json = await res.json().catch(async () => {
    const t = await res.text().catch(() => "");
    throw new Error(`Invalid JSON from save_room.php: ${t}`);
  });

  const result = Array.isArray(json?.result) ? json.result[0] : json?.result;
  const ok = !!(result?.Success === true || result?.success === true);
  const msg = result?.Message || result?.Error || (ok ? "Success" : "Failed");
  return { ok, msg, raw: json };
}

/* ----------------------------- Portal menu ---------------------------- */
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
      data-portal-menu="roommaster"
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

/* ----------------------------- Form model ----------------------------- */
const EMPTY_FORM = {
  id: null,
  roomNameNo: "",
  alias: "",
  roomType: "",
  roomTypeId: "",
  floor: "",
  floorId: "",
  displayIndex: "",
  status: true,
  description: "",
};

/* ================================ Component ================================ */
export default function RoomMaster() {
  const { user } = useUser();

  /* Sidebar padding sync */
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

  /* Public IP (optional meta) */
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

  /* UI state */
  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [menuAnchorRect, setMenuAnchorRect] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [showDeleted, setShowDeleted] = useState(false); // <— same UX as other pages

  const [rows, setRows] = useState([]); // active
  const [deletedRows, setDeletedRows] = useState([]); // deleted
  const [loading, setLoading] = useState(false);
  const [loadingDeleted, setLoadingDeleted] = useState(false);
  const [errors, setErrors] = useState({});
  const [toast, setToast] = useState(null);

  const [formData, setFormData] = useState(EMPTY_FORM);
  const [aliasManual, setAliasManual] = useState(false);
  const firstInputRef = useRef(null);

  // snapshot for dirty-checking
  const originalFormRef = useRef(null);

  /* ComboBoxes (for names mapping + selects) */
  const [comboLoading, setComboLoading] = useState(false);
  const [comboErr, setComboErr] = useState("");
  const [floors, setFloors] = useState([]); // [{id,name}]
  const [roomTypes, setRoomTypes] = useState([]); // [{id,name}]
  const [nextDisplayIndex, setNextDisplayIndex] = useState(null);

  const floorsById = useMemo(() => {
    const m = new Map();
    floors.forEach((f) => m.set(String(f.id), f.name));
    return m;
  }, [floors]);
  const roomTypesById = useMemo(() => {
    const m = new Map();
    roomTypes.forEach((t) => m.set(String(t.id), t.name));
    return m;
  }, [roomTypes]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 6000);
  };

  /* ESC confirm state */
  const [escConfirm, setEscConfirm] = useState({ open: false });

  /* helper to determine if form is dirty compared to original snapshot */
  const isFormDirty = useCallback(() => {
    const original = originalFormRef.current || {};
    const cur = formData || {};
    const keys = [
      "roomNameNo",
      "alias",
      "roomTypeId",
      "floorId",
      "displayIndex",
      "status",
      "description",
    ];
    for (const k of keys) {
      const a = original[k] ?? "";
      const b = cur[k] ?? "";
      if (k === "status") {
        if (Boolean(a) !== Boolean(b)) return true;
      } else if (k === "displayIndex") {
        if (String(a ?? "") !== String(b ?? "")) return true;
      } else {
        if (String(a ?? "") !== String(b ?? "")) return true;
      }
    }
    return false;
  }, [formData]);

  /* Fetch active rooms (POST JSON) */
  const fetchActiveRooms = useCallback(async () => {
    const { HotelId, CreatedBy } = getSessionIds(user);
    const { FromDevice, NetworkType, ClientIp } = getClientMeta(clientIp);
    const res = await fetch("/api/get_room_list.php", {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
      body: JSON.stringify({
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy,
        _ts: Date.now(), // cache buster
      }),
    });

    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`get_room_list.php failed (${res.status}): ${t || res.statusText}`);
    }

    const j = await res.json().catch(async () => {
      const t = await res.text().catch(() => "");
      throw new Error(`Invalid JSON from get_room_list.php: ${t}`);
    });

    const arr = j?.result?.rooms || j?.rooms || [];
    return arr.map((r) => ({
      id: r?.RoomID ?? null,
      alias: r?.RoomAlise ?? "",
      roomNameNo: r?.RoomName ?? "",
      roomTypeId: String(r?.RoomTypeId ?? ""),
      floorId: String(r?.RFloorId ?? ""),
      displayIndex: String(r?.DisplayIndex ?? ""),
      status: Number(r?.RoomStatus) === 1,
      // expanded fallbacks for description keys
      description:
        r?.Discription ??
        r?.Description ??
        r?.RoomDiscription ??
        r?.RoomDescription ??
        r?.Descriptions ??
        "",
    }));
  }, [user, clientIp]);

  /* Fetch deleted rooms (POST JSON) */
  const fetchDeletedRooms = useCallback(async () => {
    const { HotelId, CreatedBy } = getSessionIds(user);
    const { FromDevice, NetworkType, ClientIp } = getClientMeta(clientIp);

    const res = await fetch("/api/get_room_list_deleted.php", {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
      body: JSON.stringify({
        ApiUser: API_CREDENTIALS.ApiUser,
        ApiPass: API_CREDENTIALS.ApiPass,
        HotelId,
        FromDevice,
        NetworkType,
        ClientIp,
        CreatedBy,
        _ts: Date.now(), // cache buster
      }),
    });

    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`get_room_list_deleted.php failed (${res.status}): ${t || res.statusText}`);
    }

    const j = await res.json().catch(async () => {
      const t = await res.text().catch(() => "");
      throw new Error(`Invalid JSON from get_room_list_deleted.php: ${t}`);
    });

    const arr = j?.result?.rooms || j?.result?.deleted_rooms || j?.deleted_rooms || [];
    return arr.map((r) => ({
      id: r?.RoomID ?? null,
      alias: r?.RoomAlise ?? "",
      roomNameNo: r?.RoomName ?? "",
      roomTypeId: String(r?.RoomTypeId ?? ""),
      floorId: String(r?.RFloorId ?? ""),
      displayIndex: String(r?.DisplayIndex ?? ""),
      status: false,
      description:
        r?.Discription ??
        r?.Description ??
        r?.RoomDiscription ??
        r?.RoomDescription ??
        r?.Descriptions ??
        "",
    }));
  }, [user, clientIp]);

  /* Load lists */
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        setLoading(true);
        const list = await fetchActiveRooms();
        setRows(list);
      } catch (err) {
        console.error("Active list error:", err);
        showToast("Could not load rooms");
      } finally {
        setLoading(false);
      }
    })();
  }, [user, fetchActiveRooms]);

  useEffect(() => {
    if (!user || !showDeleted) return;
    (async () => {
      try {
        setLoadingDeleted(true);
        const list = await fetchDeletedRooms();
        setDeletedRows(list);
      } catch (err) {
        console.error("Deleted list error:", err);
        showToast("Could not load deleted rooms");
      } finally {
        setLoadingDeleted(false);
      }
    })();
  }, [user, showDeleted, fetchDeletedRooms]);

  /* Load combos on mount so names show in tables */
  useEffect(() => {
    if (!user || !clientIp) return;

    const controller = new AbortController();
    setComboLoading(true);
    setComboErr("");

    const { HotelId, CreatedBy } = getSessionIds(user);
    const { FromDevice, NetworkType, ClientIp } = getClientMeta(clientIp);
    const fl = flagsFor({ needFloors: true, needRoomTypes: true });

    fetchComboBoxes({
      flags: fl,
      signal: controller.signal,
      ApiUser: API_CREDENTIALS?.ApiUser,
      ApiPass: API_CREDENTIALS?.ApiPass,
      HotelId,
      FromDevice,
      NetworkType,
      ClientIp,
      CreatedBy,
      DisplayIndexFlag: 1,
    })
      .then((combo) => {
        setFloors(combo.floors);
        setRoomTypes(combo.room_types);
        if (typeof combo.displayIndexValue === "number") {
          setNextDisplayIndex(combo.displayIndexValue);
        }
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        console.error("ComboBoxes fetch error (mount):", err);
        setComboErr("Could not load combo boxes");
        showToast("Could not load combo boxes");
      })
      .finally(() => setComboLoading(false));

    return () => controller.abort();
  }, [user, clientIp]);

  /* Modal scroll lock */
  useEffect(() => {
    if (!formVisible) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [formVisible]);

  /* Modal shortcuts */
  useEffect(() => {
    function onKey(e) {
      if (!formVisible) return;
      if (e.key === "F2") {
        e.preventDefault();
        onSaveClick();
      } else if (e.key === "Escape") {
        e.preventDefault();
        requestCloseModal();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formVisible, formData, aliasManual, editingId]);

  /* Open/close modal */
  const openNewModal = () => {
    setEditingId(null);
    setFormData({
      ...EMPTY_FORM,
      displayIndex: nextDisplayIndex != null ? String(nextDisplayIndex) : "",
    });
    setAliasManual(false);
    setErrors({});
    originalFormRef.current = {
      ...EMPTY_FORM,
      displayIndex: nextDisplayIndex != null ? String(nextDisplayIndex) : "",
    };
    setFormVisible(true);
  };

  const requestCloseModal = useCallback(() => {
    if (!formVisible) return;
    if (isFormDirty()) {
      setEscConfirm({ open: true });
      return;
    }
    closeModal();
  }, [formVisible, isFormDirty]);

  const closeModal = useCallback(() => {
    setFormVisible(false);
    setEditingId(null);
    setErrors({});
    setEscConfirm({ open: false });
    originalFormRef.current = null;
  }, []);

  useEffect(() => {
    if (formVisible) setTimeout(() => firstInputRef.current?.focus(), 60);
  }, [formVisible]);

  /* Combo boxes on modal open */
  useEffect(() => {
    if (!formVisible) return;
    const controller = new AbortController();
    setComboLoading(true);
    setComboErr("");

    const { HotelId, CreatedBy } = getSessionIds(user);
    const { FromDevice, NetworkType, ClientIp } = getClientMeta(clientIp);
    const fl = flagsFor({ needFloors: true, needRoomTypes: true });

    fetchComboBoxes({
      flags: fl,
      signal: controller.signal,
      ApiUser: API_CREDENTIALS?.ApiUser,
      ApiPass: API_CREDENTIALS?.ApiPass,
      HotelId,
      FromDevice,
      NetworkType,
      ClientIp,
      CreatedBy,
      DisplayIndexFlag: 1,
    })
      .then((combo) => {
        setFloors(combo.floors);
        setRoomTypes(combo.room_types);
        if (typeof combo.displayIndexValue === "number") {
          setNextDisplayIndex(combo.displayIndexValue);
          setFormData((p) => {
            const displayIndexCurrent = String(p.displayIndex ?? "").trim();
            return {
              ...p,
              displayIndex: displayIndexCurrent.length
                ? displayIndexCurrent
                : String(combo.displayIndexValue),
            };
          });
        }
        setFormData((p) => {
          const fMatch = combo.floors.find((f) => String(f.id) === String(p.floorId));
          const tMatch = combo.room_types.find((t) => String(t.id) === String(p.roomTypeId));
          return {
            ...p,
            floor: fMatch?.name ?? p.floor,
            roomType: tMatch?.name ?? p.roomType,
          };
        });
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        console.error("ComboBoxes fetch error:", err);
        setComboErr("Could not load combo boxes");
        showToast("Could not load combo boxes");
      })
      .finally(() => setComboLoading(false));

    return () => controller.abort();
  }, [formVisible, user, clientIp]);

  /* Validation */
  function validate(form) {
    const errs = {};
    const name = String(form.roomNameNo || "").trim();
    if (!name) errs.roomNameNo = "Room Name/No is required";
    else if (name.length > 100) errs.roomNameNo = "Max 100 characters";

    const alias = String(form.alias || "").trim();
    if (!alias) errs.alias = "Alias is required";
    else if (!/^[A-Z0-9-]{1,10}$/.test(alias))
      errs.alias = "Use 1–10 characters: A–Z, 0–9 or '-'";

    if (!form.roomTypeId) errs.roomType = "Room Type is required";
    if (!form.floorId) errs.floor = "Floor is required";

    const diRaw = String(form.displayIndex ?? "");
    const di = Number(diRaw);
    if (!diRaw.length) {
      errs.displayIndex = "Display Index is required";
    } else if (!Number.isInteger(di) || di < 0) {
      errs.displayIndex = "Display Index must be an integer ≥ 0";
    } else if (di > 9999) {
      errs.displayIndex = "Display Index too large (≤ 9999)";
    }

    if (typeof form.status !== "boolean") errs.status = "Status must be set";
    const desc = String(form.description || "").trim();
    if (desc.length > 500) errs.description = "Max 500 characters";
    return errs;
  }

  /* Save / Update */
  async function onSaveClick() {
    const normalized = {
      ...formData,
      alias: String(formData.alias || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 10),
    };

    // Validate first
    const v = validate(normalized);
    setErrors(v);
    if (Object.keys(v).length) return showToast("Fix validation errors first");

    // Guard against "0" from empty selects being coerced
    if (!Number.isFinite(Number(normalized.roomTypeId)) || !Number.isFinite(Number(normalized.floorId))) {
      return showToast("Select valid Room Type and Floor before saving");
    }

    const session = getSessionIds(user);
    const meta = getClientMeta(clientIp);
    const action_flag = editingId ? ACTION_FLAG.UPDATE : ACTION_FLAG.INSERT;

    try {
      setLoading(true);
      const { ok, msg } = await callSaveRoom({
        action_flag,
        values: { ...normalized, id: editingId },
        session,
        meta,
      });
      if (!ok) throw new Error(msg);

      // optimistic UI update (instant visual change)
      if (editingId) {
        setRows((prev) =>
          prev.map((r) =>
            String(r.id) === String(editingId)
              ? {
                  ...r,
                  alias: normalized.alias,
                  roomNameNo: normalized.roomNameNo,
                  roomTypeId: String(normalized.roomTypeId ?? ""),
                  floorId: String(normalized.floorId ?? ""),
                  displayIndex: String(normalized.displayIndex ?? ""),
                  status: !!normalized.status,
                  description: normalized.description ?? "",
                }
              : r
          )
        );
      } else {
        setRows((prev) => [
          {
            id: Date.now(), // temp id; replaced on refetch
            alias: normalized.alias,
            roomNameNo: normalized.roomNameNo,
            roomTypeId: String(normalized.roomTypeId ?? ""),
            floorId: String(normalized.floorId ?? ""),
            displayIndex: String(normalized.displayIndex ?? ""),
            status: !!normalized.status,
            description: normalized.description ?? "",
          },
          ...prev,
        ]);
      }

      showToast(editingId ? "Room Updated" : "Room Saved");
      setFormVisible(false);
      setEditingId(null);
      setErrors({});
      originalFormRef.current = null;

      // authoritative refresh (with no-cache headers)
      const list = await fetchActiveRooms();
      setRows(list);
    } catch (e) {
      console.error("Save room error:", e);
      showToast(e.message || "Failed to save");
    } finally {
      setLoading(false);
    }
  }

  /* Delete (soft) → action_flag 3 */
  async function onDeleteClick(id) {
    const row = rows.find((r) => String(r.id) === String(id));
    if (!row) return showToast("Record not found");

    const session = getSessionIds(user);
    const meta = getClientMeta(clientIp);
    try {
      setLoading(true);
      const { ok, msg } = await callSaveRoom({
        action_flag: ACTION_FLAG.DELETE,
        values: { ...row, id, status: false }, // status overridden to 0 inside callSaveRoom
        session,
        meta,
      });
      if (!ok) throw new Error(msg);

      showToast("Room Deleted");
      const list = await fetchActiveRooms();
      setRows(list);
      if (showDeleted) {
        const dl = await fetchDeletedRooms();
        setDeletedRows(dl);
      }
    } catch (e) {
      console.error("Delete room error:", e);
      showToast(e.message || "Failed to delete");
    } finally {
      setLoading(false);
    }
  }

  /* Activate → action_flag 4 */
  async function onActivateClick(id) {
    const row = deletedRows.find((r) => String(r.id) === String(id));
    if (!row) return showToast("Record not found");

    const session = getSessionIds(user);
    const meta = getClientMeta(clientIp);
    try {
      setLoadingDeleted(true);
      const { ok, msg } = await callSaveRoom({
        action_flag: ACTION_FLAG.ACTIVATE,
        values: { ...row, id, status: true }, // status overridden to 1 inside callSaveRoom
        session,
        meta,
      });
      if (!ok) throw new Error(msg);

      showToast("Room Activated");
      const dl = await fetchDeletedRooms();
      setDeletedRows(dl);
      const al = await fetchActiveRooms();
      setRows(al);
      setShowDeleted(false);
    } catch (e) {
      console.error("Activate room error:", e);
      showToast(e.message || "Failed to activate");
    } finally {
      setLoadingDeleted(false);
    }
  }

  /* Edit */
  function EditData(id) {
    const r = rows.find((x) => String(x.id) === String(id));
    if (!r) return showToast("Record not found");
    setEditingId(r.id);

    const rtName = roomTypesById.get(String(r.roomTypeId)) || "";
    const flName = floorsById.get(String(r.floorId)) || "";

    const newForm = {
      id: r.id,
      roomNameNo: r.roomNameNo ?? "",
      alias: r.alias ?? "",
      roomType: rtName,
      roomTypeId: String(r.roomTypeId ?? ""),
      floor: flName,
      floorId: String(r.floorId ?? ""),
      displayIndex: String(r.displayIndex ?? ""),
      status: Boolean(r.status),
      description: r.description ?? "",
    };

    setFormData(newForm);
    originalFormRef.current = { ...newForm };
    setAliasManual(true);
    setErrors({});
    setFormVisible(true);
  }

  /* Search filter (current view) */
  const filteredRows = useMemo(() => {
    const s = searchTerm.trim().toLowerCase();
    const source = showDeleted ? deletedRows : rows;
    if (!s) return source;

    return source.filter((r) => {
      const roomTypeName = roomTypesById.get(String(r.roomTypeId)) || "";
      const floorName = floorsById.get(String(r.floorId)) || "";
      return [
        r.alias,
        r.roomNameNo,
        roomTypeName,
        floorName,
        r.status ? "active" : "deactive",
        r.displayIndex,
        r.description,
      ]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(s));
    });
  }, [rows, deletedRows, searchTerm, showDeleted, roomTypesById, floorsById]);

  /* ---------- SORT MODE (Category/Floor) ---------- */
  const [sortMode, setSortMode] = useState("roomType");

  const visibleRows = useMemo(() => {
    const byText = (a, b) => String(a || "").localeCompare(String(b || ""));
    const byInt = (a, b) => (a || 0) - (b || 0);

    const arr = [...filteredRows];
    arr.sort((a, b) => {
      const aKey =
        sortMode === "floor"
          ? floorsById.get(String(a.floorId))
          : roomTypesById.get(String(a.roomTypeId));
      const bKey =
        sortMode === "floor"
          ? floorsById.get(String(b.floorId))
          : roomTypesById.get(String(b.roomTypeId));

      const t = byText(aKey, bKey);
      if (t !== 0) return t;

      const di = byInt(Number(a.displayIndex), Number(b.displayIndex));
      if (di !== 0) return di;
      return byText(a.roomNameNo, b.roomNameNo);
    });
    return arr;
  }, [filteredRows, sortMode, floorsById, roomTypesById]);

  // ── Export CSV (active list)
  function ExportData() {
    if (!rows.length) {
      return showToast("No data to export");
    }

    const headers = [
      "Sr No",
      "Alias",
      "Room Name/No",
      "Room Type",
      "Floor",
      "Status",
      "Display Index",
      "Description",
    ];

    const data = rows.map((r, i) => [
      i + 1,
      r.alias ?? "",
      r.roomNameNo ?? "",
      roomTypesById.get(String(r.roomTypeId)) || "",
      floorsById.get(String(r.floorId)) || "",
      r.status ? "Active" : "Deactive",
      r.displayIndex ?? "",
      r.description ?? "",
    ]);

    const csvContent = [headers, ...data]
      .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "rooms.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast("Exported CSV successfully!");
  }

  /* Inputs / alias */
  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((p) => {
      let next = { ...p, [name]: type === "checkbox" ? checked : value };
      if (name === "roomNameNo") {
        const title = capitalizeWords(value);
        next.roomNameNo = title;
        if (!aliasManual) next.alias = aliasFromName(title);
      }
      if (name === "alias") {
        setAliasManual(true);
        next.alias = String(value).toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 10);
        if (next.alias === "") setAliasManual(false);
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

  /* Delete confirm state + portal closing behavior */
  const [confirm, setConfirm] = useState({ open: false, id: null, alias: "", roomNameNo: "" });
  useEffect(() => {
    const onDocMouseDown = (e) => {
      const inside = e.target.closest?.('[data-portal-menu="roommaster"]');
      if (inside) return;
      setMenuOpenId(null);
    };
    const onKey = (e) => e.key === "Escape" && setMenuOpenId(null);
    const onScrollOrResize = () => setMenuOpenId(null);

    document.addEventListener("mousedown", onDocMouseDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize, true);

    return () => {
      document.removeEventListener("mousedown", onDocMouseDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize, true);
    };
  }, []);

  const rowColorPalette = [{ hover: "hover:bg-emerald-100 dark:hover:bg-slate-700" }];

  /* Auth guard */
  if (!user) {
    return (
      <div className="p-6 text-center text-gray-600 dark:text-slate-300 bg-gray-50 dark:bg-slate-950 min-h-screen">
        Please log in to view Rooms.
      </div>
    );
  }

  // Header theme helpers
  const headBg = showDeleted ? "bg-red-700 dark:bg-red-800" : "bg-cyan-800 dark:bg-cyan-900";
  const headBorder = showDeleted ? "border-red-600/40 dark:border-red-700/60" : "border-cyan-700/40 dark:border-cyan-700/60";

  return (
    <div
      className="relative min-h-screen overflow-hidden flex flex-col pl-[var(--sidebar-w,0px)] bg-gray-50 dark:bg-slate-950"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-center justify-between shadow-sm border-b border-gray-200 dark:border-slate-800 px-4 py-3 sticky top-0 z-20 bg-white dark:bg-slate-900">
        <h1
          className={[
            "text-lg font-semibold",
            showDeleted ? "text-red-700 dark:text-red-400" : "text-gray-800 dark:text-slate-100",
          ].join(" ")}
        >
          {showDeleted ? "Deleted Rooms" : "Room Master"}
        </h1>

        <div className="flex items-center gap-3 w-full sm:w-auto mt-3 sm:mt-0">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 text-gray-400 dark:text-slate-400" size={18} />
            <input
              type="search"
              placeholder="Search alias, room no, type, floor…"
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

          {/* Sort Switcher */}
          <div className="flex items-center rounded-lg overflow-hidden border border-gray-300 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setSortMode("roomType")}
              className={[
                "px-3 py-2 text-sm transition",
                sortMode === "roomType"
                  ? "bg-cyan-600 text-white"
                  : "bg-white dark:bg-slate-900 text-gray-800 dark:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-800",
              ].join(" ")}
              title="Sort by Room Category"
            >
              Sort By: Room
            </button>
            <button
              type="button"
              onClick={() => setSortMode("floor")}
              className={[
                "px-3 py-2 text-sm transition border-l",
                "border-gray-300 dark:border-slate-700",
                sortMode === "floor"
                  ? "bg-cyan-600 text-white"
                  : "bg-white dark:bg-slate-900 text-gray-800 dark:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-800",
              ].join(" ")}
              title="Sort by Floor"
            >
              Floor
            </button>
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
            >
              Add Room
            </button>

            {/* Show Deleted / Show Active toggle */}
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
              onClick={ExportData}
              className="bg-gray-200 dark:bg-slate-800 text-gray-800 dark:text-slate-100 px-4 py-2 rounded-lg hover:bg-gray-300 dark:hover:bg-slate-700 text-sm"
            >
              Export
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto no-scrollbar">
        {!showDeleted ? (
          <table className="w-full border-collapse min-w-full table-auto">
            <thead className={headBg}>
              <tr>
                {[
                  "Sr No",
                  "Alias",
                  "Room Name / No",
                  "Room Type",
                  "Floor",
                  "Status",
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
                  <td colSpan={9} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    No rooms found.
                  </td>
                </tr>
              ) : (
                visibleRows.map((r, idx) => {
                  const palette = rowColorPalette[idx % rowColorPalette.length];
                  const hasId = r.id != null;
                  const roomTypeName = roomTypesById.get(String(r.roomTypeId)) || r.roomType || "";
                  const floorName = floorsById.get(String(r.floorId)) || r.floor || "";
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
                      <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.alias}</td>
                      <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.roomNameNo}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{roomTypeName}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{floorName}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={["text-xs font-medium", r.status ? "text-emerald-800 dark:text-emerald-400" : "text-rose-800 dark:text-rose-400"].join(" ")}>
                          {r.status ? "Active" : "Deactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.displayIndex}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.description}</td>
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
                              <PortalMenu anchorRect={menuAnchorRect} onClose={() => setMenuOpenId(null)}>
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
                                    setConfirm({
                                      open: true,
                                      id: r.id,
                                      alias: r.alias || "",
                                      roomNameNo: r.roomNameNo || "",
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
                {[
                  "Sr No",
                  "Alias",
                  "Room Name / No",
                  "Room Type",
                  "Floor",
                  "Status",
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
                  <td colSpan={9} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-6 text-center text-sm text-gray-500 dark:text-slate-400">
                    No deleted rooms found.
                  </td>
                </tr>
              ) : (
                visibleRows.map((r, idx) => {
                  const hasId = r.id != null;
                  const roomTypeName = roomTypesById.get(String(r.roomTypeId)) || r.roomType || "";
                  const floorName = floorsById.get(String(r.floorId)) || r.floor || "";
                  return (
                    <tr
                      key={r.id ?? `del-row-${idx}`}
                      className="transition-colors duration-200 cursor-pointer odd:bg-gray-100 even:bg-gray-200 dark:odd:bg-slate-900 dark:even:bg-slate-800"
                    >
                      <td className="px-4 py-3 text-center">{idx + 1}</td>
                      <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.alias}</td>
                      <td className="px-4 py-3 text-center text-slate-900 dark:text-slate-100">{r.roomNameNo}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{roomTypeName}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{floorName}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="text-xs font-medium text-rose-800 dark:text-rose-400">Deactive</span>
                      </td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.displayIndex}</td>
                      <td className="px-4 py-3 text-center text-slate-700 dark:text-slate-300">{r.description}</td>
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
                              <PortalMenu anchorRect={menuAnchorRect} onClose={() => setMenuOpenId(null)}>
                                <button
                                  onClick={async () => {
                                    setMenuOpenId(null);
                                    await onActivateClick(r.id);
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

      {/* Create / Edit Modal */}
      {formVisible && (
        <div className="fixed inset-0 z-[6000] flex items-center justify-center bg-black/40">
          <div
            className="rounded-2xl shadow-2xl w-[95%] sm:w-[960px] flex flex-col animate-scaleIn bg-white dark:bg-slate-900"
            role="dialog"
            aria-modal="true"
          >
            <div className="px-6 pt-6 pb-2 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-semibold text-gray-800 dark:text-slate-100">
                  {editingId !== null ? "Edit Room" : "Add New Room"}
                </h2>

                {errors._server && <div className="text-sm text-red-500 mt-2">{errors._server}</div>}
              </div>
              <button
                onClick={() => {
                  if (isFormDirty()) {
                    setEscConfirm({ open: true });
                    return;
                  }
                  closeModal();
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
                {/* Room Name / No */}
                <div className="flex flex-col">
                  <label className="text-sm text-gray-800 dark:text-slate-200 mb-1">Room Name / No</label>
                  <input
                    ref={firstInputRef}
                    name="roomNameNo"
                    value={formData.roomNameNo}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDownInput}
                    type="text"
                    maxLength={100}
                    className={[
                      "px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-500",
                      "bg-white dark:bg-slate-900",
                      "text-slate-900 dark:text-slate-100",
                      errors.roomNameNo ? "border-red-500" : "border-gray-200 dark:border-slate-700",
                    ].join(" ")}
                  />
                  {errors.roomNameNo && (
                    <span className="text-xs text-red-500 mt-1">{errors.roomNameNo}</span>
                  )}
                </div>

                {/* Alias */}
                <div className="flex flex-col">
                  <label className="text-sm text-gray-800 dark:text-slate-200 mb-1">Alias</label>
                  <input
                    name="alias"
                    value={formData.alias}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDownInput}
                    type="text"
                    maxLength={10}
                    className={[
                      "px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-500",
                      "bg-white dark:bg-slate-900",
                      "text-slate-900 dark:text-slate-100",
                      errors.alias ? "border-red-500" : "border-gray-200 dark:border-slate-700",
                    ].join(" ")}
                  />
                  {errors.alias && <span className="text-xs text-red-500 mt-1">{errors.alias}</span>}
                </div>

                {/* Room Type (Combo) */}
                <div className="flex flex-col">
                  <label className="text-sm text-gray-800 dark:text-slate-200 mb-1">
                    Room Type {comboLoading && <em className="text-xs text-gray-400 dark:text-slate-400">(loading…)</em>}
                  </label>
                  <select
                    name="roomTypeId"
                    value={formData.roomTypeId}
                    onChange={(e) => {
                      const v = e.target.value;
                      const found = roomTypes.find((t) => String(t.id) === String(v));
                      setFormData((p) => ({ ...p, roomTypeId: v, roomType: found?.name ?? "" }));
                    }}
                    onKeyDown={handleKeyDownInput}
                    disabled={comboLoading || !!comboErr}
                    className={[
                      "px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-500",
                      "bg-white dark:bg-slate-900",
                      "text-slate-900 dark:text-slate-100",
                      errors.roomType ? "border-red-500" : "border-gray-200 dark:border-slate-700",
                    ].join(" ")}
                  >
                    <option value="">{comboErr ? "Failed to load" : "Select Room Type"}</option>
                    {roomTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  {errors.roomType && <span className="text-xs text-red-500 mt-1">{errors.roomType}</span>}
                </div>

                {/* Floor (Combo) */}
                <div className="flex flex-col">
                  <label className="text-sm text-gray-800 dark:text-slate-200 mb-1">
                    Floor {comboLoading && <em className="text-xs text-gray-400 dark:text-slate-400">(loading…)</em>}
                  </label>
                  <select
                    name="floorId"
                    value={formData.floorId}
                    onChange={(e) => {
                      const v = e.target.value;
                      const found = floors.find((f) => String(f.id) === String(v));
                      setFormData((p) => ({ ...p, floorId: v, floor: found?.name ?? "" }));
                    }}
                    onKeyDown={handleKeyDownInput}
                    disabled={comboLoading || !!comboErr}
                    className={[
                      "px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-500",
                      "bg-white dark:bg-slate-900",
                      "text-slate-900 dark:text-slate-100",
                      errors.floor ? "border-red-500" : "border-gray-200 dark:border-slate-700",
                    ].join(" ")}
                  >
                    <option value="">{comboErr ? "Failed to load" : "Select Floor"}</option>
                    {floors.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  {errors.floor && <span className="text-xs text-red-500 mt-1">{errors.floor}</span>}
                </div>

                {/* Display Index */}
                <div className="flex flex-col">
                  <label className="text-sm text-gray-800 dark:text-slate-200 mb-1">Display Index</label>
                  <input
                    name="displayIndex"
                    value={formData.displayIndex}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDownInput}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step="1"
                    className={[
                      "px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-500",
                      "bg-white dark:bg-slate-900",
                      "text-slate-900 dark:text-slate-100",
                      errors.displayIndex ? "border-red-500" : "border-gray-200 dark:border-slate-700",
                    ].join(" ")}
                  />
                  {errors.displayIndex && (
                    <span className="text-xs text-red-500 mt-1">{errors.displayIndex}</span>
                  )}
                </div>

                {/* Status */}
                <div className="flex items-center gap-2">
                  <input
                    id="status"
                    name="status"
                    type="checkbox"
                    checked={!!formData.status}
                    onChange={handleInputChange}
                    className="h-4 w-4 rounded border-gray-300 text-cyan-600 focus:ring-cyan-500"
                  />
                  <label htmlFor="status" className="text-sm text-gray-800 dark:text-slate-200">
                    Active
                  </label>
                </div>
                {errors.status && (
                  <div className="sm:col-span-3 -mt-3 text-xs text-red-500">{errors.status}</div>
                )}

                {/* Description */}
                <div className="sm:col-span-3">
                  <label className="text-sm text-gray-800 dark:text-slate-200 mb-1">Description</label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDownInput}
                    rows={3}
                    maxLength={500}
                    placeholder="Optional notes (max 500 chars)"
                    className={[
                      "w-full px-3 py-2 border rounded-lg text-sm focus:ring-cyan-800 focus:border-cyan-500",
                      "bg-white dark:bg-slate-900",
                      "text-slate-900 dark:text-slate-100",
                      errors.description ? "border-red-500" : "border-gray-200 dark:border-slate-700",
                    ].join(" ")}
                  />
                  {errors.description && (
                    <span className="text-xs text-red-500 mt-1">{errors.description}</span>
                  )}
                </div>
              </form>
            </div>

            <div className="px-6 py-4 flex items-center gap-3 border-t border-gray-200 dark:border-slate-800">
              <div className="text-xs text-gray-500 dark:text-slate-400 mr-auto">Press F2 to save, Esc to cancel</div>
              <button
                onClick={() => {
                  if (isFormDirty()) {
                    setEscConfirm({ open: true });
                    return;
                  }
                  closeModal();
                }}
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

      {/* ESC Confirm (discard changes) */}
      {escConfirm.open && (
        <div className="fixed inset-0 z-[7050] flex items-center justify-center bg-black/40">
          <div className="rounded-2xl shadow-2xl w-[95%] sm:w-[420px] p-5 animate-scaleIn bg-white dark:bg-slate-900">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">Discard changes?</h3>
              <button
                onClick={() => setEscConfirm({ open: false })}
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
                onClick={() => setEscConfirm({ open: false })}
                className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm text-slate-800 dark:text-slate-100"
              >
                Keep editing
              </button>
              <button
                onClick={() => {
                  setEscConfirm({ open: false });
                  closeModal();
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {confirm.open && (
        <div className="fixed inset-0 z-[8000] flex items-center justify-center bg-black/40">
          <div className="rounded-2xl shadow-2xl w-[95%] sm:w-[420px] p-5 animate-scaleIn bg-white dark:bg-slate-900">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-xl font-semibold text-gray-800 dark:text-slate-100">Delete Room?</h3>
              <button
                onClick={() => setConfirm({ open: false, id: null, alias: "", roomNameNo: "" })}
                className="text-gray-500 hover:text-red-500 text-lg"
                aria-label="Close confirm"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-slate-300">
              This will delete
              {(confirm.alias || confirm.roomNameNo) ? (
                <strong> “{[confirm.alias, confirm.roomNameNo].filter(Boolean).join(" - ")}”</strong>
              ) : null}
              . You can’t undo this action here.
            </p>

            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setConfirm({ open: false, id: null, alias: "", roomNameNo: "" })}
                className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-sm text-slate-800 dark:text-slate-100"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const id = confirm.id;
                  setConfirm({ open: false, id: null, alias: "", roomNameNo: "" });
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