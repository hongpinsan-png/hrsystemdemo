export type Role = 'driver' | 'boss'

export interface Driver {
  id: string
  name: string
  phone: string
  email: string | null
  role: Role
  base_salary: number
  per_trip_rate: number
  meal_rate: number
  fuel_rate: number
  overnight_rate: number
  toll_cap: number
  epf_no: string | null
  socso_no: string | null
  bank_account: string | null
  bank_code: string | null
  active: boolean
}

export interface Attendance {
  id: string
  driver_id: string
  date: string
  clock_in_time: string | null
  clock_in_lat: number | null
  clock_in_lng: number | null
  clock_out_time: string | null
  clock_out_lat: number | null
  clock_out_lng: number | null
  corrected_by: string | null
  notes: string | null
}

export interface Trip {
  id: string
  driver_id: string
  date: string
  trip_count: number
}

export type AllowanceType = 'meal' | 'fuel' | 'toll' | 'parking' | 'overnight'
export type AllowanceStatus = 'pending' | 'approved' | 'rejected'

export interface AllowanceClaim {
  id: string
  driver_id: string
  date: string
  type: AllowanceType
  amount: number
  notes: string | null
  receipt_url: string | null
  status: AllowanceStatus
  rejection_reason: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  auto_generated: boolean
  drivers?: { name: string; phone: string }
}

export interface PayrollPeriod {
  id: string
  month: string
  status: 'open' | 'locked'
  locked_at: string | null
  locked_by: string | null
}

export interface PayrollRecord {
  id: string
  driver_id: string
  period_id: string
  days_worked: number
  trips_count: number
  base_salary: number
  trip_pay: number
  meal_total: number
  fuel_total: number
  toll_total: number
  overnight_total: number
  gross_pay: number
  employee_epf: number
  employer_epf: number
  employee_socso: number
  employer_socso: number
  net_pay: number
  drivers?: Driver
}
