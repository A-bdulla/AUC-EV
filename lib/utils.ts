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
