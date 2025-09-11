import { dbGet, updateReservation } from '../data/mock'
import { useNavigate } from 'react-router-dom'
import { generateInvoicePDF } from '../components/InvoiceTemplate'
import { dbGet as dbLocal } from '../data/mock'
import { useState } from 'react'

export default function Reservations() {
  const db = dbGet()
  const navigate = useNavigate()
  const [editReservation, setEditReservation] = useState(null)
  const [form, setForm] = useState({})
  const [confirmDelete, setConfirmDelete] = useState(null)

  function openGuest(id) {
    window.dispatchEvent(new CustomEvent('guest:open', { detail: id }))
  }

  function printInvoice(r) {
    const db = dbLocal()
    const folio = r.folio ? r.folio : []
    const payments = r.payments ? r.payments : []
    const hotel = {
      name: 'Grand NovaStay',
      address: '123 Luxury Lane, Metropolis',
      phone: '+91-9876543210',
      terms: 'All invoices are subject to hotel T&C.'
    }
    const doc = generateInvoicePDF({ reservation: r, folio, payments, hotel })
    const blob = doc.output('bloburl')
    window.open(blob, '_blank')
    doc.save(`${r.id}-invoice.pdf`)
  }

  function openEdit(res) {
    setEditReservation(res)
    setForm({
      guest: res.guest || '',
      roomId: res.roomId || '',
      checkIn: res.checkIn || '',
      checkOut: res.checkOut || '',
      source: res.source || ''
    })
  }

  function saveEdit() {
    if (!editReservation) return
    updateReservation(editReservation.id, form)
    setEditReservation(null)
    window.dispatchEvent(new Event('storage'))
  }

  function confirmDeleteAction() {
    if (!confirmDelete) return
    updateReservation(confirmDelete.id, { status: 'cancelled' })
    setConfirmDelete(null)
    window.dispatchEvent(new Event('storage'))
  }

  // Sort reservations by check-in date
  const reservationsSorted = [...db.reservations].sort(
    (a, b) => new Date(a.checkIn) - new Date(b.checkIn)
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Reservations</h1>
        <button
          onClick={() => navigate('/insert')}
          className="px-3 py-2 bg-indigo-600 text-white rounded-xl"
        >
          Add Reservation
        </button>
      </div>

      <div className="card overflow-auto">
        <table className="min-w-[650px] w-full text-sm">
          <thead className="text-left text-xs text-slate-500">
            <tr>
              <th className="p-2">Guest</th>
              <th className="p-2">Room</th>
              <th className="p-2">Check-in</th>
              <th className="p-2">Check-out</th>
              <th className="p-2">Source</th>
              <th className="p-2">Status</th>
              <th className="p-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {reservationsSorted.map((r) => (
              <tr
                key={r.id}
                className={`border-t ${r.status === 'cancelled' ? 'opacity-70' : ''}`}
              >
                <td className="p-2">
                  <button className="link" onClick={() => openGuest(r.guestId)}>
                    {r.guest}
                  </button>
                </td>
                <td className="p-2">{r.roomId}</td>
                <td className="p-2">{r.checkIn}</td>
                <td className="p-2">{r.checkOut}</td>
                <td className="p-2">{r.source}</td>
                <td className="p-2">
                  {r.status === 'cancelled' ? (
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-red-100 text-red-700">
                      Cancelled
                    </span>
                  ) : r.status ? (
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-green-100 text-green-700">
                      {r.status}
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs bg-slate-100 text-slate-700">
                      Active
                    </span>
                  )}
                </td>
                <td className="p-2 flex gap-2">
                  <button
                    className="px-2 py-1 rounded border text-xs"
                    onClick={() => printInvoice(r)}
                  >
                    Invoice
                  </button>
                  <button
                    className="px-2 py-1 rounded border text-xs bg-blue-500 text-white hover:bg-blue-600"
                    onClick={() => openEdit(r)}
                  >
                    Edit
                  </button>
                  <button
                    className="px-2 py-1 rounded border text-xs bg-red-500 text-white hover:bg-red-600"
                    onClick={() => setConfirmDelete(r)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Edit Modal */}
      {editReservation && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-2xl shadow-xl w-96 relative">
            <button
              className="absolute top-2 right-2 text-gray-500 hover:text-gray-800"
              onClick={() => setEditReservation(null)}
            >
              <span className="material-icons">close</span>
            </button>
            <h2 className="text-lg font-bold mb-4">Edit Reservation</h2>

            <div className="space-y-5">
              <div className="relative">
                <input
                  type="text"
                  value={form.guest}
                  onChange={(e) => setForm({ ...form, guest: e.target.value })}
                  className="peer w-full border rounded-lg px-3 pt-5 pb-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  placeholder=" "
                />
                <label className="absolute left-3 top-1.5 text-xs text-slate-500">
                  Guest Name
                </label>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={form.roomId}
                  onChange={(e) => setForm({ ...form, roomId: e.target.value })}
                  className="peer w-full border rounded-lg px-3 pt-5 pb-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  placeholder=" "
                />
                <label className="absolute left-3 top-1.5 text-xs text-slate-500">
                  Room ID
                </label>
              </div>

              <div className="relative">
                <input
                  type="date"
                  value={form.checkIn}
                  onChange={(e) => setForm({ ...form, checkIn: e.target.value })}
                  className="peer w-full border rounded-lg px-3 pt-5 pb-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  placeholder=" "
                />
                <label className="absolute left-3 top-1.5 text-xs text-slate-500">
                  Check-in Date
                </label>
              </div>

              <div className="relative">
                <input
                  type="date"
                  value={form.checkOut}
                  onChange={(e) => setForm({ ...form, checkOut: e.target.value })}
                  className="peer w-full border rounded-lg px-3 pt-5 pb-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  placeholder=" "
                />
                <label className="absolute left-3 top-1.5 text-xs text-slate-500">
                  Check-out Date
                </label>
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value })}
                  className="peer w-full border rounded-lg px-3 pt-5 pb-2 text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  placeholder=" "
                />
                <label className="absolute left-3 top-1.5 text-xs text-slate-500">
                  Booking Source
                </label>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setEditReservation(null)}
                className="px-3 py-2 rounded-lg border text-sm"
              >
                Cancel
              </button>
              <button
                onClick={saveEdit}
                className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm hover:bg-indigo-700"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-2xl shadow-xl w-96 relative text-center">
            <h2 className="text-lg font-bold mb-4 text-red-600">
              Delete Reservation
            </h2>
            <p className="text-sm text-gray-600 mb-6">
              Are you sure you want to delete the reservation for{' '}
              <span className="font-semibold">{confirmDelete.guest}</span>?<br />
              This will mark it as{' '}
              <span className="font-semibold">Cancelled</span>.
            </p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border text-sm"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteAction}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm hover:bg-red-700"
              >
                Yes, Cancel Reservation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
