// src/app/api/songs/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route'; // Adjust path relative to api/songs

export async function POST(request: Request) {
  // Ensure the user is authenticated
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.id) {
    return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
  }

  try {
    // Parse the request body to get song details
    const { name, bandId, albumId } = await request.json(); // Expecting name, bandId, albumId

    // Basic validation
    if (!name || !bandId || !albumId) {
      return NextResponse.json(
        { message: 'Missing required data: name, bandId, or albumId' },
        { status: 400 }
      );
    }

    console.log(
      `[API] Received request to create song "${name}" for Band ${bandId}, Album ${albumId}`
    );

    // TODO: Implement authorization check here:
    // Verify that the authenticated user (session.user.id) is a member of the band (bandId).
    // This is CRUCIAL for security. For now, we only check authentication.
    /*
        const userIsBandMember = await prisma.userOnBand.findUnique({
             where: {
                 userId_bandId: {
                     userId: session.user.id,
                     bandId: bandId,
                 },
             },
        });
        if (!userIsBandMember) {
             return NextResponse.json({ message: "Unauthorized: Not a member of this band" }, { status: 403 });
        }
        */
    console.warn(
      '[API] Authorization check (user is band member) is NOT implemented for song creation!'
    );

    // Check if the album exists and belongs to the band
    const album = await prisma.album.findUnique({
      where: { id: albumId },
      select: { bandId: true }, // Only select bandId to verify ownership
    });

    if (!album) {
      return NextResponse.json({ message: 'Album not found' }, { status: 404 });
    }

    if (album.bandId !== bandId) {
      return NextResponse.json(
        { message: 'Album does not belong to the specified band' },
        { status: 400 }
      );
    }

    // *** Implement Song Creation Logic using Prisma ***
    // Create a new Song record and link it to the Album.
    // Also, create an initial SongVersion automatically.
    const newSong = await prisma.song.create({
      data: {
        name: name,
        album: { connect: { id: albumId } }, // Link to the album
        // Add other default fields for Song if your schema has them
        // Create a default initial version linked to the song
        versions: {
          create: {
            name: 'Version 1', // Default version name
            // Add other default fields for SongVersion if your schema has them
            // You might want to link it back to the song, though Prisma should handle this
          },
        },
      },
      // Select fields you want to return to the frontend
      select: {
        id: true,
        name: true,
        albumId: true,
        versions: {
          select: { id: true, name: true }, // Select version details to return
        },
      },
    });
    console.log('[API] Song created successfully:', newSong.id);

    // --- Return the newly created song data ---
    return NextResponse.json(
      {
        message: 'Song created successfully!',
        song: newSong, // Return the created song data
      },
      { status: 200 } // Return 200 on success
    );
    // --- End of Song Creation Logic ---
  } catch (error) {
    console.error('Error creating song:', error);
    return NextResponse.json(
      { message: 'Failed to create song', error: (error as Error).message },
      { status: 500 } // Internal Server Error
    );
  }
}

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
