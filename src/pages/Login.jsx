// src/pages/Login.jsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function Login({ onLogin }) {
  const [form, setForm] = useState({
    username: "",
    password: "",
    propertyCode: "SJ123", // 🔹 mock property code
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  const handleChange = (e) =>
    setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  // ---------------- Hardcoded Login ----------------
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      // 🔐 Hardcoded credentials
      const VALID_USERNAME = "grabby";
      const VALID_PASSWORD = "grab007";
      const MOCK_PROPERTY_CODE = "SJ123";

      if (
        form.username === VALID_USERNAME &&
        form.password === VALID_PASSWORD
      ) {
        // Fake user data for rest of app
        const userData = {
          UserId: 1,
          UserName: form.username,
          HotelName: "Demo Hotel",
          Address: "Demo Address",
          company: { CompanyId: 1, CompanyName: "Demo Company" },
          year: { YearID: 1, YearName: "2024-2025" },
          propertyCode: form.propertyCode || MOCK_PROPERTY_CODE,
        };

        localStorage.setItem("user", JSON.stringify(userData));
        onLogin?.(userData);
        navigate("/dashboard", { replace: true });
      } else {
        setError("Invalid username or password.");
      }
    } catch (err) {
      console.error("❌ Login Error:", err);
      setError("Something went wrong.");
    } finally {
      setLoading(false);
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
          WebkitMaskImage:
            "radial-gradient(ellipse at 50% 40%, rgba(0,0,0,.95), rgba(0,0,0,.35))",
          maskImage:
            "radial-gradient(ellipse at 50% 40%, rgba(0,0,0,.95), rgba(0,0,0,.35))",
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
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-64 -z-10"
        style={{ background: "linear-gradient(to top, rgba(0,0,0,.55), transparent)" }}
      />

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
              <label className="block text-sm mb-1 font-semibold text-white/90">
                Username
              </label>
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
              <label className="block text-sm mb-1 font-semibold text-white/90">
                Password
              </label>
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
              <label className="block text-sm mb-1 font-semibold text-white/90">
                Property Code
              </label>
              <input
                type="text"
                name="propertyCode"
                value={form.propertyCode}
                readOnly // 🔒 fixed mock property code
                className="w-full rounded-xl px-4 py-2 bg-white/10 border border-white/20 text-white placeholder-white/60 focus:ring-2 focus:ring-cyan-400/60 outline-none"
              />
              <p className="text-[10px] text-white/60 mt-1">
                Demo property code: <b>SJ123</b>
              </p>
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
          </form>

          <p className="text-[11px] text-center mt-6 text-white/60">
            Powered by <span className="font-semibold text-white/80">Cloud PMS</span>
          </p>

          <p className="text-[11px] text-center mt-2 text-white/40">
            Demo credentials: <b>grabby / grab007</b> &nbsp;|&nbsp; Property Code: <b>SJ123</b>
          </p>
        </div>
      </div>
    </div>
  );
}
