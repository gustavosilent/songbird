// src/app/api/bands/[bandId]/route.ts
// Assuming GET or other methods might be in this file already

import { PrismaClient } from '@prisma/client';
import { NextResponse } from 'next/server';
import { unlink } from 'fs/promises'; // For file deletion
import path from 'path';
import fs from 'fs'; // For checking file existence (optional)

const prisma = new PrismaClient();

// Add this export if you don't already have it in this file
export const dynamic = 'force-dynamic';

// Define the expected parameters from the URL
interface RouteParams {
  params: {
    bandId: string;
  };
}

// Existing GET handler (if any) might be here...
// export async function GET(request: Request, { params }: RouteParams) { ... }

export async function DELETE(request: Request, { params }: RouteParams) {
  const { bandId } = params;

  if (!bandId) {
    await prisma.$disconnect();
    return NextResponse.json({ message: 'Band ID is required' }, { status: 400 });
  }

  console.log(`[API Delete Band] Received DELETE request for bandId: ${bandId}`);

  try {
    // --- Optional: Authorization Check ---
    // Ensure the logged-in user has permission to delete this band (e.g., they are an admin or the band leader).
    // This is CRUCIAL for security.
    // Skipping for simplicity.
    // const bandToDeleteCheck = await prisma.band.findUnique({ where: { id: bandId }, include: { members: true } });
    // if (!bandToDeleteCheck) { return NextResponse.json({ message: 'Band not found' }, { status: 404 }); }
    // if (!userHasPermission) { return NextResponse.json({ message: 'Unauthorized' }, { status: 403 }); }
    // --- End Optional: Authorization Check ---

    // --- Step 1: Find all track file URLs associated with this band BEFORE deleting any DB records ---
    // Need to traverse down the relations: Band -> Albums -> Songs -> SongVersions -> Tracks
    const tracksToDeleteFiles = await prisma.track.findMany({
      where: {
        songVersion: {
          song: {
            album: {
              bandId: bandId, // Filter tracks by the bandId
            },
          },
        },
      },
      select: { fileUrl: true }, // Select only the fileUrl
    });

    console.log(
      `[API Delete Band] Found ${tracksToDeleteFiles.length} track files associated with the band.`
    );

    // --- Step 2: Explicitly delete related records BEFORE deleting the Band ---

    // Delete all UserOnBands records for this band
    console.log(`[API Delete Band] Deleting UserOnBands records for band ${bandId}...`);
    const deletedMemberships = await prisma.userOnBands.deleteMany({
      where: { bandId: bandId },
    });
    console.log(`[API Delete Band] Deleted ${deletedMemberships.count} UserOnBands records.`);

    // Delete all Albums for this band. Due to onDelete: Cascade on Album->Song, Song->SongVersion, etc.,
    // this should cascade delete most nested records in the DB.
    console.log(`[API Delete Band] Deleting Albums for band ${bandId}...`);
    // First find album IDs to potentially log or confirm
    const deletedAlbums = await prisma.album.deleteMany({
      where: { bandId: bandId },
    });
    console.log(`[API Delete Band] Deleted ${deletedAlbums.count} Albums.`);
    // Note: The cascade from Album deletion should handle Songs, Versions, Tracks DB records.

    // --- Step 3: Delete the Band record from the database ---
    console.log(`[API Delete Band] Deleting Band record ${bandId}...`);
    const deletedBand = await prisma.band.delete({
      where: { id: bandId },
    });
    console.log(`[API Delete Band] Deleted Band record: ${deletedBand.id}`);

    // --- Step 4: Delete the actual files from the filesystem ---
    const fileDeletionPromises = tracksToDeleteFiles.map(async (track) => {
      if (track.fileUrl) {
        // Construct the full server file path from the public URL
        const filePath = path.join(process.cwd(), 'public', track.fileUrl);
        console.log(`[API Delete Band] Attempting to delete file: ${filePath}`);
        try {
          if (fs.existsSync(filePath)) {
            await unlink(filePath); // Use fs.promises.unlink
            console.log(`[API Delete Band] File deleted successfully: ${filePath}`);
          } else {
            console.warn(
              `[API Delete Band] File not found on disk, skipping deletion: ${filePath}`
            );
          }
        } catch (fileError: any) {
          console.error(`[API Delete Band] Failed to delete file ${filePath}:`, fileError);
          // Log the error but continue with other files.
        }
      } else {
        console.warn(
          `[API Delete Band] Track had no fileUrl. Skipping file deletion for one track.`
        );
      }
    });

    // Wait for all file deletion attempts to complete
    await Promise.allSettled(fileDeletionPromises);
    console.log('[API Delete Band] Completed file deletion attempts for all associated tracks.');
    // --- End file deletion ---

    await prisma.$disconnect();

    // Return success response
    return NextResponse.json(
      {
        message: 'Band and all associated data deleted successfully',
        deletedBandId: deletedBand.id,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error('Error deleting band:', error);

    await prisma.$disconnect();

    // Handle potential errors, e.g., band not found
    if (error.code === 'P2025') {
      // Prisma record not found code
      console.warn(`[API Delete Band] Band with ID ${bandId} not found during delete attempt.`);
      return NextResponse.json(
        { message: 'Band not found', error: error.message },
        { status: 404 }
      );
    }

    // Catch the foreign key constraint violation specifically if it still occurs
    if (error.code === 'P2003') {
      // Foreign key constraint failed
      console.error(
        `[API Delete Band] Foreign key constraint failed during deletion of band ${bandId}.`,
        error.meta
      );
      // This indicates something was still linked despite explicit deletes/cascades.
      // You might need to inspect the error.meta to find the specific constraint/table.
      return NextResponse.json(
        { message: 'Failed to delete band due to remaining linked data.', error: error.message },
        { status: 409 }
      ); // 409 Conflict
    }

    return NextResponse.json(
      { message: 'Failed to delete band', error: error.message || 'An unknown error occurred' },
      { status: 500 }
    );
  }
}
