// app/auth/signin/SignInPage.tsx
// This file is a Client Component, indicated by 'use client'.
// It contains the interactive form and client-side logic.

'use client'; // This directive is required for using client-side hooks like useState and useRouter/useSearchParams

import { useState } from 'react';
import { signIn } from 'next-auth/react'; // Import signIn function
import { useRouter, useSearchParams } from 'next/navigation'; // Import useRouter and useSearchParams
import { Button } from '../../components/ui/Button'; // Make sure this path is correct relative to this file
import Link from 'next/link'; // Import Link
import React from 'react'; // Import React because you are using React.FormEvent

export default function SignInPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false); // Add loading state
  const router = useRouter();
  const searchParams = useSearchParams(); // This hook requires the component to be wrapped in Suspense by its parent Server Component
  const signupSuccess = searchParams.get('signupSuccess'); // Check for signupSuccess param

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); // Clear previous errors
    setLoading(true); // Start loading

    // Call the next-auth signIn function with credentials provider
    const result = await signIn('credentials', {
      redirect: false, // Prevent default redirect, we handle it manually
      email,
      password,
      // Use searchParams to get the callbackUrl
      callbackUrl: searchParams.get('callbackUrl') || '/dashboard', // Redirect to original page or dashboard
    });

    setLoading(false); // End loading

    if (result?.error) {
      // Handle login errors (e.g., invalid credentials).
      setError('Invalid email or password.'); // Generic error message for the user
      console.error('Login failed:', result.error); // Log the actual error for debugging
    } else if (result?.ok) {
      // Successful login
      console.log('Login successful.');
      // Redirect the user after successful login
      // The 'url' property from the result is useful if a callbackUrl was used
      router.push(result.url || '/dashboard'); // Redirect to the determined callbackUrl or dashboard
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-gray-800 p-10 rounded-lg shadow-lg">
        <h1 className="text-3xl font-bold text-center">Sign In to Your Account</h1>

        {/* Display success message after signup */}
        {signupSuccess && (
          <div
            className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded relative"
            role="alert"
          >
            <strong className="font-bold">Success!</strong>
            <span className="block sm:inline"> Your account was created. Please sign in.</span>
          </div>
        )}

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="rounded-md shadow-sm -space-y-px">
            <div>
              <label htmlFor="email-address" className="sr-only">
                {' '}
                Email address{' '}
              </label>
              <input
                id="email-address"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-t-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="password" className="sr-only">
                {' '}
                Password{' '}
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-b-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          {error && <p className="text-red-500 text-sm text-center">{error}</p>}

          <div>
            <Button
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              {loading ? 'Signing In...' : 'Sign In'}
            </Button>
          </div>
        </form>
        <div className="text-center text-sm">
          <Link href="/auth/signup" className="font-medium text-blue-500 hover:text-blue-400">
            Don&apos;t have an account? Sign Up
          </Link>
        </div>
      </div>
    </div>
  );
}