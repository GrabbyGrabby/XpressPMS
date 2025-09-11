import { Routes, Route, Navigate } from "react-router-dom";
import Shell from "./layout/Shell.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import StayView from "./pages/StayView.jsx";
import Reservations from "./pages/Reservations.jsx";
import InsertTransaction from "./pages/InsertTransaction.jsx";
import Guests from "./pages/Guests.jsx";
import Housekeeping from "./pages/Housekeeping.jsx";
import Cashiering from "./pages/Cashiering.jsx";
import NightAudit from "./pages/NightAudit.jsx";
import Analytics from "./pages/Analytics.jsx";
import AssignModal from "./components/AssignModal.jsx";
import GuestProfile from "./components/GuestProfile.jsx";

export default function App() {
  return (
    <Routes>
      {/* Default Redirect */}
      <Route path="/" element={<Navigate to="/dashboard" />} />

      {/* All pages wrapped in Shell */}
      <Route element={<Shell />}>
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="stay" element={<StayView />} />
        <Route path="reservations" element={<Reservations />} />
        <Route path="insert" element={<InsertTransaction />} />
        <Route path="guests" element={<Guests />} />
        <Route path="housekeeping" element={<Housekeeping />} />
        <Route path="cashiering" element={<Cashiering />} />
        <Route path="night-audit" element={<NightAudit />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="*" element={<Navigate to="/dashboard" />} />
      </Route>
    </Routes>
  );
}
