import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Bricolage_Grotesque, Geist } from 'next/font/google'
import './globals.css'
import './login.css'
import './driver.css'
import './owner.css'
import './admin.css'
import { ToastProvider } from '@/components/toaster'
import AppShell from '@/components/app-shell'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })
const display = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-display', axes: ['opsz', 'wdth'] })

export const metadata: Metadata = {
  title: 'AUC EV — Connected charging network',
  description: 'Find and book EV charging across Greater Cairo, manage station operations, and monitor the AUC EV network.',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#0e2233',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="bg-background">
      <body className={`${geist.variable} ${display.variable} font-sans antialiased`}>
        <ToastProvider><AppShell/>{children}</ToastProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
