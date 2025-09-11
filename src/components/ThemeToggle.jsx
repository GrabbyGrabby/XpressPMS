import { useEffect, useState } from 'react'

export default function ThemeToggle(){
  const [dark, setDark] = useState(() => {
    const raw = localStorage.getItem('ns:theme')
    if(raw) return raw === 'dark'
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
  })
  useEffect(()=>{
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('ns:theme', dark ? 'dark' : 'light')
  },[dark])
  return (
    <button aria-label="Toggle theme" onClick={()=>setDark(d=>!d)} className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800">
      <span className="material-icons">{dark ? 'dark_mode' : 'light_mode'}</span>
    </button>
  )
}
