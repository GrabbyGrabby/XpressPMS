import { useState, createContext, useContext } from "react"
import Notification from "./Notification"

const NotificationContext = createContext(null)

export function useNotifications() {
  return useContext(NotificationContext)
}

export default function NotificationsProvider({ children }) {
  const [notifs, setNotifs] = useState(() => {
    // load persisted notifications if any (kept short-lived)
    return []
  })

  const addNotif = (message, type = "info", duration = 4000) => {
    const id = Date.now() + Math.floor(Math.random()*1000)
    setNotifs((prev) => [...prev, { id, message, type, duration }])
  }

  const removeNotif = (id) => {
    setNotifs((prev) => prev.filter((n) => n.id !== id))
  }

  return (
    <NotificationContext.Provider value={{ addNotif }}>
      {children}
      <div className="fixed top-4 right-4 flex flex-col gap-3 z-50 w-96">
        {notifs.map((n) => (
          <Notification
            key={n.id}
            id={n.id}
            message={n.message}
            type={n.type}
            duration={n.duration}
            onClose={removeNotif}
          />
        ))}
      </div>
    </NotificationContext.Provider>
  )
}
