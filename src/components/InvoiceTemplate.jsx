import jsPDF from 'jspdf'

export function generateInvoicePDF({reservation, folio = [], payments = [], hotel}){
  const doc = new jsPDF({unit:'pt', format:'a4'})
  const left = 40
  let y = 40

  // Header - hotel name & logo placeholder
  doc.setFontSize(18)
  doc.setTextColor(33,37,41)
  doc.text(hotel.name || 'NovaStay Hotel', left, y)
  doc.setFontSize(11)
  doc.setTextColor(100,116,139)
  doc.text(hotel.address || '123 Luxury Lane, City, Country', left, y + 18)
  doc.setFontSize(10)
  doc.text(hotel.phone ? 'Phone: ' + hotel.phone : 'Phone: +91-XXXXXXXX', left, y + 34)

  // Invoice title & meta
  doc.setFontSize(20)
  doc.setTextColor(15,23,42)
  doc.text('TAX INVOICE', 450, y + 10, {align:'right'})
  doc.setFontSize(10)
  doc.setTextColor(100,116,139)
  doc.text('Invoice No: ' + (reservation.id || ''), 450, y + 30, {align:'right'})
  doc.text('Date: ' + (new Date().toLocaleDateString()), 450, y + 45, {align:'right'})

  y += 70

  // Guest & reservation details box
  doc.setDrawColor(230,230,230)
  doc.setFillColor(249,250,251)
  doc.rect(left, y, 520, 72, 'F')
  doc.setFontSize(11)
  doc.setTextColor(33,37,41)
  doc.text('Guest', left + 10, y + 20)
  doc.setFontSize(12)
  doc.text(reservation.guest || '', left + 10, y + 38)
  doc.setFontSize(10)
  doc.setTextColor(100,116,139)
  doc.text('RSN: ' + (reservation.id || ''), left + 220, y + 20)
  doc.text('Room: ' + (reservation.roomId || ''), left + 220, y + 36)
  doc.text('Stay: ' + (reservation.checkIn || '') + ' → ' + (reservation.checkOut || ''), left + 220, y + 52)

  y += 90

  // Table header for charges
  doc.setFontSize(11)
  doc.setTextColor(100,116,139)
  doc.text('Description', left + 10, y)
  doc.text('Amount', 520, y, {align:'right'})
  y += 8
  doc.setDrawColor(230,230,230)
  doc.line(left, y, left + 520, y)
  y += 12

  // Charges rows
  let total = 0
  folio.forEach(item => {
    const label = item.label || 'Charge'
    const amt = Number(item.amount || 0)
    doc.setFontSize(11)
    doc.setTextColor(33,37,41)
    doc.text(label, left + 10, y)
    doc.text('₹' + amt.toFixed(2), 520, y, {align:'right'})
    y += 18
    total += amt
  })

  // Payments (negative)
  payments.forEach(p => {
    const label = (p.mode || 'Payment')
    const amt = Number(p.amount || 0)
    doc.setFontSize(11)
    doc.setTextColor(33,37,41)
    doc.text(label, left + 10, y)
    doc.text('- ₹' + amt.toFixed(2), 520, y, {align:'right'})
    y += 18
    total -= amt
  })

  // Totals
  y += 8
  doc.setDrawColor(230,230,230)
  doc.line(left, y, left + 520, y)
  y += 14
  doc.setFontSize(12)
  doc.setTextColor(15,23,42)
  doc.text('Total Due', left + 10, y)
  doc.text('₹' + total.toFixed(2), 520, y, {align:'right'})

  // Footer terms
  y += 30
  doc.setFontSize(9)
  doc.setTextColor(107,114,128)
  doc.text(hotel.terms || 'Thank you for staying with us. Please contact reception for any queries.', left, y)

  return doc
}
