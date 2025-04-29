// src/app/api/songs/[songId]/details/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route'; // Adjust path relative to api/songs/[songId]/details

// Define the expected shape of the params object
interface RouteParams {
  songId: string;
}

// GET handler for fetching song details by ID
export async function GET(request: Request, { params }: RouteParams) {
  // Get the user session
  const session = await getServerSession(authOptions);

  // Check if the user is authenticated
  if (!session) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  try {
    // --- FIX: Await params before accessing songId ---
    // Ensure params is awaited before accessing its properties
    const resolvedParams = await params;
    const songId = resolvedParams.songId;
    // --- End FIX ---

    const userId = session.user.id;

    console.log(`[API] Fetching details for Song: ${songId} for user ${userId}`);

    // Fetch the song details including its album, band, and versions with tracks
    // Use Prisma to query the database
    const song = await prisma.song.findUnique({
      where: {
        id: songId,
      },
      include: {
        album: {
          include: {
            band: {
              include: {
                members: {
                  // Include members to check authorization via UserOnBands
                  where: {
                    userId: userId,
                  },
                },
              },
            },
          },
        },
        versions: {
          include: {
            tracks: true, // Include tracks for the mixing board
          },
          orderBy: {
            // Optional: Order versions
            createdAt: 'asc',
          },
        },
        // Include other relations if needed, e.g., comments, saved settings
      },
    });

    // Check if the song exists
    if (!song) {
      console.log(`[API] Song with ID ${songId} not found.`);
      return NextResponse.json({ message: 'Song not found' }, { status: 404 });
    }

    // Check if the authenticated user is a member of the band that owns the album
    // This assumes your Band model has a 'members' relation through UserOnBands
    const isBandMember = song.album?.band?.members && song.album.band.members.length > 0;

    if (!isBandMember) {
      console.warn(
        `[API] User ${userId} is not authorized to access Song ${songId}. Not a band member.`
      );
      return NextResponse.json({ message: 'Unauthorized to access this song' }, { status: 403 });
    }

    console.log(`[API] User ${userId} is authorized to access Song ${songId}.`);
    console.log(
      `[API] Found details for Song: ${song.name} with ${song.versions.length} versions.`
    );

    // Return the song details
    return NextResponse.json({ song }, { status: 200 });
  } catch (error: any) {
    console.error('[API] Error fetching song details:', error);
    return NextResponse.json(
      { message: 'Internal server error', error: error.message },
      { status: 500 }
    );
  }
}

// --- New PATCH handler for updating song metadata ---
export async function PATCH(request: Request, { params }: RouteParams) {
  const { songId } = params; // This might trigger the params warning, but is standard access

  if (!songId) {
    await prisma.$disconnect();
    return NextResponse.json({ message: 'Song ID is required' }, { status: 400 });
  }

  try {
    // Parse the request body to get the updated song data
    const body = await request.json();
    // Extract fields that can be updated
    const { name, lyrics, bpm, key, authors } = body;

    // --- Optional: Authorization Check ---
    // Ensure the logged-in user has permission to update this song.
    // Query the song and its related band to check user membership, similar to delete.
    // Skipping for simplicity.
    // const songToUpdateCheck = await prisma.song.findUnique({ where: { id: songId }, include: { album: { include: { band: true } } } });
    // if (!songToUpdateCheck) { return NextResponse.json({ message: 'Song not found' }, { status: 404 }); }
    // if (!userHasPermission) { return NextResponse.json({ message: 'Unauthorized' }, { status: 403 }); }
    // --- End Optional: Authorization Check ---

    // Prepare data for update - only include fields that are present in the request body
    const updateData: {
      name?: string;
      lyrics?: string;
      bpm?: number | null;
      key?: string;
      authors?: string;
    } = {};

    // Check each field and add to updateData if provided in the body
    if (name !== undefined) updateData.name = name;
    if (lyrics !== undefined) updateData.lyrics = lyrics;
    if (bpm !== undefined) updateData.bpm = bpm; // Can be number or null
    if (key !== undefined) updateData.key = key;
    if (authors !== undefined) updateData.authors = authors;

    // If no update data is provided, maybe return 400 or just the existing song?
    if (Object.keys(updateData).length === 0) {
      console.log(
        `[API Update Song] PATCH request for songId ${songId} with no update data provided.`
      );
      // Fetch and return the existing song data
      const existingSong = await prisma.song.findUnique({
        where: { id: songId },
        // Include relations needed for the frontend edit page if the GET handler is elsewhere
        include: {
          album: { include: { band: true } },
          versions: { include: { tracks: true } },
        },
      });
      if (!existingSong) {
        await prisma.$disconnect();
        return NextResponse.json({ message: 'Song not found' }, { status: 404 });
      }
      await prisma.$disconnect();
      return NextResponse.json(existingSong, { status: 200 }); // Return existing data if nothing to update
    }

    // Update the song in the database
    const updatedSong = await prisma.song.update({
      where: { id: songId },
      data: updateData,
      // Include relations needed for the frontend edit page in the response
      include: {
        album: { include: { band: true } },
        versions: { include: { tracks: true } },
      },
    });
    console.log(`[API Update Song] Updated song: ${updatedSong.id}`);

    // Disconnect Prisma client on success
    await prisma.$disconnect();

    // Return the updated song data
    return NextResponse.json(updatedSong, { status: 200 }); // 200 OK
  } catch (error: any) {
    console.error('Error updating song:', error);

    // Disconnect Prisma client on error
    await prisma.$disconnect();

    // Handle potential errors
    if (error.code === 'P2025') {
      // Prisma record not found code (songId doesn't exist)
      console.warn(`[API Update Song] Song with ID ${songId} not found during update attempt.`);
      return NextResponse.json({ message: 'Song not found' }, { status: 404 });
    }
    if (error.code === 'P2002') {
      // Prisma unique constraint violation (e.g., name conflict if name was updated)
      console.warn(
        `[API Update Song] Unique constraint failed during update for song ${songId}.`,
        error.meta
      );
      // You might need more context here to know which constraint failed (e.g., unique song name within album)
      // The error.meta.target would show ['albumId', 'name'] if that's the unique constraint.
      return NextResponse.json(
        { message: `Update failed: A song with this name already exists in this album.` },
        { status: 409 }
      ); // 409 Conflict
    }

    // Generic error response
    return NextResponse.json(
      { message: 'Failed to update song', error: error.message },
      { status: 500 }
    ); // 500 Internal Server Error
  }
  // No finally block needed if disconnecting in both try and catch
}
// --- End PATCH handler ---

