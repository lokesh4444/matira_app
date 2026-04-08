import * as Dialog from '@radix-ui/react-dialog'
import { AlertTriangle, CheckCircle } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

export default function ConfirmDialog({ open, onClose, onConfirm, title = 'Are you sure?', description = 'This action cannot be undone.', confirmLabel = 'Delete', variant = 'danger' }) {
  const isDanger = variant === 'danger'
  return (
    <Dialog.Root open={open} onOpenChange={v => !v && onClose()}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60]" />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="fixed inset-0 z-[60] flex items-center justify-center p-4"
              >
                <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
                  <div className={`w-11 h-11 rounded-full flex items-center justify-center mx-auto mb-4 ${isDanger ? 'bg-red-50' : 'bg-emerald-50'}`}>
                    {isDanger
                      ? <AlertTriangle size={20} className="text-red-500" />
                      : <CheckCircle size={20} className="text-emerald-500" />
                    }
                  </div>
                  <Dialog.Title className="text-base font-semibold text-center text-gray-900 mb-1">{title}</Dialog.Title>
                  <Dialog.Description className="text-sm text-gray-500 text-center mb-5">{description}</Dialog.Description>
                  <div className="flex gap-2">
                    <button className="btn-secondary flex-1 justify-center" onClick={onClose}>Cancel</button>
                    <button
                      className={`flex-1 inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors ${isDanger ? 'bg-red-500 hover:bg-red-600' : 'bg-emerald-500 hover:bg-emerald-600'}`}
                      onClick={() => { onConfirm(); onClose() }}
                    >{confirmLabel}</button>
                  </div>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  )
}
