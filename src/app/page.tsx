// src/app/page.tsx
'use client'; // This is a client component to use hooks like useSession

import { useSession } from 'next-auth/react';
import { redirect } from 'next/navigation';
import Link from 'next/link'; // Import Link for navigation
import { Logo } from './components/Logo'; // Assuming you have a Logo component

import setupLocatorUI from "@locator/runtime";

if (process.env.NODE_ENV === "development") {
  setupLocatorUI();
}

export default function HomePage() {
  // Use the useSession hook to get the user's session status
  const { status } = useSession();

  // Check the session status
  const isAuthenticated = status === 'authenticated';
  const isLoading = status === 'loading';

  // If the session is loading, you might want to show a loading indicator
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-gray-900 text-white">
        <p>Loading session...</p>
      </div>
    );
  }

  // If the user is authenticated, redirect them to the dashboard
  if (isAuthenticated) {
    console.log('[Home Page] User is authenticated, redirecting to dashboard.');
    redirect('/dashboard');
    // Note: redirect() throws an error internally to stop rendering,
    // so the code below this won't be reached if redirection happens.
  }

  // If the user is not authenticated and not loading, display the welcome page
  console.log('[Home Page] User is not authenticated, showing welcome page.');
  return (
    <div className="flex flex-col items-center justify-center h-screen bg-gray-900 text-white p-4">
      <Logo className="h-32 w-auto mb-8" /> {/* Adjust size as needed */}
      <h1 className="text-4xl font-bold mb-4">Welcome to Songbird</h1>
      <p className="text-xl text-gray-400 mb-8 text-center">
        Your collaborative music mixing platform.
      </p>
      <div className="flex space-x-4">
        {/* Link to the sign-in page */}
        <Link
          href="/auth/signin"
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-lg text-lg"
        >
          Sign In
        </Link>
        {/* Link to the sign-up page */}
        <Link
          href="/auth/signup"
          className="bg-green-600 hover:bg-green-700 text-white font-bold py-3 px-8 rounded-lg text-lg"
        >
          Sign Up
        </Link>
      </div>
    </div>
  );
}