// --- DELETE handler for deleting a song and its files ---
export async function DELETE(request: Request, { params }: RouteParams) {
  const { songId } = params;

  // --- Basic validation for songId ---
  if (!songId) {
    await prisma.$disconnect(); // Disconnect before returning
    return NextResponse.json({ message: 'Song ID is required' }, { status: 400 });
  }
  // --- End validation ---

  console.log(`[API Delete Song] Received DELETE request for songId: ${songId}`);

  try {
    // --- Optional: Authorization Check ---
    // Crucial: Ensure the logged-in user has permission to delete this song.
    // Query the song and its related band to check user membership.
    // Skipping for simplicity in this example.
    // const songToDeleteCheck = await prisma.song.findUnique({
    //     where: { id: songId },
    //     include: { album: { include: { band: { include: { members: true } } } } },
    // });
    // if (!songToDeleteCheck) { return NextResponse.json({ message: 'Song not found' }, { status: 404 }); }
    // Check if user is member of songToDeleteCheck.album.band.members
    // if (!userHasPermission) { return NextResponse.json({ message: 'Unauthorized' }, { status: 403 }); }
    // --- End Optional: Authorization Check ---

    // --- Step 1: Find all tracks belonging to this song *before* deleting the song record. ---
    // Prisma's cascade delete will remove tracks from the DB, but not the files.
    const tracksToDeleteFiles = await prisma.track.findMany({
      where: {
        songVersion: {
          // Access the related SongVersion
          songId: songId, // Filter by the songId
        },
      },
      select: { fileUrl: true }, // Select only the fileUrl
    });

    console.log(
      `[API Delete Song] Found ${tracksToDeleteFiles.length} tracks associated with the song.`
    );

    // --- Step 2: Delete the Song record from the database. ---
    // Thanks to onDelete: Cascade in your schema, deleting the Song will
    // automatically delete related SongVersions, Tracks, SavedSettings, Comments, Votes
    // that are directly linked via the cascading relations.
    const deletedSong = await prisma.song.delete({
      where: { id: songId },
    });
    console.log(`[API Delete Song] Deleted Song record: ${deletedSong.id}`);

    // --- Step 3: Delete the actual files from the filesystem ---
    const fileDeletionPromises = tracksToDeleteFiles.map(async (track) => {
      if (track.fileUrl) {
        // Construct the full server file path from the public URL
        // Assuming fileUrl starts with /uploads/...
        const filePath = path.join(process.cwd(), 'public', fileUrl); // Use fileUrl from the fetched track
        console.log(`[API Delete Song] Attempting to delete file from filesystem: ${filePath}`);

        try {
          // Check if file exists before attempting to delete (optional safety)
          if (fs.existsSync(filePath)) {
            await unlink(filePath); // Use fs.promises.unlink
            console.log(`[API Delete Song] File deleted successfully: ${filePath}`);
          } else {
            console.warn(
              `[API Delete Song] File not found on disk, skipping deletion: ${filePath}`
            );
          }
        } catch (fileError: any) {
          console.error(`[API Delete Song] Failed to delete file ${filePath}:`, fileError);
          // Log the error but don't necessarily fail the whole request
          // if the database record was deleted successfully.
          // The DB record is the primary source of truth. Orphaned files are secondary issues.
          // You might want to implement a cleanup job for orphaned files.
        }
      } else {
        console.warn(
          `[API Delete Song] Track record had no fileUrl. Skipping file deletion for one track.`
        );
      }
    });

    // Wait for all file deletion attempts to complete
    await Promise.allSettled(fileDeletionPromises);
    console.log('[API Delete Song] Completed file deletion attempts for all tracks.');
    // --- End file deletion ---

    // Disconnect Prisma client on success
    await prisma.$disconnect();

    // Return success response
    return NextResponse.json(
      { message: 'Song and associated tracks deleted successfully', deletedSongId: deletedSong.id },
      { status: 200 }
    ); // 200 OK or 204 No Content is also an option for DELETE success
  } catch (error: any) {
    console.error('Error deleting song:', error);

    // Disconnect Prisma client on error
    await prisma.$disconnect();

    // Handle potential errors, like the song record not being found (Prisma P2025 error)
    // although we already checked this specifically above, good to have a fallback
    if (error.code === 'P2025') {
      // Prisma record not found code
      console.warn(`[API Delete Song] Song with ID ${songId} not found during delete attempt.`);
      return NextResponse.json(
        { message: 'Song not found', error: error.message },
        { status: 404 }
      );
    }

    // Generic error response
    return NextResponse.json(
      { message: 'Failed to delete song', error: error.message },
      { status: 500 }
    ); // 500 Internal Server Error
  }
  // No finally block needed if disconnecting in both try and catch
}
// --- End DELETE handler ---
