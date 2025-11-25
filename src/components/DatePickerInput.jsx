import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactDOM from "react-dom";
import { DayPicker } from "react-day-picker";
import { format, startOfDay, addMonths } from "date-fns";
import "react-day-picker/dist/style.css";

/**
 * Props:
 *  - label?: string
 *  - selectedDate?: Date | null
 *  - onSelect: (date: Date|null) => void
 *  - minDate?: Date
 *  - maxDate?: Date
 *  - placeholder?: string
 *  - disabled?: boolean
 */
export default function DatePickerInput({
  label,
  selectedDate,
  onSelect,
  minDate,
  maxDate,
  placeholder = "dd/MM/yy",
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef(null);
  const popperRef = useRef(null);
  const calendarWrapRef = useRef(null); // holds the inner calendar box

  // We control the visible month for our custom header
  const [visibleMonth, setVisibleMonth] = useState(
    startOfDay(selectedDate ?? new Date())
  );
  useEffect(() => {
    if (selectedDate) setVisibleMonth(startOfDay(selectedDate));
  }, [selectedDate]);

  // Popup position (width is “auto” – we’ll measure the calendar)
  const [popupPos, setPopupPos] = useState({ left: 0, top: 0 });
  const placePopper = () => {
    const a = anchorRef.current?.getBoundingClientRect();
    if (!a || !popperRef.current || !calendarWrapRef.current) return;

    // Measure the calendar’s real width (includes table, paddings, etc)
    const calW = Math.ceil(calendarWrapRef.current.getBoundingClientRect().width);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gutter = 8;

    let left = Math.min(Math.max(a.left, gutter), Math.max(gutter, vw - calW - gutter));
    let top = a.bottom + 6;

    setPopupPos({ left, top });

    // Flip above if it overflows bottom
    requestAnimationFrame(() => {
      if (!popperRef.current) return;
      const h = Math.ceil(popperRef.current.getBoundingClientRect().height);
      if (top + h + gutter > vh) {
        const flippedTop = a.top - h - 6;
        top = flippedTop >= gutter ? flippedTop : Math.max(gutter, vh - h - gutter);
        setPopupPos({ left, top });
      }
    });
  };

  useEffect(() => {
    if (!open) return;
    // Wait 1 frame so the calendar renders, then measure & place.
    const id = requestAnimationFrame(placePopper);
    const onDocDown = (e) => {
      const inAnchor = anchorRef.current?.contains(e.target);
      const inPopup = e.target?.closest?.('[data-role="datepicker-popper"]');
      if (!inAnchor && !inPopup) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onWin = () => placePopper();

    document.addEventListener("mousedown", onDocDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onWin, true);
    window.addEventListener("resize", onWin);

    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener("mousedown", onDocDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onWin, true);
      window.removeEventListener("resize", onWin);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, visibleMonth]);

  const disabledDays = useMemo(() => {
    const obj = {};
    if (minDate) obj.before = startOfDay(minDate);
    if (maxDate) obj.after = startOfDay(maxDate);
    return Object.keys(obj).length ? obj : undefined;
  }, [minDate, maxDate]);

  const handleSelect = (date) => {
    if (!date) return;
    onSelect(startOfDay(date));
    setOpen(false);
  };

  const goPrev = () => setVisibleMonth((m) => addMonths(m, -1));
  const goNext = () => setVisibleMonth((m) => addMonths(m, 1));

  return (
    <div className="w-full" ref={anchorRef}>
      {label && (
        <label className="block font-medium mb-1 text-slate-700 dark:text-slate-200">
          {label}
        </label>
      )}

      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={[
          "w-full px-3 py-2 rounded-xl text-left border transition shadow-sm hover:shadow-md",
          "bg-white text-slate-900 border-slate-300 placeholder-slate-400",
          "hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500",
          "dark:bg-slate-800 dark:text-slate-100 dark:border-slate-600 dark:placeholder-slate-400",
          "disabled:opacity-60 disabled:cursor-not-allowed",
        ].join(" ")}
      >
        {selectedDate ? (
          format(selectedDate, "dd/MM/yy")
        ) : (
          <span className="text-slate-400 dark:text-slate-400">{placeholder}</span>
        )}
      </button>

      {open &&
        ReactDOM.createPortal(
          <div
            data-role="datepicker-popper"
            ref={popperRef}
            className="fixed z-[100000] pointer-events-auto"
            style={{ left: popupPos.left, top: popupPos.top, display: "inline-block" }}
          >
            <div
              ref={calendarWrapRef}
              className={[
                "rounded-2xl border shadow-2xl overflow-visible",
                "bg-white border-slate-200",
                "dark:bg-slate-900 dark:border-slate-700",
              ].join(" ")}
            >
              {/* Custom header (we hide DayPicker caption/nav below) */}
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <button
                  type="button"
                  onClick={goPrev}
                  className="px-2 py-1 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Previous month"
                >
                  ‹
                </button>
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {format(visibleMonth, "MMMM yyyy")}
                </span>
                <button
                  type="button"
                  onClick={goNext}
                  className="px-2 py-1 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Next month"
                >
                  ›
                </button>
              </div>

              {/* Calendar (single month, 7 columns fully visible) */}
              <DayPicker
                mode="single"
                numberOfMonths={1}
                weekStartsOn={0}        // Su–Sa
                showOutsideDays
                month={visibleMonth}
                onMonthChange={setVisibleMonth}
                selected={selectedDate || undefined}
                onSelect={handleSelect}
                disabled={disabledDays}
                // Hide built-in caption/nav to prevent layout width conflicts
                classNames={{
                  caption: "hidden",
                  nav: "hidden",
                  nav_button: "hidden",
                }}
                // Make the table fill naturally; no fixed width on the wrapper
                styles={{
                  root: { padding: 10 },
                  months: { margin: 0 },
                  month: { margin: 0 },
                  table: { width: "auto" }, // allow true natural width
                  head_row: { fontSize: 12 },
                  head_cell: { padding: 0 },
                  day: { borderRadius: 8, padding: 0, fontSize: 12 },
                }}
                modifiersClassNames={{
                  selected: "bg-blue-600 text-white rounded-md shadow",
                  today:
                    "bg-blue-100 text-blue-800 dark:bg-slate-800 dark:text-blue-300 rounded-md",
                }}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}