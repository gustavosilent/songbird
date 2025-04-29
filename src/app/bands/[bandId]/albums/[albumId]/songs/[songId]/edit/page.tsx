// src/app/bands/[bandId]/albums/[albumId]/songs/[songId]/edit/page.tsx
'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSession } from 'next-auth/react'; // Import useSession

// Import necessary types
// Ensure these types match your API response structure and Prisma schema
import { Song, Album, Band, SongVersion, Track } from '@/types';
import path from 'path'; // Import path for basename

// Define types for the form data (editable metadata)
interface SongFormData {
  name: string;
  lyrics: string;
  bpm: number | null;
  key: string;
  authors: string;
}

// Type for a file selected for *new* upload
interface NewTrackUpload {
  file: File;
  name: string; // Suggested name for the new track stem
  id: string; // Client-side ID for list management before upload
}

// Type for an existing track (fetched from backend) with editing state
interface EditableExistingTrack extends Track {
  editedName: string; // State to hold the name being edited for existing tracks
  isDeleting?: boolean; // Add optional flag for UI state during deletion
  isSaving?: boolean; // Add optional flag for UI state during saving name
  // Add originalFilename if your API returns it (busboy collects it)
  originalFilename?: string; // Assuming this is fetched from the API
}

// Define the expected parameters from the URL
interface EditSongPageParams {
  bandId: string;
  albumId: string;
  songId: string;
}

