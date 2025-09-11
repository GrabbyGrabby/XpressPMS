import { useEffect } from "react"

export default function Notification({ id, message, type = "info", onClose, duration = 4000 }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose(id)
    }, duration)
    return () => clearTimeout(timer)
  }, [id, onClose, duration])

  const colors = {
    success: "bg-green-50 border-green-300 text-green-900",
    error: "bg-red-50 border-red-300 text-red-900",
    warning: "bg-yellow-50 border-yellow-300 text-yellow-900",
    info: "bg-blue-50 border-blue-300 text-blue-900",
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`border-l-4 shadow-lg rounded-md px-4 py-3 flex justify-between items-center animate-fade-in ${colors[type]}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M12 2v2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M5 8h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M7 21h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
        <div className="text-sm font-medium">{message}</div>
      </div>
      <button
        onClick={() => onClose(id)}
        aria-label="Dismiss notification"
        className="ml-4 text-gray-600 hover:text-gray-900 font-bold"
      >
        ✕
      </button>
    </div>
  )
}
