import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { API_CREDENTIALS } from "../config/api";
import { useUser } from "../Context/UserContext.jsx";
import { X, Search } from "lucide-react";

/* ───────────────────────── Helpers ───────────────────────── */
const toNumSafe = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
function todayISO(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}
function toDisplayDDMMYYYY(iso) {
  if (!iso || typeof iso !== "string" || !iso.includes("-")) return iso ?? "";
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
}
function slugify(v, fb = "default") {
  if (!v) return fb;
  const s = v
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || fb;
}
function variantKey(roomId, rateTypeKey, mealPlanIndex) {
  const key = slugify(rateTypeKey ?? "standard", "standard");
  return `r_${roomId}_rt_${key}_mp_${mealPlanIndex}`;
}
function extractIdFromApiRecord(r) {
  const candidates = [r?.RoomTypeID, r?.roomTypeId, r?.Id, r?.id];
  for (const c of candidates) {
    if (c == null || c === "") continue;
    const n = Number(c);
    if (!Number.isNaN(n) && n > 0) return n;
    return String(c);
  }
  return null;
}
function readRooms(r) {
  return Number(r?.NoOfRooms ?? r?.NumberOfRooms ?? r?.No_of_rooms ?? 0) || 0;
}
function getClientMeta() {
  const ua = navigator.userAgent;
  let FromDevice = /Mobi|Android/i.test(ua) ? "Mobile" : /Tablet|iPad/i.test(ua) ? "Tablet" : "PC";
  let NetworkType = "WiFi";
  if (navigator.connection?.effectiveType) {
    const t = navigator.connection.effectiveType;
    if (t.includes("wifi")) NetworkType = "WiFi";
    else if (["2g", "3g", "4g", "5g"].includes(t)) NetworkType = "MobileData";
    else NetworkType = "LAN";
  }
  return { FromDevice, NetworkType, ClientIp: "" };
}
const normalize = (s) => String(s ?? "").trim().toLowerCase();

/* Rate types */
function buildGlobalRateTypeList(resp) {
  const seen = new Set();
  const list = [];
  (resp || []).forEach((rt) => {
    const id = Number(rt?.RoomRateID) || Number(rt?.RateTypeId) || null;
    const nm = String(rt?.RRateType ?? rt?.RoomRateName ?? rt?.RateTypeName ?? "Standard").trim();
    const key = slugify(id != null ? `${nm}-${id}` : nm, "standard");
    if (seen.has(key)) return;
    seen.add(key);
    list.push({ id, name: nm, key });
  });
  list.sort((a, b) => a.name.localeCompare(b.name));
  return list;
}
const DEFAULT_RATE_TYPE = Object.freeze({ id: null, name: "Standard", key: "standard" });

/* Occupancy derivation */
function computeOccupancyRatesFromApi(r) {
  const baseAdultQty = Math.max(1, toNumSafe(r?.BaseAdultQty ?? r?.BaseAdult ?? r?.Base_Adult));
  const adult1 = toNumSafe(r?.RTAdultRate);
  const doubleDefault = toNumSafe(r?.RTRate);
  const extraAdult = toNumSafe(r?.ExtraAdultRate);

  const twoPax = doubleDefault || (adult1 ? adult1 * 2 : 0);
  const occ = [];
  for (let pax = 1; pax <= baseAdultQty; pax++) {
    if (pax === 1) occ.push(adult1 || doubleDefault || 0);
    else if (pax === 2) occ.push(twoPax);
    else {
      const inc = extraAdult || (adult1 || 0);
      occ.push(twoPax + inc * (pax - 2));
    }
  }
  return occ;
}

/* show blank instead of 0 initially */
const blankIfZero = (v) => {
  if (v === undefined || v === null || v === "") return "";
  const n = Number(v);
  return Number.isFinite(n) && n === 0 ? "" : v;
};

/* ───────────── Grid builders ───────────── */
function buildInitialGrid(roomList, rateTypes) {
  const out = {};
  const rts = rateTypes.length ? rateTypes : [DEFAULT_RATE_TYPE];

  (roomList || []).forEach((room) => {
    const mp = Array.isArray(room?.mealPlans) ? room.mealPlans : [];

    const occLen = Math.max(1, Number(room.baseAdult) || 1);
    const occFromRoom = Array.from({ length: occLen }, (_, i) => blankIfZero(room?.occupancyRates?.[i]));

    const basePrices = {
      occupancy: occFromRoom,
      extraAdult: blankIfZero(room.extraAdult),
      paidChild: blankIfZero(room.paidChild),
    };

    rts.forEach((rt) => {
      const rateTypeKey = slugify(rt?.key ?? rt?.name ?? "standard", "standard");
      const rateTypeName = rt?.name ?? DEFAULT_RATE_TYPE.name;
      const rateTypeId = rt?.id != null ? (Number(rt.id) || rt.id) : DEFAULT_RATE_TYPE.id;

      mp.forEach((_, mealIdx) => {
        const k = variantKey(room.id, rateTypeKey, mealIdx);
        out[k] = {
          prices: { ...basePrices },
          rateTypeId,
          rateTypeName,
          rateTypeKey,
        };
      });
    });
  });

  return out;
}

/* ───────────── Meal plan index & resolver ───────────── */
function buildMealPlanIndex(list) {
  const byId = new Map();
  const byName = new Map();
  for (const mp of list || []) {
    if (mp?.id != null) byId.set(String(mp.id), mp);
    const nameKey = normalize(mp?.name);
    if (nameKey) byName.set(nameKey, mp);
  }
  return { byId, byName };
}
function resolveMealPlanIdFromIndex(labelOrObj, idx) {
  if (!idx) return null;
  if (labelOrObj && typeof labelOrObj === "object") {
    const id = labelOrObj?.id;
    const name = labelOrObj?.name;
    if (id != null && idx.byId.has(String(id))) return Number(idx.byId.get(String(id)).id);
    const nk = normalize(name);
    if (nk && idx.byName.has(nk)) return Number(idx.byName.get(nk).id);
    return null;
  }
  const nk = normalize(labelOrObj);
  if (nk && idx.byName.has(nk)) return Number(idx.byName.get(nk).id);
  return null;
}

