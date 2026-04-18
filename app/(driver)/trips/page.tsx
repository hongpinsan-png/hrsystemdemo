'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { format } from 'date-fns'
import type { Trip } from '@/lib/types'

export default function TripsPage() {
  const supabase = createClient()
  const today = format(new Date(), 'yyyy-MM-dd')
  const [trip, setTrip] = useState<Trip | null>(null)
  const [fuelRate, setFuelRate] = useState(0)
  const [perTripRate, setPerTripRate] = useState(0)
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState(false)

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const [{ data: tripData }, { data: driver }] = await Promise.all([
        supabase.from('trips').select('*').eq('driver_id', user.id).eq('date', today).maybeSingle(),
        supabase.from('drivers').select('fuel_rate, per_trip_rate').eq('id', user.id).single(),
      ])
      setTrip(tripData)
      setFuelRate(driver?.fuel_rate ?? 0)
      setPerTripRate(driver?.per_trip_rate ?? 0)
      setLoading(false)
    }
    load()
  }, [])

  async function addTrip() {
    setActing(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return setActing(false)

    const newCount = (trip?.trip_count ?? 0) + 1

    if (trip) {
      const { data } = await supabase
        .from('trips')
        .update({ trip_count: newCount })
        .eq('id', trip.id)
        .select()
        .single()
      setTrip(data)
    } else {
      const { data } = await supabase
        .from('trips')
        .insert({ driver_id: user.id, date: today, trip_count: 1 })
        .select()
        .single()
      setTrip(data)
    }

    // Auto-create fuel allowance claim for this trip
    if (fuelRate > 0) {
      await supabase.from('allowance_claims').insert({
        driver_id: user.id,
        date: today,
        type: 'fuel',
        amount: fuelRate,
        auto_generated: true,
        notes: `Auto: fuel trip ${newCount}`,
      })
    }
    setActing(false)
  }

  const count = trip?.trip_count ?? 0
  const tripPay = count * perTripRate
  const fuelTotal = count * fuelRate

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold mb-1">Trips</h1>
      <p className="text-gray-500 text-sm mb-8">{format(new Date(), 'EEEE, d MMM yyyy')}</p>

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : (
        <>
          <div className="bg-white rounded-2xl border border-gray-200 p-8 mb-6 flex flex-col items-center">
            <p className="text-7xl font-bold text-blue-600">{count}</p>
            <p className="text-gray-500 mt-2 text-sm">trips today</p>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-6 space-y-3">
            <Row label="Trip pay" value={`RM ${tripPay.toFixed(2)}`} />
            <Row label="Fuel allowance" value={`RM ${fuelTotal.toFixed(2)}`} />
            <div className="border-t pt-3">
              <Row label="Total today" value={`RM ${(tripPay + fuelTotal).toFixed(2)}`} bold />
            </div>
          </div>

          <button
            onClick={addTrip}
            disabled={acting}
            className="w-full py-4 bg-blue-600 text-white rounded-2xl text-lg font-semibold disabled:opacity-50 hover:bg-blue-700 active:scale-95 transition-all"
          >
            {acting ? 'Saving…' : '+ Add Trip'}
          </button>
        </>
      )}
    </div>
  )
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex justify-between items-center">
      <span className={`text-sm ${bold ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>{label}</span>
      <span className={`text-sm ${bold ? 'font-bold text-gray-900' : 'font-medium'}`}>{value}</span>
    </div>
  )
}
