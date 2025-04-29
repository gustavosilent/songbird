// src/app/song-versions/[songVersionId]/add-track/page.tsx
'use client'; // This page needs client-side logic for file input and fetch

import { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Button } from '../../../components/ui/Button'; // Assuming you have a Button component
import Link from 'next/link';

export default function AddTrackPage() {
  const params = useParams();
  const songVersionId = params.songVersionId as string; // Get song version ID from URL

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [trackName, setTrackName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // Handle file selection from the input
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null); // Clear previous errors
    const file = e.target.files?.[0];
    if (file) {
      // Optional: Add file type validation here (e.g., check file.type)
      if (!file.type.startsWith('audio/')) {
        setError('Please select an audio file.');
        setSelectedFile(null);
        e.target.value = ''; // Clear the input
        return;
      }
      // Optional: Add file size validation here

      setSelectedFile(file);
      // Suggest a track name based on the file name (optional)
      if (!trackName) {
        setTrackName(file.name.replace(/\.[^/.]+$/, '')); // Remove extension
      }
    } else {
      setSelectedFile(null);
    }
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    if (!selectedFile) {
      setError('Please select an audio file to upload.');
      setLoading(false);
      return;
    }
    if (!trackName) {
      setError('Please provide a name for the track.');
      setLoading(false);
      return;
    }

    // Use FormData to send the file and other data
    const formData = new FormData();
    formData.append('audioFile', selectedFile);
    formData.append('songVersionId', songVersionId);
    formData.append('trackName', trackName);

    console.log(
      `[Client] Attempting to upload file "${selectedFile.name}" for song version ${songVersionId}`
    );

    try {
      // Send POST request to the upload API route
      const response = await fetch('/api/tracks/upload', {
        method: 'POST',
        // No 'Content-Type' header needed for FormData, the browser sets it correctly
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.message || 'File upload failed.');
        console.error('[Client] API Error uploading file:', data);
      } else {
        setSuccess('File uploaded and track created successfully!');
        console.log('[Client] Upload successful:', data.track);
        // Clear the form and file selection
        setSelectedFile(null);
        setTrackName('');
        // Reset the file input value to allow uploading the same file again if needed
        const fileInput = document.getElementById('audio-file-input') as HTMLInputElement;
        if (fileInput) fileInput.value = '';

        // Optionally redirect back to the mix page or band page after upload
        setTimeout(() => {
          // Redirect to the mix page for this song version
          router.push(`/mix/${songVersionId}`);
          // Or redirect back to the band page (you'd need the bandId)
          // router.push(`/bands/${bandId}`);
        }, 2000);
      }
    } catch (err) {
      console.error('[Client] Network error during file upload:', err);
      setError('An unexpected network error occurred during upload.');
    } finally {
      setLoading(false);
    }
  };

  // Note: We don't have the bandId easily available here from useParams
  // If you need a link back to the band page, you might need to pass bandId
  // via query parameters or fetch it based on songVersionId.
  // For simplicity, linking back to the mix page after upload.

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-gray-800 p-10 rounded-lg shadow-lg">
        <h1 className="text-3xl font-bold text-center">Add Track Instrument</h1>
        {/* Display the Song Version ID */}
        <p className="text-center text-gray-400 text-sm mb-4">
          For Song Version ID: {songVersionId}
        </p>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="rounded-md shadow-sm space-y-4">
            {' '}
            {/* Added space-y-4 */}
            <div>
              <label htmlFor="track-name" className="sr-only">
                Track Name
              </label>
              <input
                id="track-name"
                name="trackName"
                type="text"
                required
                className="appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                placeholder="Track Name (e.g., Drums, Vocals)"
                value={trackName}
                onChange={(e) => setTrackName(e.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor="audio-file-input"
                className="block text-sm font-medium text-gray-300 mb-1"
              >
                Select Audio File
              </label>
              <input
                id="audio-file-input"
                name="audioFile"
                type="file"
                accept="audio/*" // Accept only audio files
                required
                className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                onChange={handleFileChange}
              />
              {selectedFile && (
                <p className="mt-2 text-sm text-gray-400">Selected: {selectedFile.name}</p>
              )}
            </div>
          </div>

          {error && <p className="text-red-500 text-sm text-center mt-4">{error}</p>}
          {success && <p className="text-green-500 text-sm text-center mt-4">{success}</p>}

          <div>
            <Button
              type="submit"
              disabled={loading || !selectedFile || !trackName} // Disable if loading or no file/name
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Uploading...' : 'Upload Track'}
            </Button>
          </div>
        </form>
        {/* Link back to the mix page */}
        <div className="text-center text-sm mt-4">
          {/* We need the songVersionId to link back */}
          <Link
            href={`/mix/${songVersionId}`}
            className="font-medium text-blue-500 hover:text-blue-400"
          >
            Back to Mix Page
          </Link>
        </div>
      </div>
    </div>
  );
}
