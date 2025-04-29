// src/components/Provider.tsx
'use client'; // This is a Client Component

import { SessionProvider } from 'next-auth/react';

// This component takes children and wraps them with SessionProvider
// It doesn't need to do anything else.
export const Provider = ({ children }: { children: React.ReactNode }) => {
  return <SessionProvider>{children}</SessionProvider>;
};
