// src/app/api/admin/memberships/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route'; // Adjust path relative to api/admin/memberships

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
    '[API] Admin membership DELETE route is NOT fully secured (Admin check missing). Add authorization in production.'
  );
  // --- End Security ---

  try {
    // We expect userId and bandId in the request body for the composite key
    const { userId, bandId } = await request.json();

    // Basic validation
    if (!userId || !bandId) {
      return NextResponse.json(
        { message: 'Missing required data: userId or bandId' },
        { status: 400 }
      );
    }

    console.log(`[API] Admin attempting to delete membership: User ${userId} from Band ${bandId}`);

    // *** Implement Delete Logic using Prisma ***
    // Delete the UserOnBand entry using the composite primary key
    // --- CORRECTED: Use prisma.userOnBands (plural) ---
    const deletedMembership = await prisma.userOnBands.delete({
      where: {
        userId_bandId: {
          // Use the composite unique constraint for deletion
          userId: userId,
          bandId: bandId,
        },
      },
      // You can select fields if you want to return details of the deleted entry
      select: {
        userId: true,
        bandId: true,
      },
    });

    console.log(
      `[API] Membership deleted: User ${deletedMembership.userId} from Band ${deletedMembership.bandId}.`
    );

    // --- Return success response ---
    return NextResponse.json(
      {
        message: 'Membership revoked successfully!',
        deletedMembership: deletedMembership, // Return details of the deleted entry
      },
      { status: 200 } // Return 200 on success
    );
  } catch (error: any) {
    // Use any for error type
    // Handle specific Prisma errors, e.g., if the membership doesn't exist
    if (error.code === 'P2025') {
      // P2025: Record not found
      console.warn(
        `[API] Attempted to delete non-existent membership: User ${userId} from Band ${bandId}`
      );
      return NextResponse.json({ message: 'Membership not found' }, { status: 404 });
    }
    console.error('Error revoking membership:', error);
    return NextResponse.json(
      {
        message: 'Failed to revoke membership',
        error: error.message || 'An unknown error occurred',
      },
      { status: 500 } // Internal Server Error
    );
  }
}
