// src/app/bands/[bandId]/albums/[albumId]/page.tsx
'use client'; // This is a client component

import { useState, useEffect, useCallback, FormEvent } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

// Import necessary types (ensure they match the API response structure)
import { Album, Song, SongVersion, Track } from '@/types'; // Assuming types are defined

// Define a type matching the structure returned by the API route
// Ensure it includes band details if needed for navigation or display
interface AlbumDetails {
  id: string;
  name: string;
  bandId: string; // Include bandId
  band: {
    // Include band details
    id: string;
    name: string;
  };
  songs: (Song & {
    // Include songs
    versions: (SongVersion & {
      // Include versions for track count
      tracks: Track[]; // Include tracks for count
    })[];
  })[];
}

// Define the expected parameters from the URL
interface AlbumPageParams {
  bandId: string; // Keep bandId from URL for navigation context
  albumId: string;
}

export default function AlbumDetailsPage() {
  const params = useParams<AlbumPageParams>();

  const bandId = params.bandId; // Get bandId from URL
  const albumId = params.albumId; // Get albumId from URL

  // --- State for fetched album details ---
  const [albumDetails, setAlbumDetails] = useState<AlbumDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // --- End State for fetched album details ---

  // --- State for Editing Album Name ---
  const [isEditingName, setIsEditingName] = useState(false);
  const [editingName, setEditingName] = useState('');
  const [isSavingName, setIsSavingName] = useState(false); // Loading state for saving name
  const [saveNameError, setSaveNameError] = useState<string | null>(null); // Error state for saving name
  const [saveNameSuccess, setSaveNameSuccess] = useState<string | null>(null); // Success state for saving name
  // --- End State for Editing Album Name ---

  // --- Fetch Album Details ---
  const fetchAlbumDetails = useCallback(async () => {
    if (!albumId) {
      console.log('[Album Details] fetchAlbumDetails: albumId is not available yet.');
      setIsLoading(false); // Ensure loading is false if albumId is null initially
      return;
    } // Don't fetch if albumId is not available yet

    setIsLoading(true);
    setError(null);
    setSaveNameError(null); // Clear save messages on re-fetch
    setSaveNameSuccess(null);
    try {
      // Call the correct API route to fetch album details
      // Assuming you have a GET /api/albums/[albumId]/details route
      const response = await fetch(`/api/albums/${albumId}/details`);

      const data = await response.json(); // Parse response even for errors

      if (!response.ok) {
        console.error('[Album Details] API Error fetching album details:', data);
        // Handle specific errors
        if (response.status === 403 || response.status === 401) {
          throw new Error(data.message || 'Unauthorized to access this album.');
        }
        if (response.status === 404) {
          throw new Error(data.message || 'Album not found.');
        }
        throw new Error(data.message || response.statusText || 'Failed to fetch album details');
      }

      console.log('[Album Details] Fetched album details:', data.album);
      setAlbumDetails(data.album); // Set the fetched album data
      setEditingName(data.album.name); // Initialize editing name with fetched name
    } catch (err: any) {
      console.error('[Album Details] Error fetching album details:', err);
      setError(`Could not load album details: ${err.message || 'An unknown error occurred'}`);
      setAlbumDetails(null); // Clear details on error
    } finally {
      setIsLoading(false);
    }
  }, [albumId]); // Dependency: Re-run when albumId changes

  // --- Effect to Call fetchAlbumDetails ---
  useEffect(() => {
    console.log('[Album Details] useEffect triggered. albumId:', albumId);
    if (albumId) {
      // Explicitly check for albumId before calling fetch
      fetchAlbumDetails();
    }
  }, [albumId, fetchAlbumDetails]); // Dependencies: albumId and fetchAlbumDetails

  // --- Handle Save Album Name ---
  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault(); // Prevent default form submission
    if (!albumDetails || isSavingName) return; // Don't save if no details or already saving

    const trimmedName = editingName.trim();

    if (!trimmedName) {
      setSaveNameError('Album name cannot be empty.');
      return;
    }

    // Only save if the name has actually changed
    if (trimmedName === albumDetails.name) {
      setIsEditingName(false); // Exit edit mode if no change
      setSaveNameError(null); // Clear any previous error
      return;
    }

    console.log(
      `[Album Details] Attempting to save new album name: "${trimmedName}" for Album ${albumId}`
    );
    setIsSavingName(true);
    setSaveNameError(null);
    setSaveNameSuccess(null);

    try {
      // Call the new API route to update the album name
      // Assuming you have a PATCH /api/albums/[albumId] route
      const response = await fetch(`/api/albums/${albumId}`, {
        method: 'PATCH', // Use PATCH for partial update
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmedName }), // Send the new name
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('[Album Details] API Error saving album name:', data);
        // Handle specific error statuses (e.g., 409 Conflict for duplicate name)
        if (response.status === 409) {
          // 409 Conflict
          throw new Error(
            data.message || `An album named "${trimmedName}" already exists in this band.`
          );
        }
        throw new Error(data.message || response.statusText || 'Failed to save album name');
      }

      console.log('[Album Details] Album name saved successfully:', data.album);
      setSaveNameSuccess(data.message || 'Album name saved successfully!');

      // Update the albumDetails state with the new name
      setAlbumDetails((prevDetails) =>
        prevDetails ? { ...prevDetails, name: data.album.name } : null
      );

      setIsEditingName(false); // Exit edit mode on success
    } catch (err: any) {
      console.error('[Album Details] Error saving album name:', err);
      setSaveNameError(`Could not save name: ${err.message || 'An unknown error occurred'}`);
    } finally {
      setIsSavingName(false); // Reset saving state
    }
  };
  // --- End Handle Save Album Name ---

  // --- Handle Cancel Editing ---
  const handleCancelEdit = () => {
    if (!albumDetails) return;
    setEditingName(albumDetails.name); // Revert to original name
    setIsEditingName(false); // Exit edit mode
    setSaveNameError(null); // Clear any save errors
    setSaveNameSuccess(null); // Clear any save success messages
  };
  // --- End Handle Cancel Editing ---

  // --- Render Logic ---
  if (isLoading) {
    return (
      <div className="container mx-auto p-8 text-white text-center">
        <p>Loading album details...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-8 text-red-500 text-center">
        <p>Error: {error}</p>
        {/* Optional: Link back to dashboard or previous page */}
        <div className="mt-4">
          <Link href="/dashboard" className="text-blue-400 hover:underline">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // If not loading and no albumDetails (e.g., 404 from API), show not found
  if (!albumDetails) {
    return (
      <div className="container mx-auto p-8 text-yellow-500 text-center">
        <p>Album not found.</p>
        <div className="mt-4">
          <Link href="/dashboard" className="text-blue-400 hover:underline">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // Display the album details and songs once data is loaded
  return (
    <div className="container mx-auto p-4 text-white">
      {/* Display Album and Band Names */}
      <div className="flex items-center mb-2">
        <h1 className="text-2xl font-bold mr-4">Album:</h1>
        {/* --- Album Name Display / Edit --- */}
        {!isEditingName ? (
          <span className="text-2xl font-bold">{albumDetails.name}</span>
        ) : (
          // Use a form element for the input and buttons
          <form onSubmit={handleSaveName} className="flex items-center space-x-2 flex-grow">
            <input
              type="text"
              value={editingName}
              onChange={(e) => setEditingName(e.target.value)}
              className="flex-grow px-3 py-1 rounded-lg bg-gray-700 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-lg font-bold"
              disabled={isSavingName}
            />
            <button
              type="submit" // This button submits the form
              className="bg-green-600 hover:bg-green-700 text-white font-bold py-1 px-3 text-sm rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={
                isSavingName ||
                editingName.trim() === albumDetails.name.trim() ||
                editingName.trim().length === 0
              }
            >
              {isSavingName ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button" // Important: Prevent form submission
              onClick={handleCancelEdit}
              className="bg-gray-600 hover:bg-gray-700 text-white font-bold py-1 px-3 text-sm rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isSavingName}
            >
              Cancel
            </button>
          </form>
        )}
        {/* Show Edit button only when not editing */}
        {!isEditingName && (
          <button
            onClick={() => setIsEditingName(true)}
            className="ml-4 text-blue-400 hover:underline text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={isSavingName} // Disable edit while saving
          >
            Edit
          </button>
        )}
        {/* --- End Album Name Display / Edit --- */}
      </div>
      <p className="text-lg text-gray-400 mb-6">By Band: {albumDetails.band.name}</p>

      {/* Display Save/Error messages */}
      {saveNameError && (
        <div className="bg-red-800 p-3 rounded-lg mb-4 text-red-200 text-sm">{saveNameError}</div>
      )}
      {saveNameSuccess && (
        <div className="bg-green-800 p-3 rounded-lg mb-4 text-green-200 text-sm">
          {saveNameSuccess}
        </div>
      )}

      {/* Optional: Link to Add New Song for this album */}
      <div className="mb-6">
        <Link
          // Link to the Create Song page for this specific album
          href={`/bands/${bandId}/albums/${albumId}/create-song`}
          className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg inline-flex items-center"
        >
          <svg
            className="w-5 h-5 mr-2"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M12 6v6m0 0v6m0-6h6m-6 0H6"
            ></path>
          </svg>
          Add New Song to this Album
        </Link>
      </div>

      {/* Display list of songs in the album */}
      <h2 className="text-xl font-semibold mb-4">Songs:</h2>

      {albumDetails.songs.length === 0 ? (
        <p className="text-gray-400">No songs in this album yet.</p>
      ) : (
        <ul className="space-y-4">
          {albumDetails.songs.map((song) => (
            <li
              key={song.id}
              className="bg-gray-700 p-4 rounded-lg shadow-inner flex justify-between items-center"
            >
              {/* Song Name */}
              <span className="text-md text-gray-300">Song: {song.name}</span>

              {/* Actions for the song */}
              <div className="flex items-center space-x-4 text-sm">
                {/* Link to the Mixing Board page */}
                {/* Show only if the song has at least one version with tracks */}
                {song.versions && song.versions.length > 0 && song.versions[0].tracks.length > 0 ? (
                  <Link
                    // Construct the link using IDs from albumDetails and song
                    href={`/bands/${albumDetails.band.id}/albums/${albumDetails.id}/songs/${song.id}/mix`}
                    className="text-white hover:underline text-xs bg-blue-600 hover:bg-blue-700 py-1 px-2 rounded text-sm"
                  >
                    Mix
                  </Link>
                ) : (
                  // Optional: Indicate if no tracks are available for mixing
                  <span className="text-gray-500">No tracks to mix</span>
                )}

                {/* --- Add Link to Edit Song Page --- */}
                <Link
                  // This link goes to the future Edit Song page
                  href={`/bands/${albumDetails.band.id}/albums/${albumDetails.id}/songs/${song.id}/edit`}
                  className="text-white hover:underline text-xs bg-green-600 hover:bg-green-700 py-1 px-2 rounded text-sm"
                >
                  Edit
                </Link>
                {/* --- End Link to Edit Song Page --- */}

                {/* Display Version/Track count */}
                <span className="text-gray-500">
                  Versions ({song.versions.length})
                  {/* Optional: Display total tracks across all versions */}
                  {/* ({song.versions.reduce((trackCount, version) => trackCount + version.tracks.length, 0)} tracks total) */}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Navigation links */}
      <div className="mt-8">
        {/* Link back to the dashboard */}
        <Link href="/dashboard" className="text-blue-400 hover:underline">
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
