// src/app/api/admin/songs/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route'; // Adjust path relative to api/admin/songs

export async function DELETE(request: Request) {
  // --- SECURITY: Authenticate and Authorize Admin Users ---
  // This route should ONLY be accessible to authenticated admin users.
  // Implement proper checks here.
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
  }
  // TODO: Add check if the logged-in user has admin privileges
  // if (!session.user.isAdmin) { // Assuming an isAdmin field on your User model
  //      return NextResponse.json({ message: "Authorization required: Admin access needed" }, { status: 403 });
  // }
  console.warn(
    '[API] Admin song DELETE route is NOT fully secured (Admin check missing). Add authorization in production.'
  );
  // --- End Security ---

  // Declare songId outside the try block so it's accessible in the catch block
  let songId;

  try {
    // We expect the song ID in the request body
    // Assign to the songId variable declared above
    ({ songId } = await request.json());

    // Basic validation
    if (!songId) {
      return NextResponse.json({ message: 'Missing required data: songId' }, { status: 400 });
    }

    console.log(`[API] Admin attempting to delete Song: ${songId}`);

    // *** Implement Delete Logic using Prisma ***
    // Delete the Song entry by its ID
    // Cascading deletes in schema.prisma should handle related records.
    const deletedSong = await prisma.song.delete({
      where: {
        id: songId,
      },
      // You can select fields if you want to return details of the deleted entry
      select: {
        id: true,
        name: true, // Return name for confirmation
      },
    });

    console.log(`[API] Song deleted: ${deletedSong.name} (${deletedSong.id}).`);

    // --- Return success response ---
    return NextResponse.json(
      {
        message: 'Song deleted successfully!',
        deletedSongId: deletedSong.id, // Return the ID of the deleted song
      },
      { status: 200 } // Return 200 on success
    );
  } catch (error: any) {
    // Use any for error type
    // Handle specific Prisma errors, e.g., if the song doesn't exist
    if (error.code === 'P2025') {
      // P2025: Record not found
      console.warn(`[API] Attempted to delete non-existent song: ${songId}`);
      return NextResponse.json({ message: 'Song not found' }, { status: 404 });
    }
    // Handle foreign key constraint violations more gracefully if cascading fails for some reason
    // Check if songId is defined before using it in the log message
    if (error.code === 'P2003') {
      // P2003: Foreign key constraint failed
      console.error(
        `[API] Foreign key constraint failed when deleting song ${songId ? songId : 'unknown'}:`,
        error
      );
      return NextResponse.json(
        {
          message:
            'Cannot delete song due to linked data (foreign key constraint). Ensure cascading deletes are configured correctly.',
          error: error.message,
        },
        { status: 409 }
      ); // 409 Conflict
    }
    // Log the error, ensuring songId is checked
    console.error(`Error deleting song ${songId ? songId : 'unknown'}:`, error);
    return NextResponse.json(
      { message: 'Failed to delete song', error: error.message || 'An unknown error occurred' },
      { status: 500 } // Internal Server Error
    );
  }
}
