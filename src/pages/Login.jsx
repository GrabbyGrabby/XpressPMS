// src/pages/Login.jsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE, API_CREDENTIALS } from "../config/api";

export default function Login({ onLogin }) {
  const [form, setForm] = useState({ username: "", password: "", propertyCode: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [showPopup, setShowPopup] = useState(false);
  const [pendingUser, setPendingUser] = useState(null);

  const [companies, setCompanies] = useState([]);
  const [years, setYears] = useState([]);

  const [selectedCompany, setSelectedCompany] = useState(null);
  const [selectedYear, setSelectedYear] = useState(null);

  const [companyOpen, setCompanyOpen] = useState(false);
  const [yearOpen, setYearOpen] = useState(false);

  // Recovery modal state
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryType, setRecoveryType] = useState(null); // 'username' | 'password'
  const [recovery, setRecovery] = useState({ email: "", phone: "" });
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryMsg, setRecoveryMsg] = useState("");

  const navigate = useNavigate();

  const handleChange = (e) =>
    setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  // ---------------- API Helper ----------------
  const apiPost = async (endpoint, payload) => {
    const url =
      `${API_BASE}`.replace(/\/+$/, "") + "/" + String(endpoint).replace(/^\/+/, "");

    const body = JSON.stringify({
      ApiUser: API_CREDENTIALS.ApiUser,
      ApiPass: API_CREDENTIALS.ApiPass,
      ...payload,
    });

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });

    const raw = await res.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`Non-JSON response from ${url}: ${raw}`);
    }

    const msg = data?.result?.[0]?.Error || data?.error || data?.message;
    if (msg && /credential/i.test(String(msg))) {
      throw new Error(
        `Invalid API credentials (ApiUser="${API_CREDENTIALS.ApiUser}"). Server: ${msg}`
      );
    }

    return data;
  };

  // ---------------- Handle Login ----------------
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const data = await apiPost("user_login.php", {
        UserName: form.username,
        Password: form.password,
        PropertyCode: form.propertyCode,
      });

      const user = Array.isArray(data?.result) ? data.result[0] : null;

      if (user?.UserId) {
        setPendingUser(user);
        await fetchCompanyYears(user.HotelId);
      } else {
        const msg =
          data?.result?.[0]?.Error ||
          data?.message ||
          "Invalid username or password.";
        setError(String(msg));
      }
    } catch (err) {
      console.error("❌ Login Error:", err);
      setError(err.message || "Network or server error.");
    } finally {
      setLoading(false);
    }
  };

  // ---------------- Fetch Company & Years ----------------
  const fetchCompanyYears = async (hotelId) => {
    try {
      const data = await apiPost("get_comp_details.php", { HotelId: hotelId });

      const result = data?.result?.[0];
      if (result) {
        setCompanies(result.Company || []);
        setYears(result.FinancialYears || []);
        setSelectedCompany(result.Company?.[0] || null);
        setSelectedYear(result.FinancialYears?.[0] || null);
        setShowPopup(true);
      } else {
        setError("No company/year data found.");
      }
    } catch (err) {
      console.error("❌ Company fetch error:", err);
      setError(err.message);
    }
  };

  // ---------------- Confirm Login ----------------
  const confirmLogin = () => {
    if (!selectedCompany || !selectedYear) {
      setError("Please select company and year.");
      return;
    }

    const userData = {
      ...pendingUser,
      company: selectedCompany,
      year: selectedYear,
      propertyCode: form.propertyCode || null,
    };

    localStorage.setItem("user", JSON.stringify(userData));
    onLogin?.(userData);
    navigate("/dashboard", { replace: true });
  };

  // ---------------- Exit Login ----------------
  const exitLogin = () => {
    setPendingUser(null);
    setShowPopup(false);
    setForm({ username: "", password: "", propertyCode: "" });
    setCompanies([]);
    setYears([]);
    setSelectedCompany(null);
    setSelectedYear(null);
    setCompanyOpen(false);
    setYearOpen(false);
    setError("");
  };

  // ---------------- Recovery Modal Logic ----------------
  const openRecovery = (type) => {
    setRecoveryType(type);
    setRecovery({ email: "", phone: "" });
    setRecoveryMsg("");
    setRecoveryOpen(true);
  };

  const closeRecovery = () => {
    setRecoveryOpen(false);
    setRecoveryType(null);
    setRecovery({ email: "", phone: "" });
    setRecoveryMsg("");
    setRecoveryLoading(false);
  };

  const submitRecovery = async () => {
    if (!recovery.email && !recovery.phone) {
      setRecoveryMsg("Please provide email or phone to proceed.");
      return;
    }
    setRecoveryLoading(true);
    setRecoveryMsg("");

    const endpoint =
      recoveryType === "username" ? "forgot_username.php" : "forgot_password.php";

    try {
      const data = await apiPost(endpoint, {
        Email: recovery.email || undefined,
        Phone: recovery.phone || undefined,
        UserName: form.username || undefined,
      });

      const res = Array.isArray(data?.result) ? data.result[0] : {};
      const ok = res?.Success || /sent|success/i.test(String(res?.Message || data?.message || ""));
      const msg =
        res?.Message ||
        data?.message ||
        (ok
          ? "If the details match an account, instructions have been sent."
          : res?.Error || "Unable to process request. Please try again.");

      setRecoveryMsg(String(msg));
      if (ok) {
        setTimeout(() => {
          closeRecovery();
        }, 1600);
      }
    } catch (err) {
      console.error("❌ Recovery error:", err);
      setRecoveryMsg(err.message || "Network or server error.");
    } finally {
      setRecoveryLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Urban / modern background layers */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[#0b1020]" />

      {/* mesh glows */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage: `
            radial-gradient(800px 400px at 10% 10%, rgba(96,165,250,.35) 0%, rgba(255,255,255,0) 60%),
            radial-gradient(600px 300px at 85% 20%, rgba(34,211,238,.28) 0%, rgba(255,255,255,0) 60%),
            radial-gradient(900px 400px at 25% 85%, rgba(139,92,246,.25) 0%, rgba(255,255,255,0) 60%),
            radial-gradient(600px 300px at 95% 90%, rgba(45,212,191,.22) 0%, rgba(255,255,255,0) 60%)
          `,
        }}
      />

      {/* fine grid */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 opacity-25"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(255,255,255,.06) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(255,255,255,.06) 1px, transparent 1px)
          `,
          backgroundSize: "40px 40px",
          WebkitMaskImage: "radial-gradient(ellipse at 50% 40%, rgba(0,0,0,.95), rgba(0,0,0,.35))",
          maskImage: "radial-gradient(ellipse at 50% 40%, rgba(0,0,0,.95), rgba(0,0,0,.35))",
        }}
      />

      {/* film grain (SVG turbulence) */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.06] mix-blend-overlay"
        style={{
          backgroundImage:
            "url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22140%22 height=%22140%22 viewBox=%220 0 140 140%22><filter id=%22n%22><feTurbulence type=%22fractalNoise%22 baseFrequency=%220.9%22 numOctaves=%222%22 stitchTiles=%22stitch%22/></filter><rect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23n)%22 opacity=%221%22/></svg>')",
        }}
      />

      {/* subtle bottom vignette */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 -z-10"
           style={{ background: "linear-gradient(to top, rgba(0,0,0,.55), transparent)" }} />

      {/* Centered content */}
      <div className="relative z-10 flex min-h-screen items-center justify-center p-6">
        {/* Login Card (glassy) */}
        <div className="w-full max-w-md rounded-2xl bg-white/10 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,.45)] border border-white/15 p-8 text-white">
          <div className="flex items-center justify-center gap-2 mb-6">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-500 shadow-lg shadow-cyan-500/20">
              <span className="h-2 w-2 rounded-full bg-white" />
            </span>
            <h1 className="text-3xl font-bold tracking-wide">Cloud PMS Login</h1>
          </div>

          {error && (
            <div className="mb-4 rounded-lg bg-red-500/15 p-3 text-red-200 text-sm border border-red-400/20">
              ⚠️ {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-sm mb-1 font-semibold text-white/90">Username</label>
              <input
                type="text"
                name="username"
                value={form.username}
                onChange={handleChange}
                required
                className="w-full rounded-xl px-4 py-2 bg-white/10 border border-white/20 text-white placeholder-white/60 focus:ring-2 focus:ring-cyan-400/60 outline-none"
                placeholder="Enter Username"
                autoComplete="username"
              />
            </div>

            <div>
              <label className="block text-sm mb-1 font-semibold text-white/90">Password</label>
              <input
                type="password"
                name="password"
                value={form.password}
                onChange={handleChange}
                required
                className="w-full rounded-xl px-4 py-2 bg-white/10 border border-white/20 text-white placeholder-white/60 focus:ring-2 focus:ring-cyan-400/60 outline-none"
                placeholder="Enter Password"
                autoComplete="current-password"
              />
            </div>

            <div>
              <label className="block text-sm mb-1 font-semibold text-white/90">Property Code</label>
              <input
                type="text"
                name="propertyCode"
                value={form.propertyCode}
                onChange={handleChange}
                required
                placeholder="Enter Property Code"
                className="w-full rounded-xl px-4 py-2 bg-white/10 border border-white/20 text-white placeholder-white/60 focus:ring-2 focus:ring-cyan-400/60 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              title="Sign in to your account"
              className="w-full flex items-center justify-center rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-500 hover:to-blue-600 py-2.5 font-semibold shadow-lg shadow-cyan-500/20 transition disabled:opacity-50"
            >
              {loading ? (
                <span className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full" />
              ) : (
                "Login"
              )}
            </button>

            <div className="flex items-center justify-end text-xs mt-1">
              <button
                type="button"
                onClick={() => openRecovery("password")}
                className="text-cyan-300 hover:text-cyan-200 underline underline-offset-2"
                title="Reset your password"
              >
                Forgot Password?
              </button>
            </div>
          </form>

          <p className="text-[11px] text-center mt-6 text-white/60">
            Powered by <span className="font-semibold text-white/80">Cloud PMS</span>
          </p>
        </div>
      </div>

      {/* Company/Year Popup */}
      {showPopup && pendingUser && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm z-20 transition-opacity duration-300">
          <div className="bg-white/95 rounded-2xl shadow-2xl w-96 p-6 text-left transform transition-transform duration-300 translate-y-4 animate-slide-up border border-slate-200">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="text-2xl font-bold">Select Company & Year</h2>
                <div className="text-sm text-slate-600 mt-1">
                  Hotel: <strong>{pendingUser.HotelName}</strong>
                  <div className="text-xs text-slate-400">{pendingUser.Address}</div>
                </div>
              </div>
              <button
                onClick={exitLogin}
                className="text-gray-400 hover:text-gray-600 p-1 rounded"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {/* Company Dropdown */}
            <div className="mb-4 flex items-center justify-between">
              <label className="font-bold text-gray-800 w-32 text-left">Company:</label>
              <div className="relative w-56">
                <div
                  onClick={() => setCompanyOpen((v) => !v)}
                  className="w-full cursor-pointer px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm flex justify-between items-center hover:shadow-md transition"
                >
                  <span className={selectedCompany ? "text-gray-800" : "text-gray-400"}>
                    {selectedCompany?.CompanyName || "Select Company"}
                  </span>
                  <svg
                    className={`h-4 w-4 text-gray-500 transition-transform duration-200 ${companyOpen ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>

                {companyOpen && (
                  <div className="absolute mt-1 w-full bg-white rounded-xl shadow-xl overflow-auto max-h-48 z-30 border border-gray-200">
                    {companies.map((c) => (
                      <div
                        key={c.CompanyId}
                        onClick={() => {
                          setSelectedCompany(c);
                          setCompanyOpen(false);
                        }}
                        className="px-4 py-2 hover:bg-cyan-50 cursor-pointer transition font-medium"
                      >
                        {c.CompanyName}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Year Dropdown */}
            <div className="mb-4 flex items-center justify-between">
              <label className="font-bold text-gray-800 w-32 text-left">Year:</label>
              <div className="relative w-56">
                <div
                  onClick={() => setYearOpen((v) => !v)}
                  className="w-full cursor-pointer px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-sm flex justify-between items-center hover:shadow-md transition"
                >
                  <span className={selectedYear ? "text-gray-800" : "text-gray-400"}>
                    {selectedYear?.YearName || "Select Year"}
                  </span>
                  <svg
                    className={`h-4 w-4 text-gray-500 transition-transform duration-200 ${yearOpen ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>

                {yearOpen && (
                  <div className="absolute mt-1 w-full bg-white rounded-xl shadow-xl overflow-auto max-h-48 z-30 border border-gray-200">
                    {years.map((y) => (
                      <div
                        key={y.YearID}
                        onClick={() => {
                          setSelectedYear(y);
                          setYearOpen(false);
                        }}
                        className="px-4 py-2 hover:bg-cyan-50 cursor-pointer transition font-medium"
                      >
                        {y.YearName}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-around">
              <button
                onClick={confirmLogin}
                className="px-6 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-lg hover:from-cyan-600 hover:to-blue-700 font-semibold shadow-md"
              >
                Login
              </button>
              <button
                onClick={exitLogin}
                className="px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 font-semibold"
              >
                Exit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recovery Modal */}
      {recoveryOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-[420px] p-6 animate-slide-up border border-slate-200">
            <div className="flex items-start justify-between mb-3">
              <h3 className="text-xl font-bold text-gray-900">
                {recoveryType === "username" ? "Recover Username" : "Reset Password"}
              </h3>
              <button
                onClick={closeRecovery}
                className="text-gray-400 hover:text-gray-600 p-1 rounded"
                aria-label="Close recovery"
              >
                ✕
              </button>
            </div>

            <p className="text-sm text-gray-600 mb-4">
              Enter your registered email or phone and we’ll send{" "}
              {recoveryType === "username" ? "your username" : "reset instructions"}.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Email (optional)</label>
                <input
                  type="email"
                  value={recovery.email}
                  onChange={(e) => setRecovery((p) => ({ ...p, email: e.target.value }))}
                  placeholder="you@company.com"
                  className="w-full rounded-lg px-3 py-2 border border-gray-300 focus:ring-2 focus:ring-cyan-400 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Phone (optional)</label>
                <input
                  type="tel"
                  value={recovery.phone}
                  onChange={(e) => setRecovery((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-lg px-3 py-2 border border-gray-300 focus:ring-2 focus:ring-cyan-400 outline-none"
                />
              </div>
            </div>

            {recoveryMsg && (
              <div className="mt-3 text-xs rounded-md px-3 py-2 bg-cyan-50 text-cyan-800 border border-cyan-200">
                {recoveryMsg}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeRecovery}
                className="px-4 py-2 rounded-lg bg-gray-200 text-gray-800 hover:bg-gray-300 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitRecovery}
                disabled={recoveryLoading}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:from-cyan-600 hover:to-blue-700 text-sm font-semibold disabled:opacity-60"
                title={recoveryType === "username" ? "Send me my username" : "Send password reset link/code"}
              >
                {recoveryLoading ? "Sending…" : recoveryType === "username" ? "Send Username" : "Send Reset Link"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tailwind Animation */}
      <style>{`
        @keyframes slide-up {
          0% { opacity: 0; transform: translateY(20px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .animate-slide-up {
          animation: slide-up 0.28s cubic-bezier(.2,.9,.2,1) forwards;
        }
      `}</style>
    </div>
  );
}
