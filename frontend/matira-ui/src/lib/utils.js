import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

export function formatINR(amount) {
  const num = Number(amount || 0)
  return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

export function today() {
  return new Date().toISOString().slice(0, 10)
}

export function getMonths(count = 12) {
  const now = new Date()
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    return {
      value: d.toISOString().slice(0, 7),
      label: d.toLocaleString('default', { month: 'long', year: 'numeric' })
    }
  })
}

export function marginClass(pct) {
  const p = parseFloat(pct || 0)
  if (p >= 30) return 'text-forest-600 bg-forest-100'
  if (p >= 15) return 'text-amber-700 bg-amber-200'
  return 'text-red-600 bg-red-100'
}
