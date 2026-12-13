'use client'

import { useEffect, useRef, useState } from 'react'
import { useToast } from '@/components/toaster'
import { Banknote, CreditCard, Loader2, Lock, RotateCcw, ShieldCheck, Smartphone, X, XCircle } from 'lucide-react'

export type PaymentReceipt = { amount: number; method: string; reference: string; date: string }
type Method = 'saved' | 'card' | 'wallet' | 'cash'
type Stage = 'form' | 'processing' | 'success' | 'failed'
type LineItem = { label: string; value: string }

const DECLINE_CARD = '4000000000000002'
const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))
const groupCard = (digits: string) => digits.replace(/(\d{4})(?=\d)/g, '$1 ')

export default function CheckoutDialog({ amount, title = 'Complete payment', subtitle, lineItems = [], allowCash = false, onClose, onPaid }: {
  amount: number
  title?: string
  subtitle?: string
  lineItems?: LineItem[]
  allowCash?: boolean
  onClose: () => void
  /** Records the payment. Throwing moves the dialog to its failed state. */
  onPaid: (receipt: PaymentReceipt) => Promise<void> | void
}) {
  const [method, setMethod] = useState<Method>('saved')
  const [number, setNumber] = useState('')
  const [expiry, setExpiry] = useState('')
  const [cvv, setCvv] = useState('')
  const [name, setName] = useState('')
  const [wallet, setWallet] = useState('Vodafone Cash')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [stage, setStage] = useState<Stage>('form')
  const [failure, setFailure] = useState('')
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null)
  const payButton = useRef<HTMLButtonElement>(null)
  const toast = useToast()

  useEffect(() => { payButton.current?.focus() }, [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && stage !== 'processing') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stage, onClose])

  const methodLabel = method === 'saved' ? 'Visa ···· 4242' : method === 'card' ? `Card ···· ${number.slice(-4) || '0000'}` : method === 'wallet' ? wallet : 'Cash at station'

  function validate() {
    if (method === 'card') {
      if (number.length !== 16) return 'Enter the 16-digit card number.'
      const [mm, yy] = expiry.split('/').map(Number)
      if (!/^\d{2}\/\d{2}$/.test(expiry) || mm < 1 || mm > 12) return 'Enter the expiry as MM/YY.'
      const now = new Date(); const year = now.getFullYear() % 100
      if (yy < year || (yy === year && mm < now.getMonth() + 1)) return 'This card has expired.'
      if (!/^\d{3,4}$/.test(cvv)) return 'Enter the 3-digit security code.'
    }
    if (method === 'wallet' && !/^01[0125]\d{8}$/.test(phone.replace(/\D/g, ''))) return 'Enter the 11-digit Egyptian mobile number linked to your wallet.'
    return ''
  }

  async function pay() {
    const problem = validate()
    if (problem) { setError(problem); return }
    setError('')
    setStage('processing')
    await wait(method === 'cash' ? 500 : 1100) // simulated gateway authorisation
    if (method === 'card' && number === DECLINE_CARD) {
      setFailure('Your bank declined this card. Try another card or a mobile wallet.')
      setStage('failed')
      toast.error('Payment declined', { description: 'Nothing was charged. Try another card or a mobile wallet.' })
      return
    }
    const next = { amount, method: methodLabel, reference: `PAY-${Math.floor(100000 + Math.random() * 899999)}`, date: new Date().toLocaleString('en-EG', { dateStyle: 'medium', timeStyle: 'short' }) }
    try {
      await onPaid(next)
      setReceipt(next)
      setStage('success')
    } catch (problemRecording) {
      const message = problemRecording instanceof Error && problemRecording.message ? problemRecording.message : 'The payment could not be recorded. Nothing was charged; please try again.'
      setFailure(message)
      setStage('failed')
      toast.error('Payment failed', { description: message })
    }
  }

  const tiles: { id: Method; label: string; hint: string; icon: typeof CreditCard }[] = [
    { id: 'saved', label: 'Saved card', hint: 'Visa ···· 4242', icon: CreditCard },
    { id: 'card', label: 'New card', hint: 'Visa, Mastercard, Meeza', icon: CreditCard },
    { id: 'wallet', label: 'Mobile wallet', hint: 'Vodafone Cash, InstaPay', icon: Smartphone },
    ...(allowCash ? [{ id: 'cash' as Method, label: 'Cash at station', hint: 'Pay the attendant', icon: Banknote }] : []),
  ]

  return <div className="modal-backdrop pay-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && stage !== 'processing') onClose() }}>
    <section className={`checkout-modal pay-modal pay-stage-${stage}`} role="dialog" aria-modal="true" aria-labelledby="checkout-heading">
      {stage !== 'processing' && <button className="pay-close" onClick={onClose} aria-label="Close checkout"><X size={18}/></button>}

      {stage === 'success' && receipt && <div className="pay-result" role="status">
        <svg className="pay-check" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg>
        <h2 id="checkout-heading">Payment successful</h2>
        <p className="pay-result-amount">EGP {receipt.amount.toLocaleString('en-EG')}</p>
        <dl className="pay-receipt"><div><dt>Method</dt><dd>{receipt.method}</dd></div><div><dt>Reference</dt><dd>{receipt.reference}</dd></div><div><dt>Date</dt><dd>{receipt.date}</dd></div></dl>
        <button className="primary-button pay-submit" onClick={onClose}>Done</button>
      </div>}

      {stage === 'failed' && <div className="pay-result pay-result-failed" role="alert">
        <span className="pay-fail-icon"><XCircle size={46}/></span>
        <h2 id="checkout-heading">Payment failed</h2>
        <p>{failure}</p>
        <div className="pay-result-actions"><button className="outline-button" onClick={onClose}>Cancel</button><button className="primary-button" onClick={() => { setStage('form'); setFailure('') }}><RotateCcw size={15}/> Try again</button></div>
      </div>}

      {(stage === 'form' || stage === 'processing') && <>
        <header className="pay-header">
          <span className="pay-lock"><Lock size={15}/></span>
          <div><span className="eyebrow">SECURE CHECKOUT</span><h2 id="checkout-heading">{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        </header>
        <div className="pay-amount"><span>Amount due</span><strong>EGP {amount.toLocaleString('en-EG')}</strong>{lineItems.length > 0 && <dl>{lineItems.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>}</div>

        <div className="pay-methods" role="radiogroup" aria-label="Payment method">
          {tiles.map((tile) => <button key={tile.id} role="radio" aria-checked={method === tile.id} disabled={stage === 'processing'} className={`pay-method ${method === tile.id ? 'selected' : ''}`} onClick={() => { setMethod(tile.id); setError('') }}>
            <tile.icon size={18}/><span><b>{tile.label}</b><small>{tile.hint}</small></span><i className="pay-radio"/>
          </button>)}
        </div>

        {(method === 'saved' || method === 'card') && <div className={`pay-card-visual ${method === 'card' ? 'is-new' : ''}`} aria-hidden="true">
          <div className="pay-card-chip"/><span className="pay-card-brand">{method === 'saved' ? 'VISA' : number.startsWith('5') ? 'MASTERCARD' : number.startsWith('4') ? 'VISA' : 'CARD'}</span>
          <span className="pay-card-number">{method === 'saved' ? '•••• •••• •••• 4242' : groupCard(number.padEnd(16, '•'))}</span>
          <div className="pay-card-meta"><span>{method === 'saved' ? 'SALMA ADEL' : (name || 'CARDHOLDER NAME').toUpperCase()}</span><span>{method === 'saved' ? '09/29' : expiry || 'MM/YY'}</span></div>
        </div>}

        {method === 'card' && <div className="pay-fields">
          <label className="span-2">Card number<input autoComplete="cc-number" inputMode="numeric" value={groupCard(number)} onChange={(event) => setNumber(event.target.value.replace(/\D/g, '').slice(0, 16))} placeholder="4242 4242 4242 4242"/></label>
          <label className="span-2">Name on card<input autoComplete="cc-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="As printed on the card"/></label>
          <label>Expiry<input autoComplete="cc-exp" inputMode="numeric" value={expiry} onChange={(event) => { const digits = event.target.value.replace(/\D/g, '').slice(0, 4); setExpiry(digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits) }} placeholder="MM/YY"/></label>
          <label>CVV<input autoComplete="cc-csc" inputMode="numeric" value={cvv} onChange={(event) => setCvv(event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="123"/></label>
        </div>}
        {method === 'wallet' && <div className="pay-fields">
          <label className="span-2">Wallet<select value={wallet} onChange={(event) => setWallet(event.target.value)}><option>Vodafone Cash</option><option>InstaPay</option><option>Orange Cash</option><option>Etisalat Cash</option></select></label>
          <label className="span-2">Wallet mobile number<input inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value.replace(/[^\d ]/g, '').slice(0, 13))} placeholder="010 0000 0000"/></label>
        </div>}
        {method === 'cash' && <p className="pay-note"><Banknote size={16}/> Pay the attendant when you collect your car. The station confirms the cash and your receipt appears here.</p>}

        {error && <p role="alert" className="pay-error">{error}</p>}
        <button ref={payButton} className="primary-button pay-submit" disabled={stage === 'processing'} onClick={() => void pay()}>
          {stage === 'processing' ? <><Loader2 size={17} className="spin"/> {method === 'cash' ? 'Confirming…' : 'Authorising payment…'}</> : <>{method === 'cash' ? 'Confirm cash payment' : `Pay EGP ${amount.toLocaleString('en-EG')}`}</>}
        </button>
        <p className="pay-footnote"><ShieldCheck size={13}/> Prototype checkout, no real money moves. Test a decline with card 4000 0000 0000 0002.</p>
      </>}
    </section>
  </div>
}
