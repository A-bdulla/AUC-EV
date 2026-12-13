import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Slots and "today" are defined in Cairo time, whatever the viewer's browser timezone is.
const CAIRO = 'Africa/Cairo'
export function cairoDay(date: Date = new Date()): string {
  return date.toLocaleDateString('sv-SE', { timeZone: CAIRO })
}
export function cairoTime(date: Date = new Date()): string {
  return date.toLocaleTimeString('sv-SE', { timeZone: CAIRO, hour: '2-digit', minute: '2-digit', hour12: false })
}

/** Maps a checkout method label to the payments.method value stored in the database. */
export function paymentMethod(method: string): 'card' | 'wallet' | 'instapay' | 'cash' {
  const lower = method.toLowerCase()
  if (lower.includes('instapay')) return 'instapay'
  if (lower.includes('station')) return 'cash'
  if (/(wallet|vodafone|orange|etisalat)/.test(lower)) return 'wallet'
  return 'card'
}
