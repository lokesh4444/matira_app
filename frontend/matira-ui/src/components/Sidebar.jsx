import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Package, ShoppingCart, Tag, DollarSign, Gift, PanelLeftClose, PanelLeft, UserCircle } from 'lucide-react'

const NAV = [
  { section: 'Overview', items: [{ label: 'Dashboard', icon: LayoutDashboard, to: '/' }] },
  { section: 'Catalogue', items: [{ label: 'Products', icon: Package, to: '/products' }] },
  { section: 'Operations', items: [
    { label: 'Purchases', icon: ShoppingCart, to: '/purchases' },
    { label: 'Packaging', icon: Tag, to: '/packaging' },
    { label: 'Sales', icon: DollarSign, to: '/sales' },
    { label: 'Gifting', icon: Gift, to: '/gifting' },
  ]},
  { section: 'Settings', items: [{ label: 'Account', icon: UserCircle, to: '/account' }] },
]

export default function Sidebar({ collapsed, onToggle }) {
  return (
    <aside
      className={`fixed top-0 left-0 bottom-0 z-50 flex flex-col transition-all duration-300 ease-in-out ${collapsed ? 'w-[68px]' : 'w-[240px]'}`}
      style={{ background: '#0f1117', borderRight: '1px solid rgba(255,255,255,0.06)' }}
    >
      {/* Brand */}
      <div className="px-4 py-5 flex items-center gap-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center shrink-0">
          <span className="text-white font-bold text-sm">M</span>
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <div className="text-white font-bold text-base tracking-tight">matira</div>
            <div className="text-[10px] text-gray-500 tracking-wider">FMCG Operations</div>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3 px-2">
        {NAV.map(group => (
          <div key={group.section} className="mb-3">
            {!collapsed && (
              <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-gray-600">
                {group.section}
              </div>
            )}
            {group.items.map(({ label, icon: Icon, to }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 my-0.5 rounded-lg text-[13px] font-medium transition-all duration-150 ${
                    collapsed ? 'justify-center' : ''
                  } ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
                  }`
                }
                title={collapsed ? label : undefined}
              >
                <Icon size={18} strokeWidth={1.8} className="shrink-0" />
                {!collapsed && <span>{label}</span>}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* Toggle */}
      <div className="px-2 py-3" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <button
          onClick={onToggle}
          className={`flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs font-medium text-gray-500 hover:text-gray-300 hover:bg-white/5 transition-all ${collapsed ? 'justify-center' : ''}`}
        >
          {collapsed ? <PanelLeft size={16} /> : <><PanelLeftClose size={16} /><span>Collapse</span></>}
        </button>
      </div>
    </aside>
  )
}
