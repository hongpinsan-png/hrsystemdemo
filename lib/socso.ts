// SOCSO First Category (Employment Injury + Invalidity Scheme)
// Insurable wage capped at RM4,000/month
// Rates: Employee 0.5%, Employer 1.75%

export function calcSOCSO(grossPay: number): {
  employee: number
  employer: number
} {
  const insurable = Math.min(grossPay, 4000)
  const employee = Math.round(insurable * 0.005 * 100) / 100
  const employer = Math.round(insurable * 0.0175 * 100) / 100
  return { employee, employer }
}
