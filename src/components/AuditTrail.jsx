export default function AuditTrail(){ 
  const raw = localStorage.getItem('ns:audit') || '[]'
  const items = JSON.parse(raw)
  return (
    <div className="card">
      <div className="font-medium mb-2">Audit Trail (mock)</div>
      <div className="text-xs text-slate-500">Recent changes</div>
      <div className="mt-2 space-y-2 max-h-48 overflow-auto">
        {items.length===0 && <div className="text-xs text-slate-400">No changes yet</div>}
        {items.map((it,i)=>(
          <div key={i} className="text-xs border rounded p-2">
            <div><b>{it.action}</b> — {it.by}</div>
            <div className="text-slate-500">{new Date(it.at).toLocaleString()}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
