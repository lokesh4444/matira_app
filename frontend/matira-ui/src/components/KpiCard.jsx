import { motion } from 'framer-motion'

const ACCENT = {
  green:   { icon: 'bg-emerald-50 text-emerald-600', border: 'border-l-emerald-500', value: 'text-gray-900' },
  orange:  { icon: 'bg-amber-50 text-amber-600', border: 'border-l-amber-500', value: 'text-gray-900' },
  red:     { icon: 'bg-red-50 text-red-500', border: 'border-l-red-500', value: 'text-gray-900' },
  blue:    { icon: 'bg-blue-50 text-blue-600', border: 'border-l-blue-500', value: 'text-gray-900' },
  default: { icon: 'bg-gray-100 text-gray-600', border: 'border-l-gray-300', value: 'text-gray-900' },
}

export default function KpiCard({ label, value, sub, accent = 'default', icon: Icon, index = 0 }) {
  const a = ACCENT[accent] || ACCENT.default
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: index * 0.04 }}
      className={`kpi-card border-l-[3px] ${a.border}`}
    >
      <div className="flex items-start justify-between mb-3">
        <span className="text-xs font-medium text-gray-400 uppercase tracking-wide">{label}</span>
        {Icon && (
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${a.icon}`}>
            <Icon size={15} strokeWidth={2} />
          </div>
        )}
      </div>
      <div className={`text-2xl font-bold tracking-tight leading-none ${a.value}`}>{value}</div>
      {sub && <div className="text-xs text-gray-400 mt-1.5">{sub}</div>}
    </motion.div>
  )
}