export default function EditSongPage() {
  const params = useParams<EditSongPageParams>();
  const router = useRouter(); // For redirection
  const { data: session } = useSession(); // Get the user session (for authorization checks if needed)


  const bandId = params.bandId;
  const albumId = params.albumId;
  const songId = params.songId; // Get songId from URL

  // --- State for fetched song details and form initial data ---
  // Update type to match the include relations in the API response
  const [songDetails, setSongDetails] = useState<
    | (Song & {
        versions: (SongVersion & { tracks: Track[] })[];
        album: Album & { band: Band };
      })
    | null
  >(null);

  const [songFormData, setSongFormData] = useState<SongFormData>({
    // State for editable form inputs (metadata)
    name: '',
    lyrics: '',
    bpm: null,
    key: '',
    authors: '',
  });

  // --- State for *existing* tracks with editable names ---
  // Use the new EditableExistingTrack type
  const [existingTracks, setExistingTracks] = useState<EditableExistingTrack[]>([]);

  // --- State for new files selected for upload ---
  const [selectedNewFiles, setSelectedNewFiles] = useState<NewTrackUpload[]>([]); // State for files selected to add

  // --- Loading and Error States ---
  const [isLoading, setIsLoading] = useState(true); // Overall loading for initial fetch
  const [isSaving, setIsSaving] = useState(false); // Overall loading state for form submission (metadata + new tracks)
  // Individual track saving state is now on the track object itself (isSaving)
  const [error, setError] = useState<string | null>(null); // Error for initial fetch
  const [submissionError, setSubmissionError] = useState<string | null>(null); // Error for submission
  const [successMessage, setSuccessMessage] = useState<string | null>(null); // Success message

  // --- Fetch Song Details ---
  const fetchSongDetails = useCallback(async () => {
    if (!songId) {
      console.log('[EditSongPage] fetchSongDetails: songId is not available.');
      setIsLoading(false);
      setError('Song ID is missing from URL.'); // Handle missing songId
      return;
    }

    setIsLoading(true); // Start loading for initial fetch
    setError(null);
    setSubmissionError(null); // Clear submission messages on re-fetch
    setSuccessMessage(null);

    console.log(`[EditSongPage] Calling API for song details: /api/songs/${songId}`);

    try {
      // Call the GET /api/songs/[songId]/route.ts (assuming it includes versions and tracks)
      const response = await fetch(`/api/songs/${songId}`); // Fetch details using the base song ID route
      const apiResponseData = await response.json(); // Get the API response data

      if (!response.ok) {
        console.error('[EditSongPage] API Error fetching song details:', apiResponseData);
        if (response.status === 403 || response.status === 401) {
          throw new Error(apiResponseData.message || 'Unauthorized to access this song.');
        }
        if (response.status === 404) {
          throw new Error(apiResponseData.message || 'Song not found.');
        }
        throw new Error(
          apiResponseData.message || response.statusText || 'Failed to fetch song details'
        );
      }

      // --- FIX: Extract the actual song object from the nested response data ---
      const fetchedSong = apiResponseData.song; // Access the nested 'song' property

      if (!fetchedSong) {
        throw new Error('Song data not found in the API response.');
      }

      console.log('[EditSongPage] Fetched song details:', fetchedSong);
      // The fetchedSong object should now match the expected structure
      const songDataWithRelations: Song & {
        versions: (SongVersion & { tracks: Track[] })[];
        album: Album & { band: Band };
      } = fetchedSong;

      setSongDetails(songDataWithRelations); // Store full details

      // Initialize form state with fetched metadata
      setSongFormData({
        name: songDataWithRelations.name || '',
        lyrics: songDataWithRelations.lyrics || '',
        bpm: songDataWithRelations.bpm ?? null,
        key: songDataWithRelations.key || '',
        authors: songDataWithRelations.authors || '',
      });

      // Initialize existing tracks state with editable names
      const allExistingTracks: Track[] =
        songDataWithRelations.versions && Array.isArray(songDataWithRelations.versions)
          ? songDataWithRelations.versions.flatMap((version) => version.tracks || [])
          : [];

      // Map existing tracks to EditableExistingTrack type
      setExistingTracks(allExistingTracks.map(track => ({
          ...track,
          editedName: track.name, // Initialize editedName with current name
          isDeleting: false, // Initialize delete state
          isSaving: false, // Initialize saving state for name edits
      })));

      console.log(`[EditSongPage] Initialized ${allExistingTracks.length} existing tracks with editable names.`);

      // --- End FIX ---
    } catch (err: any) {
      console.error('[EditSongPage] Error fetching song details:', err);
      setError(`Could not load song details: ${err.message || 'An unknown error occurred'}`);
      setSongDetails(null);
      setExistingTracks([]); // Ensure tracks are empty on error
    } finally {
      setIsLoading(false); // End loading after initial fetch
    }
  }, [songId]); // Dependency: Re-run fetch when songId changes

  // --- Effect to call fetchSongDetails on component mount or songId change ---
  useEffect(() => {
    console.log('[EditSongPage] useEffect triggered. songId:', songId);
    if (songId) {
      fetchSongDetails();
    } else {
      console.log('[EditSongPage] useEffect: songId is not yet available.');
    }
  }, [songId, fetchSongDetails]);

  // --- Handle changes in song metadata form inputs ---
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setSongFormData((prevData) => ({
      ...prevData,
      [name]: type === 'number' ? (value === '' ? null : parseFloat(value)) : value,
    }));
     // Clear messages on any input change
     setSubmissionError(null);
     setSuccessMessage(null);
  };

  // --- Handle file selection for *new* tracks ---
  const handleNewFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      const newTrackUploads: NewTrackUpload[] = Array.from(files).map((file, index) => ({
        id: `${file.name}-${Date.now()}-${index}`, // Simple unique ID for client-side list
        file: file,
        name: file.name.replace(/\.(wav|mp3)$/i, ''), // Suggest name from filename
      }));
      setSelectedNewFiles((prevFiles) => [...prevFiles, ...newTrackUploads]);
       // Clear messages when new files are selected
       setSubmissionError(null);
       setSuccessMessage(null);
    }
    // Clear the input so the same file can be selected again if needed
    e.target.value = '';
  };

  // --- Handle removal of a selected *new* file (before upload) ---
  const handleRemoveNewFile = (id: string) => {
    setSelectedNewFiles((prevFiles) => prevFiles.filter((file) => file.id !== id));
     // Clear messages when a file is removed
     setSubmissionError(null);
     setSuccessMessage(null);
  };

  // --- Handle change in suggested name for a *new* track ---
  const handleNewTrackNameChange = (id: string, newName: string) => {
    setSelectedNewFiles((prevFiles) =>
      prevFiles.map((file) => (file.id === id ? { ...file, name: newName } : file))
    );
     // Clear messages when a new track name is edited
     setSubmissionError(null);
     setSuccessMessage(null);
  };

  // --- Handle change in name for an *existing* track ---
  const handleExistingTrackNameChange = useCallback((trackId: string, newName: string) => {
      setExistingTracks(prevTracks =>
          prevTracks.map(track =>
              track.id === trackId ? { ...track, editedName: newName } : track
          )
      );
       // Clear messages when an existing track name is edited
       setSubmissionError(null);
       setSuccessMessage(null);
  }, []);


  // --- Handle Delete *Existing* Track ---
  const handleDeleteExistingTrack = useCallback(async (trackId: string) => {
    if (!confirm('Are you sure you want to delete this track? This cannot be undone.')) {
      return; // User cancelled
    }

    console.log(`[EditSongPage] Attempting to delete track: ${trackId}`);
    // Set a flag on the track for UI feedback (e.g., showing a spinner next to it)
    setExistingTracks((prevTracks) =>
      prevTracks.map((t) => (t.id === trackId ? { ...t, isDeleting: true } : t))
    );
    setSubmissionError(null); // Clear previous errors
    setSuccessMessage(null); // Clear success messages


    try {
      // Call the DELETE /api/tracks/[trackId] API route
      const response = await fetch(`/api/tracks/${trackId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to delete track');
      }

      console.log(`[EditSongPage] Track ${trackId} deleted successfully.`);

      // --- Update UI state: Remove the track from the existingTracks list ---
      setExistingTracks((prevTracks) => prevTracks.filter((track) => track.id !== trackId));

      // Optional: Show a temporary success message for delete
      // alert("Track deleted successfully!");
      setSuccessMessage(`Track deleted successfully!`);


    } catch (err: any) {
      console.error('[EditSongPage] Error deleting track:', err);
      setSubmissionError(`Error deleting track: ${err.message || 'An unknown error occurred.'}`);
      // Reset flag on error
      setExistingTracks((prevTracks) =>
        prevTracks.map((t) => (t.id === trackId ? { ...t, isDeleting: false } : t))
      );
    }
  }, []);

  // --- Handle Form Submission (Update Metadata + Upload New Tracks + Update Existing Track Names) ---
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!songDetails || isSaving) return;

    const trimmedName = songFormData.name.trim();

    // Basic validation for song name
    if (!trimmedName) {
      setSubmissionError('Song name is required.');
      return;
    }

    // Check if any changes were made to metadata
    const isMetadataChanged =
      trimmedName !== songDetails.name.trim() ||
      songFormData.lyrics !== (songDetails.lyrics ?? '') ||
      songFormData.bpm !== (songDetails.bpm ?? null) ||
      songFormData.key !== (songDetails.key ?? '') ||
      songFormData.authors !== (songDetails.authors ?? '');

    // Check if any existing track names have changed
    const existingTrackNamesToUpdate = existingTracks.filter(track => track.name !== track.editedName);
    const hasExistingTrackNameChanges = existingTrackNamesToUpdate.length > 0;

    // Check if any new files were selected for upload
    const hasNewFilesToUpload = selectedNewFiles.length > 0;


    // Check if *any* changes were made across all sections
    if (!isMetadataChanged && !hasExistingTrackNameChanges && !hasNewFilesToUpload) {
      console.log('[EditSongPage] No changes or new files detected for submission.');
      setSubmissionError(null);
      setSuccessMessage('No changes to save.');
      return;
    }

    setIsSaving(true); // Start overall saving/uploading process
    setSubmissionError(null);
    setSuccessMessage(null);

    const promises: Promise<any>[] = []; // Array to hold all promises (metadata update, track name updates, file uploads)
    let overallSuccessMessage = '';
    let overallErrorMessage = '';


    try {
      // --- Step 1: Update Song Metadata (if changed) ---
      if (isMetadataChanged) {
        const metadataToUpdate: Partial<SongFormData> = {}; // Use Partial type

        if (trimmedName !== songDetails.name.trim()) metadataToUpdate.name = trimmedName;
        if (songFormData.lyrics !== (songDetails.lyrics ?? ''))
          metadataToUpdate.lyrics = songFormData.lyrics;
        if (songFormData.bpm !== (songDetails.bpm ?? null)) metadataToUpdate.bpm = songFormData.bpm;
        if (songFormData.key !== (songDetails.key ?? '')) metadataToUpdate.key = songFormData.key;
        if (songFormData.authors !== (songDetails.authors ?? ''))
          metadataToUpdate.authors = songFormData.authors;

        console.log('[EditSongPage] Submitting metadata updates:', metadataToUpdate);
        const metadataUpdatePromise = fetch(`/api/songs/${songId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(metadataToUpdate),
        })
        .then(async response => {
             const updateData = await response.json();
             if (!response.ok) {
                  console.error('Error updating song metadata:', updateData);
                  // Throw a specific error object that includes status for better handling
                  const error = new Error(updateData.message || response.statusText || 'Failed to update song metadata');
                  (error as any).status = response.status; // Attach status
                  throw error;
             }
             console.log('Song metadata updated successfully.');
             // Update the original name in the state to reflect the saved change
             setSongDetails(prevDetails => prevDetails ? { ...prevDetails, ...updateData.song } : null); // Assuming API returns { song: updatedSong }
             return { type: 'metadata', status: 'fulfilled', message: 'Metadata updated.' };
        })
        .catch(err => {
             console.error('[EditSongPage] Metadata update failed:', err);
             return { type: 'metadata', status: 'rejected', reason: err.message, status: err.status };
        });
        promises.push(metadataUpdatePromise);
      } else {
        console.log('[EditSongPage] No metadata changes detected.');
      }


      // --- Step 2: Update Existing Track Names (if changed) ---
      if (hasExistingTrackNameChanges) {
          console.log(`[EditSongPage] Attempting to save names for ${existingTrackNamesToUpdate.length} tracks.`);

          const trackNameUpdatePromises = existingTrackNamesToUpdate.map(async (track) => {
               // Set saving state on the individual track for UI feedback
               setExistingTracks(prevTracks => prevTracks.map(t => t.id === track.id ? { ...t, isSaving: true } : t));

               try {
                   const response = await fetch(`/api/tracks/${track.id}`, {
                       method: 'PATCH', // Use PATCH for partial updates
                       headers: {
                           'Content-Type': 'application/json',
                       },
                       body: JSON.stringify({ name: track.editedName.trim() }), // Send only the updated name, trim whitespace
                   });

                   const data = await response.json();

                   if (!response.ok) {
                       console.error(`[EditSongPage] API Error saving track name ${track.id}:`, data);
                        // Throw error to be caught by Promise.allSettled
                       const error = new Error(data.message || response.statusText || `Failed to save track name for ${track.name}`);
                       (error as any).status = response.status; // Attach status
                       throw error;
                   }

                   console.log(`[EditSongPage] Track ${track.id} name saved successfully.`);
                   // Update the original name in the state to reflect the saved change
                   setExistingTracks(prevTracks => prevTracks.map(t => t.id === track.id ? { ...t, name: track.editedName.trim(), isSaving: false } : t));

                   return { type: 'trackName', status: 'fulfilled', trackId: track.id, message: `Track "${track.editedName}" name saved.` }; // Indicate success

               } catch (err: any) {
                    console.error(`[EditSongPage] Error saving track name ${track.id}:`, err);
                    // Reset saving state and return rejection status
                   setExistingTracks(prevTracks => prevTracks.map(t => t.id === track.id ? { ...t, isSaving: false } : t));
                   return { type: 'trackName', status: 'rejected', trackId: track.id, reason: err.message, status: err.status }; // Indicate failure
               }
          });
          promises.push(...trackNameUpdatePromises); // Add all track name update promises
      } else {
          console.log('[EditSongPage] No existing track name changes detected.');
      }


      // --- Step 3: Upload New Tracks (if any selected) ---
      if (hasNewFilesToUpload) {
        console.log(
          `[EditSongPage] Proceeding to upload ${selectedNewFiles.length} new files for song ID ${songId}...`
        );

        const uploadPromises = selectedNewFiles.map(async (newTrackUpload) => {
          const formData = new FormData();
          formData.append('audioFile', newTrackUpload.file);
          formData.append('trackName', newTrackUpload.name.trim()); // Trim new track name

          const uploadResponse = await fetch(`/api/songs/${songId}/tracks/upload`, {
            method: 'POST',
            body: formData,
          });

          const uploadResult = await uploadResponse.json();

          if (!uploadResponse.ok) {
            console.error(`Error uploading new file ${newTrackUpload.file.name}:`, uploadResult);
             const error = new Error(uploadResult.message || `Failed to upload ${newTrackUpload.file.name}`);
             (error as any).status = uploadResponse.status; // Attach status
             return Promise.reject(error);
          }

          console.log(`Successfully uploaded new file ${newTrackUpload.file.name}`);
          // Assuming uploadResult.results contains an array of the newly created track objects
          return { type: 'upload', status: 'fulfilled', results: uploadResult.results, message: `Uploaded "${newTrackUpload.name}".` };
        });
        promises.push(...uploadPromises); // Add all upload promises
      } else {
        console.log('[EditSongPage] No new files selected for upload.');
      }


      // --- Wait for all promises to settle and process results ---
      const results = await Promise.allSettled(promises);

      const failedResults = results.filter(result => result.status === 'rejected');
      const fulfilledResults = results.filter(result => result.status === 'fulfilled');

      // Process fulfilled results
      fulfilledResults.forEach(result => {
           const fulfilled = result as PromiseFulfilledResult<any>;
           if (fulfilled.value.type === 'upload' && fulfilled.value.results) {
                // Add newly created tracks to the existingTracks list
                setExistingTracks(prevTracks => [...prevTracks, ...(fulfilled.value.results as Track[]).map(track => ({
                    ...track,
                    editedName: track.name,
                    isDeleting: false,
                    isSaving: false,
                }))]);
           }
           // Collect success messages
           if (fulfilled.value.message) {
                overallSuccessMessage += `${fulfilled.value.message} `;
           }
      });

      // Process failed results
      if (failedResults.length > 0) {
          const errorMessages = failedResults.map(result => {
               const rejected = result as PromiseRejectedResult;
               console.error(`[EditSongPage] Failed operation (${rejected.reason?.type || 'unknown'}):`, rejected.reason);
               return rejected.reason?.message || 'An unknown error occurred.';
          }).join('; ');
          overallErrorMessage = `Some operations failed: ${errorMessages}`;
      }


      // --- Set final messages ---
      if (overallErrorMessage) {
          setSubmissionError(overallErrorMessage);
          // If there were successes despite errors, also show a partial success message
          if (overallSuccessMessage) {
               setSuccessMessage(`Partial success: ${overallSuccessMessage.trim()}`);
          }
      } else if (overallSuccessMessage) {
          setSuccessMessage(overallSuccessMessage.trim() || 'Changes saved successfully!');
      } else {
          // This case should ideally not happen if the initial check passed, but as a fallback:
           setSuccessMessage('No changes were made.');
      }

      // Clear selected new files after processing
      setSelectedNewFiles([]);

      // --- Decide on Redirection (Only redirect if no errors and some changes were made) ---
      if (!overallErrorMessage && (isMetadataChanged || hasExistingTrackNameChanges || successfulUploads.length > 0)) {
        setTimeout(
          () => {
            if (songDetails?.album?.band?.id && songDetails?.album?.id) {
              router.push(`/bands/${songDetails.album.band.id}/albums/${songDetails.album.id}`);
            } else {
              router.push(`/bands/${bandId}/albums/${albumId}`);
            }
          },
          successMessage ? 2000 : 0 // Delay redirection if showing a success message
        );
      }


    } catch (err: any) {
      console.error('[EditSongPage] Overall submission error caught:', err);
      setSubmissionError(`Error: ${err.message || 'An unknown error occurred during submission.'}`);
       // Ensure saving state on individual tracks is reset if an overall error occurs
       setExistingTracks(prevTracks => prevTracks.map(t => ({ ...t, isSaving: false })));
       setSelectedNewFiles([]); // Clear new files on overall error
    } finally {
      setIsSaving(false); // End overall saving state
    }
  };

  // --- Render Logic ---
  if (isLoading) {
    return (
      <div className="container mx-auto p-8 text-white text-center">
        <p>Loading song details...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-8 text-red-500 text-center">
        <p>Error: {error}</p>
        <div className="mt-4">
          <Link
            href={`/bands/${bandId}/albums/${albumId}`}
            className="text-blue-400 hover:underline mr-4"
          >
            Back to Album
          </Link>
          <Link href="/dashboard" className="text-blue-400 hover:underline">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (!songDetails) {
    return (
      <div className="container mx-auto p-8 text-yellow-500 text-center">
        <p>Song not found.</p>
        <div className="mt-4">
          <Link
            href={`/bands/${bandId}/albums/${albumId}`}
            className="text-blue-400 hover:underline mr-4"
          >
            Back to Album
          </Link>
          <Link href="/dashboard" className="text-blue-400 hover:underline">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // Get the tracks from the first version for display and editing
  // Assuming we are always working with the first version's tracks on this page
  const currentVersionTracks = songDetails.versions?.[0]?.tracks || [];
  const currentVersionId = songDetails.versions?.[0]?.id; // Get the version ID


  return (
    <div className="container mx-auto p-4 text-white">
      {/* Navigation Links */}
      <div className="mb-6 flex space-x-4">
        {/* Link back to the album page */}
        {songDetails.album ? (
          <Link
            href={`/bands/${songDetails.album.band.id}/albums/${songDetails.album.id}`}
            className="text-blue-400 hover:underline"
          >
            Back to Album ({songDetails.album.name})
          </Link>
        ) : (
          <Link
            href={`/bands/${bandId}/albums/${albumId}`}
            className="text-blue-400 hover:underline"
          >
            Back to Album
          </Link>
        )}

        {/* Link to the Mixing Board Page */}
        {/* Show only if there are existing tracks to mix */}
        {existingTracks.length > 0 && (
          <Link
            href={`/bands/${bandId}/albums/${albumId}/songs/${songId}/mix`}
            className="text-blue-400 hover:underline"
          >
            Go to Mixing Board
          </Link>
        )}
      </div>

      <h1 className="text-2xl font-bold mb-6">Edit Song: {songDetails.name}</h1>
      <p className="text-lg text-gray-400 mb-6">
        From Album: {songDetails.album?.name} by Band: {songDetails.album?.band?.name}
      </p>

      {/* Feedback Messages */}
      {isSaving && <p className="text-blue-400">Saving changes and uploading new tracks...</p>}
      {submissionError && <p className="text-red-500">Error: {submissionError}</p>}
      {successMessage && <p className="text-green-500">{successMessage}</p>}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Song Metadata Section (Editable) */}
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
                className="mt-1 block w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                disabled={isSaving} // Disable while overall saving is in progress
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
                disabled={isSaving} // Disable while overall saving is in progress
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
                disabled={isSaving} // Disable while overall saving is in progress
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
                disabled={isSaving} // Disable while overall saving is in progress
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
              className="mt-1 block w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus::ring-blue-500 focus:border-blue-500"
              disabled={isSaving} // Disable while overall saving is in progress
            ></textarea>
          </div>
        </div>

        {/* Existing Tracks Section (with Editable Names) */}
        <div className="bg-gray-800 p-6 rounded-lg shadow-xl">
          <h2 className="text-xl font-semibold mb-4">Existing Tracks</h2>
          {existingTracks.length === 0 ? (
            <p className="text-gray-400">No tracks currently uploaded for this song.</p>
          ) : (
            <ul className="space-y-3"> {/* Increased space */}
              {existingTracks.map((track) => (
                <li
                  key={track.id}
                  className={`flex flex-col sm:flex-row justify-between items-start sm:items-center bg-gray-700 p-4 rounded-md text-gray-300 space-y-2 sm:space-y-0 sm:space-x-4 ${track.isDeleting ? 'opacity-50' : ''}`}
                >
                  {/* Editable Track Name Input */}
                  <div className="flex-grow w-full sm:w-auto">
                      <label htmlFor={`existing-track-name-${track.id}`} className="sr-only">Track Name</label>
                      <input
                          id={`existing-track-name-${track.id}`}
                          type="text"
                          value={track.editedName} // Controlled component
                          onChange={(e) => handleExistingTrackNameChange(track.id, e.target.value)}
                          placeholder="Track Name"
                          className="w-full px-3 py-2 bg-gray-600 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500 text-sm"
                          disabled={isSaving || track.isDeleting || track.isSaving} // Disable while overall saving, deleting, or saving individual track
                      />
                  </div>

                  {/* Display track file info */}
                  <div className="flex-shrink-0 text-sm text-gray-500 italic truncate max-w-full sm:max-w-xs">
                      {track.originalFilename && (
                          <span className="mr-1">{track.originalFilename}</span>
                      )}
                       {track.size !== null && track.size !== undefined && track.mimeType ? (
                           <span>
                               ({(track.size / 1024 / 1024).toFixed(2)} MB, {track.mimeType})
                           </span>
                       ) : (
                           <span>(Metadata not available)</span>
                       )}
                  </div>

                  {/* Action Buttons (Delete and Save Individual Name - Optional) */}
                   <div className="flex-shrink-0 flex items-center space-x-2 mt-2 sm:mt-0">
                       {/* Individual Track Name Save Button (Optional - can rely on main save button) */}
                       {/* You could add a save button here for instant updates if preferred */}
                       {/* {track.name !== track.editedName && !track.isSaving && (
                           <button
                               type="button"
                               onClick={() => handleSaveSingleTrackName(track.id)} // Need a new handler for this
                               disabled={isSaving || track.isDeleting || track.isSaving}
                               className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-1 px-2 text-xs rounded disabled:opacity-50 disabled:cursor-not-allowed"
                           >
                               Save Name
                           </button>
                       )} */}
                        {track.isSaving && !track.isDeleting && ( // Show saving indicator if saving name
                            <span className="text-xs text-blue-400">Saving...</span>
                        )}


                       {/* Delete button for existing track */}
                       <button
                         type="button" // Important: Prevent form submission
                         onClick={() => handleDeleteExistingTrack(track.id)}
                         disabled={isSaving || track.isDeleting || track.isSaving} // Disable while overall saving, deleting, or saving individual track
                         className="text-red-500 hover:text-red-700 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                       >
                         {track.isDeleting ? 'Deleting...' : 'Delete'}
                       </button>
                   </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Add More Stems Section (File Upload for new tracks) */}
        <div className="bg-gray-800 p-6 rounded-lg shadow-xl">
          <h2 className="text-xl font-semibold mb-4">Add More Audio Stems (.wav, .mp3)</h2>
          <input
            type="file"
            accept=".wav,.mp3,audio/wav,audio/mpeg"
            multiple
            onChange={handleNewFileChange}
            className="block w-full text-sm text-gray-300
                                   file:mr-4 file:py-2 file:px-4
                                   file:rounded-full file:border-0
                                   file:text-sm file:font-semibold
                                   file:bg-blue-50 file:text-blue-700
                                   hover:file:bg-blue-100 mb-4"
            disabled={isSaving} // Disable while overall saving is in progress
          />

          {/* Display selected *new* files for upload */}
          {selectedNewFiles.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-lg font-medium text-gray-300">New Files to Upload:</h3>
              <ul className="list-disc list-inside">
                {selectedNewFiles.map((trackUpload) => (
                  <li
                    key={trackUpload.id}
                    className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-gray-700 p-3 rounded-md text-gray-300 space-y-2 sm:space-y-0 sm:space-x-4"
                  >
                    <input
                      type="text"
                      value={trackUpload.name}
                      onChange={(e) => handleNewTrackNameChange(trackUpload.id, e.target.value)}
                      placeholder="Track Name"
                      className="flex-grow w-full sm:w-auto mr-2 px-2 py-1 bg-gray-800 border border-gray-600 rounded-md text-white text-sm placeholder-gray-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                      disabled={isSaving} // Disable while overall saving is in progress
                    />
                    <span className="flex-shrink-0 text-sm text-gray-500 mr-2 italic truncate max-w-full sm:max-w-xs">
                      {trackUpload.file.name} ({(trackUpload.file.size / 1024 / 1024).toFixed(2)}{' '}
                      MB)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveNewFile(trackUpload.id)}
                      className="flex-shrink-0 text-red-500 hover:text-red-700 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed mt-2 sm:mt-0"
                      disabled={isSaving} // Disable while overall saving is in progress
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
          type="submit"
          disabled={isSaving} // Disable while overall saving is in progress
          className="w-full px-4 py-2 bg-blue-600 text-white font-semibold rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-gray-900"
        >
          {isSaving ? 'Saving...' : 'Save All Changes'} {/* Updated button text */}
        </button>
      </form>

      {/* Optional: Link back to Dashboard */}
      {/* <div className="mt-8">
                 <Link href="/dashboard" className="text-blue-400 hover:underline">
                     Back to Dashboard
                 </Link>
             </div> */}
    </div>
  );
}
