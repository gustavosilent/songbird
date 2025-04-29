// src/app/api/admin/bands/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route'; // Adjust path relative to api/admin/bands

export async function DELETE(request: Request) {
  // --- SECURITY: Authenticate and Authorize Admin Users ---
  // This route should ONLY be accessible to authenticated admin users.
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
  }
  // TODO: Add check if the logged-in user has admin privileges
  // if (!session.user.isAdmin) { // Assuming an isAdmin field on your User model
  //      return NextResponse.json({ message: "Authorization required: Admin access needed" }, { status: 403 });
  // }
  console.warn(
    '[API] Admin band DELETE route is NOT fully secured (Admin check missing). Add authorization in production.'
  );
  // --- End Security ---

  let bandId; // Declare bandId outside try block for catch access

  try {
    // We expect the band ID in the request body
    ({ bandId } = await request.json()); // Assign to the bandId variable declared above

    // Basic validation
    if (!bandId) {
      return NextResponse.json({ message: 'Missing required data: bandId' }, { status: 400 });
    }

    console.log(`[API] Admin attempting to delete Band: ${bandId}`);

    // *** Implement Delete Logic using Prisma ***
    // Delete the Band entry by its ID
    // Cascading deletes in schema.prisma should handle all related records
    // (albums, songs, versions, tracks, saved settings, comments, votes, memberships).
    const deletedBand = await prisma.band.delete({
      where: {
        id: bandId,
      },
      // You can select fields if you want to return details of the deleted entry
      select: {
        id: true,
        name: true, // Return name for confirmation
      },
    });

    console.log(`[API] Band deleted: ${deletedBand.name} (${deletedBand.id}).`);

    // --- Return success response ---
    return NextResponse.json(
      {
        message: 'Band deleted successfully!',
        deletedBandId: deletedBand.id, // Return the ID of the deleted band
      },
      { status: 200 } // Return 200 on success
    );
  } catch (error: any) {
    // Use any for error type
    // Handle specific Prisma errors, e.g., if the band doesn't exist
    if (error.code === 'P2025') {
      // P2025: Record not found
      console.warn(`[API] Attempted to delete non-existent band: ${bandId ? bandId : 'unknown'}`);
      return NextResponse.json({ message: 'Band not found' }, { status: 404 });
    }
    // Handle potential foreign key constraint violations (less likely with cascade, but good practice)
    // Check if bandId is defined before using it in the log message
    if (error.code === 'P2003') {
      // P2003: Foreign key constraint failed
      console.error(
        `[API] Foreign key constraint failed when deleting band ${bandId ? bandId : 'unknown'}:`,
        error
      );
      return NextResponse.json(
        {
          message:
            'Cannot delete band due to linked data (foreign key constraint). Ensure cascading deletes are configured correctly.',
          error: error.message,
        },
        { status: 409 }
      ); // 409 Conflict
    }
    // Log the error, ensuring bandId is checked
    console.error(`Error deleting band ${bandId ? bandId : 'unknown'}:`, error);
    return NextResponse.json(
      { message: 'Failed to delete band', error: error.message || 'An unknown error occurred' },
      { status: 500 } // Internal Server Error
    );
  }
}
