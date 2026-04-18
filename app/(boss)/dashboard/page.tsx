'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { format } from 'date-fns'
import type { Attendance, Driver } from '@/lib/types'

type Row = Attendance & { drivers: Driver }

export default function DashboardPage() {
  const supabase = createClient()
  const today = format(new Date(), 'yyyy-MM-dd')
  const [rows, setRows] = useState<Row[]>([])
  const [allDrivers, setAllDrivers] = useState<Driver[]>([])
  const [pendingCount, setPendingCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<string | null>(null)
  const [editTime, setEditTime] = useState('')

  async function load() {
    const [{ data: attendance }, { data: drivers }, { data: claims }] = await Promise.all([
      supabase.from('attendance').select('*, drivers(*)').eq('date', today),
      supabase.from('drivers').select('*').eq('role', 'driver').eq('active', true),
      supabase.from('allowance_claims').select('id').eq('status', 'pending'),
    ])
    setRows((attendance ?? []) as Row[])
    setAllDrivers((drivers ?? []) as Driver[])
    setPendingCount(claims?.length ?? 0)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function saveClockOut(attendanceId: string) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user || !editTime) return
    const date = new Date(`${today}T${editTime}:00`)
    await supabase
      .from('attendance')
      .update({
        clock_out_time: date.toISOString(),
        corrected_by: user.id,
        notes: 'Manually corrected by boss',
      })
      .eq('id', attendanceId)
    setEditing(null)
    setEditTime('')
    load()
  }

  const clockedInIds = new Set(rows.filter((r) => r.clock_in_time).map((r) => r.driver_id))
  const notClockedIn = allDrivers.filter((d) => !clockedInIds.has(d.id))

  function gpsLabel(lat: number | null): string {
    return lat ? '📍 On-site' : '—'
  }

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-1">Dashboard</h1>
      <p className="text-gray-500 text-sm mb-6">{format(new Date(), 'EEEE, d MMM yyyy')}</p>

      {/* Stat cards */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        <StatCard label="Clocked In" value={clockedInIds.size} of={allDrivers.length} color="green" />
        <StatCard label="Not Yet In" value={notClockedIn.length} of={allDrivers.length} color="gray" />
        <StatCard label="Pending Approvals" value={pendingCount} href="/approvals" color="yellow" />
      </div>

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <Th>Driver</Th>
                <Th>Clock In</Th>
                <Th>Location</Th>
                <Th>Clock Out</Th>
                <Th>Hours</Th>
                <Th>Action</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const missingOut = r.clock_in_time && !r.clock_out_time
                return (
                  <tr key={r.id} className={`border-b border-gray-100 ${missingOut ? 'bg-amber-50' : ''}`}>
                    <Td>{r.drivers?.name ?? '—'}</Td>
                    <Td>{r.clock_in_time ? format(new Date(r.clock_in_time), 'h:mm a') : '—'}</Td>
                    <Td>{gpsLabel(r.clock_in_lat)}</Td>
                    <Td>
                      {r.clock_out_time
                        ? format(new Date(r.clock_out_time), 'h:mm a')
                        : missingOut
                        ? <span className="text-amber-600 font-medium">Missing</span>
                        : '—'}
                    </Td>
                    <Td>{calcHours(r)}</Td>
                    <Td>
                      {missingOut && editing !== r.id && (
                        <button
                          onClick={() => { setEditing(r.id); setEditTime('17:00') }}
                          className="text-blue-600 text-xs hover:underline"
                        >
                          Fix clock-out
                        </button>
                      )}
                      {editing === r.id && (
                        <div className="flex items-center gap-2">
                          <input
                            type="time"
                            value={editTime}
                            onChange={(e) => setEditTime(e.target.value)}
                            className="border rounded px-1 py-0.5 text-xs"
                          />
                          <button
                            onClick={() => saveClockOut(r.id)}
                            className="text-green-600 text-xs hover:underline"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditing(null)}
                            className="text-gray-400 text-xs hover:underline"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </Td>
                  </tr>
                )
              })}
              {notClockedIn.map((d) => (
                <tr key={d.id} className="border-b border-gray-100 opacity-50">
                  <Td>{d.name}</Td>
                  <Td>—</Td>
                  <Td>—</Td>
                  <Td>—</Td>
                  <Td>—</Td>
                  <Td>—</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function calcHours(r: Attendance): string {
  if (!r.clock_in_time) return '—'
  const end = r.clock_out_time ? new Date(r.clock_out_time) : new Date()
  const ms = end.getTime() - new Date(r.clock_in_time).getTime()
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  return `${h}h ${m}m`
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">{children}</th>
}

function Td({ children }: { children: React.ReactNode }) {
  return <td className="px-4 py-3 text-gray-700">{children}</td>
}

function StatCard({
  label,
  value,
  of: total,
  color,
  href,
}: {
  label: string
  value: number
  of?: number
  color: 'green' | 'gray' | 'yellow'
  href?: string
}) {
  const colors = {
    green: 'text-green-600',
    gray: 'text-gray-600',
    yellow: 'text-yellow-600',
  }
  const content = (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <p className="text-xs text-gray-500 font-medium">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${colors[color]}`}>{value}</p>
      {total !== undefined && (
        <p className="text-xs text-gray-400 mt-0.5">of {total} drivers</p>
      )}
    </div>
  )
  if (href) return <a href={href}>{content}</a>
  return content
}
