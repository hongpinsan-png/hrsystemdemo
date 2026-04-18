import type { PayrollRecord, Driver } from '../types'

// Generates a simplified KWSP Borang A text format
export function buildEPFFile(
  records: (PayrollRecord & { drivers: Driver })[],
  month: string
): string {
  const [year, mon] = month.split('-')
  const lines: string[] = []
  lines.push(`KWSP BORANG A - ${mon}/${year}`)
  lines.push(
    'No,EPF No,Name,Gross Pay,Employee Contribution,Employer Contribution,Total'
  )

  records.forEach((r, i) => {
    const total = r.employee_epf + r.employer_epf
    lines.push(
      [
        i + 1,
        r.drivers.epf_no ?? '',
        r.drivers.name,
        r.gross_pay.toFixed(2),
        r.employee_epf.toFixed(2),
        r.employer_epf.toFixed(2),
        total.toFixed(2),
      ].join(',')
    )
  })

  const totEE = records.reduce((s, r) => s + r.employee_epf, 0)
  const totER = records.reduce((s, r) => s + r.employer_epf, 0)
  lines.push(`,,TOTAL,,${totEE.toFixed(2)},${totER.toFixed(2)},${(totEE + totER).toFixed(2)}`)
  return lines.join('\n')
}