/* ───────────── CATEGORY → RATETYPE → MEALPLAN BLOCK ───────────── */
function buildCategoryRateMealplanBlock(rateEntries) {
  const toNum = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  const getPax = (e, n /* 1|2|3 */) => {
    const direct =
      e?.[`pax${n}`] ??
      e?.[`rate${n}`] ??
      e?.[`rate_${n}`] ??
      e?.[`paxRate${n}`] ??
      e?.[`pax_rate_${n}`];

    if (direct != null) return toNum(direct);

    if (n === 1 && e?.baseRateForOne != null) return toNum(e.baseRateForOne);
    if (n === 2 && e?.baseRateForTwo != null) return toNum(e.baseRateForTwo);
    if (n === 1 && e?.single != null) return toNum(e.single);
    if (n === 2 && e?.double != null) return toNum(e.double);

    if (Array.isArray(e?.occupancy)) {
      const idx = n - 1;
      if (e.occupancy[idx] != null) return toNum(e.occupancy[idx]);
    }
    if (e?.paxRates) {
      if (e.paxRates[n] != null) return toNum(e.paxRates[n]);
      if (e.paxRates[String(n)] != null) return toNum(e.paxRates[String(n)]);
    }
    return 0;
  };

  const catMap = new Map();

  for (const e of rateEntries || []) {
    const catKey = String(e?.roomTypeId ?? "null");
    const rtKey = String(e?.rateTypeId ?? "null");

    if (!catMap.has(catKey)) catMap.set(catKey, new Map());
    const rtMap = catMap.get(catKey);

    if (!rtMap.has(rtKey)) {
      rtMap.set(rtKey, {
        category_id: e?.roomTypeId ?? null,
        category_name: e?.roomTypeName ?? null,
        ratetype_id: e?.rateTypeId ?? null,
        ratetypename: e?.rateTypeName ?? "Standard",
        mealplan: [],
        __mpIndex: new Map(),
      });
    }

    const block = rtMap.get(rtKey);
    const mpId = e?.mealPlanId ?? null;
    const mpKey = String(mpId);

    const row = {
      mealplan_id: mpId,
      mealplan_name: e?.mealPlanName ?? null,
      pax_1: getPax(e, 1),
      pax_2: getPax(e, 2),
      pax_3: getPax(e, 3),
      paid_child: toNum(e?.paidChild ?? e?.paidChildRate ?? e?.extraChild ?? 0),
      extra_adult: toNum(e?.extraAdult ?? e?.extraAdultCharge ?? 0),
      free_child_rate: toNum(e?.freeChildRate ?? e?.freeChild ?? 0),
    };

    if (!block.__mpIndex.has(mpKey)) {
      block.__mpIndex.set(mpKey, block.mealplan.length);
      block.mealplan.push(row);
    } else {
      const idx = block.__mpIndex.get(mpKey);
      block.mealplan[idx] = row;
    }
  }

  const out = [];
  for (const [, rtMap] of catMap) {
    for (const [, block] of rtMap) {
      delete block.__mpIndex;
      block.mealplan.sort((a, b) => String(a.mealplan_id).localeCompare(String(b.mealplan_id)));
      out.push(block);
    }
  }
  out.sort((a, b) => {
    const c = String(a.category_id).localeCompare(String(b.category_id));
    if (c !== 0) return c;
    return String(a.ratetype_id).localeCompare(String(b.ratetype_id));
  });
  return out;
}

/* ───────────── grid → flat entries (with REAL mealPlanId) ───────────── */
const buildRateEntries = (rooms, grid, globalRateTypes, mealPlanIndex) => {
  const out = [];
  const rts = globalRateTypes.length ? globalRateTypes : [DEFAULT_RATE_TYPE];

  (rooms || []).forEach((room) => {
    const mealPlans = Array.isArray(room?.mealPlans) ? room.mealPlans : [];
    rts.forEach((rt) => {
      const rtKey = slugify(rt?.key ?? rt?.name ?? "standard", "standard");
      mealPlans.forEach((label, mealIdx) => {
        const k = variantKey(room.id, rtKey, mealIdx);
        const cell = grid[k] || { prices: { occupancy: [] } };
        const occ = Array.isArray(cell?.prices?.occupancy) ? cell.prices.occupancy : [];
        const single = toNumSafe(occ[0]);
        const dbl = toNumSafe(occ[1]);

        const resolvedMealPlanId = resolveMealPlanIdFromIndex(label, mealPlanIndex);

        out.push({
          roomTypeId: room.id,
          roomTypeName: room.name,
          rateTypeId: rt?.id != null ? Number(rt.id) || rt.id : null,
          rateTypeName: rt?.name ?? "Standard",
          mealPlanId: resolvedMealPlanId,
          mealPlanName: typeof label === "object" ? label?.name ?? null : String(label ?? ""),

          baseRateForOne: single,
          baseRateForTwo: dbl,

          paidChildRate: toNumSafe(cell?.prices?.paidChild),
          extraAdultCharge: toNumSafe(cell?.prices?.extraAdult),

          single,
          double: dbl,
          extraAdult: toNumSafe(cell?.prices?.extraAdult),
          extraChild: toNumSafe(cell?.prices?.paidChild),

          freeChildRate: toNumSafe(room?.freeChildRate),

          occupancy: occ.map((v) => toNumSafe(v)),
        });
      });
    });
  });
  return out;
};

