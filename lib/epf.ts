// EPF contribution rates per Employment Act (Malaysia)
// Employee: 11%, Employer: 13% (wage ≤ RM5,000) or 12% (wage > RM5,000)

export function calcEPF(grossPay: number): {
  employee: number
  employer: number
} {
  const employee = Math.round(grossPay * 0.11 * 100) / 100
  const employerRate = grossPay <= 5000 ? 0.13 : 0.12
  const employer = Math.round(grossPay * employerRate * 100) / 100
  return { employee, employer }
}
