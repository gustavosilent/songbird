// src/components/BandCard.tsx
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation'; // Import useRouter

// Import necessary types
// Ensure these types match your Prisma schema and the data fetched by the API
import { Band, Album, Song, SongVersion, Track } from '@/types';

// Define a type that matches the data structure passed to BandCard
// This should align with the BandWithDetails interface in dashboard/page.tsx
interface BandCardProps {
  band: Band & {
    albums: (Album & {
      songs: (Song & {
        versions: (SongVersion & {
          tracks: Track[]; // Include tracks for instrument count
        })[];
      })[];
    })[];
    // Include other Band fields if needed and fetched (e.g., description, logoUrl)
    description?: string | null; // Include description if fetched
    // logoUrl?: string | null;
  };
  // Optional: Add handlers for actions like leaving band, etc.
  // onLeaveBand?: (bandId: string) => void;
}

export function BandCard({ band }: BandCardProps) {
  const router = useRouter(); // Initialize useRouter hook
  // State to manage the collapsible song list visibility
  const [isSongsCollapsed, setIsSongsCollapsed] = useState(true);

  // Calculate total number of songs across all albums
  const totalSongs = band.albums.reduce((count, album) => {
    return count + album.songs.length;
  }, 0);

  // Function to toggle the collapsible section
  const toggleSongsCollapse = () => {
    setIsSongsCollapsed(!isSongsCollapsed);
  };

  // Handle click on the album section to navigate
  const handleAlbumClick = (albumId: string) => {
    router.push(`/bands/${band.id}/albums/${albumId}`);
  };

  return (
    <div className="bg-gray-800 p-6 rounded-lg shadow-xl border border-gray-700 text-white">
      {/* Band Header */}
      <div className="flex items-center mb-4">
        {/* Placeholder for Band Logo */}
        <div className="w-12 h-12 bg-gray-700 rounded-full flex items-center justify-center text-gray-400 text-sm mr-4">
          Logo {/* Replace with actual logo later */}
        </div>
        {/* Band Name and Description */}
        <div className="flex-grow">
          {' '}
          {/* Use flex-grow to push button to the right */}
          <h2 className="text-xl font-bold">{band.name}</h2>
          <p className="text-sm text-gray-400">
            {band.description || 'No description provided.'}
          </p>{' '}
          {/* Display description if exists */}
        </div>
        {/* Add Album Button */}
        <Link
          href={`/bands/${band.id}/albums/create`} // Link to the new album creation page
          className="ml-auto bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg text-sm flex items-center"
        >
          <svg
            className="w-4 h-4 mr-1"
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
          Add Album
        </Link>
        {/* Optional: Band actions like Edit Band, Leave Band */}
        {/* <div className="ml-4 flex space-x-2">
                     <button className="text-sm text-blue-400 hover:underline">Edit</button>
                     <button className="text-sm text-red-400 hover:underline">Leave</button>
                 </div> */}
      </div>

      {/* Collapsible Song List Toggle */}
      <button
        onClick={toggleSongsCollapse}
        className="w-full text-left text-blue-400 hover:underline mt-4 focus:outline-none"
        aria-expanded={!isSongsCollapsed}
        aria-controls={`songs-list-${band.id}`}
      >
        Songs ({totalSongs}){' '}
        <span className="inline-block transform transition-transform duration-200">
          {isSongsCollapsed ? '▼' : '▲'}
        </span>
      </button>

      {/* Collapsible Song List Content */}
      {/* Only render this section if not collapsed */}
      {!isSongsCollapsed && (
        <div
          id={`songs-list-${band.id}`}
          className="mt-4 space-y-4 ml-4 border-l border-gray-700 pl-4"
        >
          {/* Check if the band has any albums */}
          {band.albums.length === 0 ? (
            <div className="text-gray-400 text-sm">
              <p>No albums yet.</p>
            </div>
          ) : (
            // If albums exist, map through them
            <div className="space-y-6">
              {' '}
              {/* Added spacing between albums */}
              {band.albums.map((album) => (
                <div key={album.id} className="ml-4 mt-4 bg-gray-700 p-4 rounded-md">
                  {' '}
                  {/* Basic styling for an album block */}
                  {/* Album Header */}
                  <div className="flex justify-between items-center mb-3">
                    <h4 className="text-lg font-semibold text-gray-200">
                      {album.name} ({album.songs.length} songs)
                    </h4>
                    {/* --- Add "Add Song" Button/Link --- */}
                    {/* Link to the Create Song page for this specific album */}
                    <Link
                      href={`/bands/${band.id}/albums/${album.id}/create-song`}
                      className="bg-blue-500 hover:bg-blue-600 text-white text-xs font-bold py-1 px-3 rounded"
                    >
                      + Add Song
                    </Link>
                    {/* --- End "Add Song" Button/Link --- */}
                  </div>
                  {/* List Songs for this Album */}
                  {album.songs.length === 0 ? (
                    <p className="text-gray-400 text-sm">No songs in this album.</p>
                  ) : (
                    <ul className="space-y-2">
                      {album.songs.map((song) => (
                        <li
                          key={song.id}
                          className="flex justify-between items-center text-gray-300 text-sm"
                        >
                          <span>{song.name}</span>
                          {/* --- Add Link to Mixing Board --- */}
                          {/* Link to the Mixing Board page for this specific song */}
                          {/* You might want to only show this if the song has at least one version/track */}
                          {song.versions &&
                          song.versions.length > 0 &&
                          song.versions[0].tracks.length > 0 ? (
                            <div className="flex space-x-2">
                              <Link
                                href={`/bands/${band.id}/albums/${album.id}/songs/${song.id}/edit`}
                                className="text-white hover:underline text-xs bg-green-600 hover:bg-green-700 py-1 px-2 rounded text-sm"
                              >
                                Edit
                              </Link>
                              <Link
                                href={`/bands/${band.id}/albums/${album.id}/songs/${song.id}/mix`}
                                className="text-white hover:underline text-xs bg-blue-600 hover:bg-blue-700 py-1 px-2 rounded text-sm"
                              >
                                Mix
                              </Link>
                            </div>
                          ) : (
                            // Optional: Indicate if no tracks are available for mixing
                            <span className="text-gray-500 text-xs">No tracks to mix</span>
                          )}
                          {/* --- End Link to Mixing Board --- */}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
