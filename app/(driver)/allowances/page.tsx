'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { format, startOfMonth, endOfMonth } from 'date-fns'
import type { AllowanceClaim, AllowanceType } from '@/lib/types'

const TYPE_LABELS: Record<AllowanceType, string> = {
  meal: '🍱 Meal',
  fuel: '⛽ Fuel',
  toll: '🛣️ Toll',
  parking: '🅿️ Parking',
  overnight: '🌙 Overnight',
}

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
}

export default function AllowancesPage() {
  const supabase = createClient()
  const [claims, setClaims] = useState<AllowanceClaim[]>([])
  const [loading, setLoading] = useState(true)
  const [showSheet, setShowSheet] = useState(false)
  const [type, setType] = useState<AllowanceType>('toll')
  const [amount, setAmount] = useState('')
  const [notes, setNotes] = useState('')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const today = format(new Date(), 'yyyy-MM-dd')
  const monthStart = format(startOfMonth(new Date()), 'yyyy-MM-dd')
  const monthEnd = format(endOfMonth(new Date()), 'yyyy-MM-dd')

  async function loadClaims() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase
      .from('allowance_claims')
      .select('*')
      .eq('driver_id', user.id)
      .gte('date', monthStart)
      .lte('date', monthEnd)
      .order('created_at', { ascending: false })
    setClaims(data ?? [])
    setLoading(false)
  }

  useEffect(() => { loadClaims() }, [])

  async function submitClaim() {
    setFormError('')
    if (!amount || isNaN(Number(amount))) return setFormError('Enter a valid amount')
    if ((type === 'toll' || type === 'parking') && !receiptFile) {
      return setFormError('Receipt photo required for toll/parking claims')
    }
    if (receiptFile) {
      const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
      const MAX_SIZE = 5 * 1024 * 1024 // 5 MB
      if (!ALLOWED_TYPES.includes(receiptFile.type)) {
        return setFormError('Receipt must be a photo (JPEG, PNG, or HEIC)')
      }
      if (receiptFile.size > MAX_SIZE) {
        return setFormError('Receipt photo must be smaller than 5 MB')
      }
    }

    setSubmitting(true)

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return setSubmitting(false)

    let receipt_url: string | null = null
    if (receiptFile) {
      // Use MIME-derived extension instead of trusting the client filename
      const MIME_EXT: Record<string, string> = {
        'image/jpeg': 'jpg', 'image/png': 'png',
        'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif',
      }
      const ext = MIME_EXT[receiptFile.type] ?? 'jpg'
      const path = `${user.id}/${Date.now()}.${ext}`
      const { error: uploadErr } = await supabase.storage
        .from('receipts')
        .upload(path, receiptFile, { contentType: receiptFile.type })
      if (uploadErr) {
        setFormError('Failed to upload receipt: ' + uploadErr.message)
        setSubmitting(false)
        return
      }
      receipt_url = path
    }

    const { error } = await supabase.from('allowance_claims').insert({
      driver_id: user.id,
      date: today,
      type,
      amount: Number(amount),
      notes: notes || null,
      receipt_url,
    })

    setSubmitting(false)
    if (error) return setFormError(error.message)
    setShowSheet(false)
    setAmount('')
    setNotes('')
    setReceiptFile(null)
    loadClaims()
  }

  const needsReceipt = type === 'toll' || type === 'parking'

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold">Claims</h1>
          <p className="text-gray-500 text-sm">{format(new Date(), 'MMMM yyyy')}</p>
        </div>
        <button
          onClick={() => setShowSheet(true)}
          className="bg-blue-600 text-white text-sm font-medium px-4 py-2 rounded-xl hover:bg-blue-700 transition-colors"
        >
          + New
        </button>
      </div>

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : claims.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-4xl mb-3">📭</p>
          <p className="text-sm">No claims this month</p>
        </div>
      ) : (
        <div className="space-y-3">
          {claims.map((c) => (
            <div key={c.id} className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium">{TYPE_LABELS[c.type]}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{c.date}</p>
                  {c.notes && <p className="text-xs text-gray-500 mt-1">{c.notes}</p>}
                  {c.rejection_reason && (
                    <p className="text-xs text-red-500 mt-1">Reason: {c.rejection_reason}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold">RM {Number(c.amount).toFixed(2)}</p>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium mt-1 inline-block ${STATUS_STYLES[c.status]}`}>
                    {c.status}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bottom sheet */}
      {showSheet && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end">
          <div className="w-full max-w-sm mx-auto bg-white rounded-t-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-semibold">New Claim</h2>
              <button onClick={() => setShowSheet(false)} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-2">Type</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['toll', 'parking', 'overnight'] as AllowanceType[]).map((t) => (
                    <button
                      key={t}
                      onClick={() => setType(t)}
                      className={`py-2 text-xs rounded-lg border transition-colors ${
                        type === t
                          ? 'border-blue-500 bg-blue-50 text-blue-700 font-medium'
                          : 'border-gray-200 text-gray-600'
                      }`}
                    >
                      {TYPE_LABELS[t]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Amount (RM)</label>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Notes (optional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Jalan Duta toll"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Receipt photo {needsReceipt ? '(required)' : '(optional)'}
                </label>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                />
                <button
                  onClick={() => fileRef.current?.click()}
                  className={`w-full py-2 border-2 border-dashed rounded-lg text-sm transition-colors ${
                    receiptFile
                      ? 'border-green-400 text-green-700 bg-green-50'
                      : needsReceipt
                      ? 'border-red-300 text-red-500'
                      : 'border-gray-300 text-gray-400'
                  }`}
                >
                  {receiptFile ? `✓ ${receiptFile.name}` : '📷 Take or upload photo'}
                </button>
              </div>

              {formError && <p className="text-red-500 text-xs">{formError}</p>}

              <button
                onClick={submitClaim}
                disabled={submitting}
                className="w-full py-3 bg-blue-600 text-white rounded-xl text-sm font-medium disabled:opacity-50 hover:bg-blue-700 transition-colors"
              >
                {submitting ? 'Submitting…' : 'Submit Claim'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
