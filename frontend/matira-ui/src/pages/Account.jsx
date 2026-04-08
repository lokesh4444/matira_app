import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { http } from '../lib/api'
import PageShell from '../components/PageShell'
import { Download, Database, Layers, Clock, Shield, HardDrive } from 'lucide-react'
import { useToast } from '../context/ToastContext'

const accountApi = {
  info: () => http.get('/api/account/info'),
}

export default function Account() {
  const toast = useToast()
  const [downloading, setDownloading] = useState(false)
  const { data: info, isLoading } = useQuery({ queryKey: ['account-info'], queryFn: accountApi.info })

  async function handleBackup() {
    setDownloading(true)
    try {
      const now = new Date()
      const ts = now.toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const filename = `Matira_Backup_${ts}.xlsx`

      const res = await fetch('/api/account/backup')
      if (!res.ok) throw new Error('Backup failed')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast(`Backup downloaded: ${filename}`)
    } catch (e) {
      toast(e.message || 'Backup failed', 'error')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <PageShell title="Account" subtitle="Application settings, database info, and backups">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">

        {/* App Info Card */}
        <div className="card-base p-6">
          <div className="flex items-center gap-2 mb-4">
            <Shield size={20} className="text-emerald-500" />
            <h2 className="text-lg font-semibold text-gray-800">Application</h2>
          </div>
          <div className="space-y-3">
            {[
              ['App Name', 'Matira Business Manager'],
              ['Version', '1.0.0'],
              ['Platform', 'Web (React + FastAPI)'],
              ['Database', 'Google Sheets'],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between items-center py-2 border-b border-gray-50 last:border-0">
                <span className="text-sm text-gray-500">{label}</span>
                <span className="text-sm font-medium text-gray-800">{value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Database Info Card */}
        <div className="card-base p-6">
          <div className="flex items-center gap-2 mb-4">
            <Database size={20} className="text-blue-500" />
            <h2 className="text-lg font-semibold text-gray-800">Database</h2>
          </div>
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map(i => <div key={i} className="h-8 bg-gray-100 rounded animate-pulse" />)}
            </div>
          ) : info ? (
            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 border-b border-gray-50">
                <span className="text-sm text-gray-500">Spreadsheet</span>
                <span className="text-sm font-medium text-gray-800">{info.spreadsheet_title}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-gray-50">
                <span className="text-sm text-gray-500">Spreadsheet ID</span>
                <span className="text-xs font-mono text-gray-600 max-w-[200px] truncate" title={info.spreadsheet_id}>{info.spreadsheet_id}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-gray-50">
                <span className="text-sm text-gray-500">Total Sheets</span>
                <span className="text-sm font-medium text-gray-800">{info.sheet_count}</span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-gray-400">Could not load database info</p>
          )}
        </div>

        {/* Sheets List */}
        {info?.sheets && (
          <div className="card-base p-6">
            <div className="flex items-center gap-2 mb-4">
              <Layers size={20} className="text-purple-500" />
              <h2 className="text-lg font-semibold text-gray-800">Sheets ({info.sheet_count})</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {info.sheets.map(s => (
                <span key={s} className="px-2.5 py-1 text-xs font-medium bg-gray-100 text-gray-700 rounded-full">{s}</span>
              ))}
            </div>
          </div>
        )}

        {/* Backup Card */}
        <div className="card-base p-6">
          <div className="flex items-center gap-2 mb-4">
            <HardDrive size={20} className="text-amber-500" />
            <h2 className="text-lg font-semibold text-gray-800">Backup</h2>
          </div>
          <p className="text-sm text-gray-500 mb-4">
            Download a complete backup of your database as an Excel file. The filename includes a timestamp so you can maintain multiple versions. If something goes wrong, share the backup file to restore your data.
          </p>
          <button
            onClick={handleBackup}
            disabled={downloading}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white transition-all ${
              downloading
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-emerald-500 hover:bg-emerald-600 shadow-sm hover:shadow'
            }`}
          >
            {downloading ? (
              <>
                <Clock size={16} className="animate-spin" />
                Downloading...
              </>
            ) : (
              <>
                <Download size={16} />
                Download Backup
              </>
            )}
          </button>
        </div>
      </div>
    </PageShell>
  )
}
