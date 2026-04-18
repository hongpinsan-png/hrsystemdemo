'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { format } from 'date-fns'
import type { Attendance } from '@/lib/types'

export default function ClockPage() {
  const supabase = createClient()
  const [attendance, setAttendance] = useState<Attendance | null>(null)
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState(false)
  const [error, setError] = useState('')
  const today = format(new Date(), 'yyyy-MM-dd')

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase
        .from('attendance')
        .select('*')
        .eq('driver_id', user.id)
        .eq('date', today)
        .maybeSingle()
      setAttendance(data)
      setLoading(false)
    }
    load()
  }, [])

  async function getLocation(): Promise<{ lat: number; lng: number }> {
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => reject(err),
        { timeout: 10000 }
      )
    })
  }

  async function clockIn() {
    setError('')
    setActing(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not logged in')
      const { lat, lng } = await getLocation()
      const now = new Date().toISOString()

      const { data, error: err } = await supabase
        .from('attendance')
        .insert({
          driver_id: user.id,
          date: today,
          clock_in_time: now,
          clock_in_lat: lat,
          clock_in_lng: lng,
        })
        .select()
        .single()

      if (err) throw err
      setAttendance(data)

      // Auto-create meal allowance claim
      const { data: driver } = await supabase
        .from('drivers')
        .select('meal_rate')
        .eq('id', user.id)
        .single()

      if (driver && driver.meal_rate > 0) {
        await supabase.from('allowance_claims').insert({
          driver_id: user.id,
          date: today,
          type: 'meal',
          amount: driver.meal_rate,
          auto_generated: true,
          notes: 'Auto: daily meal allowance',
        })
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to clock in')
    }
    setActing(false)
  }

  async function clockOut() {
    setError('')
    setActing(true)
    try {
      if (!attendance) throw new Error('No active shift')
      const { lat, lng } = await getLocation()
      const now = new Date().toISOString()

      const { data, error: err } = await supabase
        .from('attendance')
        .update({ clock_out_time: now, clock_out_lat: lat, clock_out_lng: lng })
        .eq('id', attendance.id)
        .select()
        .single()

      if (err) throw err
      setAttendance(data)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to clock out')
    }
    setActing(false)
  }

  function hoursWorked(): string {
    if (!attendance?.clock_in_time) return '—'
    const end = attendance.clock_out_time ? new Date(attendance.clock_out_time) : new Date()
    const ms = end.getTime() - new Date(attendance.clock_in_time).getTime()
    const h = Math.floor(ms / 3600000)
    const m = Math.floor((ms % 3600000) / 60000)
    return `${h}h ${m}m`
  }

  const isClockedIn = !!attendance?.clock_in_time && !attendance?.clock_out_time
  const isDone = !!attendance?.clock_out_time

  return (
    <div className="p-6">
      <h1 className="text-xl font-bold mb-1">Today</h1>
      <p className="text-gray-500 text-sm mb-8">{format(new Date(), 'EEEE, d MMM yyyy')}</p>

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : (
        <>
          <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-6 space-y-4">
            <StatusRow label="Status" value={
              isDone ? '✅ Shift complete' :
              isClockedIn ? '🟢 Clocked in' :
              '⚪ Not clocked in'
            } />
            {attendance?.clock_in_time && (
              <StatusRow
                label="Clock in"
                value={format(new Date(attendance.clock_in_time), 'h:mm a')}
              />
            )}
            {attendance?.clock_out_time && (
              <StatusRow
                label="Clock out"
                value={format(new Date(attendance.clock_out_time), 'h:mm a')}
              />
            )}
            <StatusRow label="Hours worked" value={hoursWorked()} />
          </div>

          {error && (
            <p className="text-red-500 text-sm mb-4 bg-red-50 rounded-lg p-3">{error}</p>
          )}

          {!isClockedIn && !isDone && (
            <button
              onClick={clockIn}
              disabled={acting}
              className="w-full py-4 bg-blue-600 text-white rounded-2xl text-lg font-semibold disabled:opacity-50 hover:bg-blue-700 active:scale-95 transition-all"
            >
              {acting ? 'Getting location…' : '👆 Clock In'}
            </button>
          )}

          {isClockedIn && (
            <button
              onClick={clockOut}
              disabled={acting}
              className="w-full py-4 bg-gray-800 text-white rounded-2xl text-lg font-semibold disabled:opacity-50 hover:bg-gray-900 active:scale-95 transition-all"
            >
              {acting ? 'Getting location…' : '✋ Clock Out'}
            </button>
          )}

          {isDone && (
            <p className="text-center text-gray-500 text-sm">
              Shift recorded. See you tomorrow!
            </p>
          )}
        </>
      )}
    </div>
  )
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-sm text-gray-500">{label}</span>
      <span className="text-sm font-medium">{value}</span>
    </div>
  )
}