/* ───────────── Dates & days helpers ───────────── */
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
function weekdaysInRange(startISO, endISO) {
  if (!startISO || !endISO) return [];
  const start = new Date(startISO + "T00:00:00");
  const end = new Date(endISO + "T00:00:00");
  const s = start <= end ? start : end;
  const e = start <= end ? end : start;
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const seen = new Set();
  const cur = new Date(s);
  while (cur <= e) {
    seen.add(names[cur.getDay()]);
    cur.setDate(cur.getDate() + 1);
  }
  return WEEKDAY_NAMES.filter((name) => seen.has(name));
}
function computeSelectedDays(daysState, startISO, endISO) {
  const present = weekdaysInRange(startISO, endISO);
  if (!daysState) return present;
  const allIndividualOn = WEEKDAY_NAMES.every((d) => !!daysState[d]);
  if (daysState.all && allIndividualOn) return present;
  return present.filter((name) => !!daysState[name]);
}

/* ───────────── FINAL payload builder ───────────── */
function buildFinalPayload(
  rateEntries,
  {
    contracts,
    selectedContractId,
    fromDate,
    toDate,
    days,
    channelSelection,
    channelGroups,
  }
) {
  // 1) contracts
  const contractsOut = (() => {
    if (!Array.isArray(contracts) || !contracts.length) return [];
    const filtered =
      selectedContractId == null
        ? contracts
        : contracts.filter((c) => String(c.id) === String(selectedContractId));
    return filtered.map((c) => ({
      contract_id: c?.id ?? null,
      contract_name: c?.name ?? null,
      contract_type: slugify(c?.name, "contract"),
    }));
  })();

  // 2) channels
  const channels = [];
  Object.entries(channelGroups || {}).forEach(([groupName, list]) => {
    const type = String(groupName || "").toUpperCase(); // OTA | IBE | WALKINS
    (list || []).forEach((name) => {
      if (channelSelection?.[name]) {
        channels.push({ ["channel name"]: name, ["channel type"]: type });
      }
    });
  });

  // 3) dates (display dd-mm-yyyy) & days intersection
  const [startISO, endISO] =
    new Date(fromDate + "T00:00:00") <= new Date(toDate + "T00:00:00")
      ? [fromDate, toDate]
      : [toDate, fromDate];

  const dates = {
    from_date: toDisplayDDMMYYYY(startISO),
    to_date: toDisplayDDMMYYYY(endISO),
    selected_days: computeSelectedDays(days, startISO, endISO),
  };

  // 4) data block
  const data = buildCategoryRateMealplanBlock(rateEntries);

  return { contracts: contractsOut, channels, dates, data };
}

