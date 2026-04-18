import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://placeholder.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'placeholder-key',
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  if (!user && pathname !== '/login') {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (user && pathname === '/login') {
    const { data: profile } = await supabase
      .from('drivers')
      .select('role')
      .eq('id', user.id)
      .single()

    const dest = profile?.role === 'boss' ? '/dashboard' : '/clock'
    return NextResponse.redirect(new URL(dest, request.url))
  }

  if (user && pathname === '/') {
    const { data: profile } = await supabase
      .from('drivers')
      .select('role')
      .eq('id', user.id)
      .single()

    const dest = profile?.role === 'boss' ? '/dashboard' : '/clock'
    return NextResponse.redirect(new URL(dest, request.url))
  }

  return supabaseResponse
}
