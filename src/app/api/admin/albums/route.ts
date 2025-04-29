// src/app/api/admin/albums/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route'; // Adjust path relative to api/admin/albums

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
    '[API] Admin album DELETE route is NOT fully secured (Admin check missing). Add authorization in production.'
  );
  // --- End Security ---

  try {
    // We expect the album ID in the request body
    const { albumId } = await request.json();

    // Basic validation
    if (!albumId) {
      return NextResponse.json({ message: 'Missing required data: albumId' }, { status: 400 });
    }

    console.log(`[API] Admin attempting to delete Album: ${albumId}`);

    // *** Implement Delete Logic using Prisma ***
    // Delete the Album entry by its ID
    // Due to cascading deletes in your schema, this should also delete related Songs, Versions, and Tracks.
    const deletedAlbum = await prisma.album.delete({
      where: {
        id: albumId,
      },
      // You can select fields if you want to return details of the deleted entry
      select: {
        id: true,
        name: true, // Return name for confirmation
      },
    });

    console.log(`[API] Album deleted: ${deletedAlbum.name} (${deletedAlbum.id}).`);

    // --- Return success response ---
    return NextResponse.json(
      {
        message: 'Album deleted successfully!',
        deletedAlbumId: deletedAlbum.id, // Return the ID of the deleted album
      },
      { status: 200 } // Return 200 on success
    );
  } catch (error: any) {
    // Use any for error type
    // Handle specific Prisma errors, e.g., if the album doesn't exist
    if (error.code === 'P2025') {
      // P2025: Record not found
      console.warn(`[API] Attempted to delete non-existent album: ${albumId}`);
      return NextResponse.json({ message: 'Album not found' }, { status: 404 });
    }
    console.error('Error deleting album:', error);
    return NextResponse.json(
      { message: 'Failed to delete album', error: error.message || 'An unknown error occurred' },
      { status: 500 } // Internal Server Error
    );
  }
}
