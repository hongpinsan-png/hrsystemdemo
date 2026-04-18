import * as XLSX from 'xlsx'
import type { PayrollRecord, Driver } from '../types'

export function buildPayrollWorkbook(
  records: (PayrollRecord & { drivers: Driver })[],
  month: string
): XLSX.WorkBook {
  const rows = records.map((r) => ({
    Name: r.drivers.name,
    Phone: r.drivers.phone,
    'Days Worked': r.days_worked,
    Trips: r.trips_count,
    'Base Salary (RM)': r.base_salary,
    'Trip Pay (RM)': r.trip_pay,
    'Meal (RM)': r.meal_total,
    'Fuel (RM)': r.fuel_total,
    'Toll/Parking (RM)': r.toll_total,
    'Overnight (RM)': r.overnight_total,
    'Gross Pay (RM)': r.gross_pay,
    'Employee EPF (RM)': r.employee_epf,
    'Employer EPF (RM)': r.employer_epf,
    'Employee SOCSO (RM)': r.employee_socso,
    'Employer SOCSO (RM)': r.employer_socso,
    'Net Pay (RM)': r.net_pay,
  }))

  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, `Payroll ${month}`)
  return wb
}

export function buildBankTransferCSV(
  records: (PayrollRecord & { drivers: Driver })[]
): string {
  const header = 'Account Number,Account Name,Bank Code,Amount'
  const lines = records.map(
    (r) =>
      `${r.drivers.bank_account ?? ''},${r.drivers.name},${r.drivers.bank_code ?? ''},${r.net_pay.toFixed(2)}`
  )
  return [header, ...lines].join('\n')
}
