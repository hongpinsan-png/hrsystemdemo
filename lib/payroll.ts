import { calcEPF } from './epf'
import { calcSOCSO } from './socso'
import type { Driver, Attendance, Trip, AllowanceClaim } from './types'

export interface PayrollInput {
  driver: Driver
  attendances: Attendance[]
  trips: Trip[]
  claims: AllowanceClaim[]
  month: string
}

export interface PayrollComputed {
  driver_id: string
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
}

export function computePayroll(input: PayrollInput): PayrollComputed {
  const { driver, attendances, trips, claims } = input

  const days_worked = attendances.filter((a) => a.clock_in_time).length
  const trips_count = trips.reduce((s, t) => s + t.trip_count, 0)

  const approved = claims.filter((c) => c.status === 'approved')
  const meal_total = approved
    .filter((c) => c.type === 'meal')
    .reduce((s, c) => s + c.amount, 0)
  const fuel_total = approved
    .filter((c) => c.type === 'fuel')
    .reduce((s, c) => s + c.amount, 0)
  const toll_total = approved
    .filter((c) => c.type === 'toll' || c.type === 'parking')
    .reduce((s, c) => s + c.amount, 0)
  const overnight_total = approved
    .filter((c) => c.type === 'overnight')
    .reduce((s, c) => s + c.amount, 0)

  const trip_pay = trips_count * driver.per_trip_rate
  const gross_pay =
    driver.base_salary +
    trip_pay +
    meal_total +
    fuel_total +
    toll_total +
    overnight_total

  const { employee: employee_epf, employer: employer_epf } = calcEPF(gross_pay)
  const { employee: employee_socso, employer: employer_socso } =
    calcSOCSO(gross_pay)

  const net_pay = gross_pay - employee_epf - employee_socso

  return {
    driver_id: driver.id,
    days_worked,
    trips_count,
    base_salary: driver.base_salary,
    trip_pay,
    meal_total,
    fuel_total,
    toll_total,
    overnight_total,
    gross_pay,
    employee_epf,
    employer_epf,
    employee_socso,
    employer_socso,
    net_pay,
  }
}
