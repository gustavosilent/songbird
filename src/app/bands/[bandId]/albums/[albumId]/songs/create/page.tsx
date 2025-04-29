// src/app/bands/[bandId]/albums/create/page.tsx
'use client'; // This is a client component

import { useState, FormEvent } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link'; // Import Link

// Define the expected parameters from the URL
interface BandAlbumCreatePageParams {
  bandId: string;
}

export default function CreateBandAlbumPage() {
  // Component for creating an album
  const router = useRouter();
  const params = useParams<BandAlbumCreatePageParams>(); // Get parameters from the URL

  const bandId = params.bandId; // Get the bandId from the URL

  const [albumName, setAlbumName] = useState('');
  // You might add state for album cover image URL/upload later
  // const [albumCoverUrl, setAlbumCoverUrl] = useState('');

  const [isLoading, setIsLoading] = useState(false); // Loading state for album creation
  const [error, setError] = useState<string | null>(null); // Error state for album creation
  const [successMessage, setSuccessMessage] = useState<string | null>(null); // Success message state

  // --- Handle Form Submission ---
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setIsLoading(true);

    if (!albumName.trim()) {
      setError('Album name cannot be empty.');
      setIsLoading(false);
      return;
    }

    if (!bandId) {
      setError('Missing band ID from URL.');
      setIsLoading(false);
      return;
    }

    console.log(`[Client] Attempting to create new album "${albumName}" for Band ${bandId}`);
    try {
      // Call the API route for creating a new album (the one we created earlier)
      // This is the correct API: POST to /api/albums
      const response = await fetch(`/api/albums`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: albumName,
          bandId: bandId, // Link the new album to the band
          // Add other album properties if needed (e.g., coverImageUrl)
          // coverImageUrl: albumCoverUrl,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('[Client] API Error creating album:', data);
        // Handle specific error statuses (e.g., 409 Conflict for duplicate name)
        if (response.status === 409) {
          // 409 Conflict
          throw new Error(
            data.message || `An album named "${albumName}" already exists in this band.`
          );
        }
        throw new Error(data.message || response.statusText || 'Failed to create album');
      }

      console.log('[Client] Album created successfully:', data.album);
      setSuccessMessage('Album created successfully!');
      setAlbumName(''); // Clear the form field
      // setAlbumCoverUrl(''); // Clear cover URL field

      // Optional: Redirect to the new album's page or the dashboard
      // router.push(`/bands/${bandId}/albums/${data.album.id}`); // Redirect to new album page
      // router.push(`/dashboard`); // Redirect to dashboard
    } catch (err: any) {
      console.error('[Client] Network or unexpected error creating album:', err);
      setError(`Could not create album: ${err.message || 'An unknown error occurred'}`);
    } finally {
      setIsLoading(false);
    }
  };

  // --- Render Logic ---
  // This page component does NOT fetch data on load, it just renders the form.
  return (
    <div className="container mx-auto p-4 text-white">
      {/* You can display band name here if you fetch it */}
      <h1 className="text-2xl font-bold mb-6">Create New Album</h1>
      {/* <p className="text-md mb-4">For Band: {bandName}</p> */}

      <form onSubmit={handleSubmit} className="bg-gray-800 p-6 rounded-lg shadow-xl space-y-4">
        {/* Album Name Input */}
        <div>
          <label htmlFor="albumName" className="block text-sm font-medium text-gray-300 mb-1">
            Album Name
          </label>
          <input
            type="text"
            id="albumName"
            value={albumName}
            onChange={(e) => setAlbumName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-gray-700 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
            disabled={isLoading}
          />
        </div>

        {/* TODO: Add input for Album Cover Image URL/Upload later */}
        {/* <div>
                     <label htmlFor="albumCoverUrl" className="block text-sm font-medium text-gray-300 mb-1">Album Cover Image URL (Optional)</label>
                     <input
                         type="url" // Use type url for basic validation
                         id="albumCoverUrl"
                         value={albumCoverUrl}
                         onChange={(e) => setAlbumCoverUrl(e.target.value)}
                         className="w-full px-3 py-2 rounded-lg bg-gray-700 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                         disabled={isLoading}
                     />
                 </div> */}

        {/* Submit Button */}
        <button
          type="submit"
          className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={isLoading || !albumName.trim()}
        >
          {isLoading ? 'Creating Album...' : 'Create Album'}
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