/* ------------------------- Component ------------------------- */
export default function BulkRateForm({ roomsApi = "/api/get_room_type_list.php" }) {
  const { user } = useUser();
  const ensureSessionIds = useCallback(() => {
    const toNumMaybe = (v) => (v == null ? null : Number(v) || null);
    const HotelId = user?.hotelId ?? user?.HotelId ?? user?.hotel_id ?? user?.profile?.hotelId ?? null;
    const UserId = user?.userId ?? user?.UserId ?? user?.user_id ?? user?.profile?.userId ?? null;
    const out = { HotelId: toNumMaybe(HotelId), UserId: toNumMaybe(UserId) };
    if (!out.HotelId || !out.UserId) {
      setRoomsError("Missing session HotelId/UserId. Please sign in.");
      return null;
    }
    return out;
  }, [user]);

  const [rooms, setRooms] = useState(null);
  const [globalRateTypes, setGlobalRateTypes] = useState([]);
  const [globalMealPlans, setGlobalMealPlans] = useState([]);
  const [mealPlanIndex, setMealPlanIndex] = useState({ byId: new Map(), byName: new Map() });

  const [contracts, setContracts] = useState([]);
  const [selectedContractId, setSelectedContractId] = useState(null);

  const [loading, setLoading] = useState(false);
  const [roomsError, setRoomsError] = useState(null);

  const [selectedRoomFilter, setSelectedRoomFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  const [fromDate, setFromDate] = useState(todayISO());
  const [toDate, setToDate] = useState(todayISO());

  const [days, setDays] = useState({
    all: true,
    Monday: true,
    Tuesday: true,
    Wednesday: true,
    Thursday: true,
    Friday: true,
    Saturday: true,
    Sunday: true,
  });

  const [grid, setGrid] = useState({});
  const inputRefs = useRef({});
  const [toast, setToast] = useState(null);

  const [jsonVisible, setJsonVisible] = useState(false);
  const [jsonText, setJsonText] = useState("");

  /* Channel groups */
  const channelGroups = useMemo(
    () => ({
      OTA: [
        "Via",
        "Goomo",
        "Cleartrip",
        "Agoda",
        "Easemytrip",
        "Goibibo",
        "HyperGuest",
        "Makemytrip",
        "TravelGuru",
        "Booking.com",
        "Expedia",
        "Travelport",
      ],
      IBE: ["EaseroomIBE"],
      Walkins: ["Walkins"],
    }),
    []
  );
  const [channelSelection, setChannelSelection] = useState({});
  const allOTAChecked = useMemo(() => {
    const list = channelGroups.OTA || [];
    if (!list.length) return false;
    return list.every((name) => !!channelSelection[name]);
  }, [channelGroups, channelSelection]);

  /* Meal Plans */
  const refreshMealPlans = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const session = ensureSessionIds();
        if (!session) {
          if (!silent) setLoading(false);
          return [];
        }
        const { HotelId } = session;
        const { FromDevice, NetworkType, ClientIp } = getClientMeta();
        const payload = {
          ApiUser: API_CREDENTIALS.ApiUser,
          ApiPass: API_CREDENTIALS.ApiPass,
          HotelId,
          FromDevice,
          NetworkType,
          ClientIp,
          StatusId: 1,
        };
        const res = await axios.post("/api/get_mealplan_list.php", payload, {
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });
        let raw = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.result)
          ? res.data.result
          : Array.isArray(res?.data?.MealPlanList)
          ? res.data.MealPlanList
          : Array.isArray(res?.data?.data)
          ? res.data.data
          : [];
        const normalized = (raw || []).map((m) => {
          const status = Number(
            m?.StatusId ?? m?.StatusID ?? m?.statusId ?? m?.statusID ?? m?.status
          );
          return {
            id: Number(m?.MealPlanID ?? m?.mealPlanId ?? m?.Id) || null,
            name: String(m?.MealPlanName ?? m?.mealPlanName ?? m?.Name ?? "").trim(),
            statusNum: status,
          };
        });
        const active = normalized.filter(
          (m) => !!m.name && (m.statusNum === 1 || Number.isNaN(m.statusNum))
        );
        const seen = new Set();
        const clean = [];
        for (const m of active) {
          const key = `${m.id ?? ""}-${m.name.toLowerCase()}`;
          if (!seen.has(key)) {
            seen.add(key);
            clean.push({ id: m.id, name: m.name });
          }
        }
        clean.sort((a, b) => a.name.localeCompare(b.name));
        setGlobalMealPlans(clean);
        setMealPlanIndex(buildMealPlanIndex(clean));
        setRoomsError(null);
        return clean;
      } catch (e) {
        console.error(e);
        setGlobalMealPlans([]);
        setMealPlanIndex(buildMealPlanIndex([]));
        return [];
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [ensureSessionIds]
  );

  /* Rate Types */
  const refreshGlobalRateTypes = useCallback(
    async ({ silent = false, sessionOverride = null } = {}) => {
      if (!silent) setLoading(true);
      try {
        const session = sessionOverride ?? ensureSessionIds();
        if (!session) {
          if (!silent) setLoading(false);
          return [];
        }
        const { HotelId } = session;
        const { FromDevice, NetworkType, ClientIp } = getClientMeta();
        const res = await axios.post("/api/get_room_rate_type_list.php", {
          ApiUser: API_CREDENTIALS.ApiUser,
          ApiPass: API_CREDENTIALS.ApiPass,
          HotelId,
          FromDevice,
          NetworkType,
          ClientIp,
        });
        const list = buildGlobalRateTypeList(res?.data?.result || []);
        setGlobalRateTypes(list);
        setRoomsError(null);
        return list;
      } catch (e) {
        console.error(e);
        setGlobalRateTypes([]);
        return [];
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [ensureSessionIds]
  );

  /* Contracts */
  const refreshContracts = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const session = ensureSessionIds();
        if (!session) {
          if (!silent) setLoading(false);
          return [];
        }
        const { HotelId } = session;
        const payload = { ApiUser: API_CREDENTIALS.ApiUser, ApiPass: API_CREDENTIALS.ApiPass, HotelId };
        const res = await axios.post("/api/get_contract_list.php", payload, {
          headers: { "Content-Type": "application/json; charset=utf-8" },
        });

        const raw = Array.isArray(res?.data?.result) ? res.data.result : [];
        const active = raw.filter((r) => Number(r?.StatusId ?? 1) === 1);
        const mapped = active
          .map((r) => ({
            id: Number(r?.ContractId) || String(r?.ContractId),
            name: String(r?.Name ?? "").trim(),
            displayIndex: Number(r?.DisplayIndex) || 0,
            key: slugify(r?.Name, "contract"),
          }))
          .sort((a, b) => a.displayIndex - b.displayIndex || a.name.localeCompare(b.name));

        setContracts(mapped);
        return mapped;
      } catch (e) {
        console.error(e);
        setContracts([]);
        return [];
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [ensureSessionIds]
  );

  /* Initial Load */
  const loadInitialData = useCallback(async () => {
    setLoading(true);
    try {
      const session = ensureSessionIds();
      if (!session) {
        setRooms([]);
        setGrid({});
        setGlobalRateTypes([]);
        setGlobalMealPlans([]);
        setMealPlanIndex(buildMealPlanIndex([]));
        return;
      }
      const { HotelId } = session;
      const { FromDevice, NetworkType, ClientIp } = getClientMeta();

      await refreshContracts({ silent: true });
      const mealPlansList = await refreshMealPlans({ silent: true });

      const roomRes = await axios.post(
        roomsApi,
        {
          ApiUser: API_CREDENTIALS.ApiUser,
          ApiPass: API_CREDENTIALS.ApiPass,
          HotelId,
          FromDevice,
          NetworkType,
          ClientIp,
          CreatedBy: session?.UserId ?? null,
        },
        { headers: { "Content-Type": "application/json; charset=utf-8" } }
      );

      const result = Array.isArray(roomRes?.data?.result)
        ? roomRes.data.result
        : Array.isArray(roomRes?.data)
        ? roomRes.data
        : [];

      const roomsMapped = result
        .map((r) => {
          const id = extractIdFromApiRecord(r) ?? `tmp-${Math.random().toString(36).slice(2, 8)}`;
          const displayIndex = r?.DisplayIndex ?? "";
          const apiMealPlans = r?.rateTypes || r?.RateTypes || r?.RateTypeList || r?.mealPlans || r?.MealPlans || null;
          const resolvedMealPlans = Array.isArray(apiMealPlans) && apiMealPlans.length
            ? apiMealPlans
            : mealPlansList?.length
            ? mealPlansList.map((m) => m.name)
            : [];

          const baseAdult = toNumSafe(r?.BaseAdultQty ?? r?.BaseAdult ?? r?.Base_Adult);
          const maxAdult = toNumSafe(r?.MaxAdultQty ?? r?.MaxAdult ?? r?.Max_Adult);
          const maxChild = toNumSafe(r?.MaxChildQty ?? r?.MaxChild ?? r?.Max_Child);

          const occupancyRates = computeOccupancyRatesFromApi(r);

          const paidChild = toNumSafe(r?.RTChildRate ?? r?.ExtraChildRate);
          const extraAdult = toNumSafe(r?.ExtraAdultRate);

          const freeChildRate = toNumSafe(r?.FreeChildRate);

          return {
            id,
            name: r?.RTypeName ?? r?.RoomTypeName ?? r?.RType ?? `Room ${id}`,
            alias: r?.RTypeAlise ?? "",
            displayIndex,
            baseAdult: baseAdult || 1,
            maxAdult,
            maxChild,
            freeChildRate,
            noOfRooms: readRooms(r),
            description: r?.RTDiscription ?? "",
            mealPlans: resolvedMealPlans,
            occupancyRates,
            paidChild,
            extraAdult,
          };
        })
        .sort(
          (a, b) => (Number(a.displayIndex) || 0) - (Number(b.displayIndex) || 0) || a.name.localeCompare(b.name)
        );

      setRooms(roomsMapped);
      const rts = await refreshGlobalRateTypes({ silent: true, sessionOverride: session });
      setGrid(buildInitialGrid(roomsMapped, rts));
      setRoomsError(null);
    } catch (e) {
      console.error(e);
      setRoomsError("Could not load initial data from APIs.");
      setRooms([]);
      setGrid({});
      setGlobalRateTypes([]);
      setGlobalMealPlans([]);
      setMealPlanIndex(buildMealPlanIndex([]));
      setContracts([]);
    } finally {
      setLoading(false);
    }
  }, [roomsApi, ensureSessionIds, refreshMealPlans, refreshGlobalRateTypes, refreshContracts]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  /* Keep grid in sync if lists change */
  useEffect(() => {
    if (!rooms || rooms.length === 0) return;
    setGrid((prev) => {
      const base = buildInitialGrid(rooms, globalRateTypes);
      if (!prev || Object.keys(prev).length === 0) return base;
      const merged = { ...base };
      Object.entries(prev).forEach(([k, v]) => {
        merged[k] = merged[k]
          ? {
              ...merged[k],
              ...v,
              prices: {
                ...(merged[k]?.prices || {}),
                ...(v?.prices || {}),
                occupancy:
                  (Array.isArray(v?.prices?.occupancy) && v.prices.occupancy.length
                    ? v.prices.occupancy
                    : merged[k]?.prices?.occupancy) ?? [],
              },
            }
          : v;
      });
      return merged;
    });
  }, [rooms, globalRateTypes, globalMealPlans]);

  /* Mutators */
  function setVariantOccupancyPrice(roomId, rateTypeKey, mealIndex, occIndex, value) {
    const k = variantKey(roomId, rateTypeKey, mealIndex);
    setGrid((g) => {
      const curr = g[k]?.prices?.occupancy || [];
      const next = curr.slice();
      next[occIndex] = value;
      return {
        ...g,
        [k]: {
          ...(g[k] || { prices: { occupancy: [] }, rateTypeId: null, rateTypeName: "Standard", rateTypeKey }),
          prices: { ...(g[k]?.prices || {}), occupancy: next },
        },
      };
    });
  }
  function setVariantPrice(roomId, rateTypeKey, mealIndex, key, value) {
    const k = variantKey(roomId, rateTypeKey, mealIndex);
    setGrid((g) => ({
      ...g,
      [k]: {
        ...(g[k] || { prices: {}, rateTypeId: null, rateTypeName: "Standard", rateTypeKey }),
        prices: { ...(g[k]?.prices || {}), [key]: value },
      },
    }));
  }
  function setDay(key, value) {
    setDays((d) => ({ ...d, [key]: value }));
  }
  function toggleChannel(name) {
    setChannelSelection((s) => ({ ...s, [name]: !s[name] }));
  }
  function selectAllOTA(value = true) {
    const next = { ...channelSelection };
    (channelGroups.OTA || []).forEach((n) => {
      next[n] = value;
    });
    setChannelSelection(next);
  }

  /* Builders */
  const buildRateEntriesMemo = useCallback(() => {
    return buildRateEntries(rooms, grid, globalRateTypes, mealPlanIndex);
  }, [rooms, grid, globalRateTypes, mealPlanIndex]);

  async function handleSubmit() {
    try {
      const selectedChannels = Object.keys(channelSelection).filter((k) => channelSelection[k]);
      if (selectedChannels.length === 0) {
        setToast("Select at least one channel");
        setTimeout(() => setToast(null), 1600);
        return;
      }

      const rateEntries = buildRateEntriesMemo();
      const payload = buildFinalPayload(rateEntries, {
        contracts,
        selectedContractId,
        fromDate,
        toDate,
        days,
        channelSelection,
        channelGroups,
      });

      setJsonText(JSON.stringify(payload, null, 2));
      setJsonVisible(true);

      setToast(`Prepared ${selectedChannels.length} request${selectedChannels.length > 1 ? "s" : ""}`);
      setTimeout(() => setToast(null), 1400);
    } catch (e) {
      console.error("Submit error:", e);
      setToast(e?.message || "Could not submit");
      setTimeout(() => setToast(null), 2200);
    }
  }

  function ExportData() {
    const rateEntries = buildRateEntriesMemo();
    const payload = buildFinalPayload(rateEntries, {
      contracts,
      selectedContractId,
      fromDate,
      toDate,
      days,
      channelSelection,
      channelGroups,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bulk-rate-payload-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleSave() {
    setToast("Saving...");
    setTimeout(() => {
      setToast("Rates updated successfully!");
      setTimeout(() => setToast(null), 1800);
    }, 800);
  }

  const focusNext = (orderKeys, currentKey) => {
    const idx = orderKeys.indexOf(currentKey);
    if (idx >= 0 && idx < orderKeys.length - 1) {
      const nextRef = inputRefs.current[orderKeys[idx + 1]];
      if (nextRef && typeof nextRef.focus === "function") {
        nextRef.focus();
        if (typeof nextRef.select === "function") nextRef.select();
      }
    }
  };
  const handleEnter = (e, orderKeys, currentKey) => {
    if (e.key === "Enter") {
      e.preventDefault();
      focusNext(orderKeys, currentKey);
    }
  };

  const visibleRooms = useMemo(() => {
    let base = [];
    if (!rooms) return base;
    base = selectedRoomFilter === "all" ? rooms : rooms.filter((r) => String(r.id) === String(selectedRoomFilter));
    const q = searchTerm.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) => (r.name || "").toLowerCase().includes(q) || (r.alias || "").toLowerCase().includes(q)
    );
  }, [rooms, selectedRoomFilter, searchTerm]);

  /* ───────────── UI (unchanged visuals) ───────────── */
  return (
    <div
      className="min-h-screen bg-gray-50 dark:bg-slate-900 dark:text-slate-100 flex flex-col"
      style={{ paddingLeft: "var(--sidebar-w, 0px)" }}
    >
      <style>{`
        /* Scrollbars */
        .custom-scrollbar::-webkit-scrollbar{width:12px}
        .custom-scrollbar::-webkit-scrollbar-track{background:#a3a6aa;border-radius:9999px}
        .custom-scrollbar::-webkit-scrollbar-thumb{background:#155e75;border-radius:9999px}
        .custom-scrollbar::-webkit-scrollbar-thumb:hover{background:#0e7490}
        .dark .custom-scrollbar::-webkit-scrollbar-track{background:#1f2937}
        .dark .custom-scrollbar::-webkit-scrollbar-thumb{background:#334155}
        .dark .custom-scrollbar::-webkit-scrollbar-thumb:hover{background:#475569}

        /* Cards */
        .u-card{background:#fefbfb;border-radius:16px;border:1px solid rgba(44,93,206,.1);width:100%}
        .dark .u-card{background:#0f172a;border:1px solid #334155}
        .u-subcard{background:#155e75;border-radius:14px;border:1px solid #155e75;box-shadow:0 8px 20px rgba(0,0,0,.05);color:#ffffff}
        .u-subcard-quiet{background:#fff;border-radius:12px;border:1px solid rgba(15,23,42,.1);box-shadow:0 6px 16px rgba(0,0,0,.04)}
        .dark .u-subcard-quiet{background:#0f172a;border:1px solid #334155;color:#e5e7eb}

        .room-header{background:linear-gradient(135deg,#0f172a,#111827);color:#fff;border-radius:12px;padding:14px 16px;border:1px solid rgba(255,255,255,.08)}
        .rate-header-card{display:inline-block;background:linear-gradient(135deg,#111827,#0f172a);color:#fff;border-radius:12px;padding:10px 14px;border:1px solid rgba(255,255,255,.08)}

        .btn-cta{display:inline-flex;align-items:center;gap:10px;padding:.7rem 1.1rem;border-radius:12px;color:#fff;background:#0f172a;border:1px solid rgba(255,255,255,.1)}
        .btn-ghost{background:#fff;color:#111827;border:1px solid rgba(15,23,42,.15);border-radius:12px;padding:.6rem 1rem}
        .dark .btn-ghost{background:#0f172a;color:#e5e7eb;border:1px solid #334155}

        .json-area{font-family:ui-monospace,Menlo,Monaco,Consolas,"Courier New",monospace}
        input[type=number]::-webkit-inner-spin-button,input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}

        /* Black & white checkboxes */
        input[type="checkbox"].bw-checkbox{
          appearance:none;width:20px;height:20px;border:2px solid #0a0a0a;border-radius:8px;background:#fff;cursor:pointer;transition:background-color .2s,border-color .2s,box-shadow .2s,transform .05s}
        input[type="checkbox"].bw-checkbox:checked{
          background:#0a0a0a;border-color:#0a0a0a;
          background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' viewBox='0 0 18 18' fill='none'%3E%3Cpath d='M4 9.2l3 3 7-7' stroke='%23ffffff' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
          background-repeat:no-repeat;background-position:center;background-size:14px 14px}
      `}</style>

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-center justify-between shadow-sm border-b border-gray-200 dark:border-slate-700 px-4 py-3 sticky top-0 z-20 bg-white dark:bg-slate-800">
        <h1 className="text-lg font-semibold text-gray-800 dark:text-slate-100">Bulk Rate Manager</h1>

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
              className="w-full pl-10 pr-3 py-2 rounded-lg text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-cyan-800 focus:border-cyan-800"
            />
          </div>

          {/* Buttons */}
          <div className="flex gap-2 ml-auto">
            <button
              onClick={() => setGrid(buildInitialGrid(rooms || [], globalRateTypes || []))}
              className="px-4 py-2 rounded-lg text-sm bg-cyan-600 text-white hover:bg-cyan-700"
              title="Reset all inputs to blank/initial"
            >
              Clear Grid
            </button>

            <button
              onClick={handleSubmit}
              className="px-4 py-2 rounded-lg text-sm bg-amber-600 text-white hover:bg-amber-700"
              title="Build payload and preview"
            >
              Update
            </button>

            <button
              onClick={ExportData}
              className="bg-gray-200 dark:bg-slate-700 dark:text-slate-100 px-4 py-2 rounded-lg hover:bg-gray-300 dark:hover:bg-slate-600 text-sm"
            >
              Export
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        <div className="w-full px-5 py-5 space-y-5">
          {/* Filters (cyan) */}
          <div className="u-card p-5" style={{ backgroundColor: "#155e75", color: "#fff", borderColor: "#155e75" }}>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-5 items-end">
              <div>
                <label className="block text-xs font-semibold mb-2">Room Category</label>
                <select
                  className="w-full rounded-md py-2 px-3 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  value={selectedRoomFilter}
                  onChange={(e) => setSelectedRoomFilter(e.target.value)}
                  disabled={loading}
                >
                  <option value="all">All Room Categories ({rooms?.length || 0})</option>
                  {rooms && rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-2">Contract Types</label>
                <select
                  className="w-full rounded-md py-2 px-3 text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  value={selectedContractId ?? "all"}
                  onChange={(e) => setSelectedContractId(e.target.value === "all" ? null : e.target.value)}
                  disabled={loading}
                >
                  <option value="all">All Contract Types ({contracts?.length || 0})</option>
                  {!contracts.length && loading && <option value="">Loading…</option>}
                  {contracts.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-2">Start Date</label>
                <input
                  className="w-full px-3 py-2 rounded-md text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-2">End Date</label>
                <input
                  className="w-full px-3 py-2 rounded-md text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Days */}
          <div className="u-card p-5" style={{ backgroundColor: "#155e75", color: "#fff", borderColor: "#155e75" }}>
            <div className="text-center">
              <h2 className="text-lg font-bold mb-4">Select Days</h2>
              <div className="flex items-center gap-4 flex-wrap justify-center">
                {["All", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => {
                  const allDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
                  const isAllChecked = day === "All" ? allDays.every((d) => !!days[d]) : !!days[day];
                  return (
                    <label key={day} className="inline-flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        className="bw-checkbox"
                        checked={isAllChecked}
                        onChange={(e) => {
                          if (day === "All") {
                            const checked = e.target.checked;
                            ["All", ...allDays].forEach((d) => setDay(d, checked));
                          } else {
                            setDay(day, e.target.checked);
                            const allChecked = allDays.every((d) => (d === day ? e.target.checked : !!days[d]));
                            setDay("All", allChecked);
                          }
                        }}
                      />
                      <span className="text-sm font-semibold">{day}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Rooms & Rates */}
          <div className="u-card overflow-hidden">
            {loading ? (
              <div className="py-20 text-center">
                <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-slate-900 dark:border-slate-100" />
                <p className="mt-5 text-slate-700 dark:text-slate-300 font-medium">Loading data…</p>
              </div>
            ) : roomsError ? (
              <div className="py-12 text-center">
                <div className="text-red-600 text-lg font-semibold">⚠️ Error</div>
                <p className="text-slate-600 dark:text-slate-300 mt-2">{roomsError}</p>
              </div>
            ) : visibleRooms?.length === 0 ? (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400">
                <div className="text-4xl mb-2">📋</div>
                <p>No matching rooms found.</p>
              </div>
            ) : (
              <div className="p-5 space-y-6">
                {visibleRooms.map((room) => {
                  const rts = globalRateTypes.length ? globalRateTypes : [DEFAULT_RATE_TYPE];
                  return (
                    <div key={room.id} className="u-card px-6 py-6">
                      <div className="room-header flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <span className="text-[11px] font-semibold tracking-widest uppercase text-white">Room Category</span>
                          <h2 className="mt-1.5 text-xl font-bold text-white">{room.name}</h2>
                          <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs font-semibold">
                            <span className="inline-flex items-center gap-2 rounded-full bg-white/95 text-slate-900 px-3 py-1 ring-1 ring-white">
                              <span className="h-2 w-2 rounded-full bg-slate-700" />Base Occupancy: {room.baseAdult}
                            </span>
                            {room.maxAdult ? (
                              <span className="inline-flex items-center gap-2 rounded-full bg-white/95 text-slate-900 px-3 py-1 ring-1 ring-white">
                                <span className="h-2 w-2 rounded-full bg-slate-700" />Max Adults: {room.maxAdult}
                              </span>
                            ) : null}
                            {room.maxChild ? (
                              <span className="inline-flex items-center gap-2 rounded-full bg-white/95 text-slate-900 px-3 py-1 ring-1 ring-white">
                                <span className="h-2 w-2 rounded-full bg-slate-700" />Max Children: {room.maxChild}
                              </span>
                            ) : null}
                            <span className="inline-flex items-center gap-2 rounded-full bg-white/95 text-slate-900 px-3 py-1 ring-1 ring-white">
                              <span className="h-2 w-2 rounded-full bg-slate-700" />Free Child Rate: ₹{Number(room.freeChildRate || 0)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {rts.map((rt) => {
                        const rtKey = slugify(rt?.key ?? rt?.name ?? "standard", "standard");
                        const title = `${room.name} - ${rt?.name ?? "Standard"}`;
                        return (
                          <div key={`${room.id}-${rtKey}`} className="mt-5 u-subcard p-5">
                            <div className="flex flex-wrap items-center justify-between gap-4">
                              <div className="rate-header-card">
                                <div className="text-[11px] font-semibold uppercase tracking-widest text-white">Rate Type</div>
                                <div className="mt-1 text-base md:text-lg font-semibold text-white">{title}</div>
                              </div>
                              <span className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white">
                                {rt?.name ?? "Standard"}
                              </span>
                            </div>

                            <div className="mt-5 grid grid-cols-1 gap-4">
                              {(room.mealPlans || []).length === 0 ? (
                                <div className="u-subcard-quiet px-4 py-4">
                                  <div className="text-sm text-slate-700 dark:text-slate-300">No meal plans available for this room. Configure in PMS first.</div>
                                </div>
                              ) : (
                                (room.mealPlans || []).map((mealLabel, mealIdx) => {
                                  const k = variantKey(room.id, rtKey, mealIdx);
                                  const cell = grid[k] || { prices: { occupancy: [] } };
                                  const occ = Array.isArray(cell?.prices?.occupancy) ? cell.prices.occupancy : [];
                                  const occCount = Math.max(1, Number(room.baseAdult) || 1);

                                  const orderKeys = [
                                    ...Array.from({ length: occCount }, (_, j) => `${k}_occ_${j}`),
                                    `${k}_paidChild`,
                                    `${k}_extraAdult`,
                                  ];

                                  return (
                                    <div key={k} className="u-subcard-quiet px-4 py-4 space-y-4">
                                      <div className="flex items-center justify-between">
                                        <div>
                                          <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">Meal Plan</span>
                                          <h4 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{String(mealLabel)}</h4>
                                        </div>
                                        <span className="rounded-full bg-white dark:bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 ring-1 ring-slate-200 dark:ring-slate-700">
                                          {rt?.name ?? "Standard"}
                                        </span>
                                      </div>

                                      {/* Dynamic occupancy */}
                                      <div className="space-y-3">
                                        <div className="flex items-center gap-2.5">
                                          <span className="h-1.5 w-1.5 rounded-full bg-slate-900 dark:bg-slate-200" />
                                          <span className="text-xs font-semibold uppercase tracking-widest text-slate-900 dark:text-slate-100">
                                            Base Rates by Occupancy
                                          </span>
                                        </div>

                                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                          {Array.from({ length: occCount }).map((_, i) => {
                                            const currentKey = `${k}_occ_${i}`;
                                            return (
                                              <div key={`occ-${i}`} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-3 shadow-sm">
                                                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{i + 1} Pax</span>
                                                <div className="relative mt-2">
                                                  <span className="absolute left-2.5 top-2 text-xs font-bold text-slate-500 dark:text-slate-400">₹</span>
                                                  <input
                                                    ref={(el) => (inputRefs.current[currentKey] = el)}
                                                    type="number"
                                                    min="0"
                                                    step="1"
                                                    value={occ?.[i] ?? ""}
                                                    onChange={(e) => setVariantOccupancyPrice(room.id, rtKey, mealIdx, i, e.target.value)}
                                                    onKeyDown={(e) => handleEnter(e, orderKeys, currentKey)}
                                                    className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-1.5 pl-6 pr-2 text-sm font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
                                                    placeholder="0"
                                                  />
                                                </div>
                                              </div>
                                            );
                                          })}

                                          {/* Paid Child */}
                                          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-3 shadow-sm">
                                            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Paid Child (7–17)</span>
                                            <div className="relative mt-2">
                                              <span className="absolute left-2.5 top-2 text-xs font-bold text-slate-500 dark:text-slate-400">₹</span>
                                              <input
                                                ref={(el) => (inputRefs.current[`${k}_paidChild`] = el)}
                                                type="number"
                                                min="0"
                                                step="1"
                                                value={cell?.prices?.paidChild ?? ""}
                                                onChange={(e) => setVariantPrice(room.id, rtKey, mealIdx, "paidChild", e.target.value)}
                                                onKeyDown={(e) => handleEnter(e, orderKeys, `${k}_paidChild`)}
                                                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-1.5 pl-6 pr-2 text-sm font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
                                                placeholder="0"
                                              />
                                            </div>
                                          </div>

                                          {/* Extra Adult */}
                                          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-3 shadow-sm">
                                            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Extra Adult (18+)</span>
                                            <div className="relative mt-2">
                                              <span className="absolute left-2.5 top-2 text-xs font-bold text-slate-500 dark:text-slate-400">₹</span>
                                              <input
                                                ref={(el) => (inputRefs.current[`${k}_extraAdult`] = el)}
                                                type="number"
                                                min="0"
                                                step="1"
                                                value={cell?.prices?.extraAdult ?? ""}
                                                onChange={(e) => setVariantPrice(room.id, rtKey, mealIdx, "extraAdult", e.target.value)}
                                                onKeyDown={(e) => handleEnter(e, orderKeys, `${k}_extraAdult`)}
                                                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-1.5 pl-6 pr-2 text-sm font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
                                                placeholder="0"
                                              />
                                            </div>
                                          </div>

                                          {/* Free Child Rate (readonly) */}
                                          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-3 shadow-sm opacity-90">
                                            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Free Child Rate (readonly)</span>
                                            <div className="relative mt-2">
                                              <span className="absolute left-2.5 top-2 text-xs font-bold text-slate-500 dark:text-slate-400">₹</span>
                                              <input
                                                type="number"
                                                value={Number(room.freeChildRate || 0)}
                                                readOnly
                                                disabled
                                                className="w-full rounded-md ring-1 ring-slate-200 dark:ring-slate-700 bg-slate-100 dark:bg-slate-900 py-1.5 pl-6 pr-2 text-sm font-semibold text-slate-600 dark:text-slate-400 cursor-not-allowed"
                                              />
                                            </div>
                                            <p className="mt-2 text-[11px] text-slate-400 leading-tight">Sourced from Room List</p>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Channels */}
          <div className="u-card p-5">
            <div className="flex items-center justify-between mb-5 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
                  <span className="text-xl">🌐</span>Channel Distribution
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">Select channels to push this update</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {Object.entries(channelGroups).map(([group, list]) => (
                <div key={group} className="u-subcard p-4">
                  <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-white/25">
                    <div className="text-sm font-bold text-white flex items-center gap-2.5">
                      <div className="h-2.5 w-2.5 bg-white rounded-full" />
                      {group}
                    </div>
                    {group === "OTA" && (
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-white bg-slate-900 px-2.5 py-1 rounded-md cursor-pointer">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded accent-white"
                          checked={allOTAChecked}
                          onChange={(e) => selectAllOTA(e.target.checked)}
                        />
                        <span>Select All</span>
                      </label>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {list.map((name) => (
                      <label
                        key={name}
                        className={`flex items-center gap-3.5 px-3 py-2 rounded-md cursor-pointer transition-all ring-1 ${
                          channelSelection[name]
                            ? "bg-slate-900 ring-slate-900 text-white"
                            : "bg-white dark:bg-slate-800 ring-slate-200 dark:ring-slate-700 hover:ring-slate-300 dark:hover:ring-slate-600"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded accent-slate-900"
                          checked={!!channelSelection[name]}
                          onChange={() => toggleChannel(name)}
                        />
                        <div className={`text-sm font-medium ${channelSelection[name] ? "text-white" : "text-slate-800 dark:text-slate-200"}`}>
                          {name}
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-center gap-4">
              <button onClick={handleSubmit} className="btn-cta">
                <span className="text-base font-semibold">Update</span>
              </button>
              <button onClick={() => setChannelSelection({})} className="btn-ghost text-base font-semibold">
                Clear Selection
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* JSON Preview */}
      {jsonVisible && (
        <div className="fixed inset-0 z-[7000] flex items-center justify-center bg-black/40">
          <div className="bg-white dark:bg-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl w-[95%] sm:w-[900px] p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold">Submit Payload</h3>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => navigator.clipboard.writeText(jsonText)}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-100"
                >
                  Copy JSON
                </button>
                <button onClick={() => setJsonVisible(false)} className="px-3 py-1.5 rounded-md bg-slate-900 dark:bg-slate-700 text-white text-sm">
                  Close
                </button>
              </div>
            </div>
            <textarea
              readOnly
              value={jsonText}
              className="json-area w-full h-[60vh] p-3 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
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
    </div>
  );
}