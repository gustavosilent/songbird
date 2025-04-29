// src/app/dashboard/page.tsx
'use client';

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '../components/Logo';
import { BandCard } from '../components/BandCard';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useSession } from 'next-auth/react';

// Import necessary types
import { Band, Album, Song, SongVersion, Track } from '@/types';

// Define a type for the data returned by the band search API (/api/bands/search)
interface SearchResultBand {
  id: string;
  name: string;
  // Add other fields selected in the search API if needed (e.g., description)
  // description?: string | null;
}

// Define a type that matches the data fetched for each band on the dashboard
interface BandWithDetails extends Band {
  albums: (Album & {
    songs: (Song & {
      versions: (SongVersion & {
        tracks: Track[]; // Include tracks for instrument count
      })[];
    })[];
  })[];
  // description?: string | null;
  // logoUrl?: string | null;
}

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const userId = session?.user?.id;
  const isAuthenticated = status === 'authenticated';
  const isLoadingSession = status === 'loading';

  const [bands, setBands] = useState<BandWithDetails[]>([]);
  const [isLoadingBands, setIsLoadingBands] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showJoinBandPopin, setShowJoinBandPopin] = useState(false);

  // --- State for Band Search ---
  const [searchBandInput, setSearchBandInput] = useState('');
  const [searchBandResults, setSearchBandResults] = useState<SearchResultBand[]>([]);
  const [isLoadingSearch, setIsLoadingSearch] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);
  // --- End State for Band Search ---

  // --- State for Join Band Action ---
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);
  // --- End State for Join Band Action ---

  // --- Refresh Trigger State ---
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const triggerRefresh = useCallback(() => {
    setRefreshTrigger((prev) => prev + 1);
    setJoinSuccess(null); // Clear success message on refresh
    setJoinError(null); // Clear error message on refresh
  }, []);
  // --- End Refresh Trigger State ---

  // --- Fetch Bands Data ---
  const fetchBands = useCallback(async () => {
    if (isLoadingSession || !isAuthenticated || !userId) {
      if (!isLoadingSession && !isAuthenticated) {
        console.log('[Dashboard] Not authenticated, redirecting to signin.');
        redirect('/auth/signin?callbackUrl=/dashboard');
      }
      setIsLoadingBands(false);
      return;
    }

    console.log(`[Dashboard] Authenticated as ${userId}, fetching bands...`);
    setIsLoadingBands(true);
    setError(null);
    try {
      const response = await fetch(`/api/user/bands?userId=${userId}`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || response.statusText || 'Failed to fetch bands');
      }
      const data = await response.json();
      console.log(`[Dashboard] Fetched ${data.bands?.length || 0} bands.`);
      setBands(data.bands || []);
    } catch (err: any) {
      console.error('[Dashboard] Error fetching bands:', err);
      setError(`Could not load your bands: ${err.message || 'An unknown error occurred'}`);
      setBands([]);
    } finally {
      setIsLoadingBands(false);
    }
  }, [userId, isAuthenticated, isLoadingSession]);

  // --- Effect to Call fetchBands ---
  useEffect(() => {
    if (!isLoadingSession && isAuthenticated) {
      fetchBands();
    }
  }, [fetchBands, isLoadingSession, isAuthenticated, refreshTrigger]);

  // --- Effect to Handle Band Search API Call ---
  useEffect(() => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    if (searchBandInput.trim() === '') {
      setSearchBandResults([]);
      setSearchError(null);
      setIsLoadingSearch(false);
      return;
    }

    searchDebounceRef.current = setTimeout(async () => {
      console.log(`[Dashboard] Searching for bands: "${searchBandInput}"`);
      setIsLoadingSearch(true);
      setSearchError(null);
      try {
        // Call the new search API route
        const response = await fetch(
          `/api/bands/search?name=${encodeURIComponent(searchBandInput.trim())}`
        );
        console.log('[Dashboard] Band search API response status:', response.status);

        // --- CORRECTED ORDER: Parse JSON response BEFORE checking response.ok ---
        const data = await response.json(); // Define 'data' here

        if (!response.ok) {
          console.error('[Dashboard] Band search API returned non-OK status:', data);
          // Now 'data' is defined and can be accessed
          throw new Error(data.message || response.statusText || 'Failed to search bands');
        }

        // Assuming the API returns an array of bands under a 'bands' key
        console.log(`[Dashboard] Found ${data.bands?.length || 0} search results.`);
        setSearchBandResults(data.bands || []); // Update state with search results
      } catch (err: any) {
        console.error('[Dashboard] Error searching bands:', err);
        // Check if the error is specifically from the fetch failing or a JSON parse error
        // If err.message indicates a network error or non-JSON response, handle differently
        setSearchError(`Could not search bands: ${err.message || 'An unknown error occurred'}`);
        setSearchBandResults([]); // Clear results on error
      } finally {
        setIsLoadingSearch(false);
      }
    }, 300); // Debounce delay: 300ms

    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
    };
  }, [searchBandInput]);
  // --- End Effect for Band Search API Call ---

  // --- Handle Join Band Action ---
  const handleJoinBand = useCallback(
    async (bandId: string) => {
      if (!userId || isJoining) return; // Prevent joining if not logged in or already joining

      console.log(`[Dashboard] User ${userId} attempting to join band ID: ${bandId}`);
      setIsJoining(true);
      setJoinError(null);
      setJoinSuccess(null); // Clear previous success message

      try {
        // Call the new join band API route
        const response = await fetch(`/api/bands/join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bandId }),
        });

        const data = await response.json();

        if (!response.ok) {
          console.error('[Dashboard] API Error joining band:', data);
          // Handle specific error statuses (e.g., 409 Conflict)
          if (response.status === 409) {
            throw new Error('You are already a member of this band.');
          }
          if (response.status === 404) {
            throw new Error('Band not found.');
          }
          throw new Error(data.message || response.statusText || 'Failed to join band');
        }

        console.log('[Dashboard] Successfully joined band:', data.membership);
        setJoinSuccess(
          `Successfully joined "${searchBandResults.find((b) => b.id === bandId)?.name || bandId}"!`
        );
        setSearchBandInput(''); // Clear search input
        setSearchBandResults([]); // Clear search results
        setShowJoinBandPopin(false); // Close the pop-in
        triggerRefresh(); // Trigger a refresh of the dashboard bands list
      } catch (err: any) {
        console.error('[Dashboard] Network or unexpected error joining band:', err);
        setJoinError(`Could not join band: ${err.message || 'An unknown error occurred'}`);
      } finally {
        setIsJoining(false);
      }
    },
    [userId, isJoining, searchBandResults, triggerRefresh]
  ); // Added dependencies

  // --- End Handle Join Band Action ---

  // Display loading state while session or bands are loading
  if (isLoadingSession || isLoadingBands) {
    return (
      <div className="container mx-auto p-8 text-white text-center">
        <p>{isLoadingSession ? 'Loading session...' : 'Loading bands...'}</p>
      </div>
    );
  }

  // Error state display for main band list fetch
  if (error) {
    return (
      <div className="container mx-auto p-8 text-red-500 text-center">
        <p>Error: {error}</p>
      </div>
    );
  }

  // If the user is authenticated but has no bands, show the centered message
  if (bands.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-white p-4">
        <Logo className="h-24 w-auto mb-6" />
        <h2 className="text-3xl font-bold mb-2">Welcome to Songbird</h2>
        <p className="text-xl text-gray-400 mb-8">
          Get started by creating or joining your first band!
        </p>
        <div className="flex space-x-4">
          <Link
            href="/bands/create"
            className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-6 rounded-lg"
          >
            Create Your First Band
          </Link>
          <button
            onClick={() => setShowJoinBandPopin(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg"
          >
            Join a Band
          </button>
        </div>

        {/* Join Band Pop-in with Search and Join Action */}
        {showJoinBandPopin && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-800 p-6 rounded-lg shadow-xl w-full max-w-md relative">
              <h3 className="text-xl font-bold mb-4">Join a Band</h3>
              {/* Close button */}
              <button
                onClick={() => setShowJoinBandPopin(false)}
                className="absolute top-3 right-3 text-gray-400 hover:text-gray-200"
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M6 18L18 6M6 6l12 12"
                  ></path>
                </svg>
              </button>

              {/* Search Input */}
              <div className="mb-4">
                <input
                  type="text"
                  placeholder="Search for band name..."
                  value={searchBandInput}
                  onChange={(e) => setSearchBandInput(e.target.value)}
                  className="w-full px-4 py-2 rounded-lg bg-gray-700 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={isLoadingSearch || isJoining} // Disable while searching or joining
                />
              </div>

              {/* Loading/Error/Success/Results Display */}
              {isLoadingSearch ? (
                <p className="text-gray-400">Searching...</p>
              ) : searchError ? (
                <p className="text-red-400">Error: {searchError}</p>
              ) : isJoining ? (
                <p className="text-blue-400">Joining band...</p> // Show joining status
              ) : joinError ? (
                <p className="text-red-400">Error: {joinError}</p> // Show join error
              ) : joinSuccess ? (
                <p className="text-green-400">{joinSuccess}</p> // Show join success
              ) : searchBandResults.length > 0 ? (
                // Display Search Results (clickable)
                <ul className="space-y-2 max-h-40 overflow-y-auto">
                  {searchBandResults.map((band) => (
                    <li
                      key={band.id}
                      onClick={() => handleJoinBand(band.id)} // *** Add Click Handler ***
                      className="p-3 bg-gray-700 rounded-lg hover:bg-gray-600 cursor-pointer text-white"
                      // Disable list item while joining
                      style={{
                        pointerEvents: isJoining ? 'none' : 'auto',
                        opacity: isJoining ? 0.7 : 1,
                      }}
                    >
                      {band.name}
                    </li>
                  ))}
                </ul>
              ) : searchBandInput.trim() !== '' ? (
                <p className="text-gray-400">No bands found.</p>
              ) : null}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- If the user has bands, display the list using BandCard ---
  return (
    <div className="container mx-auto p-4 text-white">
      {/* Header with Title and Buttons */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Your Bands</h1>
        {/* Buttons on the right */}
        <div className="flex space-x-4">
          {/* Refresh Button */}
          <button
            onClick={triggerRefresh}
            className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded-lg text-sm"
          >
            Refresh Bands
          </button>

          <Link
            href="/bands/create"
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg text-sm"
          >
            Create New Band
          </Link>
          <button
            onClick={() => setShowJoinBandPopin(true)}
            className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg text-sm"
          >
            Join a Band
          </button>
        </div>
      </div>

      {/* List of Band Cards */}
      <div className="space-y-6">
        {bands.map((band) => (
          <BandCard
            key={band.id}
            band={band}
            // onLeaveBand={handleLeaveBand} // Pass handler when implemented
          />
        ))}
      </div>

      {/* Join Band Pop-in with Search and Join Action */}
      {showJoinBandPopin && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 p-6 rounded-lg shadow-xl w-full max-w-md relative">
            <h3 className="text-xl font-bold mb-4">Join a Band</h3>
            {/* Close button */}
            <button
              onClick={() => setShowJoinBandPopin(false)}
              className="absolute top-3 right-3 text-gray-400 hover:text-gray-200"
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M6 18L18 6M6 6l12 12"
                ></path>
              </svg>
            </button>

            {/* Search Input */}
            <div className="mb-4">
              <input
                type="text"
                placeholder="Search for band name..."
                value={searchBandInput}
                onChange={(e) => setSearchBandInput(e.target.value)}
                className="w-full px-4 py-2 rounded-lg bg-gray-700 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={isLoadingSearch || isJoining} // Disable while searching or joining
              />
            </div>

            {/* Loading/Error/Success/Results Display */}
            {isLoadingSearch ? (
              <p className="text-gray-400">Searching...</p>
            ) : searchError ? (
              <p className="text-red-400">Error: {searchError}</p>
            ) : isJoining ? (
              <p className="text-blue-400">Joining band...</p> // Show joining status
            ) : joinError ? (
              <p className="text-red-400">Error: {joinError}</p> // Show join error
            ) : joinSuccess ? (
              <p className="text-green-400">{joinSuccess}</p> // Show join success
            ) : searchBandResults.length > 0 ? (
              // Display Search Results (clickable)
              <ul className="space-y-2 max-h-40 overflow-y-auto">
                {searchBandResults.map((band) => (
                  <li
                    key={band.id}
                    onClick={() => handleJoinBand(band.id)} // *** Add Click Handler ***
                    className="p-3 bg-gray-700 rounded-lg hover:bg-gray-600 cursor-pointer text-white"
                    // Disable list item while joining
                    style={{
                      pointerEvents: isJoining ? 'none' : 'auto',
                      opacity: isJoining ? 0.7 : 1,
                    }}
                  >
                    {band.name}
                  </li>
                ))}
              </ul>
            ) : searchBandInput.trim() !== '' ? (
              <p className="text-gray-400">No bands found.</p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
