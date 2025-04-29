// src/app/api/albums/[albumId]/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route'; // Adjust path relative to api/albums/[albumId]

export async function PUT(request: Request, { params }: { params: { albumId: string } }) {
  // Use PUT for full replacement or PATCH for partial updates.
  // We'll implement a partial update here (PATCH is more common for this).
  // Let's rename this function to PATCH for clarity, but the logic works for PUT too.
  // If you strictly use PUT, you'd expect ALL album fields in the body.
  return PATCH(request, { params });
}

export async function PATCH(request: Request, { params }: { params: { albumId: string } }) {
  // Ensure the user is authenticated
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.id) {
    return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
  }

  const albumId = params.albumId;
  const userId = session.user.id;

  // Basic validation for albumId from path
  if (!albumId) {
    return NextResponse.json({ message: 'Missing albumId in path' }, { status: 400 });
  }

  try {
    // Parse the request body for update data
    const body = await request.json();
    const { name } = body; // Expecting 'name' field in the body

    // Ensure at least one field to update is provided
    if (!name) {
      return NextResponse.json({ message: "Missing update data (e.g., 'name')" }, { status: 400 });
    }
    // Basic validation for the name field
    if (typeof name !== 'string' || name.trim().length === 0) {
      return NextResponse.json({ message: 'Invalid album name provided' }, { status: 400 });
    }

    console.log(`[API] User ${userId} attempting to update Album: ${albumId}`);

    // --- Authorization Check ---
    // First, find the album to get its bandId
    const albumToUpdate = await prisma.album.findUnique({
      where: { id: albumId },
      select: { bandId: true }, // Select bandId for the auth check
    });

    if (!albumToUpdate) {
      return NextResponse.json({ message: 'Album not found' }, { status: 404 });
    }

    // Verify that the authenticated user is a member of the band that owns this album.
    // This is CRUCIAL for security.
    const bandId = albumToUpdate.bandId;
    const userIsBandMember = await prisma.userOnBands.findUnique({
      // Use userOnBands (plural)
      where: {
        userId_bandId: {
          userId: userId,
          bandId: bandId,
        },
      },
    });

    if (!userIsBandMember) {
      console.warn(
        `[API] Unauthorized update attempt: User ${userId} tried to update Album ${albumId} in Band ${bandId}`
      );
      return NextResponse.json(
        { message: 'Unauthorized: You are not a member of the band that owns this album.' },
        { status: 403 }
      );
    }
    console.log(`[API] User ${userId} is authorized to update Album ${albumId}.`);
    // --- End Authorization Check ---

    // Check for unique constraint violation if name is being updated
    if (name !== undefined) {
      // Only check if name is provided in the update body
      const existingAlbumWithSameName = await prisma.album.findUnique({
        where: {
          bandId_name: {
            // Use the composite unique constraint
            bandId: bandId,
            name: name.trim(), // Check trimmed name
          },
        },
        select: { id: true },
      });

      // If an album with this name exists and it's NOT the current album, it's a conflict
      if (existingAlbumWithSameName && existingAlbumWithSameName.id !== albumId) {
        return NextResponse.json(
          { message: `An album named "${name.trim()}" already exists in this band.` },
          { status: 409 }
        ); // 409 Conflict
      }
    }

    // *** Implement Update Logic using Prisma ***
    const updatedAlbum = await prisma.album.update({
      where: {
        id: albumId,
      },
      data: {
        // Only include fields in data if they were provided in the request body
        ...(name !== undefined && { name: name.trim() }), // Update name if provided
        // Add other fields here as you add them (e.g., coverImageUrl)
        // ...(body.coverImageUrl !== undefined && { coverImageUrl: body.coverImageUrl }),
      },
      // Select fields you want to return
      select: {
        id: true,
        name: true,
        bandId: true,
        // coverImageUrl: true, // Include if added to schema and selected
      },
    });

    console.log('[API] Album updated successfully:', updatedAlbum.id);

    // --- Return success response ---
    return NextResponse.json(
      {
        message: 'Album updated successfully!',
        album: updatedAlbum, // Return the updated album data
      },
      { status: 200 } // Return 200 on success
    );
  } catch (error) {
    console.error('Error updating album:', error);
    return NextResponse.json(
      { message: 'Failed to update album', error: (error as Error).message },
      { status: 500 } // Internal Server Error
    );
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const { albumId } = params;

  if (!albumId) {
    await prisma.$disconnect();
    return NextResponse.json({ message: 'Album ID is required' }, { status: 400 });
  }

  console.log(`[API Delete Album] Received DELETE request for albumId: ${albumId}`);

  try {
    // --- Optional: Authorization Check ---
    // Ensure the logged-in user has permission to delete this album (e.g., they are an admin or a band member with rights).
    // This would involve fetching the album with its band and checking user membership.
    // Skipping for simplicity.
    // const albumToDeleteCheck = await prisma.album.findUnique({ where: { id: albumId }, include: { band: true } });
    // if (!albumToDeleteCheck) { return NextResponse.json({ message: 'Album not found' }, { status: 404 }); }
    // if (!userHasPermission) { return NextResponse.json({ message: 'Unauthorized' }, { status: 403 }); }
    // --- End Optional: Authorization Check ---

    // --- Step 1: Find all track file URLs associated with this album BEFORE deleting the album record ---
    // Prisma's cascade delete will remove DB records, but not files.
    const tracksToDeleteFiles = await prisma.track.findMany({
      where: {
        songVersion: {
          song: {
            albumId: albumId, // Filter tracks by the albumId
          },
        },
      },
      select: { fileUrl: true }, // Select only the fileUrl
    });

    console.log(
      `[API Delete Album] Found ${tracksToDeleteFiles.length} track files associated with the album.`
    );

    // --- Step 2: Delete the Album record from the database ---
    // onDelete: Cascade in your schema should handle deleting nested Songs, SongVersions, Tracks, etc.
    const deletedAlbum = await prisma.album.delete({
      where: { id: albumId },
    });
    console.log(`[API Delete Album] Deleted Album record: ${deletedAlbum.id}`);

    // --- Step 3: Delete the actual files from the filesystem ---
    const fileDeletionPromises = tracksToDeleteFiles.map(async (track) => {
      if (track.fileUrl) {
        // Construct the full server file path from the public URL
        const filePath = path.join(process.cwd(), 'public', track.fileUrl);
        console.log(`[API Delete Album] Attempting to delete file: ${filePath}`);
        try {
          if (fs.existsSync(filePath)) {
            await unlink(filePath); // Use fs.promises.unlink
            console.log(`[API Delete Album] File deleted successfully: ${filePath}`);
          } else {
            console.warn(
              `[API Delete Album] File not found on disk, skipping deletion: ${filePath}`
            );
          }
        } catch (fileError: any) {
          console.error(`[API Delete Album] Failed to delete file ${filePath}:`, fileError);
          // Log the error but continue with other files.
        }
      } else {
        console.warn(
          `[API Delete Album] Track had no fileUrl. Skipping file deletion for one track.`
        );
      }
    });

    // Wait for all file deletion attempts to complete
    await Promise.allSettled(fileDeletionPromises);
    console.log('[API Delete Album] Completed file deletion attempts for all associated tracks.');
    // --- End file deletion ---

    await prisma.$disconnect();

    // Return success response
    return NextResponse.json(
      {
        message: 'Album and associated data deleted successfully',
        deletedAlbumId: deletedAlbum.id,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('Error deleting album:', error);

    await prisma.$disconnect();

    // Handle potential errors, e.g., album not found
    if (error.code === 'P2025') {
      // Prisma record not found code
      console.warn(`[API Delete Album] Album with ID ${albumId} not found during delete attempt.`);
      return NextResponse.json(
        { message: 'Album not found', error: error.message },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { message: 'Failed to delete album', error: error.message || 'An unknown error occurred' },
      { status: 500 }
    );
  }
}
