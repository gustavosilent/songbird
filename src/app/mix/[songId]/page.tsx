// src/app/mix/[songId]/page.tsx
import { MixingBoard } from '../../components/MixingBoard';
import { notFound } from 'next/navigation';
// Removed the mock SongData and Track types import, will use Prisma types transformed into SongData
import prisma from '@/lib/db'; // Import your Prisma client instance
import type { Metadata } from 'next';
import { SongData } from '@/types'; // Import the SongData type definition

interface MixingPageProps {
  params: {
    songId: string; // songId here refers to the SongVersion ID
  };
}

// Function to generate metadata for the page (Runs on Server)
export async function generateMetadata({ params }: MixingPageProps): Promise<Metadata> {
  const songVersionId = params.songId;

  // Fetch the SongVersion and its parent Song/Album/Band to get names for metadata
  try {
    const songVersion = await prisma.songVersion.findUnique({
      where: { id: songVersionId },
      include: {
        song: {
          include: {
            album: {
              include: {
                band: true, // Include band to potentially use band name in title
              },
            },
          },
        },
      },
    });

    // If song version not found, return default metadata (though notFound() will likely be triggered)
    if (!songVersion) {
      return {
        title: 'Mix Not Found',
      };
    }

    // Construct the title using fetched data
    const bandName = songVersion.song.album.band.name;
    const songName = songVersion.song.name;
    const versionName = songVersion.name;

    return {
      title: `Mix: ${bandName} - ${songName} (${versionName})`,
    };
  } catch (error) {
    console.error(`[Server] Error fetching metadata for song version ${songVersionId}:`, error);
    return {
      title: 'Mix Page', // Fallback title
    };
  }
}

// Function to fetch song data from the database (Runs on Server)
// This replaces the mock getSongData function
async function getRealSongData(songVersionId: string): Promise<SongData | null> {
  console.log(`[Server] getRealSongData called for song version: ${songVersionId}`);

  // Fetch the SongVersion from the database
  // Include all necessary relations: tracks, and parent song/album/band for required data
  try {
    const songVersion = await prisma.songVersion.findUnique({
      where: { id: songVersionId },
      include: {
        tracks: true, // Include the tracks associated with this version
        song: {
          // Include the parent song
          include: {
            album: {
              // Include the album the song belongs to
              include: {
                band: true, // Include the band the album belongs to
              },
            },
          },
        },
      },
    });

    // If song version is not found in the database, return null
    if (!songVersion) {
      console.log(`[Server] Song version with ID ${songVersionId} not found in DB.`);
      return null;
    }

    // Transform the fetched Prisma data into the SongData type expected by MixingBoard
    const songData: SongData = {
      id: songVersion.id, // SongVersion ID
      name: songVersion.name, // SongVersion Name
      description: songVersion.description, // SongVersion Description
      tracks: songVersion.tracks, // Include the fetched tracks
      songId: songVersion.songId, // Parent Song ID

      // Include data from parent relations required by SongData type
      songName: songVersion.song.name, // Parent Song Name
      albumId: songVersion.song.albumId, // Parent Album ID
      bandId: songVersion.song.album.bandId, // Parent Band ID

      // collaboration features will be added later
      comments: [], // Initialize as empty (will fetch client-side later)
      votes: [], // Initialize as empty (will fetch client-side later)
      // userSettings and userMasterVolume are fetched client-side by MixingBoard
      userSettings: undefined,
      userMasterVolume: undefined,
    };

    console.log(
      `[Server] Successfully fetched and structured data for song version ${songVersionId}`
    );
    return songData;
  } catch (error) {
    console.error(`[Server] Error fetching data for song version ${songVersionId}:`, error);
    // If any database error occurs, return null to trigger notFound or an error state
    return null;
  }
}

// The main Page component (Runs on Server)
export default async function MixingPage({ params }: MixingPageProps) {
  // songId here refers to the SongVersion ID from the URL
  const songVersionId = params.songId;

  console.log('[Server] MixingPage rendering for songVersionId:', songVersionId);

  // Fetch the real song data from the database
  const songData = await getRealSongData(songVersionId);

  // If song data is not found (either not in DB or fetch error), render the notFound page
  if (!songData) {
    console.log(`[Server] songData not available for ${songVersionId}, rendering notFound.`);
    notFound(); // Trigger the not-found.tsx page
  }

  // If song data is found, pass it to the Client Component MixingBoard
  // MixingBoard will handle authentication checks and client-side data fetching (settings, audio)
  console.log('[Server] Rendering MixingBoard Client Component with fetched data.');
  return (
    <div className="container mx-auto p-4">
      {/* MixingBoard component receives the real song data */}
      <MixingBoard songData={songData} />
    </div>
  );
}

// Ensure src/app/mix/[songId]/not-found.tsx exists from previous steps.
// Make sure your SongData type in src/types/index.ts matches the structure
// being returned by getRealSongData.
