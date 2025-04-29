// src/app/admin/data/page.tsx
'use client'; // *** ENSURE THIS IS THE VERY FIRST LINE ***

import { useState, useEffect, useCallback } from 'react'; // Import necessary hooks

// Define types based on the data structure returned by the API
// These should match the Prisma query includes in src/app/api/admin/data/route.ts
// Add isDeleting flag for UI feedback during deletion
interface Track {
  id: string;
  name: string; // Ensure name is included
  fileUrl: string; // Ensure fileUrl is included
  icon: string | null; // Ensure icon is included
  mimeType: string | null; // Ensure mimeType is included
  size: number | null; // Ensure size is included
  originalFilename: string | null; // Ensure originalFilename is included
  isDeleting?: boolean; // Add optional flag for UI state
}

interface SongVersion {
  id: string;
  name: string; // Ensure name is included
  tracks: Track[]; // Assuming tracks are included
  // Add other SongVersion fields
}

interface Song {
  id: string;
  name: string; // Ensure name is included
  lyrics: string | null; // Ensure lyrics is included
  bpm: number | null; // Ensure bpm is included
  key: string | null; // Ensure key is included
  authors: string | null; // Ensure authors is included
  versions: SongVersion[]; // Assuming versions are included
  // Add other Song fields
}

interface Album {
  id: string;
  name: string; // Ensure name is included
  songs: Song[]; // Assuming songs are included
  // Add other Album fields
}

// Define the type for the User details included in the membership
interface MemberUser {
  id: string;
  name: string | null; // Assuming name can be null
  email: string | null; // Assuming email can be null
}

// Define the type for the UserOnBand (membership) entry
interface BandMembership {
  userId: string;
  bandId: string;
  user: MemberUser; // Include the related user details
  // Add other UserOnBand fields like 'role' if you have one
  // role: string;
}

interface Band {
  id: string;
  name: string; // Ensure name is included
  albums: Album[]; // Assuming albums are included
  // Add other Band fields (e.g., description, logoUrl)
  description?: string | null; // Include description if fetched
  // logoUrl?: string | null;
  members: BandMembership[]; // Include the members relation
}

