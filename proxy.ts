import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { getAuthConfig } from '@/lib/config';

const publicRoutes = ['/login'];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    publicRoutes.some(
      (route) => pathname === route || pathname.startsWith(`${route}/`),
    )
  ) {
    return NextResponse.next();
  }

  const { secret } = getAuthConfig();
  const cookies = request.cookies.getAll();
  const hasSecureCookie = cookies.some((cookie) =>
    cookie.name.startsWith('__Secure-next-auth.session-token'),
  );
  const hasSessionCookie =
    hasSecureCookie ||
    cookies.some((cookie) => cookie.name.startsWith('next-auth.session-token'));

  const isAuthenticated = secret
    ? Boolean(
        await getToken({
          req: request,
          secret,
          secureCookie: hasSecureCookie,
        }),
      )
    : hasSessionCookie;

  if (!isAuthenticated) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (pathname === '/') {
    return NextResponse.redirect(new URL('/weight-entries', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.jpg$|.*\\.jpeg$|.*\\.gif$|.*\\.webp$|.*\\.svg$|.*\\.ico$).*)',
  ],
};
