'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Driver } from '@/lib/types'

const BANK_CODES = [
  { code: 'MBBEMYKL', name: 'Maybank' },
  { code: 'CIBBMYKL', name: 'CIMB' },
  { code: 'HLBBMYKL', name: 'Hong Leong' },
  { code: 'PBBEYMKL', name: 'Public Bank' },
  { code: 'RHBBMYKL', name: 'RHB' },
  { code: 'BIMBMYKL', name: 'Bank Islam' },
  { code: 'AFBQMYKL', name: 'Affin Bank' },
  { code: 'AGOBMYKL', name: 'Agrobank' },
]

const emptyForm = {
  name: '', phone: '', email: '',
  base_salary: '', per_trip_rate: '', meal_rate: '', fuel_rate: '', overnight_rate: '', toll_cap: '',
  epf_no: '', socso_no: '', bank_account: '', bank_code: 'MBBEMYKL',
}

export default function DriversPage() {
  const supabase = createClient()
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [loading, setLoading] = useState(true)
  const [showDrawer, setShowDrawer] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editId, setEditId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    const { data } = await supabase
      .from('drivers')
      .select('*')
      .eq('role', 'driver')
      .order('name')
    setDrivers((data ?? []) as Driver[])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  function openAdd() {
    setEditId(null)
    setForm(emptyForm)
    setError('')
    setShowDrawer(true)
  }

  function openEdit(d: Driver) {
    setEditId(d.id)
    setForm({
      name: d.name, phone: d.phone, email: d.email ?? '',
      base_salary: String(d.base_salary), per_trip_rate: String(d.per_trip_rate),
      meal_rate: String(d.meal_rate), fuel_rate: String(d.fuel_rate),
      overnight_rate: String(d.overnight_rate), toll_cap: String(d.toll_cap),
      epf_no: d.epf_no ?? '', socso_no: d.socso_no ?? '',
      bank_account: d.bank_account ?? '', bank_code: d.bank_code ?? 'MBBEMYKL',
    })
    setError('')
    setShowDrawer(true)
  }

  async function save() {
    setError('')
    setSaving(true)
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim() || null,
      base_salary: Number(form.base_salary),
      per_trip_rate: Number(form.per_trip_rate),
      meal_rate: Number(form.meal_rate),
      fuel_rate: Number(form.fuel_rate),
      overnight_rate: Number(form.overnight_rate),
      toll_cap: Number(form.toll_cap),
      epf_no: form.epf_no.trim() || null,
      socso_no: form.socso_no.trim() || null,
      bank_account: form.bank_account.trim() || null,
      bank_code: form.bank_code || null,
    }

    if (editId) {
      const { error: err } = await supabase.from('drivers').update(payload).eq('id', editId)
      if (err) { setError(err.message); setSaving(false); return }
    } else {
      // For new drivers, create auth user then profile via admin route
      const { error: err } = await supabase.from('drivers').upsert({ ...payload, role: 'driver' }, { onConflict: 'phone' })
      if (err) { setError(err.message); setSaving(false); return }
    }

    setSaving(false)
    setShowDrawer(false)
    load()
  }

  async function deactivate(id: string) {
    if (!confirm('Deactivate this driver? They will be excluded from future payroll.')) return
    await supabase.from('drivers').update({ active: false }).eq('id', id)
    load()
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Drivers</h1>
          <p className="text-gray-500 text-sm">{drivers.filter((d) => d.active).length} active</p>
        </div>
        <button
          onClick={openAdd}
          className="bg-blue-600 text-white text-sm font-medium px-4 py-2 rounded-xl hover:bg-blue-700 transition-colors"
        >
          + Add Driver
        </button>
      </div>

      {loading ? (
        <div className="text-gray-400 text-sm">Loading…</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <Th>Name</Th>
                <Th>Phone</Th>
                <Th>Base (RM)</Th>
                <Th>Per Trip (RM)</Th>
                <Th>Meal (RM)</Th>
                <Th>Bank</Th>
                <Th>Status</Th>
                <Th>{''}</Th>
              </tr>
            </thead>
            <tbody>
              {drivers.map((d) => (
                <tr key={d.id} className={`border-b border-gray-100 ${!d.active ? 'opacity-40' : ''}`}>
                  <Td><span className="font-medium">{d.name}</span></Td>
                  <Td>{d.phone}</Td>
                  <Td>{Number(d.base_salary).toFixed(2)}</Td>
                  <Td>{Number(d.per_trip_rate).toFixed(2)}</Td>
                  <Td>{Number(d.meal_rate).toFixed(2)}</Td>
                  <Td>{d.bank_code ?? '—'}</Td>
                  <Td>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${d.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {d.active ? 'Active' : 'Inactive'}
                    </span>
                  </Td>
                  <Td>
                    <div className="flex gap-3">
                      <button onClick={() => openEdit(d)} className="text-blue-600 hover:underline text-xs">Edit</button>
                      {d.active && (
                        <button onClick={() => deactivate(d.id)} className="text-red-400 hover:underline text-xs">Deactivate</button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Drawer */}
      {showDrawer && (
        <div className="fixed inset-0 bg-black/40 z-50 flex justify-end">
          <div className="w-full max-w-md bg-white h-full overflow-y-auto shadow-xl">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-semibold">{editId ? 'Edit Driver' : 'Add Driver'}</h2>
              <button onClick={() => setShowDrawer(false)} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
            </div>
            <div className="p-6 space-y-4">
              <Field label="Full name *" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
              <Field label="Phone (e.g. 0112345678) *" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} type="tel" />
              <Field label="Email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} type="email" />
              <div className="border-t pt-4">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Pay rates (RM)</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Base salary / month" value={form.base_salary} onChange={(v) => setForm({ ...form, base_salary: v })} type="number" />
                  <Field label="Per trip rate" value={form.per_trip_rate} onChange={(v) => setForm({ ...form, per_trip_rate: v })} type="number" />
                  <Field label="Meal rate / day" value={form.meal_rate} onChange={(v) => setForm({ ...form, meal_rate: v })} type="number" />
                  <Field label="Fuel rate / trip" value={form.fuel_rate} onChange={(v) => setForm({ ...form, fuel_rate: v })} type="number" />
                  <Field label="Overnight rate / night" value={form.overnight_rate} onChange={(v) => setForm({ ...form, overnight_rate: v })} type="number" />
                  <Field label="Toll+parking cap / month" value={form.toll_cap} onChange={(v) => setForm({ ...form, toll_cap: v })} type="number" />
                </div>
              </div>
              <div className="border-t pt-4">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Statutory & Banking</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="EPF number" value={form.epf_no} onChange={(v) => setForm({ ...form, epf_no: v })} />
                  <Field label="SOCSO number" value={form.socso_no} onChange={(v) => setForm({ ...form, socso_no: v })} />
                  <Field label="Bank account" value={form.bank_account} onChange={(v) => setForm({ ...form, bank_account: v })} />
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Bank</label>
                    <select
                      value={form.bank_code}
                      onChange={(e) => setForm({ ...form, bank_code: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {BANK_CODES.map((b) => (
                        <option key={b.code} value={b.code}>{b.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              {error && <p className="text-red-500 text-sm">{error}</p>}
              <button
                onClick={save}
                disabled={saving || !form.name || !form.phone}
                className="w-full py-3 bg-blue-600 text-white rounded-xl text-sm font-medium disabled:opacity-50 hover:bg-blue-700 transition-colors"
              >
                {saving ? 'Saving…' : editId ? 'Save Changes' : 'Add Driver'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">{children}</th>
}
function Td({ children }: { children: React.ReactNode }) {
  return <td className="px-4 py-3 text-gray-700">{children}</td>
}
function Field({
  label, value, onChange, type = 'text',
}: {
  label: string; value: string; onChange: (v: string) => void; type?: string
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-700 mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    </div>
  )
}
