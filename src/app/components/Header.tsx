// src/components/Header.tsx
'use client';

import Link from 'next/link';
import { useSession, signOut } from 'next-auth/react';
import { Button } from './ui/Button'; // Assuming your Button component path
import { Logo } from './Logo'; // Import your Logo component

export const Header = () => {
  const { data: session, status } = useSession();
  const isAuthenticated = status === 'authenticated';
  const isLoadingSession = status === 'loading';

  if (isLoadingSession) {
    return (
      <header className="bg-gray-800 text-white p-4 shadow-md">
        <div className="container mx-auto flex justify-between items-center">
          <span className="text-xl font-bold">Loading...</span> {/* Or your Logo component */}
        </div>
      </header>
    );
  }

  return (
    <header className="bg-gray-800 text-white p-4 shadow-md">
      {/* Container with flexbox to lay out children */}
      <div className="container mx-auto flex justify-between items-center">
        {/* Left Section: Logo/Title - Keep this on the far left */}
        {/* Link wraps the Logo and Title */}
        <Link
          href={isAuthenticated ? '/dashboard' : '/'}
          className="flex items-center space-x-2 text-xl font-bold hover:text-gray-300"
        >
          <Logo className="h-8 w-auto" /> {/* Your Logo component */}
          <span>Songbird</span> {/* Your application title */}
        </Link>

        {/* Right Section: User Info / Auth Buttons - Push this to the far right */}
        {/* Use ml-auto on this div to push it as far right as possible */}
        <div className="ml-auto flex items-center space-x-4">
          {' '}
          {/* Added ml-auto and flex layout */}
          {isAuthenticated ? (
            // If user is authenticated
            <div className="flex items-center space-x-4">
              {' '}
              {/* Keep flex layout for inner items */}
              {/* User Data / Email - Positioned before the logout button */}
              <span className="text-sm text-gray-300">
                {session.user?.name || session.user?.email} {/* Display user data */}
              </span>
              {/* Logout Button - On the far right */}
              <Button
                onClick={() => signOut({ callbackUrl: '/' })} // Redirect to home after logout
                className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 text-sm rounded"
              >
                Logout
              </Button>
            </div>
          ) : (
            // If user is not authenticated
            <div className="flex items-center space-x-4">
              {' '}
              {/* Keep flex layout for inner items */}
            </div>
          )}
        </div>
      </div>{' '}
      {/* End container */}
    </header>
  );
};
