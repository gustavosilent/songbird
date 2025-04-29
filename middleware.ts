import { withAuth } from 'next-auth/middleware';
import { NextRequest } from 'next/server';

export default withAuth({
  pages: {
    signIn: '/auth/signin',
  },
  callbacks: {
    authorized: ({ token, req }) => {
      return !!token;
    },
  },
});

export const config = {
  matcher: ['/mix/:path*'],
};