export default function AdminDataPage() {
  // --- State for fetched data ---
  const [bands, setBands] = useState<Band[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // --- End State for fetched data ---

  // --- State for Revoke Action ---
  const [revokingMembershipId, setRevokingMembershipId] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [revokeSuccess, setRevokeSuccess] = useState<string | null>(null);
  // --- End State for Revoke Action ---

  // --- State for Delete Actions (Song, Album, Band, Track) ---
  const [deletingSongId, setDeletingSongId] = useState<string | null>(null);
  const [deletingAlbumId, setDeletingAlbumId] = useState<string | null>(null);
  const [deletingBandId, setDeletingBandId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null); // General delete error
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null); // General delete success
  // --- End State for Delete Actions ---

  // --- State for managing accordion open/close state (MOVED TO TOP) ---
  const [openBands, setOpenBands] = useState<Set<string>>(new Set());
  const [openAlbums, setOpenAlbums] = useState<Set<string>>(new Set());
  const [openSongs, setOpenSongs] = useState<Set<string>>(new Set());
  const [openVersions, setOpenVersions] = useState<Set<string>>(new Set());
  // --- End State for accordion ---

  // --- Fetch Data Function ---
  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setRevokeSuccess(null); // Clear messages on re-fetch
    setRevokeError(null);
    setDeleteSuccess(null); // Clear delete messages on re-fetch
    setDeleteError(null);
    // Clear specific delete state as well
    setDeletingBandId(null);
    setDeletingAlbumId(null);
    setDeletingSongId(null);

    try {
      // Call the admin data API route
      const response = await fetch('/api/admin/data');

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || response.statusText || 'Failed to fetch admin data');
      }
      const data = await response.json();
      console.log('[Admin Data] Fetched data:', data);
      setBands(data.bands || []);
    } catch (err: any) {
      console.error('[Admin Data] Error fetching data:', err);
      setError(`Could not load data: ${err.message || 'An unknown error occurred'}`);
      setBands([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // --- Effect to Call fetchData ---
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // --- Implement handleRevokeAccess ---
  const handleRevokeAccess = useCallback(
    async (userId: string, bandId: string) => {
      const membershipId = `${userId}-${bandId}`;
      if (revokingMembershipId === membershipId) return;

      console.log(
        `[Admin Data] Attempting to revoke access for User ${userId} from Band ${bandId}`
      );
      setRevokingMembershipId(membershipId);
      setRevokeError(null);
      setRevokeSuccess(null);

      try {
        const response = await fetch(`/api/admin/memberships`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, bandId }),
        });

        const data = await response.json();

        if (!response.ok) {
          console.error('[Admin Data] API Error revoking access:', data);
          throw new Error(data.message || response.statusText || 'Failed to revoke access');
        }

        console.log(
          `[Admin Data] Access revoked successfully for User ${userId} from Band ${bandId}`
        );
        setRevokeSuccess(data.message || 'Membership revoked successfully!');

        setBands((prevBands) =>
          prevBands.map((band) => {
            if (band.id === bandId) {
              return {
                ...band,
                members: band.members.filter((m) => m.userId !== userId),
              };
            }
            return band;
          })
        );
      } catch (err: any) {
        console.error('[Admin Data] Error revoking access:', err);
        setRevokeError(`Could not revoke access: ${err.message || 'An unknown error occurred'}`);
      } finally {
        setRevokingMembershipId(null);
      }
    },
    [revokingMembershipId, setRevokingMembershipId, setRevokeError, setRevokeSuccess, setBands]
  );

  // --- Implement handleDeleteSong ---
  const handleDeleteSong = useCallback(
    async (songId: string, albumId: string) => {
      if (deletingSongId === songId) return;

      console.log(`[Admin Data] Attempting to delete Song: ${songId}`);
      setDeletingSongId(songId);
      setDeleteError(null);
      setDeleteSuccess(null);

      try {
        // Assuming you have a DELETE /api/songs/[songId] route for deleting the song and its tracks/files
        const response = await fetch(`/api/songs/${songId}`, {
          method: 'DELETE',
        });

        const data = await response.json();

        if (!response.ok) {
          console.error('[Admin Data] API Error deleting song:', data);
          throw new Error(data.message || response.statusText || 'Failed to delete song');
        }

        console.log(`[Admin Data] Song deleted: ${data.deletedSongId || songId}.`); // API might return deleted ID
        setDeleteSuccess(data.message || 'Song deleted successfully!');

        // Update the UI to remove the deleted song
        setBands((prevBands) =>
          prevBands.map((band) => ({
            ...band,
            albums: band.albums.map((album) => {
              if (album.id === albumId) {
                return {
                  ...album,
                  songs: album.songs.filter((song) => song.id !== songId),
                };
              }
              return album;
            }),
          }))
        );
      } catch (err: any) {
        console.error('[Admin Data] Error deleting song:', err);
        setDeleteError(`Could not delete song: ${err.message || 'An unknown error occurred'}`);
      } finally {
        setDeletingSongId(null);
      }
    },
    [deletingSongId, setDeletingSongId, setDeleteError, setDeleteSuccess, setBands]
  );

  // --- Implement handleDeleteAlbum ---
  const handleDeleteAlbum = useCallback(
    async (albumId: string, bandId: string) => {
      if (deletingAlbumId === albumId) return;

      console.log(`[Admin Data] Attempting to delete Album: ${albumId}`);
      setDeletingAlbumId(albumId);
      setDeleteError(null);
      setDeleteSuccess(null);

      try {
        // Assuming you have a DELETE /api/admin/albums route or similar for deleting albums
        // If using /api/albums/[albumId], adjust fetch URL
        const response = await fetch(`/api/albums/${albumId}`, {
          // Assuming DELETE /api/albums/[albumId]
          method: 'DELETE',
        });

        const data = await response.json();

        if (!response.ok) {
          console.error('[Admin Data] API Error deleting album:', data);
          throw new Error(data.message || response.statusText || 'Failed to delete album');
        }

        console.log(`[Admin Data] Album deleted: ${data.deletedAlbumId || albumId}.`); // API might return deleted ID
        setDeleteSuccess(data.message || 'Album deleted successfully!');

        // Update the UI to remove the deleted album (and its nested songs/versions/tracks)
        setBands((prevBands) =>
          prevBands.map((band) => {
            if (band.id === bandId) {
              return {
                ...band,
                albums: band.albums.filter((album) => album.id !== albumId),
              };
            }
            return band;
          })
        );
      } catch (err: any) {
        console.error('[Admin Data] Error deleting album:', err);
        setDeleteError(`Could not delete album: ${err.message || 'An unknown error occurred'}`);
      } finally {
        setDeletingAlbumId(null);
      }
    },
    [deletingAlbumId, setDeletingAlbumId, setDeleteError, setDeleteSuccess, setBands]
  );

  // --- Implement handleDeleteBand ---
  const handleDeleteBand = useCallback(
    async (bandId: string) => {
      if (deletingBandId === bandId) return;

      console.log(`[Admin Data] Attempting to delete Band: ${bandId}`);
      setDeletingBandId(bandId);
      setDeleteError(null);
      setDeleteSuccess(null);

      try {
        // Assuming you have a DELETE /api/admin/bands route or /api/bands/[bandId]
        const response = await fetch(`/api/bands/${bandId}`, {
          // Assuming DELETE /api/bands/[bandId]
          method: 'DELETE',
        });

        const data = await response.json();

        if (!response.ok) {
          console.error('[Admin Data] API Error deleting band:', data);
          throw new Error(data.message || response.statusText || 'Failed to delete band');
        }

        console.log(`[Admin Data] Band deleted: ${data.deletedBandId || bandId}.`); // API might return deleted ID
        setDeleteSuccess(data.message || 'Band deleted successfully!');

        setBands((prevBands) => prevBands.filter((band) => band.id !== bandId));
      } catch (err: any) {
        console.error('[Admin Data] Error deleting band:', err);
        setDeleteError(`Could not delete band: ${err.message || 'An unknown error occurred'}`);
      } finally {
        setDeletingBandId(null);
      }
    },
    [deletingBandId, setDeletingBandId, setDeleteError, setDeleteSuccess, setBands]
  );

  // --- Implement handleDeleteTrack ---
  // This function is similar to the one in the EditSongPage
  const handleDeleteTrack = useCallback(
    async (trackId: string, songId: string, albumId: string, bandId: string) => {
      if (!confirm('Are you sure you want to delete this track? This cannot be undone.')) {
        return; // User cancelled
      }

      console.log(`[Admin Data] Attempting to delete track: ${trackId}`);
      // Set isDeleting flag on the specific track for UI feedback
      setBands((prevBands) =>
        prevBands.map((band) => {
          if (band.id === bandId) {
            return {
              ...band,
              albums: band.albums.map((album) => {
                if (album.id === albumId) {
                  return {
                    ...album,
                    songs: album.songs.map((song) => {
                      if (song.id === songId) {
                        return {
                          ...song,
                          versions: song.versions.map((version) => {
                            return {
                              ...version,
                              tracks: version.tracks.map((track) =>
                                track.id === trackId ? { ...track, isDeleting: true } : track
                              ),
                            };
                          }),
                        };
                      }
                      return song;
                    }),
                  };
                }
                return album;
              }),
            };
          }
          return band;
        })
      );

      setDeleteError(null); // Clear previous errors
      setDeleteSuccess(null);

      try {
        // Call the DELETE /api/tracks/[trackId] API route
        const response = await fetch(`/api/tracks/${trackId}`, {
          method: 'DELETE',
        });

        const data = await response.json();

        if (!response.ok) {
          console.error('[Admin Data] API Error deleting track:', data);
          throw new Error(data.message || 'Failed to delete track');
        }

        console.log(`[Admin Data] Track ${trackId} deleted successfully.`);
        setDeleteSuccess(data.message || 'Track deleted successfully!');

        // --- Update UI state: Remove the track from the bands state ---
        setBands((prevBands) =>
          prevBands.map((band) => {
            if (band.id === bandId) {
              return {
                ...band,
                albums: band.albums.map((album) => {
                  if (album.id === albumId) {
                    return {
                      ...album,
                      songs: album.songs.map((song) => {
                        if (song.id === songId) {
                          return {
                            ...song,
                            versions: song.versions.map((version) => {
                              return {
                                ...version,
                                tracks: version.tracks.filter((track) => track.id !== trackId),
                              };
                            }),
                          };
                        }
                        return song;
                      }),
                    };
                  }
                  return album;
                }),
              };
            }
            return band;
          })
        );
        // --- End UI update ---
      } catch (err: any) {
        console.error('[Admin Data] Error deleting track:', err);
        setDeleteError(`Could not delete track: ${err.message || 'An unknown error occurred.'}`);
        // Reset isDeleting flag on error
        setBands((prevBands) =>
          prevBands.map((band) => {
            if (band.id === bandId) {
              return {
                ...band,
                albums: band.albums.map((album) => {
                  if (album.id === albumId) {
                    return {
                      ...album,
                      songs: album.songs.map((song) => {
                        if (song.id === songId) {
                          return {
                            ...song,
                            versions: song.versions.map((version) => {
                              return {
                                ...version,
                                tracks: version.tracks.map((track) =>
                                  track.id === trackId ? { ...track, isDeleting: false } : track
                                ),
                              };
                            }),
                          };
                        }
                        return song;
                      }),
                    };
                  }
                  return album;
                }),
              };
            }
            return band;
          })
        );
      }
    },
    [setBands, setDeleteError, setDeleteSuccess]
  ); // Dependencies: State setters

  if (isLoading) {
    return (
      <div className="container mx-auto p-8 text-white text-center">
        <p>Loading diagnostic data...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-8 text-red-500 text-center">
        <p>Error: {error}</p>
      </div>
    );
  }

  // State for managing accordion open/close state
  // MOVED THESE TO THE TOP OF THE COMPONENT FUNCTION
  // const [openBands, setOpenBands] = useState<Set<string>>(new Set());
  // const [openAlbums, setOpenAlbums] = useState<Set<string>>(new Set());
  // const [openSongs, setOpenSongs] = useState<Set<string>>(new Set());
  // const [openVersions, setOpenVersions] = useState<Set<string>>(new Set());

  // Toggle functions for accordions
  const toggleBand = (bandId: string) => {
    setOpenBands((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(bandId)) {
        newSet.delete(bandId);
      } else {
        newSet.add(bandId);
      }
      return newSet;
    });
  };
  const toggleAlbum = (albumId: string) => {
    setOpenAlbums((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(albumId)) {
        newSet.delete(albumId);
      } else {
        newSet.add(albumId);
      }
      return newSet;
    });
  };
  const toggleSong = (songId: string) => {
    setOpenSongs((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(songId)) {
        newSet.delete(songId);
      } else {
        newSet.add(songId);
      }
      return newSet;
    });
  };
  const toggleVersion = (versionId: string) => {
    setOpenVersions((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(versionId)) {
        newSet.delete(versionId);
      } else {
        newSet.add(versionId);
      }
      return newSet;
    });
  };

  return (
    <div className="container mx-auto p-4 text-white">
      <h1 className="text-2xl font-bold mb-6">Database Diagnostic Data</h1>
      {/* Display Revoke Error message */}
      {revokeError && (
        <div className="bg-red-800 p-3 rounded-lg mb-4 text-red-200">{revokeError}</div>
      )}
      {/* Display Revoke Success message */}
      {revokeSuccess && (
        <div className="bg-green-800 p-3 rounded-lg mb-4 text-green-200">{revokeSuccess}</div>
      )}
      {/* Display Delete Error message */}
      {deleteError && (
        <div className="bg-red-800 p-3 rounded-lg mb-4 text-red-200">{deleteError}</div>
      )}
      {/* Display Delete Success message */}
      {deleteSuccess && (
        <div className="bg-green-800 p-3 rounded-lg mb-4 text-green-200">{deleteSuccess}</div>
      )}

      {bands.length === 0 ? (
        <p>No bands found in the database.</p>
      ) : (
        <div className="space-y-8">
          {bands.map((band) => (
            <div
              key={band.id}
              className="bg-gray-800 p-6 rounded-lg shadow-xl border border-gray-700"
            >
              {/* Band Header (Clickable for Accordion) */}
              <div
                className="flex justify-between items-center cursor-pointer"
                onClick={() => toggleBand(band.id)}
              >
                <h2 className="text-xl font-bold">
                  Band: {band.name} <span className="text-sm text-gray-500">({band.id})</span>
                </h2>
                {/* Delete Band Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteBand(band.id);
                  }} // Stop propagation to prevent accordion toggle
                  className="bg-red-600 hover:bg-red-700 text-white font-bold py-1 px-3 text-xs rounded disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={deletingBandId === band.id}
                >
                  {deletingBandId === band.id ? 'Deleting...' : 'Delete Band'}
                </button>
              </div>

              {/* Band Content (Accordion) */}
              {openBands.has(band.id) && (
                <div className="mt-4 space-y-4 ml-4 border-l border-gray-700 pl-4">
                  {/* Display other band fields if fetched */}
                  {band.description && (
                    <p className="text-sm text-gray-400">Desc: {band.description}</p>
                  )}

                  {/* Display Band Members */}
                  <div className="space-y-3">
                    <h3 className="text-lg font-semibold mb-3">Members:</h3>
                    {band.members.length === 0 ? (
                      <p className="text-gray-400 text-sm">No members in this band.</p>
                    ) : (
                      <ul className="space-y-2">
                        {band.members.map((membership) => (
                          <li
                            key={membership.userId}
                            className="text-gray-300 text-sm flex justify-between items-center"
                          >
                            <span>
                              User: {membership.user.name || membership.user.email}{' '}
                              <span className="text-xs text-gray-500">({membership.userId})</span>
                            </span>
                            {/* Revoke Access Button */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRevokeAccess(membership.userId, membership.bandId);
                              }} // Stop propagation
                              className="bg-red-600 hover:bg-red-700 text-white font-bold py-1 px-3 text-xs rounded disabled:opacity-50 disabled:cursor-not-allowed"
                              disabled={
                                revokingMembershipId === `${membership.userId}-${membership.bandId}`
                              }
                            >
                              {revokingMembershipId === `${membership.userId}-${membership.bandId}`
                                ? 'Revoking...'
                                : 'Revoke Access'}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {/* End Display Band Members */}

                  {band.albums.length === 0 ? (
                    <p className="text-gray-400 mt-4 text-sm">No albums for this band.</p>
                  ) : (
                    <div className="mt-4 space-y-6">
                      <h3 className="text-lg font-semibold mb-3">Albums:</h3>

                      {band.albums.map((album) => (
                        <div key={album.id} className="bg-gray-700 p-4 rounded-md shadow-inner">
                          {/* Album Header (Clickable for Accordion) */}
                          <p
                            className="text-md font-medium text-gray-300 mb-3 flex justify-between items-center cursor-pointer"
                            onClick={() => toggleAlbum(album.id)}
                          >
                            Album: {album.name}{' '}
                            <span className="text-sm text-gray-500">({album.id})</span>
                            {/* Delete Album Button */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteAlbum(album.id, band.id);
                              }} // Stop propagation
                              className="bg-red-600 hover:bg-red-700 text-white font-bold py-1 px-3 text-xs rounded disabled:opacity-50 disabled:cursor-not-allowed"
                              disabled={deletingAlbumId === album.id}
                            >
                              {deletingAlbumId === album.id ? 'Deleting...' : 'Delete Album'}
                            </button>
                          </p>

                          {/* Album Content (Accordion) */}
                          {openAlbums.has(album.id) && (
                            <div className="mt-3 space-y-4 ml-4 border-l border-gray-600 pl-4">
                              {album.songs.length === 0 ? (
                                <p className="text-gray-400 text-sm">No songs in this album.</p>
                              ) : (
                                <div className="space-y-4">
                                  <h4 className="text-base font-medium mb-2">Songs:</h4>
                                  {album.songs.map((song) => (
                                    <div
                                      key={song.id}
                                      className="bg-gray-600 p-3 rounded-md shadow-sm"
                                    >
                                      {/* Song Header (Clickable for Accordion) */}
                                      <div
                                        className="flex justify-between items-center cursor-pointer"
                                        onClick={() => toggleSong(song.id)}
                                      >
                                        <p className="text-sm text-gray-300">
                                          Song: {song.name}{' '}
                                          <span className="text-xs text-gray-500">({song.id})</span>
                                        </p>
                                        {/* Delete Song Button */}
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDeleteSong(song.id, album.id);
                                          }} // Stop propagation
                                          className="bg-red-600 hover:bg-red-700 text-white font-bold py-1 px-3 text-xs rounded disabled:opacity-50 disabled:cursor-not-allowed"
                                          disabled={deletingSongId === song.id}
                                        >
                                          {deletingSongId === song.id
                                            ? 'Deleting...'
                                            : 'Delete Song'}
                                        </button>
                                      </div>

                                      {/* Song Content (Accordion) */}
                                      {openSongs.has(song.id) && (
                                        <div className="mt-3 space-y-4 ml-4 border-l border-gray-500 pl-4">
                                          {/* Display Song Metadata */}
                                          <div className="text-sm text-gray-400 space-y-1">
                                            <p>
                                              <strong>Metadata:</strong>
                                            </p>
                                            <p>BPM: {song.bpm ?? 'N/A'}</p>
                                            <p>Key: {song.key || 'N/A'}</p>
                                            <p>Authors: {song.authors || 'N/A'}</p>
                                            <p>Lyrics: {song.lyrics || 'N/A'}</p>
                                          </div>

                                          {/* Display Song Versions */}
                                          {song.versions.length === 0 ? (
                                            <p className="text-gray-400 text-sm mt-3">
                                              No versions for this song.
                                            </p>
                                          ) : (
                                            <div className="mt-3 space-y-4">
                                              <h5 className="text-sm font-medium mb-2">
                                                Versions:
                                              </h5>
                                              {song.versions.map((version) => (
                                                

                                                <div
                                                  key={version.id}
                                                >
                                                {version.tracks.length > 0 && (
                                                  <div className="bg-gray-500 p-3 rounded-md shadow-xs">
                                                    <div
                                                      className="flex justify-between items-center cursor-pointer"
                                                      onClick={() => toggleVersion(version.id)}
                                                    >
                                                      <p className="text-sm text-gray-200">
                                                        Version: {version.name}{' '}
                                                        <span className="text-xs text-gray-400">
                                                          ({version.id})
                                                        </span>
                                                      </p>
                                                      {/* No delete button for Version for now, cascade from Song */}
                                                    </div>
                                                  </div>
                                                )}
                                                  

                                                  {/* Version Content (Accordion) */}
                                                  {openVersions.has(version.id) && (
                                                    <div className="mt-3 space-y-3 ml-4 border-l border-gray-400 pl-4">
                                                      {/* Display Tracks */}
                                                      {version.tracks.length === 0 ? (
                                                        <p className="text-gray-400 text-xs">
                                                          No tracks in this version.
                                                        </p>
                                                      ) : (
                                                        <div className="space-y-2">
                                                          <h6 className="text-xs font-medium mb-1">
                                                            Tracks:
                                                          </h6>
                                                          {version.tracks.map((track) => (
                                                            <div
                                                              key={track.id}
                                                              className={`bg-gray-400 p-2 rounded-sm shadow-xxs flex justify-between items-center text-gray-800 text-xs ${track.isDeleting ? 'opacity-50' : ''}`}
                                                            >
                                                              {/* Display Track Name and Info */}
                                                              <div className="flex-grow">
                                                                <span className="font-medium mr-1">
                                                                  {track.name}
                                                                </span>
                                                                <span className="text-gray-600">
                                                                  ({track.id})
                                                                </span>
                                                                {/* Display metadata if available */}
                                                                {track.size !== null &&
                                                                  track.size !== undefined &&
                                                                  track.mimeType && (
                                                                    <span className="text-gray-600 ml-1">
                                                                      (
                                                                      {(
                                                                        track.size /
                                                                        1024 /
                                                                        1024
                                                                      ).toFixed(2)}{' '}
                                                                      MB, {track.mimeType})
                                                                    </span>
                                                                  )}
                                                                {/* Display original filename if available */}
                                                                {track.originalFilename && (
                                                                  <span className="text-gray-600 ml-1">
                                                                    ({track.originalFilename})
                                                                  </span>
                                                                )}
                                                              </div>

                                                              {/* --- Add Delete Track Button --- */}
                                                              <button
                                                                onClick={(e) => {
                                                                  e.stopPropagation();
                                                                  handleDeleteTrack(
                                                                    track.id,
                                                                    song.id,
                                                                    album.id,
                                                                    band.id
                                                                  );
                                                                }} // Stop propagation, pass all parent IDs
                                                                className="bg-red-600 hover:bg-red-700 text-white font-bold py-0.5 px-2 text-xs rounded disabled:opacity-50 disabled:cursor-not-allowed ml-2"
                                                                // Disable while deleting this specific track
                                                                disabled={track.isDeleting === true}
                                                              >
                                                                {track.isDeleting
                                                                  ? 'Deleting...'
                                                                  : 'Delete'}
                                                              </button>
                                                              {/* --- End Add Delete Track Button --- */}
                                                            </div>
                                                          ))}
                                                        </div>
                                                      )}
                                                      {/* End Display Tracks */}
                                                    </div>
                                                  )}
                                                  {/* End Version Content */}
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                          {/* End Display Song Versions */}
                                        </div>
                                      )}
                                      {/* End Song Content */}
                                    </div>
                                  ))}
                                </div>
                              )}
                              {/* End Display Songs */}
                            </div>
                          )}
                          {/* End Album Content */}
                        </div>
                      ))}
                    </div>
                  )}
                  {/* End Display Albums */}
                </div>
              )}
              {/* End Band Content */}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
