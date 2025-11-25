import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import "./index.css";
import NotificationsProvider from "./components/Notifications";
import { UserProvider } from "./Context/UserContext.jsx";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
     <UserProvider>
      <NotificationsProvider>
        
          <App />
        
      </NotificationsProvider>
      </UserProvider>
    </BrowserRouter>
  </React.StrictMode>
);
