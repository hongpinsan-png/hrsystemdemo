'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { AllowanceClaim } from '@/lib/types'

type ClaimWithDriver = AllowanceClaim & { drivers: { name: string; phone: string } }

const TYPE_LABELS: Record<string, string> = {
  meal: '🍱 Meal',
  fuel: '⛽ Fuel',
  toll: '🛣️ Toll',
  parking: '🅿️ Parking',
  overnight: '🌙 Overnight',
}

export default function ApprovalsPage() {
  const supabase = createClient()
  const [claims, setClaims] = useState<ClaimWithDriver[]>([])
  const [loading, setLoading] = useState(true)
  const [rejectId, setRejectId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [receiptUrls, setReceiptUrls] = useState<Record<string, string>>({})

  async function load() {
    const { data } = await supabase
      .from('allowance_claims')
      .select('*, drivers(name, phone)')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
    setClaims((data ?? []) as ClaimWithDriver[])

    // Get signed URLs for receipts
    const withReceipts = (data ?? []).filter((c: AllowanceClaim) => c.receipt_url)
    const urls: Record<string, string> = {}
    await Promise.all(
      withReceipts.map(async (c: AllowanceClaim) => {
        const { data: signed } = await supabase.storage
          .from('receipts')
          .createSignedUrl(c.receipt_url!, 3600)
        if (signed?.signedUrl) urls[c.id] = signed.signedUrl
      })
    )
    setReceiptUrls(urls)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function approve(id: string) {
    const { data: { user } } = await supabase.auth.getUser()
    await supabase
      .from('allowance_claims')
      .update({ status: 'approved', reviewed_by: user?.id, reviewed_at: new Date().toISOString() })
      .eq('id', id)
    setClaims((prev) => prev.filter((c) => c.id !== id))
  }

  async function bulkApproveMeals() {
    const { data: { user } } = await supabase.auth.getUser()
    const mealIds = claims.filter((c) => c.type === 'meal').map((c) => c.id)
    if (!mealIds.length) return
    await supabase
      .from('allowance_claims')
      .update({ status: 'approved', reviewed_by: user?.id, reviewed_at: new Date().toISOString() })
      .in('id', mealIds)
    setClaims((prev) => prev.filter((c) => c.type !== 'meal'))
  }

  async function reject(id: string) {
    const { data: { user } } = await supabase.auth.getUser()
    await supabase
      .from('allowance_claims')
      .update({
        status: 'rejected',
        rejection_reason: rejectReason || null,
        reviewed_by: user?.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', id)
    setRejectId(null)
    setRejectReason('')
    setClaims((prev) => prev.filter((c) => c.id !== id))
  }

  const mealCount = claims.filter((c) => c.type === 'meal').length

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Approvals</h1>
          <p className="text-gray-500 text-sm">{claims.length} pending</p>
        </div>
        {mealCount > 0 && (
          <button
            onClick={bulkApproveMeals}
            className="bg-green-600 text-white text-sm font-medium px-4 py-2 rounded-xl hover:bg-green-700 transition-colors"
          >
            Approve all {mealCount} meal claims
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : claims.length === 0 ? (
        <div className="text-center py-24 text-gray-400">
          <p className="text-5xl mb-4">✅</p>
          <p>All caught up — no pending claims</p>
        </div>
      ) : (
        <div className="space-y-3 max-w-2xl">
          {claims.map((c) => (
            <div key={c.id} className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-sm">{c.drivers?.name}</span>
                    <span className="text-xs text-gray-400">·</span>
                    <span className="text-xs text-gray-500">{c.date}</span>
                  </div>
                  <p className="text-sm text-gray-700">{TYPE_LABELS[c.type]}</p>
                  {c.notes && <p className="text-xs text-gray-400 mt-1">{c.notes}</p>}
                  {receiptUrls[c.id] && (
                    <a
                      href={receiptUrls[c.id]}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block mt-2"
                    >
                      <img
                        src={receiptUrls[c.id]}
                        alt="Receipt"
                        className="h-16 w-16 object-cover rounded-lg border border-gray-200"
                      />
                    </a>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold text-gray-900">RM {Number(c.amount).toFixed(2)}</p>
                  <div className="flex gap-2 mt-2">
                    <button
                      onClick={() => approve(c.id)}
                      className="px-3 py-1.5 bg-green-600 text-white text-xs font-medium rounded-lg hover:bg-green-700 transition-colors"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => setRejectId(c.id)}
                      className="px-3 py-1.5 bg-red-50 text-red-600 text-xs font-medium rounded-lg hover:bg-red-100 border border-red-200 transition-colors"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>

              {rejectId === c.id && (
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <input
                    type="text"
                    placeholder="Reason (optional)"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-red-400"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => reject(c.id)}
                      className="px-3 py-1.5 bg-red-600 text-white text-xs font-medium rounded-lg hover:bg-red-700"
                    >
                      Confirm reject
                    </button>
                    <button
                      onClick={() => setRejectId(null)}
                      className="px-3 py-1.5 text-gray-500 text-xs hover:text-gray-700"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
