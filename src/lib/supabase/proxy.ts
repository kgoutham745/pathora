import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PROTECTED_PAGE_PREFIXES = ['/dashboard', '/reports', '/settings', '/admin'];
const PROTECTED_API_PREFIXES = ['/api/admin', '/api/lab'];

function isProtectedPage(pathname: string): boolean {
  return PROTECTED_PAGE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isProtectedApi(pathname: string): boolean {
  return PROTECTED_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function redirectWithCookies(
  request: NextRequest,
  supabaseResponse: NextResponse,
  pathname: string,
  searchParams?: Record<string, string>
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = '';
  if (searchParams) {
    Object.entries(searchParams).forEach(([k, v]) => url.searchParams.set(k, v));
  }
  const redirectRes = NextResponse.redirect(url);
  supabaseResponse.cookies.getAll().forEach((cookie) => {
    redirectRes.cookies.set(cookie);
  });
  supabaseResponse.headers.forEach((value, key) => {
    if (
      key.toLowerCase() === 'cache-control' ||
      key.toLowerCase() === 'expires' ||
      key.toLowerCase() === 'pragma'
    ) {
      redirectRes.headers.set(key, value);
    }
  });
  return redirectRes;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !publicKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, publicKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: {
          name: string;
          value: string;
          options: CookieOptions;
        }[],
        headers: Record<string, string>
      ) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
        Object.entries(headers).forEach(([key, value]) =>
          supabaseResponse.headers.set(key, value)
        );
      },
    },
  });

  // Validate JWT claims against Supabase project's public keys on every request.
  let claims: Record<string, unknown> | null = null;
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (!error && data?.claims) {
      claims = data.claims as Record<string, unknown>;
    }
  } catch {
    // Allow graceful continuation if network/JWKS is unreachable
    return supabaseResponse;
  }

  const pathname = request.nextUrl.pathname;
  const userId = claims?.sub ? String(claims.sub) : null;

  if (!userId) {
    if (isProtectedApi(pathname)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (isProtectedPage(pathname)) {
      const nextTarget =
        pathname + (request.nextUrl.search ? request.nextUrl.search : '');
      return redirectWithCookies(request, supabaseResponse, '/', {
        next: nextTarget,
      });
    }
    if (pathname === '/login') {
      const nextParam = request.nextUrl.searchParams.get('next');
      return redirectWithCookies(
        request,
        supabaseResponse,
        '/',
        nextParam ? { next: nextParam } : undefined
      );
    }
    return supabaseResponse;
  }

  // User is authenticated — check role on protected pages, /, or /login
  if (isProtectedPage(pathname) || pathname === '/' || pathname === '/login') {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', userId)
      .maybeSingle();

    const role = profile?.role;

    if (pathname === '/' || pathname === '/login') {
      return redirectWithCookies(
        request,
        supabaseResponse,
        role === 'super_admin' ? '/admin' : '/dashboard'
      );
    }

    if (pathname.startsWith('/admin') && role !== 'super_admin') {
      return redirectWithCookies(request, supabaseResponse, '/dashboard');
    }

    if (
      (pathname.startsWith('/dashboard') ||
        pathname.startsWith('/reports') ||
        pathname.startsWith('/settings')) &&
      role === 'super_admin'
    ) {
      return redirectWithCookies(request, supabaseResponse, '/admin');
    }
  }

  return supabaseResponse;
}
