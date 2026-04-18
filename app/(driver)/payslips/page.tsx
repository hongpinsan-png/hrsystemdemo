'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { format, subMonths } from 'date-fns'
import type { PayrollRecord, PayrollPeriod } from '@/lib/types'

type RecordWithPeriod = PayrollRecord & { payroll_periods: PayrollPeriod }

export default function PayslipsPage() {
  const supabase = createClient()
  const [current, setCurrent] = useState<Partial<PayrollRecord> | null>(null)
  const [past, setPast] = useState<RecordWithPeriod[]>([])
  const [loading, setLoading] = useState(true)
  const thisMonth = format(new Date(), 'yyyy-MM')

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      // Running estimate for current open month
      const [{ data: claims }, { data: trips }, { data: attendances }, { data: driver }] =
        await Promise.all([
          supabase.from('allowance_claims').select('*').eq('driver_id', user.id)
            .gte('date', `${thisMonth}-01`).lte('date', `${thisMonth}-31`).eq('status', 'approved'),
          supabase.from('trips').select('*').eq('driver_id', user.id)
            .gte('date', `${thisMonth}-01`).lte('date', `${thisMonth}-31`),
          supabase.from('attendance').select('*').eq('driver_id', user.id)
            .gte('date', `${thisMonth}-01`).lte('date', `${thisMonth}-31`),
          supabase.from('drivers').select('*').eq('id', user.id).single(),
        ])

      if (driver) {
        const tripCount = (trips ?? []).reduce((s: number, t: { trip_count: number }) => s + t.trip_count, 0)
        const trip_pay = tripCount * driver.per_trip_rate
        const meal_total = (claims ?? []).filter((c: { type: string }) => c.type === 'meal').reduce((s: number, c: { amount: number }) => s + Number(c.amount), 0)
        const fuel_total = (claims ?? []).filter((c: { type: string }) => c.type === 'fuel').reduce((s: number, c: { amount: number }) => s + Number(c.amount), 0)
        const toll_total = (claims ?? []).filter((c: { type: string }) => c.type === 'toll' || c.type === 'parking').reduce((s: number, c: { amount: number }) => s + Number(c.amount), 0)
        const overnight_total = (claims ?? []).filter((c: { type: string }) => c.type === 'overnight').reduce((s: number, c: { amount: number }) => s + Number(c.amount), 0)
        const gross = driver.base_salary + trip_pay + meal_total + fuel_total + toll_total + overnight_total
        const epf = Math.round(gross * 0.11 * 100) / 100
        const socso = Math.round(Math.min(gross, 4000) * 0.005 * 100) / 100
        setCurrent({
          days_worked: (attendances ?? []).filter((a: { clock_in_time: string | null }) => a.clock_in_time).length,
          trips_count: tripCount,
          base_salary: driver.base_salary,
          trip_pay,
          meal_total,
          fuel_total,
          toll_total,
          overnight_total,
          gross_pay: gross,
          employee_epf: epf,
          net_pay: gross - epf - socso,
        })
      }

      // Locked past payslips
      const { data: records } = await supabase
        .from('payroll_records')
        .select('*, payroll_periods(*)')
        .eq('driver_id', user.id)
        .order('created_at', { ascending: false })
        .limit(12)
      setPast((records ?? []) as RecordWithPeriod[])
      setLoading(false)
    }
    load()
  }, [])

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold mb-1">My Pay</h1>
      <p className="text-gray-500 text-sm mb-6">{format(new Date(), 'MMMM yyyy')} estimate</p>

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : (
        <>
          {current && (
            <div className="bg-blue-600 text-white rounded-2xl p-6 mb-6">
              <p className="text-sm opacity-80 mb-1">Estimated net pay</p>
              <p className="text-4xl font-bold">RM {(current.net_pay ?? 0).toFixed(2)}</p>
              <div className="mt-4 space-y-1 text-sm opacity-90">
                <LineItem label="Base salary" value={current.base_salary ?? 0} />
                <LineItem label={`Trip pay (${current.trips_count} trips)`} value={current.trip_pay ?? 0} />
                <LineItem label="Meal allowance" value={current.meal_total ?? 0} />
                <LineItem label="Fuel allowance" value={current.fuel_total ?? 0} />
                <LineItem label="Toll/Parking" value={current.toll_total ?? 0} />
                <LineItem label="Overnight" value={current.overnight_total ?? 0} />
                <div className="border-t border-white/30 pt-1 mt-1">
                  <LineItem label="Gross pay" value={current.gross_pay ?? 0} />
                  <LineItem label="EPF (employee 11%)" value={-(current.employee_epf ?? 0)} />
                </div>
              </div>
            </div>
          )}

          {past.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-gray-700 mb-3">Past payslips</h2>
              <div className="space-y-2">
                {past.map((r) => (
                  <div key={r.id} className="bg-white rounded-xl border border-gray-200 p-4 flex justify-between items-center">
                    <div>
                      <p className="text-sm font-medium">{r.payroll_periods.month}</p>
                      <p className="text-xs text-gray-400">{r.days_worked} days · {r.trips_count} trips</p>
                    </div>
                    <p className="text-sm font-bold">RM {Number(r.net_pay).toFixed(2)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function LineItem({ label, value }: { label: string; value: number }) {
  const isNeg = value < 0
  return (
    <div className="flex justify-between">
      <span>{label}</span>
      <span className={isNeg ? 'text-red-200' : ''}>
        {isNeg ? '−' : ''}RM {Math.abs(value).toFixed(2)}
      </span>
    </div>
  )
}
