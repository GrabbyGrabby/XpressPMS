import { useEffect, useState } from "react";

const STORAGE_KEY = "ns:theme";

export default function ThemeToggle() {
  const [dark, setDark] = useState(() => {
    try {
      const raw = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      if (raw === "dark") return true;
      if (raw === "light") return false;
      if (typeof window !== "undefined" && window.matchMedia) {
        return window.matchMedia("(prefers-color-scheme: dark)").matches;
      }
    } catch {}
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    // helps native form controls pick correct scheme
    root.style.colorScheme = dark ? "dark" : "light";
    try {
      localStorage.setItem(STORAGE_KEY, dark ? "dark" : "light");
    } catch {}
  }, [dark]);

  return (
    <button
      type="button"
      aria-label="Toggle theme"
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => setDark((d) => !d)}
      className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
    >
      <span className="material-icons">
        {dark ? "light_mode" : "dark_mode"}
      </span>
    </button>
  );
}