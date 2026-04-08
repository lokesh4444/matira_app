import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { ToastProvider } from './context/ToastContext'
import Sidebar from './components/Sidebar'
import Dashboard from './pages/Dashboard'
import Products from './pages/Products'
import Purchases from './pages/Purchases'
import Packaging from './pages/Packaging'
import Sales from './pages/Sales'
import Gifting from './pages/Gifting'
import Account from './pages/Account'

export default function App() {
  const [collapsed, setCollapsed] = useState(() => {
    if (window.innerWidth < 768) return true
    return localStorage.getItem('sidebar-collapsed') === 'true'
  })

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const handler = (e) => { if (e.matches) setCollapsed(true) }
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  const toggle = () => {
    setCollapsed(prev => {
      localStorage.setItem('sidebar-collapsed', String(!prev))
      return !prev
    })
  }

  return (
    <BrowserRouter>
      <ToastProvider>
        <div className="flex min-h-screen app-bg">
          <Sidebar collapsed={collapsed} onToggle={toggle} />
          <main className={`flex-1 min-h-screen transition-all duration-300 ${collapsed ? 'ml-[68px]' : 'ml-[240px]'}`}>
            <div className="max-w-[1440px] mx-auto px-8 py-6">
              <Routes>
                <Route path="/"          element={<Dashboard />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/products"  element={<Products />} />
                <Route path="/purchases" element={<Purchases />} />
                <Route path="/packaging" element={<Packaging />} />
                <Route path="/sales"     element={<Sales />} />
                <Route path="/gifting"   element={<Gifting />} />
                <Route path="/account"  element={<Account />} />
              </Routes>
            </div>
          </main>
        </div>
      </ToastProvider>
    </BrowserRouter>
  )
}
