// src/app/layout.tsx
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.scss'; // Import global styles
// REMOVE THIS: import { SessionProvider } from 'next-auth/react';
import { Provider } from './components/Provider'; // --- IMPORT THE NEW PROVIDER COMPONENT ---
import { Header } from './components/Header';
import { Footer } from './components/Footer';



const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Songbird',
  description: 'Collaborative Music Mixing Platform',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full bg-gray-900 text-white">
      {/* --- REPLACE SessionProvider with the new Provider component --- */}
      <Provider>
        <body className={`${inter.className} flex flex-col min-h-screen`}>
          <Header />

          {/* Main content area */}
          <main className="flex-grow">
            {children} {/* This is where your page content will be rendered */}
          </main>

          <Footer />
        </body>
      </Provider>
      {/* --- End of Provider wrapper --- */}
    </html>
  );
}
