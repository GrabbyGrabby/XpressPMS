import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';
import NotificationsProvider from './components/Notifications';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    
      <BrowserRouter>
        <NotificationsProvider>
          <App />
        </NotificationsProvider>
      </BrowserRouter>
   
  </React.StrictMode>
);
