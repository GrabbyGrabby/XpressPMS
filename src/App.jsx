import { useState, useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Shell from "./layout/Shell.jsx";
import RoomType from "./pages/RoomType.jsx";
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import StayView from "./pages/StayView.jsx";
import Reservations from "./pages/Reservations.jsx";
import InsertTransaction from "./pages/InsertTransaction.jsx";
import Guests from "./pages/Guests.jsx";
import MealPlan from "./pages/MealPlanMaster.jsx";
import GuestProfile from "./components/GuestProfile.jsx";
import RateType from "./pages/RoomRateType.jsx";
import RoomMaster  from "./pages/RoomMaster.jsx";
import BulkRate from "./pages/BulkRateForm.jsx";
import ContractType from "./pages/ContractTypes.jsx"
import FloorMaster from "./pages/FloorMaster.jsx";
import LedgerMaster from "./pages/LedgerMaster.jsx";
import AccountGroup from "./pages/AccountGroup.jsx";
import AccountSubGroup from "./pages/AccountSubGroup.jsx";


export default function App() {
  // Track logged-in user in state
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("user");
    return saved ? JSON.parse(saved) : null;
  });

  // Sync state with localStorage
  useEffect(() => {
    if (!user) localStorage.removeItem("user");
  }, [user]);

  return (
    <Routes>
      {/* Login route */}
      <Route
        path="/"
        element={
          !user ? (
            <Login onLogin={setUser} />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      />

      {/* Protected routes inside Shell */}
      <Route element={user ? <Shell /> : <Navigate to="/" replace />}>
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="stay" element={<StayView />} />
        <Route path="/master/room-type" element={<RoomType />} />
          <Route path="/master/rate-type" element={<RateType />} />
           <Route path="/master/room-master" element={<RoomMaster />} />
            <Route path="/master/meal-plan" element={<MealPlan />} />
            <Route path="/master/bulk-rate" element={<BulkRate/>}/>
        <Route path="reservations" element={<Reservations />} />
        <Route path="insert" element={<InsertTransaction />} />
        <Route path="guests" element={<Guests />} />
        <Route path="guest/:id" element={<GuestProfile />} />
          <Route path="/master/contract-type" element={<ContractType />} />
           <Route path="/master/floor-master" element={<FloorMaster />} />
            <Route path="/master/ledger-master" element={<LedgerMaster />} />
             <Route path="/master/account-group" element={<AccountGroup />} />
               <Route path="/master/account-subgroup" element={<AccountSubGroup />} />

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
