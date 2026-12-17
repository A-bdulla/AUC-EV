'use client'

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'

export type ToastKind = 'success' | 'error' | 'warning' | 'info'
type ToastItem = { id: number; kind: ToastKind; title: string; description?: string; duration: number; leaving?: boolean }
type ToastOptions = { description?: string; duration?: number }

type ToastApi = {
  push: (kind: ToastKind, title: string, options?: ToastOptions) => void
  success: (title: string, options?: ToastOptions) => void
  error: (title: string, options?: ToastOptions) => void
  warning: (title: string, options?: ToastOptions) => void
  info: (title: string, options?: ToastOptions) => void
  /** Plain message: the kind is inferred from its wording. */
  notify: (message: string) => void
}

const ToastContext = createContext<ToastApi | null>(null)

const icons = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info }
const labels: Record<ToastKind, string> = { success: 'Done', error: 'Something went wrong', warning: 'Heads up', info: 'Update' }

export function inferKind(message: string): ToastKind {
  const text = message.toLowerCase()
  if (/(could not|couldn't|failed|declined|error|unable|not allowed|invalid)/.test(text)) return 'error'
  if (/(not compatible|incompatible|out of order|keep at least|choose|select|enter |already|offline|grace period|released)/.test(text)) return 'warning'
  if (/(confirmed|saved|paid|recorded|completed|joined|approved|added|removed|started|checked in|updated|registered|welcome|cancelled)/.test(text)) return 'success'
  return 'info'
}

/** Splits "Title · detail" or "Title. Detail" into a title and a description. */
function split(message: string) {
  const dot = message.indexOf(' · ')
  if (dot > 0) return { title: message.slice(0, dot), description: message.slice(dot + 3) }
  const sentence = message.match(/^(.{8,70}?[.!])\s+(.+)$/)
  if (sentence) return { title: sentence[1].replace(/\.$/, ''), description: sentence[2] }
  return { title: message, description: undefined }
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, number>())

  const dismiss = useCallback((id: number) => {
    window.clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setToasts((list) => list.map((toast) => toast.id === id ? { ...toast, leaving: true } : toast))
    window.setTimeout(() => setToasts((list) => list.filter((toast) => toast.id !== id)), 260)
  }, [])

  const push = useCallback((kind: ToastKind, title: string, options: ToastOptions = {}) => {
    const id = nextId.current++
    const duration = options.duration ?? (kind === 'error' ? 6500 : 4500)
    setToasts((list) => [...list.slice(-3), { id, kind, title, description: options.description, duration }])
    timers.current.set(id, window.setTimeout(() => dismiss(id), duration))
  }, [dismiss])

  const api = useMemo<ToastApi>(() => ({
    push,
    success: (title, options) => push('success', title, options),
    error: (title, options) => push('error', title, options),
    warning: (title, options) => push('warning', title, options),
    info: (title, options) => push('info', title, options),
    notify: (message) => { const { title, description } = split(message); push(inferKind(message), title, { description }) },
  }), [push])

  return <ToastContext.Provider value={api}>
    {children}
    <div className="toast-stack" aria-live="polite" aria-relevant="additions">
      {toasts.map((toast) => {
        const Icon = icons[toast.kind]
        return <div key={toast.id} role={toast.kind === 'error' ? 'alert' : 'status'} className={`toast toast-${toast.kind} ${toast.leaving ? 'toast-leaving' : ''}`} style={{ ['--toast-duration' as string]: `${toast.duration}ms` }}>
          <span className="toast-icon"><Icon size={18}/></span>
          <div className="toast-copy"><b>{toast.title || labels[toast.kind]}</b>{toast.description && <span>{toast.description}</span>}</div>
          <button className="toast-close" aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}><X size={14}/></button>
          <i className="toast-progress"/>
        </div>
      })}
    </div>
  </ToastContext.Provider>
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}
