// src/app/api/tracks/[trackId]/route.ts
import { PrismaClient } from '@prisma/client';
import { NextResponse } from 'next/server';
import { unlink } from 'fs/promises'; // Use promises version for file deletion
import path from 'path';
import fs from 'fs'; // For checking file existence (optional but good practice)

const prisma = new PrismaClient();

// Define the expected parameters from the URL
interface RouteParams {
  params: {
    trackId: string;
  };
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const { trackId } = params;

  // --- Basic validation for trackId ---
  if (!trackId) {
    return NextResponse.json({ message: 'Track ID is required' }, { status: 400 });
  }
  // --- End validation ---

  console.log(`[API Delete Track] Received DELETE request for trackId: ${trackId}`);

  try {
    // --- Optional: Authorization Check ---
    // In a real application, you would add logic here to ensure the logged-in user
    // has permission to delete this track (e.g., they are a member of the band).
    // This would involve checking the user's session/token and querying the database
    // to see if the user is linked to the band that owns the song/album/track.
    // Skipping for simplicity in this example.
    // --- End Optional: Authorization Check ---

    // First, find the track to get its fileUrl before deleting the database record
    const trackToDelete = await prisma.track.findUnique({
      where: { id: trackId },
      select: { fileUrl: true }, // Select only the fileUrl field
    });

    // If the track record doesn't exist, return 404
    if (!trackToDelete) {
      console.warn(`[API Delete Track] Track with ID ${trackId} not found.`);
      return NextResponse.json({ message: 'Track not found' }, { status: 404 });
    }

    // Store the fileUrl for later deletion
    const fileUrl = trackToDelete.fileUrl;
    console.log(`[API Delete Track] Found track record. File URL: ${fileUrl}`);

    // Delete the Track record from the database
    await prisma.track.delete({
      where: { id: trackId },
    });
    console.log(`[API Delete Track] Deleted Track record: ${trackId}`);

    // --- Delete the actual file from the filesystem ---
    if (fileUrl) {
      // Construct the full server file path from the public URL
      // Assuming fileUrl starts with /uploads/...
      const filePath = path.join(process.cwd(), 'public', fileUrl);
      console.log(`[API Delete Track] Attempting to delete file from filesystem: ${filePath}`);

      try {
        // Check if file exists before attempting to delete (optional safety)
        if (fs.existsSync(filePath)) {
          await unlink(filePath); // Use fs.promises.unlink
          console.log(`[API Delete Track] File deleted successfully: ${filePath}`);
        } else {
          console.warn(`[API Delete Track] File not found on disk, skipping deletion: ${filePath}`);
        }
      } catch (fileError: any) {
        console.error(`[API Delete Track] Failed to delete file ${filePath}:`, fileError);
        // Log the error but don't necessarily fail the whole request
        // if the database record was deleted successfully.
        // The DB record is the primary source of truth. Orphaned files are secondary issues.
        // You might want to implement a cleanup job for orphaned files.
      }
    } else {
      console.warn(
        `[API Delete Track] Track record ${trackId} had no fileUrl. Skipping file deletion.`
      );
    }
    // --- End file deletion ---

    return NextResponse.json({ message: 'Track deleted successfully' }, { status: 200 }); // 200 OK or 204 No Content is also an option for DELETE success
  } catch (error: any) {
    console.error('Error deleting track:', error);

    // Handle potential errors, like the track record not being found (Prisma P2025 error)
    // although we already checked this specifically above, good to have a fallback
    if (error.code === 'P2025') {
      // Prisma record not found code
      console.warn(`[API Delete Track] Track with ID ${trackId} not found during delete attempt.`);
      return NextResponse.json({ message: 'Track not found' }, { status: 404 });
    }

    // Generic error response
    return NextResponse.json(
      { message: 'Failed to delete track', error: error.message },
      { status: 500 }
    ); // 500 Internal Server Error
  } finally {
    // Disconnect Prisma client
    await prisma.$disconnect();
  }
}
