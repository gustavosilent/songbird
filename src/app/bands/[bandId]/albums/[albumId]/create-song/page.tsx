// src/app/bands/[bandId]/albums/[albumId]/create-song/page.tsx
'use client';

import { useState, FormEvent, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

// Define types for the form data (editable metadata)
interface SongFormData {
  name: string;
  lyrics: string;
  bpm: number | null;
  key: string;
  authors: string;
}

// Type for a file selected for upload
interface SelectedFileUpload {
  file: File;
  name: string; // Suggested name for the track stem
  id: string; // Client-side ID for list management
}

// Define the expected parameters from the URL
interface CreateSongPageParams {
  bandId: string;
  albumId: string;
}

export default function CreateSongPage() {
  const params = useParams<CreateSongPageParams>();
  const router = useRouter(); // For redirection

  const bandId = params.bandId; // Get bandId from URL
  const albumId = params.albumId; // Get albumId from URL

  // --- State for Song Metadata Form Inputs ---
  const [songFormData, setSongFormData] = useState<SongFormData>({
    name: '',
    lyrics: '',
    bpm: null, // Use null for number inputs when empty
    key: '',
    authors: '',
  });
  // --- End State for Song Metadata ---

  // --- State for File Uploads ---
  const [selectedFiles, setSelectedFiles] = useState<SelectedFileUpload[]>([]);
  // --- End State for File Uploads ---

  // --- Loading and Error States ---
  const [isCreating, setIsCreating] = useState(false); // Overall loading for creation/upload process
  const [error, setError] = useState<string | null>(null); // Error for the entire process
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null); // Success message
  // --- End Loading and Error States ---

  // --- Handle changes in song metadata form inputs ---
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setSongFormData((prevData) => ({
      ...prevData,
      // Convert number input value to number or null, otherwise use string value
      [name]: type === 'number' ? (value === '' ? null : parseFloat(value)) : value,
    }));
  };

  // --- Handle file selection ---
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      const newFileUploads: SelectedFileUpload[] = Array.from(files).map((file, index) => ({
        id: `${file.name}-${Date.now()}-${index}`, // Simple unique ID for client-side list
        file: file,
        name: file.name.replace(/\.(wav|mp3)$/i, ''), // Suggest track name from filename (remove extension)
      }));
      setSelectedFiles((prevFiles) => [...prevFiles, ...newFileUploads]);
    }
    // Clear the input so the same file can be selected again if needed
    e.target.value = '';
  };

  // --- Handle removal of a selected file ---
  const handleRemoveFile = (id: string) => {
    setSelectedFiles((prevFiles) => prevFiles.filter((file) => file.id !== id));
  };

  // --- Handle change in suggested track name ---
  const handleTrackNameChange = (id: string, newName: string) => {
    setSelectedFiles((prevFiles) =>
      prevFiles.map((file) => (file.id === id ? { ...file, name: newName } : file))
    );
  };

  // --- Handle Form Submission ---
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    // Basic validation
    const trimmedName = songFormData.name.trim(); // --- This is defined here ---
    if (!trimmedName) {
      setError('Song name is required.');
      return;
    }
    if (selectedFiles.length === 0) {
      setError('At least one audio file is required.');
      return;
    }

    setIsCreating(true); // Start the creation/upload process
    setError(null); // Clear previous errors
    setUploadSuccess(null); // Clear previous success messages

    console.log('[CreateSongPage] Starting song creation and upload process...');

    try {
      // --- Step 1: Create the Song Metadata ---
      console.log(`[CreateSongPage] Calling API to create song metadata for album ${albumId}`);
      const createSongResponse = await fetch(`/api/albums/${albumId}/songs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Send ALL metadata fields in the request body
        body: JSON.stringify({
          name: trimmedName,
          lyrics: songFormData.lyrics,
          bpm: songFormData.bpm,
          key: songFormData.key,
          authors: songFormData.authors,
        }),
      });

      const newSongData = await createSongResponse.json(); // Parse response even on error

      if (!createSongResponse.ok) {
        console.error('[CreateSongPage] API Error creating song metadata:', newSongData);
        if (createSongResponse.status === 409) {
          throw new Error(
            newSongData.message || `A song named "${trimmedName}" already exists in this album.`
          );
        }
        if (createSongResponse.status === 404) {
          throw new Error(newSongData.message || 'Album not found for song creation.');
        }
        throw new Error(
          newSongData.message || createSongResponse.statusText || 'Failed to create song metadata'
        );
      }

      console.log('[CreateSongPage] Song metadata created successfully. Song ID:', newSongData.id);
      const newSongId = newSongData.id; // Get the ID of the newly created song

      // --- Step 2: Upload the Audio Files (Tracks) ---
      console.log(
        `[CreateSongPage] Proceeding to upload ${selectedFiles.length} files for song ID ${newSongId}...`
      );

      const uploadPromises = selectedFiles.map(async (fileUpload) => {
        const formData = new FormData();
        formData.append('audioFile', fileUpload.file); // Append the actual file
        formData.append('trackName', fileUpload.name); // Append the suggested track name

        // Use the newSongId obtained from the previous step
        const uploadResponse = await fetch(`/api/songs/${newSongId}/tracks/upload`, {
          method: 'POST',
          body: formData, // FormData is used for file uploads
        });

        const uploadResult = await uploadResponse.json(); // Parse response even on error

        if (!uploadResponse.ok) {
          console.error(`Error uploading file ${fileUpload.file.name}:`, uploadResult);
          throw new Error(
            uploadResult.message ||
              `Failed to upload ${fileUpload.file.name} (Status: ${uploadResponse.status})`
          );
        }

        console.log(`Successfully uploaded file ${fileUpload.file.name}`, uploadResult);
        return uploadResult.results;
      });

      const uploadResults = await Promise.allSettled(uploadPromises);

      const successfulUploads = uploadResults.filter((result) => result.status === 'fulfilled');
      const failedUploads = uploadResults.filter((result) => result.status === 'rejected');

      if (failedUploads.length > 0) {
        const failedFileErrors = failedUploads.map((result) => {
          return result.reason?.message || 'Unknown file upload error';
        });
        setError(
          `Failed to upload ${failedUploads.length}/${selectedFiles.length} file(s):\n${failedFileErrors.join('\n')}. You may need to upload them again.`
        );
        if (successfulUploads.length > 0) {
          setUploadSuccess(
            `Song metadata created, and ${successfulUploads.length} file(s) uploaded successfully, but some files failed.`
          );
        } else {
          setUploadSuccess(`Song metadata created, but all file uploads failed.`);
        }
      } else {
        setUploadSuccess('Song and tracks created successfully!');
      }

      // --- Step 3: Redirect after successful creation/upload ---
      if (newSongId) {
        setTimeout(
          () => {
            router.push(`/bands/${bandId}/albums/${albumId}`);
          },
          uploadSuccess ? 2000 : 0
        );
      } else {
        setError('Failed to get new song ID for redirection.');
      }
    } catch (err: any) {
      console.error('[CreateSongPage] Overall creation/upload error:', err);
      setError(`Error: ${err.message || 'An unknown error occurred during creation or upload.'}`);
    } finally {
      setIsCreating(false);
    }
  };

  // --- Render Logic ---
  // Get album/band names from state/params if available, otherwise placeholders
  // You'd likely fetch Album details here to display band/album names properly
  // For now, using IDs from params for display
  const albumName = albumId; // Placeholder or fetch Album details
  const bandName = bandId; // Placeholder or fetch Band details

  // --- FIX: Define trimmedName here using state for the disabled prop ---
  const trimmedNameForValidation = songFormData.name.trim();
  // --- End FIX ---

  return (
    <div className="container mx-auto p-4 text-white">
      {/* Navigation Links */}
      <div className="mb-6">
        {/* Link back to the album page - use IDs from params */}
        <Link
          href={`/bands/${bandId}/albums/${albumId}`}
          className="text-blue-400 hover:underline mr-4"
        >
          Back to Album
        </Link>
        {/* Link back to the dashboard */}
        <Link href="/dashboard" className="text-blue-400 hover:underline">
          Back to Dashboard
        </Link>
      </div>

      <h1 className="text-2xl font-bold mb-6">Create New Song</h1>
      {/* Display Band and Album names - Placeholder or fetch actual names */}
      <p className="text-lg text-gray-400 mb-6">
        For Album: {albumName} by Band: {bandName}
      </p>

      {/* Feedback Messages */}
      {isCreating && <p className="text-blue-400">Creating song and uploading tracks...</p>}
      {error && <p className="text-red-500">Error: {error}</p>}
      {uploadSuccess && <p className="text-green-500">{uploadSuccess}</p>}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Song Details Section (Editable) */}
        <div className="bg-gray-800 p-6 rounded-lg shadow-xl">
          <h2 className="text-xl font-semibold mb-4">Song Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Name */}
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-300">
                Song Name *
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={songFormData.name}
                onChange={handleInputChange}
                required
                className="mt-1 block w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                disabled={isCreating}
              />
            </div>
            {/* BPM */}
            <div>
              <label htmlFor="bpm" className="block text-sm font-medium text-gray-300">
                BPM
              </label>
              <input
                type="number"
                id="bpm"
                name="bpm"
                value={songFormData.bpm ?? ''}
                onChange={handleInputChange}
                className="mt-1 block w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                disabled={isCreating}
              />
            </div>
            {/* Key */}
            <div>
              <label htmlFor="key" className="block text-sm font-medium text-gray-300">
                Key (e.g., C Major, Am)
              </label>
              <input
                type="text"
                id="key"
                name="key"
                value={songFormData.key}
                onChange={handleInputChange}
                className="mt-1 block w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                disabled={isCreating}
              />
            </div>
            {/* Authors */}
            <div>
              <label htmlFor="authors" className="block text-sm font-medium text-gray-300">
                Authors
              </label>
              <input
                type="text"
                id="authors"
                name="authors"
                value={songFormData.authors}
                onChange={handleInputChange}
                className="mt-1 block w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                disabled={isCreating}
              />
            </div>
          </div>
          {/* Lyrics */}
          <div className="mt-4">
            <label htmlFor="lyrics" className="block text-sm font-medium text-gray-300">
              Lyrics
            </label>
            <textarea
              id="lyrics"
              name="lyrics"
              rows={4}
              value={songFormData.lyrics}
              onChange={handleInputChange}
              className="mt-1 block w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              disabled={isCreating}
            ></textarea>
          </div>
        </div>

        {/* Audio Stems Upload Section */}
        <div className="bg-gray-800 p-6 rounded-lg shadow-xl">
          <h2 className="text-xl font-semibold mb-4">Upload Audio Stems (.wav, .mp3) *</h2>
          <input
            type="file"
            accept=".wav,.mp3,audio/wav,audio/mpeg"
            multiple
            onChange={handleFileChange}
            className="block w-full text-sm text-gray-300
                                   file:mr-4 file:py-2 file:px-4
                                   file:rounded-full file:border-0
                                   file:text-sm file:font-semibold
                                   file:bg-blue-50 file:text-blue-700
                                   hover:file:bg-blue-100 mb-4"
            disabled={isCreating}
          />

          {/* Display selected files and allow renaming */}
          {selectedFiles.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-lg font-medium text-gray-300">Files Selected for Upload:</h3>
              <ul className="list-disc list-inside">
                {selectedFiles.map((fileUpload) => (
                  <li
                    key={fileUpload.id}
                    className="text-gray-400 flex justify-between items-center bg-gray-700 p-3 rounded-md"
                  >
                    {/* Track Name Input */}
                    <input
                      type="text"
                      value={fileUpload.name}
                      onChange={(e) => handleTrackNameChange(fileUpload.id, e.target.value)}
                      className="flex-grow mr-2 px-2 py-1 bg-gray-800 border border-gray-600 rounded-md text-white text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      disabled={isCreating}
                    />
                    {/* File Info */}
                    <span className="text-sm text-gray-500 mr-2">
                      {fileUpload.file.name} ({(fileUpload.file.size / 1024 / 1024).toFixed(2)} MB)
                    </span>
                    {/* Remove Button */}
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(fileUpload.id)}
                      className="text-red-500 hover:text-red-700 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed ml-4"
                      disabled={isCreating}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Submit Button */}
        <button
          type="submit" // This button submits the form
          // --- FIX: Use songFormData.name directly and trim it ---
          disabled={
            isCreating || selectedFiles.length === 0 || songFormData.name.trim().length === 0
          } // Disable if creating, no files, or empty name
          // --- End FIX ---
          className="w-full px-4 py-2 bg-blue-600 text-white font-semibold rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-gray-900"
        >
          {isCreating ? 'Creating...' : 'Create Song & Upload Tracks'}
        </button>
      </form>

      {/* Optional: Link back to Dashboard */}
      <div className="mt-8">
        <Link href="/dashboard" className="text-blue-400 hover:underline">
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
