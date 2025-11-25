// src/layout/Shell.jsx
import { Link, NavLink, Outlet } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import ThemeToggle from "../components/ThemeToggle.jsx";
import Notifications from "../components/Notifications.jsx";

const navItems = [
  { to: "/dashboard", icon: "dashboard", label: "Dashboard" },
  {
    label: "Master",
    icon: "settings",
    children: [
      { to: "/master/room-type", label: "Room Category" },
      { to: "/master/rate-type", label: "Room Rate Type" },
      { to: "/master/room-master", label: "Room Master" },
      { to: "/master/meal-plan", label: "MealPlan Master" },
      { to: "/master/contract-type", label: "Contract Types" },
      { to: "/master/floor-master", label: "Floor Master" },
      { to: "/master/ledger-master", label: "Ledger Master" },
      { to: "/master/account-group", label: "Account Group" },
      { to: "/master/account-subgroup", label: "Account Sub-Group" },
      { to: "/master/bulk-rate", label: "Bulk Rate" },
    ],
  },
  { to: "/stay", icon: "calendar_month", label: "Stay View" },
  { to: "/reservations", icon: "event", label: "Reservations" },
  { to: "/insert", icon: "note_add", label: "Insert Transaction" },
  { to: "/guests", icon: "contacts", label: "Guest Database" },
];

const quickAccess = navItems.filter((i) => !i.children).slice(0, 4);

const NavItem = ({ to, icon, children, collapsed }) => (
  <NavLink
    to={to}
    className={({ isActive }) =>
      `group relative flex items-center gap-3 px-3 py-2 rounded-xl transition
       hover:bg-slate-100 dark:hover:bg-slate-700
       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500
       ${
         isActive
           ? "bg-slate-100 text-indigo-700 dark:bg-slate-700 dark:text-indigo-300"
           : "text-slate-700 dark:text-slate-200"
       }`
    }
  >
    <span
      aria-hidden
      className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-full bg-indigo-500 opacity-0 group-[.active]:opacity-100"
    />
    <span className="material-icons">{icon}</span>
    {!collapsed && <span className="text-sm font-medium">{children}</span>}
    {collapsed && (
      <span className="absolute left-14 top-1/2 -translate-y-1/2 text-xs text-white bg-slate-900 px-2 py-1 rounded-md shadow-lg opacity-0 translate-x-2 pointer-events-none transition group-hover:opacity-100 group-hover:translate-x-0">
        {children}
      </span>
    )}
  </NavLink>
);

