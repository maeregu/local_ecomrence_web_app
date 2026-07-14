import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing.js';

export default createMiddleware(routing);

export const config = {
  matcher: ['/', '/(en|ti|am)/:path*', '/((?!api|_next|_vercel|.*\\..*).*)']
};
