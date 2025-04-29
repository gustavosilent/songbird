// src/app/bands/[bandId]/songs/create/page.tsx
'use client'; // This is a client component

import { useState, FormEvent, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useSession } from 'next-auth/react'; // If you need session in this component
import Link from 'next/link'; // Import Link

// Import necessary types
import { Album } from '@/types'; // Assuming Album type is in your types file

// Define the expected parameters from the URL
interface BandSongCreatePageParams {
  bandId: string;
}

export default function CreateBandSongPage() {
  // Renamed component for clarity
  const router = useRouter();
  const params = useParams<BandSongCreatePageParams>(); // Get parameters from the URL

  const bandId = params.bandId;

  const [songName, setSongName] = useState('');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | ''>(''); // State for selected album ID
  const [newAlbumName, setNewAlbumName] = useState(''); // State for new album name
  const [isCreatingNewAlbum, setIsCreatingNewAlbum] = useState(false); // State to toggle new album form

  const [albums, setAlbums] = useState<Album[]>([]); // State to store existing albums
  const [isLoadingAlbums, setIsLoadingAlbums] = useState(true); // Loading state for albums
  const [albumsError, setAlbumsError] = useState<string | null>(null); // Error state for albums

  const [isLoading, setIsLoading] = useState(false); // Loading state for song creation
  const [error, setError] = useState<string | null>(null); // Error state for song creation
  const [successMessage, setSuccessMessage] = useState<string | null>(null); // Success message state

  // --- Fetch Existing Albums for the Band ---
  const fetchAlbums = useCallback(async () => {
    if (!bandId) return;

    setIsLoadingAlbums(true);
    setAlbumsError(null);
    try {
      // Call the API route to fetch albums for this band
      const response = await fetch(`/api/bands/${bandId}/albums`); // Assuming this route exists

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || response.statusText || 'Failed to fetch albums');
      }
      const data = await response.json();
      // Assuming the API returns an array of albums under an 'albums' key
      console.log(`[Client] Fetched ${data.albums?.length || 0} albums for Band ${bandId}.`);
      setAlbums(data.albums || []);
      // Optionally pre-select the first album if one exists and there are albums
      if (data.albums && data.albums.length > 0) {
        setSelectedAlbumId(data.albums[0].id);
      } else {
        // If no albums exist, automatically switch to create new album mode
        setIsCreatingNewAlbum(true);
      }
    } catch (err: any) {
      console.error('[Client] Error fetching albums:', err);
      setAlbumsError(`Could not load albums: ${err.message || 'An unknown error occurred'}`);
      setAlbums([]);
      // If error fetching albums, might still allow creating a new one
      setIsCreatingNewAlbum(true);
    } finally {
      setIsLoadingAlbums(false);
    }
  }, [bandId]); // Dependency: Re-run when bandId changes

  useEffect(() => {
    fetchAlbums();
  }, [fetchAlbums]); // Dependency: Call fetchAlbums when it's created

  // --- Handle Form Submission ---
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setIsLoading(true);

    if (!songName.trim()) {
      setError('Song name cannot be empty.');
      setIsLoading(false);
      return;
    }

    if (!bandId) {
      setError('Missing band ID from URL.');
      setIsLoading(false);
      return;
    }

    let targetAlbumId = selectedAlbumId;

    // If creating a new album, first create the album
    if (isCreatingNewAlbum) {
      if (!newAlbumName.trim()) {
        setError('New album name cannot be empty.');
        setIsLoading(false);
        return;
      }
      console.log(`[Client] Attempting to create new album "${newAlbumName}" for Band ${bandId}`);
      try {
        // Call the API route for creating a new album
        const albumResponse = await fetch(`/api/albums`, {
          // Assuming this route exists
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: newAlbumName,
            bandId: bandId, // Link the new album to the band
            // Add other album properties if needed
          }),
        });

        const albumData = await albumResponse.json();

        if (!albumResponse.ok) {
          console.error('[Client] API Error creating album:', albumData);
          // If the error is due to unique constraint (album name already exists in band)
          if (albumResponse.status === 409) {
            // 409 Conflict
            throw new Error(`An album named "${newAlbumName}" already exists in this band.`);
          }
          throw new Error(
            albumData.message || albumResponse.statusText || 'Failed to create album'
          );
        }

        console.log('[Client] Album created successfully:', albumData.album);
        targetAlbumId = albumData.album.id; // Use the ID of the newly created album

        // After successful album creation, update the albums list and select the new one
        setAlbums((prevAlbums) => [...prevAlbums, albumData.album]);
        setSelectedAlbumId(targetAlbumId);
        setIsCreatingNewAlbum(false); // Switch back to selection mode
      } catch (err: any) {
        console.error('[Client] Network or unexpected error creating album:', err);
        setError(`Could not create album: ${err.message || 'An unknown error occurred'}`);
        setIsLoading(false); // Stop loading if album creation fails
        return; // Stop submission if album creation fails
      }
    } else {
      // If selecting an existing album, ensure one is selected
      if (!selectedAlbumId) {
        setError('Please select an album or create a new one.');
        setIsLoading(false);
        return;
      }
    }

    // Now create the song using the targetAlbumId
    console.log(`[Client] Attempting to create song "${songName}" for Album ${targetAlbumId}`);
    try {
      // Call the song creation API route (the one we fixed earlier)
      const response = await fetch(`/api/songs`, {
        // Assuming /api/songs POST route handles creation
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: songName,
          bandId: bandId, // Still include bandId for potential API checks
          albumId: targetAlbumId, // Use the selected or newly created album ID
          // Add other song properties if needed
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('[Client] API Error creating song:', data);
        throw new Error(data.message || response.statusText || 'Failed to create song');
      }

      console.log('[Client] Song created successfully:', data.song);
      setSuccessMessage('Song created successfully!');
      setSongName(''); // Clear the song name form field
      setNewAlbumName(''); // Clear new album name field
      // Keep selectedAlbumId as is, or reset it depending on desired flow

      // Optional: Redirect to the dashboard or the album page
      // router.push(`/dashboard`);
      // router.push(`/bands/${bandId}/albums/${targetAlbumId}`);
    } catch (err: any) {
      console.error('[Client] Network or unexpected error creating song:', err);
      setError(`Could not create song: ${err.message || 'An unknown error occurred'}`);
    } finally {
      setIsLoading(false);
    }
  };

  // --- Render Logic ---
  if (isLoadingAlbums) {
    return (
      <div className="container mx-auto p-8 text-white text-center">
        <p>Loading albums...</p>
      </div>
    );
  }

  // If albums error and not creating new album, show error
  if (albumsError && !isCreatingNewAlbum) {
    return (
      <div className="container mx-auto p-8 text-red-500 text-center">
        <p>Error loading albums: {albumsError}</p>
        {/* Offer option to create new album if fetching failed */}
        <button
          onClick={() => {
            setAlbumsError(null);
            setIsCreatingNewAlbum(true);
          }}
          className="mt-4 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg"
        >
          Try Creating a New Album
        </button>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 text-white">
      {/* You can display band name here if you fetch it */}
      <h1 className="text-2xl font-bold mb-6">Create New Song</h1>
      {/* <p className="text-md mb-4">For Band: {bandName}</p> */}

      <form onSubmit={handleSubmit} className="bg-gray-800 p-6 rounded-lg shadow-xl space-y-4">
        {/* Song Name Input */}
        <div>
          <label htmlFor="songName" className="block text-sm font-medium text-gray-300 mb-1">
            Song Name
          </label>
          <input
            type="text"
            id="songName"
            value={songName}
            onChange={(e) => setSongName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-gray-700 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
            disabled={isLoading}
          />
        </div>

        {/* Album Selection / Creation */}
        <div className="border-t border-gray-700 pt-4">
          <h3 className="text-lg font-semibold text-gray-300 mb-3">Select or Create Album</h3>

          {/* Toggle between selecting existing and creating new */}
          <div className="flex items-center space-x-4 mb-4">
            <button
              type="button" // Important: Prevent form submission
              onClick={() => setIsCreatingNewAlbum(false)}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${!isCreatingNewAlbum ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
              disabled={isLoading || (albums.length === 0 && !isCreatingNewAlbum)} // Disable select if no albums exist
            >
              Select Existing Album
            </button>
            <button
              type="button" // Important: Prevent form submission
              onClick={() => setIsCreatingNewAlbum(true)}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${isCreatingNewAlbum ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
              disabled={isLoading}
            >
              Create New Album
            </button>
          </div>

          {!isCreatingNewAlbum ? (
            // Select Existing Album
            albums.length === 0 ? (
              <p className="text-gray-400 text-sm">
                No albums exist for this band. Please create a new one.
              </p>
            ) : (
              <div>
                <label
                  htmlFor="selectAlbum"
                  className="block text-sm font-medium text-gray-300 mb-1"
                >
                  Choose Album
                </label>
                <select
                  id="selectAlbum"
                  value={selectedAlbumId}
                  onChange={(e) => setSelectedAlbumId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required={!isCreatingNewAlbum} // Required only if not creating new
                  disabled={isLoading}
                >
                  <option value="" disabled>
                    Select an album
                  </option>
                  {albums.map((album) => (
                    <option key={album.id} value={album.id}>
                      {album.name}
                    </option>
                  ))}
                </select>
              </div>
            )
          ) : (
            // Create New Album
            <div>
              <label
                htmlFor="newAlbumName"
                className="block text-sm font-medium text-gray-300 mb-1"
              >
                New Album Name
              </label>
              <input
                type="text"
                id="newAlbumName"
                value={newAlbumName}
                onChange={(e) => setNewAlbumName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-gray-700 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                required={isCreatingNewAlbum} // Required only if creating new
                disabled={isLoading}
              />
              {/* TODO: Add input for Album Cover Image URL/Upload later */}
            </div>
          )}
        </div>

        {/* Add other song fields here (e.g., initial tempo, key) */}

        {/* Submit Button */}
        <button
          type="submit"
          className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={
            isLoading ||
            !songName.trim() ||
            (isCreatingNewAlbum && !newAlbumName.trim()) || // If creating new, name is required
            (!isCreatingNewAlbum && !selectedAlbumId) // If selecting existing, selection is required
          }
        >
          {isLoading ? 'Processing...' : isCreatingNewAlbum ? 'Create Album & Song' : 'Create Song'}
        </button>

        {error && <p className="text-red-400 text-sm mt-2">{error}</p>}
        {successMessage && <p className="text-green-400 text-sm mt-2">{successMessage}</p>}
      </form>

      {/* Optional: Link back to the band dashboard */}
      <div className="mt-6">
        <Link href={`/dashboard`} className="text-blue-400 hover:underline">
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