export default function Shell() {
  const [open, setOpen] = useState(false);           // persisted pin state
  const [hoverOpen, setHoverOpen] = useState(false); // transient expand when collapsed
  const [masterOpen, setMasterOpen] = useState(false);

  // Effective expansion for desktop
  const isExpanded = open || hoverOpen;

  /* Persist sidebar preference */
  useEffect(() => {
    const raw = localStorage.getItem("ns:sidebarOpen");
    if (raw !== null) setOpen(raw === "1");
  }, []);
  useEffect(() => {
    localStorage.setItem("ns:sidebarOpen", open ? "1" : "0");
  }, [open]);

  const handleLogout = () => {
    localStorage.removeItem("user");
    window.location.href = "/";
  };

  // IMPORTANT: removed any dblclick/ESC listeners. The sidebar will ONLY close via its button.

  const sidebarRef = useRef(null);
  const contentRef = useRef(null);

  return (
    <div className="min-h-screen flex bg-gray-50 dark:bg-slate-900">
      {/* ---------- Desktop Sidebar ---------- */}
      <aside
        ref={sidebarRef}
        onMouseEnter={() => {
          // Auto-open on hover only if not pinned open
          if (!open) setHoverOpen(true);
        }}
        onMouseLeave={() => {
          // Return to collapsed when leaving, if not pinned
          if (!open) setHoverOpen(false);
        }}
        className={`bg-white/90 dark:bg-slate-800/80 backdrop-blur-md border-r border-slate-200 dark:border-slate-700
                    shadow-sm transition-all duration-300 ease-out
                    ${isExpanded ? "w-64" : "w-16"} sticky top-0 h-screen hidden md:flex flex-col`}
      >
        <div className="p-4 flex items-center justify-between">
          {isExpanded ? (
            <>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 to-sky-400 shadow" />
                <Link to="/" className="font-semibold text-slate-900 dark:text-slate-100">
                  Xpress PMS
                </Link>
              </div>
              {/* Collapse ONLY when this button is clicked */}
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700
                           focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                title="Collapse"
              >
                <span className="material-icons">chevron_left</span>
              </button>
            </>
          ) : (
            <button
              onClick={() => setOpen(true)}
              className="mx-auto p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              title="Expand"
            >
              <span className="material-icons">menu</span>
            </button>
          )}
        </div>

        <nav className="px-2 space-y-1 flex-1">
          {navItems.map((n, index) => {
            if (n.children) {
              return (
                <div key={`parent-${index}`} className="select-none">
                  <button
                    onClick={() => setMasterOpen(!masterOpen)}
                    className={`group w-full flex items-center gap-3 px-3 py-2 rounded-xl transition
                                hover:bg-slate-100 dark:hover:bg-slate-700
                                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500
                                ${
                                  masterOpen
                                    ? "bg-slate-100 text-indigo-700 dark:bg-slate-700 dark:text-indigo-300"
                                    : "text-slate-700 dark:text-slate-200"
                                }`}
                  >
                    <span className="material-icons">{n.icon}</span>
                    {!isExpanded ? null : <span className="text-sm font-medium">{n.label}</span>}
                    {!isExpanded ? null : (
                      <span
                        className={`material-icons ml-auto transition-transform duration-200 ${
                          masterOpen ? "rotate-180" : ""
                        }`}
                      >
                        expand_more
                      </span>
                    )}
                    {!isExpanded && (
                      <span className="absolute left-14 text-xs text-white bg-slate-900 px-2 py-1 rounded-md shadow-lg opacity-0 translate-x-2 pointer-events-none transition group-hover:opacity-100 group-hover:translate-x-0">
                        {n.label}
                      </span>
                    )}
                  </button>

                  <div
                    className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                      masterOpen && isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="pl-9 mt-1 space-y-1">
                        {n.children.map((child, cIndex) => (
                          <NavLink
                            key={`child-${index}-${cIndex}`}
                            to={child.to}
                            className={({ isActive }) =>
                              `block px-3 py-2 rounded-xl text-sm
                               hover:bg-slate-100 dark:hover:bg-slate-700
                               focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500
                               ${
                                 isActive
                                   ? "bg-slate-100 text-indigo-700 dark:bg-slate-700 dark:text-indigo-300"
                                   : "text-slate-700 dark:text-slate-200"
                               }`
                            }
                          >
                            {child.label}
                          </NavLink>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <NavItem key={n.to} collapsed={!isExpanded} {...n}>
                {n.label}
              </NavItem>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-700 flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-rose-400 to-orange-300" />
          {isExpanded && (
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                Front Desk
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">logged in • online</div>
            </div>
          )}
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
      </aside>

      {/* ---------- Mobile Sidebar (overlay click still closes) ---------- */}
      {open && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="relative bg-white/95 dark:bg-slate-800/95 backdrop-blur w-72 h-full shadow-xl p-4 flex flex-col border-r border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 to-sky-400" />
                <Link to="/" className="font-semibold text-slate-900 dark:text-slate-100">
                  Xpress PMS
                </Link>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <span className="material-icons">close</span>
              </button>
            </div>

            <nav className="space-y-1 flex-1 overflow-auto">
              {navItems.map((n, index) => {
                if (n.children) {
                  return (
                    <div key={`m-parent-${index}`}>
                      <button
                        onClick={() => setMasterOpen(!masterOpen)}
                        className={`flex items-center gap-3 px-3 py-2 rounded-xl w-full transition
                                    hover:bg-slate-100 dark:hover:bg-slate-700
                                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500
                                    ${
                                      masterOpen
                                        ? "bg-slate-100 text-indigo-700 dark:bg-slate-700 dark:text-indigo-300"
                                        : "text-slate-700 dark:text-slate-200"
                                    }`}
                      >
                        <span className="material-icons">{n.icon}</span>
                        <span className="text-sm font-medium">{n.label}</span>
                        <span className={`material-icons ml-auto transition-transform ${masterOpen ? "rotate-180" : ""}`}>
                          expand_more
                        </span>
                      </button>

                      {masterOpen && (
                        <div className="pl-9 mt-1 space-y-1">
                          {n.children.map((child, cIndex) => (
                            <NavLink
                              key={`m-child-${index}-${cIndex}`}
                              to={child.to}
                              onClick={() => setOpen(false)}
                              className={({ isActive }) =>
                                `block px-3 py-2 rounded-xl text-sm
                                 hover:bg-slate-100 dark:hover:bg-slate-700
                                 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500
                                 ${
                                   isActive
                                     ? "bg-slate-100 text-indigo-700 dark:bg-slate-700 dark:text-indigo-300"
                                     : "text-slate-700 dark:text-slate-200"
                                 }`
                              }
                            >
                              {child.label}
                            </NavLink>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <NavItem key={`m-${n.to}`} collapsed={false} {...n}>
                    {n.label}
                  </NavItem>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* ---------- Right column ---------- */}
      <div ref={contentRef} className="flex-1 min-w-0 flex flex-col overflow-y-auto">
        <header className="sticky top-0 z-30 bg-white/80 dark:bg-slate-800/70 backdrop-blur border-b border-slate-200 dark:border-slate-700">
          <div className="px-4 md:px-6 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setOpen((v) => !v)}
                className="md:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <span className="material-icons">menu</span>
              </button>
              <div className="hidden md:flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 to-sky-400" />
                <div className="leading-tight">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">Xpress PMS</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Hotel Management System</div>
                </div>
              </div>

              {/* SINGLE search box */}
              <div className="ml-4">
                <label htmlFor="global-search" className="sr-only">
                  Search
                </label>
                <div
                  className="flex items-center gap-2 rounded-2xl border
                             border-slate-300 dark:border-slate-600
                             bg-white dark:bg-slate-800 px-3 py-2 shadow-sm
                             focus-within:border-indigo-500 focus-within:ring-0"
                >
                  <span className="material-icons text-slate-400 text-[20px]">search</span>
                  <input
                    id="global-search"
                    type="text"
                    placeholder="Quick Search reservation, guests, RSN..."
                    className="input-reset w-full max-w-md bg-transparent text-sm
                               text-slate-900 dark:text-slate-100 placeholder-slate-400"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2 border rounded-xl px-2 py-1 bg-slate-50 dark:bg-slate-700 border-slate-200 dark:border-slate-700">
                {quickAccess.map((i, idx) => (
                  <Link
                    key={`quick-${idx}`}
                    to={i.to}
                    className="flex items-center gap-2 px-2 py-1 rounded hover:bg-white dark:hover:bg-slate-600"
                    title={i.label}
                  >
                    <span className="material-icons text-sm">{i.icon}</span>
                    <span className="text-xs hidden md:block">{i.label}</span>
                  </Link>
                ))}
              </div>

              <ThemeToggle />
              <Notifications />

              <button
                onClick={handleLogout}
                className="p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <span className="material-icons">logout</span>
                <span className="hidden md:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>

        <main className="p-4 md:p-6 flex-1 text-slate-900 dark:text-slate-100">
          <Outlet />
        </main>
      </div>

      {/* Reset input native styles to avoid “double box” in dark mode */}
      <style>{`
        .input-reset {
          border: 0 !important;
          outline: none !important;
          box-shadow: none !important;
          background: transparent !important;
          -webkit-appearance: none !important;
          appearance: none !important;
        }
        .input-reset:focus,
        .input-reset:focus-visible {
          border: 0 !important;
          outline: none !important;
          box-shadow: none !important;
        }
        .input-reset::-moz-focus-inner { border: 0; }
      `}</style>
    </div>
  );
}