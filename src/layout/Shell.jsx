import { Link, NavLink } from "react-router-dom";
import { useState, useEffect } from "react";
import ThemeToggle from "../components/ThemeToggle.jsx";
import Notifications from "../components/Notifications.jsx";
import { Outlet } from "react-router-dom";

const navItems = [
  { to: "/dashboard", icon: "dashboard", label: "Dashboard" },
  { to: "/stay", icon: "calendar_month", label: "Stay View" },
  { to: "/reservations", icon: "event", label: "Reservations" },
  { to: "/insert", icon: "note_add", label: "Insert Transaction" },
  { to: "/guests", icon: "contacts", label: "Guest Database" },
  { to: "/housekeeping", icon: "cleaning_services", label: "Housekeeping" },
  { to: "/cashiering", icon: "payments", label: "Cashiering" },
  { to: "/night-audit", icon: "schedule", label: "Night Audit" },
  { to: "/analytics", icon: "insights", label: "Analytics" },
];

const NavItem = ({ to, icon, children, collapsed }) => (
  <NavLink
    to={to}
    className={({ isActive }) =>
      `flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 transition ${
        isActive ? "bg-slate-100 text-indigo-700" : "text-slate-700"
      }`
    }
  >
    <span className="material-icons">{icon}</span>
    {!collapsed && <span className="text-sm font-medium">{children}</span>}
  </NavLink>
);

export default function Shell() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const raw = localStorage.getItem("ns:sidebarOpen");
    if (raw !== null) setOpen(raw === "1");
  }, []);

  useEffect(() => {
    localStorage.setItem("ns:sidebarOpen", open ? "1" : "0");
  }, [open]);

  return (
    <div className="min-h-screen flex bg-gray-50">
      {/* Desktop Sidebar */}
      <aside
        className={`bg-white shadow-soft transition-all duration-200 ${
          open ? "w-64" : "w-16"
        } sticky top-0 h-screen hidden md:flex flex-col`}
      >
        <div className="p-4 flex items-center justify-between">
          {open ? (
            <>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl brand-gradient"></div>
                <Link to="/" className="font-semibold">
                  Xpress PMS
                </Link>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-1 rounded-md hover:bg-slate-100"
              >
                <span className="material-icons">chevron_left</span>
              </button>
            </>
          ) : (
            <button
              onClick={() => setOpen(true)}
              className="mx-auto p-1 rounded-md hover:bg-slate-100"
            >
              <span className="material-icons">menu</span>
            </button>
          )}
        </div>

        <nav className="px-2 space-y-1 flex-1 overflow-auto">
          {navItems.map((n) => (
            <NavItem key={n.to} collapsed={!open} {...n}>
              {n.label}
            </NavItem>
          ))}
        </nav>
      </aside>

      {/* Mobile Sidebar */}
      {open && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black bg-opacity-25"
            onClick={() => setOpen(false)}
          ></div>
          <aside className="relative bg-white w-64 h-full shadow-soft p-4 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl brand-gradient"></div>
                <Link to="/" className="font-semibold">
                  Xpress PMS
                </Link>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-2 rounded-md hover:bg-slate-100"
              >
                <span className="material-icons">close</span>
              </button>
            </div>
            <nav className="space-y-1 flex-1 overflow-auto">
              {navItems.map((n) => (
                <NavItem key={n.to} collapsed={false} {...n}>
                  {n.label}
                </NavItem>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header */}
        <header className="bg-white shadow-soft sticky top-0 z-30">
          <div className="px-4 md:px-6 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setOpen((v) => !v)}
                className="md:hidden p-2 rounded-lg hover:bg-slate-100"
              >
                <span className="material-icons">menu</span>
              </button>
              <div className="hidden md:flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl brand-gradient"></div>
                <div className="leading-tight">
                  <div className="font-semibold">Xpress PMS</div>
                  <div className="text-xs text-slate-500">
                    Hotel Management System
                  </div>
                </div>
              </div>
              <div className="ml-4">
                <input
                  className="w-full max-w-md rounded-2xl border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Quick Search reservations, guests, RSN..."
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2 border rounded-xl px-2 py-1 bg-slate-50">
                {navItems.slice(0, 4).map((i) => (
                  <Link
                    key={i.to}
                    to={i.to}
                    className="flex items-center gap-2 px-2 py-1 hover:bg-white rounded"
                  >
                    <span className="material-icons text-sm">{i.icon}</span>
                    <span className="text-xs hidden md:block">{i.label}</span>
                  </Link>
                ))}
              </div>
              <ThemeToggle />
              <Notifications />
            </div>
          </div>
        </header>

        {/* Routed Pages */}
        <main className="p-4 md:p-6 flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
