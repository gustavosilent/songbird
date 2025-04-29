// src/app/bands/[bandId]/page.tsx
import { getServerSession } from 'next-auth';
import { authOptions } from '../../api/auth/[...nextauth]/route';
import { redirect } from 'next/navigation';
import prisma from '@/lib/db';
import { notFound } from 'next/navigation';
import Link from 'next/link';

interface BandPageProps {
  params: {
    bandId: string;
  };
}

export default async function BandPage({ params }: BandPageProps) {
  const bandId = params.bandId;

  console.log(`[Server] BandPage rendering for Band ID: ${bandId}`);

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    console.log(
      `[Server] BandPage: User not authenticated, redirecting to signin for Band ID: ${bandId}`
    );
    redirect(`/auth/signin?callbackUrl=/bands/${bandId}`);
  }
  const authenticatedUserId = session.user.id;
  console.log(`[Server] BandPage: User ${authenticatedUserId} is authenticated.`);

  // Fetch the band, including its members, albums, and songs/versions within albums
  try {
    const band = await prisma.band.findUnique({
      where: { id: bandId },
      include: {
        members: {
          // Include members as before
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        albums: {
          // Include albums associated with this band
          include: {
            songs: {
              // Include songs within each album
              include: {
                versions: true, // Include versions for each song
              },
            },
          },
        },
      },
    });

    console.log(
      `[Server] BandPage: Prisma fetch (band with members, albums, songs) for Band ID ${bandId} successful.`
    );

    if (!band) {
      console.log(`[Server] BandPage: Band with ID ${bandId} not found. Triggering notFound().`);
      notFound();
    }

    const isMember = band.members.some((memberEntry) => memberEntry.userId === authenticatedUserId);
    console.log(
      `[Server] BandPage: User ${authenticatedUserId} is ${isMember ? 'a' : 'NOT a'} member of band ${band.name}.`
    );

    console.log(`[Server] BandPage: Rendering details for Band: ${band.name}`);

    return (
      <div className="container mx-auto p-4 text-white">
        <div className="mb-4">
          <Link href="/dashboard" className="text-blue-500 hover:underline text-sm">
            &larr; Back to Dashboard
          </Link>
        </div>

        <h1 className="text-3xl font-bold mb-4">{band.name}</h1>

        {band.description && <p className="text-gray-300 mb-6">{band.description}</p>}

        {/* Section for Band Members */}
        <div className="mt-8">
          <h2 className="text-2xl font-semibold mb-4">Members</h2>
          {band.members.length === 0 ? (
            <p className="text-gray-400">This band currently has no members.</p>
          ) : (
            <ul className="space-y-2">
              {band.members.map((memberEntry) => (
                <li key={memberEntry.user.id} className="text-gray-300">
                  {memberEntry.user.name} ({memberEntry.user.email})
                </li>
              ))}
            </ul>
          )}
          {/* TODO: Add functionality to invite/add members (Requires new UI/API) */}
        </div>

        {/* Section for Band Projects (Albums and Songs) */}
        <div className="mt-8">
          <h2 className="text-2xl font-semibold mb-4">Band Projects</h2>

          {band.albums.length === 0 ? (
            // Message if the band has no albums or songs
            <p className="text-gray-400">This band does not have any projects yet.</p>
          ) : (
            // List albums and their songs
            <div className="space-y-6">
              {band.albums.map((album) => (
                <div key={album.id} className="bg-gray-800 p-4 rounded-lg shadow">
                  <h3 className="text-xl font-semibold mb-3">{album.name}</h3> {/* Album Name */}
                  {album.songs.length === 0 ? (
                    <p className="text-gray-500 text-sm">No songs in this album.</p>
                  ) : (
                    // List songs within the album
                    <ul className="space-y-2">
                      {album.songs.map((song) => (
                        <li key={song.id} className="text-gray-300">
                          <span className="font-medium">{song.name}</span> {/* Song Name */}
                          {song.versions.length > 0 && (
                            // List versions for this song
                            <ul className="ml-4 text-sm text-gray-400 space-y-0.5">
                              {song.versions.map((version) => (
                                <li key={version.id}>
                                  {/* Link to the mix page for this specific song version */}
                                  <Link href={`/mix/${version.id}`} className="hover:underline">
                                    Version: {version.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* --- Add this new link to Add Track --- */}
          {/* You need to know the songVersionId to link to the add track page */}
          {/* For simplicity in this prototype, we'll add a link below the list */}
          {/* In a real app, you might add an "Add Track" button next to each song version */}
          {/* or have a more sophisticated UI. */}
          {/* For now, let's link to the add track page for the *first* song version listed */}
          {/* This is a simplification - ideally you'd link per version */}
          {band.albums.length > 0 &&
            band.albums[0].songs.length > 0 &&
            band.albums[0].songs[0].versions.length > 0 && (
              <div className="mt-6 text-center">
                <Link
                  href={`/song-versions/${band.albums[0].songs[0].versions[0].id}/add-track`}
                  className="text-blue-500 hover:underline font-medium"
                >
                  Add Track to "{band.albums[0].songs[0].name}" (
                  {band.albums[0].songs[0].versions[0].name})
                </Link>
              </div>
            )}
          {/* --- End of Add Track Link --- */}

          {/* Link to create a new song for this band */}
          <div className="mt-6 text-center">
            <Link
              href={`/bands/${bandId}/songs/create`}
              className="text-green-500 hover:underline font-medium"
            >
              Add New Song
            </Link>
          </div>
        </div>
      </div>
    );
  } catch (error) {
    console.error(`[Server] BandPage: Error fetching band with ID ${bandId}:`, error);
    return (
      <div className="container mx-auto p-4 text-red-500 text-center">
        <h2 className="text-xl font-bold mb-2">Error Loading Band</h2>
        <p>An error occurred while loading band details.</p>
        <p className="text-sm">{error instanceof Error ? error.message : String(error)}</p>
        <p className="mt-4 text-gray-400">Please try again later.</p>
      </div>
    );
  }
}
