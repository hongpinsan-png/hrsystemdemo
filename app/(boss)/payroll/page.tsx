'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns'
import { buildPayrollWorkbook, buildBankTransferCSV } from '@/lib/exports/csv'
import { buildEPFFile } from '@/lib/exports/epf-file'
import { computePayroll } from '@/lib/payroll'
import * as XLSX from 'xlsx'
import type { Driver, PayrollRecord, PayrollPeriod } from '@/lib/types'

type FullRecord = PayrollRecord & { drivers: Driver }

export default function PayrollPage() {
  const supabase = createClient()
  const [month, setMonth] = useState(format(new Date(), 'yyyy-MM'))
  const [period, setPeriod] = useState<PayrollPeriod | null>(null)
  const [records, setRecords] = useState<FullRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [locking, setLocking] = useState(false)
  const [computing, setComputing] = useState(false)

  async function load() {
    setLoading(true)
    const { data: p } = await supabase
      .from('payroll_periods')
      .select('*')
      .eq('month', month)
      .maybeSingle()
    setPeriod(p)

    if (p) {
      const { data } = await supabase
        .from('payroll_records')
        .select('*, drivers(*)')
        .eq('period_id', p.id)
        .order('drivers(name)')
      setRecords((data ?? []) as FullRecord[])
    } else {
      setRecords([])
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [month])

  async function computeAndPreview() {
    setComputing(true)
    const monthStart = `${month}-01`
    const monthEnd = format(endOfMonth(new Date(`${month}-01`)), 'yyyy-MM-dd')

    const [{ data: drivers }, { data: attendances }, { data: trips }, { data: claims }] =
      await Promise.all([
        supabase.from('drivers').select('*').eq('role', 'driver').eq('active', true),
        supabase.from('attendance').select('*').gte('date', monthStart).lte('date', monthEnd),
        supabase.from('trips').select('*').gte('date', monthStart).lte('date', monthEnd),
        supabase.from('allowance_claims').select('*').gte('date', monthStart).lte('date', monthEnd).eq('status', 'approved'),
      ])

    const computed = (drivers ?? []).map((driver: Driver) => {
      const driverAttendance = (attendances ?? []).filter((a: { driver_id: string }) => a.driver_id === driver.id)
      const driverTrips = (trips ?? []).filter((t: { driver_id: string }) => t.driver_id === driver.id)
      const driverClaims = (claims ?? []).filter((c: { driver_id: string }) => c.driver_id === driver.id)
      const result = computePayroll({ driver, attendances: driverAttendance, trips: driverTrips, claims: driverClaims, month })
      return { ...result, drivers: driver } as FullRecord
    })

    setRecords(computed)
    setComputing(false)
  }

  async function lockMonth() {
    if (!confirm(`Lock ${month}? No further claim submissions will be counted for this period.`)) return
    setLocking(true)
    const { data: { user } } = await supabase.auth.getUser()

    // Upsert period
    const { data: p } = await supabase
      .from('payroll_periods')
      .upsert({ month, status: 'locked', locked_at: new Date().toISOString(), locked_by: user?.id }, { onConflict: 'month' })
      .select()
      .single()

    if (!p) { setLocking(false); return }

    const monthStart = `${month}-01`
    const monthEnd = format(endOfMonth(new Date(`${month}-01`)), 'yyyy-MM-dd')

    const [{ data: drivers }, { data: attendances }, { data: trips }, { data: claims }] =
      await Promise.all([
        supabase.from('drivers').select('*').eq('role', 'driver').eq('active', true),
        supabase.from('attendance').select('*').gte('date', monthStart).lte('date', monthEnd),
        supabase.from('trips').select('*').gte('date', monthStart).lte('date', monthEnd),
        supabase.from('allowance_claims').select('*').gte('date', monthStart).lte('date', monthEnd).eq('status', 'approved'),
      ])

    const recordsToInsert = (drivers ?? []).map((driver: Driver) => {
      const result = computePayroll({
        driver,
        attendances: (attendances ?? []).filter((a: { driver_id: string }) => a.driver_id === driver.id),
        trips: (trips ?? []).filter((t: { driver_id: string }) => t.driver_id === driver.id),
        claims: (claims ?? []).filter((c: { driver_id: string }) => c.driver_id === driver.id),
        month,
      })
      return { ...result, period_id: p.id }
    })

    await supabase.from('payroll_records').upsert(recordsToInsert, { onConflict: 'driver_id,period_id' })
    setLocking(false)
    load()
  }

  function downloadCSV() {
    const wb = buildPayrollWorkbook(records as (FullRecord & { drivers: Driver })[], month)
    XLSX.writeFile(wb, `payroll-${month}.xlsx`)
  }

  function downloadBank() {
    const csv = buildBankTransferCSV(records as (FullRecord & { drivers: Driver })[])
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `bank-transfer-${month}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  function downloadEPF() {
    const txt = buildEPFFile(records as (FullRecord & { drivers: Driver })[], month)
    const blob = new Blob([txt], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `epf-${month}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  const totalNet = records.reduce((s, r) => s + Number(r.net_pay), 0)
  const totalGross = records.reduce((s, r) => s + Number(r.gross_pay), 0)
  const isLocked = period?.status === 'locked'

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold">Payroll</h1>
          <p className="text-gray-500 text-sm">Monthly payroll summary</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {!isLocked && (
            <button
              onClick={computeAndPreview}
              disabled={computing}
              className="px-4 py-2 text-sm font-medium border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors"
            >
              {computing ? 'Computing…' : 'Preview'}
            </button>
          )}
          {records.length > 0 && (
            <div className="flex gap-2">
              <button onClick={downloadCSV} className="px-3 py-2 text-sm border border-gray-300 rounded-xl hover:bg-gray-50">
                ↓ Excel
              </button>
              <button onClick={downloadBank} className="px-3 py-2 text-sm border border-gray-300 rounded-xl hover:bg-gray-50">
                ↓ Bank CSV
              </button>
              <button onClick={downloadEPF} className="px-3 py-2 text-sm border border-gray-300 rounded-xl hover:bg-gray-50">
                ↓ EPF
              </button>
            </div>
          )}
          {!isLocked && records.length > 0 && (
            <button
              onClick={lockMonth}
              disabled={locking}
              className="px-4 py-2 text-sm font-medium bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors disabled:opacity-50"
            >
              {locking ? 'Locking…' : '🔒 Lock Month'}
            </button>
          )}
          {isLocked && (
            <span className="text-sm text-gray-500 bg-gray-100 px-3 py-2 rounded-xl">
              🔒 Locked {period.locked_at ? format(new Date(period.locked_at), 'd MMM') : ''}
            </span>
          )}
        </div>
      </div>

      {records.length > 0 && (
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-xs text-gray-500">Drivers</p>
            <p className="text-2xl font-bold">{records.length}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-xs text-gray-500">Total gross</p>
            <p className="text-2xl font-bold">RM {totalGross.toFixed(2)}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-xs text-gray-500">Total net payout</p>
            <p className="text-2xl font-bold text-blue-700">RM {totalNet.toFixed(2)}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : records.length === 0 ? (
        <div className="text-center py-24 text-gray-400">
          <p className="text-4xl mb-3">📊</p>
          <p>Click Preview to compute payroll for {month}</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <Th>Driver</Th>
                <Th>Days</Th>
                <Th>Trips</Th>
                <Th>Base</Th>
                <Th>Trip Pay</Th>
                <Th>Meal</Th>
                <Th>Fuel</Th>
                <Th>Toll</Th>
                <Th>O/Night</Th>
                <Th>Gross</Th>
                <Th>EPF EE</Th>
                <Th>EPF ER</Th>
                <Th>SOCSO EE</Th>
                <Th>SOCSO ER</Th>
                <Th>Net Pay</Th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.driver_id ?? r.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <Td><span className="font-medium">{r.drivers?.name}</span></Td>
                  <Td>{r.days_worked}</Td>
                  <Td>{r.trips_count}</Td>
                  <Money value={r.base_salary} />
                  <Money value={r.trip_pay} />
                  <Money value={r.meal_total} />
                  <Money value={r.fuel_total} />
                  <Money value={r.toll_total} />
                  <Money value={r.overnight_total} />
                  <Money value={r.gross_pay} bold />
                  <Money value={r.employee_epf} neg />
                  <Money value={r.employer_epf} />
                  <Money value={r.employee_socso} neg />
                  <Money value={r.employer_socso} />
                  <Money value={r.net_pay} bold blue />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="text-left px-3 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">{children}</th>
}
function Td({ children }: { children: React.ReactNode }) {
  return <td className="px-3 py-3 text-gray-700">{children}</td>
}
function Money({ value, bold, neg, blue }: { value: number | string; bold?: boolean; neg?: boolean; blue?: boolean }) {
  const n = Number(value)
  return (
    <td className={`px-3 py-3 text-right ${bold ? 'font-semibold' : ''} ${neg ? 'text-red-500' : ''} ${blue ? 'text-blue-700' : 'text-gray-700'}`}>
      {neg ? '−' : ''}RM {Math.abs(n).toFixed(2)}
    </td>
  )
}
