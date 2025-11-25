import { useState, useEffect, useRef } from "react";

/**
 * Props:
 *  - label: string
 *  - options: string[]
 *  - value: string
 *  - onChange: (val: string) => void
 *  - placeholder?: string   (default: `Select ${label}`)
 *  - disabled?: boolean
 */
export default function ModernDropdown({
  label,
  options,
  value,
  onChange,
  placeholder,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const rootRef = useRef(null);
  const listRef = useRef(null);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside, true);
    return () => document.removeEventListener("mousedown", handleClickOutside, true);
  }, []);

  // Ensure highlighted item stays in view
  useEffect(() => {
    if (!open || highlight < 0 || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-idx="${highlight}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [highlight, open]);

  const effectivePlaceholder = placeholder ?? (label ? `Select ${label}` : "Select");

  const currentIndex = value ? options.findIndex((o) => o === value) : -1;

  const onKeyDown = (e) => {
    if (disabled) return;
    if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      setOpen(true);
      setHighlight(currentIndex >= 0 ? currentIndex : 0);
      return;
    }
    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => (h + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => (h - 1 + options.length) % options.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (highlight >= 0) {
        onChange(options[highlight]);
        setOpen(false);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div className="relative w-full" ref={rootRef}>
      {label && (
        <label className="text-sm text-gray-700 dark:text-slate-300">{label}</label>
      )}

      {/* Control */}
      <button
        type="button"
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={onKeyDown}
        className={[
          "mt-1 w-full rounded-xl border px-4 py-3 shadow-sm flex justify-between items-center",
          "focus:outline-none focus:ring-2 focus:ring-indigo-500 transition",
          // light
          "bg-white text-gray-800 border-gray-300 hover:border-gray-400",
          // dark
          "dark:bg-slate-800 dark:text-slate-100 dark:border-slate-600 dark:hover:border-slate-500",
          disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer",
        ].join(" ")}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
      >
        <span className={value ? "" : "text-gray-400 dark:text-slate-400"}>
          {value || effectivePlaceholder}
        </span>
        <svg
          className={`h-4 w-4 text-gray-500 dark:text-slate-300 transition-transform duration-200 ${open ? "rotate-180" : ""
            }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {/* Menu */}
      {open && (
        <div
          ref={listRef}
          role="listbox"
          className={[
            "absolute mt-1 w-full rounded-xl border shadow-2xl z-[10000]",
            "max-h-56 overflow-auto",
            // light
            "bg-white border-gray-300",
            // dark
            "dark:bg-slate-900 dark:border-slate-700",
          ].join(" ")}
        >
          {options.map((opt, idx) => {
            const selected = opt === value;
            const highlighted = idx === highlight;
            return (
              <div
                key={opt}
                role="option"
                aria-selected={selected}
                data-idx={idx}
                onMouseEnter={() => setHighlight(idx)}
                onMouseDown={(e) => e.preventDefault()} // keep focus
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className={[
                  "px-4 py-2 font-medium select-none",
                  selected
                    ? "bg-indigo-50 text-indigo-700 dark:bg-slate-800 dark:text-indigo-300"
                    : "text-gray-800 dark:text-slate-100",
                  highlighted && !selected
                    ? "bg-slate-100 dark:bg-slate-700"
                    : "",
                  "cursor-pointer",
                ].join(" ")}
              >
                {opt}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}