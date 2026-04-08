import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, AreaChart, Area, CartesianGrid } from 'recharts'
import { dashboardApi } from '../lib/api'
import { formatINR, getMonths } from '../lib/utils'
import KpiCard from '../components/KpiCard'
import PageShell from '../components/PageShell'
import { IndianRupee, TrendingUp, ShoppingBag, AlertCircle, Package, Gift, Users, BarChart2, RefreshCw } from 'lucide-react'

const COLORS = ['#059669', '#34d399', '#f59e0b', '#fb923c', '#6366f1', '#a78bfa']

const ChartTip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-gray-100 rounded-lg px-3 py-2 shadow-lg text-xs">
      <div className="font-medium text-gray-500 mb-1">{label}</div>
      {payload.map((p, i) => <div key={i} style={{ color: p.color }} className="font-semibold">{formatINR(p.value)}</div>)}
    </div>
  )
}

export default function Dashboard() {
  const [month, setMonth] = useState('')
  const months = getMonths()

  const { data: kpis, isLoading: kL, refetch } = useQuery({ queryKey: ['kpis', month], queryFn: () => dashboardApi.kpis(month) })
  const { data: revenue = [] } = useQuery({ queryKey: ['rev-month'], queryFn: dashboardApi.revenueByMonth })
  const { data: byProduct = [] } = useQuery({ queryKey: ['rev-product'], queryFn: dashboardApi.revenueByProduct })
  const { data: topCustomers = [] } = useQuery({ queryKey: ['top-cust'], queryFn: dashboardApi.topCustomers })
  const { data: payStatus = {} } = useQuery({ queryKey: ['pay-status'], queryFn: dashboardApi.paymentStatus })
  const { data: market = [], isLoading: mL } = useQuery({ queryKey: ['market'], queryFn: dashboardApi.marketPrices, staleTime: 5 * 60 * 1000 })

  const payData = [
    { name: 'Paid', value: payStatus.paid || 0 },
    { name: 'Pending', value: payStatus.pending || 0 },
    { name: 'Partial', value: payStatus.partial || 0 },
  ].filter(d => d.value > 0)

  return (
    <PageShell
      title="Dashboard"
      subtitle="Business overview"
      action={
        <div className="flex items-center gap-2">
          <select className="input-base" style={{ width: 180 }} value={month} onChange={e => setMonth(e.target.value)}>
            <option value="">All Time</option>
            {months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <button className="btn-ghost" onClick={() => refetch()} title="Refresh"><RefreshCw size={14} /></button>
        </div>
      }
    >
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard index={0} label="Revenue" value={kL ? '—' : formatINR(kpis?.total_revenue)} sub="Paid sales" accent="green" icon={IndianRupee} />
        <KpiCard index={1} label="Gross Profit" value={kL ? '—' : formatINR(kpis?.gross_profit)} sub={kpis ? `${kpis.margin_percent}% margin` : '—'} accent="green" icon={TrendingUp} />
        <KpiCard index={2} label="COGS" value={kL ? '—' : formatINR(kpis?.total_cogs)} sub="Raw materials" accent="orange" icon={ShoppingBag} />
        <KpiCard index={3} label="Outstanding" value={kL ? '—' : formatINR(kpis?.outstanding_payments)} sub="Pending dues" accent="red" icon={AlertCircle} />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard index={4} label="Units Sold" value={kL ? '—' : (kpis?.units_sold ?? '—')} sub="All products" icon={Package} />
        <KpiCard index={5} label="Gifted Value" value={kL ? '—' : formatINR(kpis?.gifted_value)} sub="At sell price" accent="orange" icon={Gift} />
        <KpiCard index={6} label="Top Customer" value={kL ? '—' : (kpis?.top_customer || '—')} sub="By revenue" icon={Users} />
        <KpiCard index={7} label="Products" value={kL ? '—' : (kpis?.total_products ?? '—')} sub="In catalogue" icon={BarChart2} />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-4">
        <div className="xl:col-span-2 panel">
          <div className="panel-title">Monthly Revenue</div>
          <div className="panel-subtitle mb-4">Trend across all products</div>
          {revenue.length === 0
            ? <div className="flex items-center justify-center h-40 text-sm text-gray-400">No sales data yet</div>
            : <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={revenue}>
                <defs>
                  <linearGradient id="rg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.12} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9ca3af' }} />
                <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                <Tooltip content={<ChartTip />} />
                <Area type="monotone" dataKey="revenue" stroke="#059669" strokeWidth={2} fill="url(#rg)" dot={{ r: 3, fill: '#059669' }} />
              </AreaChart>
            </ResponsiveContainer>
          }
        </div>
        <div className="panel">
          <div className="panel-title">By Product</div>
          <div className="panel-subtitle mb-4">Revenue share</div>
          {byProduct.length === 0
            ? <div className="flex items-center justify-center h-40 text-sm text-gray-400">No data</div>
            : <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={byProduct} dataKey="revenue" nameKey="product" cx="50%" cy="50%" outerRadius={75} paddingAngle={3}>
                  {byProduct.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={v => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          }
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-4">
        <div className="panel">
          <div className="panel-title">Top Customers</div>
          <div className="panel-subtitle mb-4">By total spend</div>
          {topCustomers.length === 0
            ? <div className="text-center text-sm py-8 text-gray-400">No sales yet</div>
            : <div className="space-y-2.5">
              {topCustomers.slice(0, 6).map((c, i) => (
                <div key={i} className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                      style={{ background: COLORS[i % COLORS.length] }}>{i + 1}</div>
                    <span className="text-sm font-medium truncate max-w-[120px]">{c.customer}</span>
                  </div>
                  <span className="text-sm font-bold text-emerald-600">{formatINR(c.total)}</span>
                </div>
              ))}
            </div>
          }
        </div>

        <div className="panel">
          <div className="panel-title">Payment Split</div>
          <div className="panel-subtitle mb-4">Collection status</div>
          {payData.length === 0
            ? <div className="flex items-center justify-center h-40 text-sm text-gray-400">No data</div>
            : <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie data={payData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={72} paddingAngle={4}>
                  {payData.map((_, i) => <Cell key={i} fill={['#059669', '#f59e0b', '#3b82f6'][i]} />)}
                </Pie>
                <Tooltip formatter={v => formatINR(v)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          }
        </div>

        <div className="panel">
          <div className="panel-title">Product Revenue</div>
          <div className="panel-subtitle mb-4">Comparison</div>
          {byProduct.length === 0
            ? <div className="flex items-center justify-center h-40 text-sm text-gray-400">No data</div>
            : <ResponsiveContainer width="100%" height={180}>
              <BarChart data={byProduct} layout="vertical" barSize={14}>
                <XAxis type="number" tick={{ fontSize: 10, fill: '#9ca3af' }} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="product" tick={{ fontSize: 11, fill: '#6b7280' }} width={72} />
                <Tooltip content={<ChartTip />} />
                <Bar dataKey="revenue" radius={[0, 4, 4, 0]}>
                  {byProduct.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          }
        </div>
      </div>

      {/* Market Intelligence */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100">
          <div>
            <div className="panel-title">Market Intelligence</div>
            <div className="panel-subtitle">Your prices vs Kolkata market rates</div>
          </div>
          {mL && <span className="badge badge-gray">Fetching...</span>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr>
              {['Product', 'Our Price', 'Wholesale', 'Retail', 'Gap', 'Status', 'Source'].map(h => <th key={h} className="table-th">{h}</th>)}
            </tr></thead>
            <tbody>
              {market.length === 0
                ? <tr><td colSpan={7} className="table-td text-center py-12 text-sm text-gray-400">
                    {mL ? 'Loading...' : 'Add products to see market data'}
                  </td></tr>
                : market.map((m, i) => {
                  const s = m.comparison?.status
                  return (
                    <tr key={i} className="hover:bg-gray-50/60 transition-colors">
                      <td className="table-td font-semibold">{m.product}</td>
                      <td className="table-td font-bold text-emerald-600">{formatINR(m.our_sell_price)}</td>
                      <td className="table-td">{m.market?.wholesale ? formatINR(m.market.wholesale) : '—'}</td>
                      <td className="table-td">{m.market?.retail ? formatINR(m.market.retail) : '—'}</td>
                      <td className="table-td">
                        {m.comparison?.difference !== undefined
                          ? <span className={`font-semibold ${m.comparison.difference > 0 ? 'text-red-500' : 'text-emerald-600'}`}>
                              {m.comparison.difference > 0 ? '+' : ''}{formatINR(m.comparison.difference)}
                            </span>
                          : '—'}
                      </td>
                      <td className="table-td">
                        <span className={`badge ${s === 'competitive' ? 'badge-green' : s === 'below_market' ? 'badge-orange' : 'badge-red'}`}>
                          {s?.replace('_', ' ') || '—'}
                        </span>
                      </td>
                      <td className="table-td text-xs text-gray-400">{m.market?.source || '—'}</td>
                    </tr>
                  )
                })
              }
            </tbody>
          </table>
        </div>
      </div>
    </PageShell>
  )
}
