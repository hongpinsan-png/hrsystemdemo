import Link from 'next/link'

const nav = [
  { href: '/clock', label: 'Clock', icon: '🕐' },
  { href: '/trips', label: 'Trips', icon: '🚚' },
  { href: '/allowances', label: 'Claims', icon: '💸' },
  { href: '/payslips', label: 'Pay', icon: '💰' },
]

export default function DriverLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen max-w-sm mx-auto">
      <main className="flex-1 overflow-y-auto pb-20">{children}</main>
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-sm bg-white border-t border-gray-200 flex">
        {nav.map(({ href, label, icon }) => (
          <Link
            key={href}
            href={href}
            className="flex-1 flex flex-col items-center justify-center py-3 text-xs text-gray-500 hover:text-blue-600 active:text-blue-700 transition-colors"
          >
            <span className="text-xl mb-0.5">{icon}</span>
            {label}
          </Link>
        ))}
      </nav>
    </div>
  )
}
