// src/app/api/bands/join/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // *** ENSURE THIS IMPORT PATH IS CORRECT ***
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route'; // Adjust path relative to api/bands/join

export async function POST(request: Request) {
  // Ensure the user is authenticated
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.id) {
    return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
  }

  const userId = session.user.id;

  try {
    // Parse the request body to get the bandId
    const { bandId } = await request.json(); // Expecting bandId

    // Basic validation
    if (!bandId) {
      return NextResponse.json({ message: 'Missing required data: bandId' }, { status: 400 });
    }

    console.log(`[API] User ${userId} attempting to join Band ${bandId}`);

    // --- Authorization Checks ---

    // 1. Check if the band actually exists
    // *** ENSURE prisma.band IS CORRECTLY ACCESSED HERE ***
    const bandExists = await prisma.band.findUnique({
      where: { id: bandId },
      select: { id: true }, // Select a minimal field
    });

    if (!bandExists) {
      return NextResponse.json({ message: 'Band not found' }, { status: 404 });
    }

    // 2. Check if the user is already a member of this band
    // *** ENSURE prisma.userOnBands IS CORRECTLY ACCESSED HERE (plural) ***
    const existingMembership = await prisma.userOnBands.findUnique({
      where: {
        userId_bandId: {
          // Use the composite unique constraint
          userId: userId,
          bandId: bandId,
        },
      },
    });

    if (existingMembership) {
      return NextResponse.json(
        { message: 'You are already a member of this band' },
        { status: 409 }
      ); // 409 Conflict
    }

    // --- End Authorization Checks ---

    // *** Implement Join Logic using Prisma ***
    // Create a new entry in the UserOnBands table
    // *** ENSURE prisma.userOnBands IS CORRECTLY ACCESSED HERE (plural) ***
    const newUserOnBand = await prisma.userOnBands.create({
      data: {
        userId: userId,
        bandId: bandId,
        // You might add a 'role' field here in the future (e.g., 'member', 'admin')
      },
      // Select fields you want to return
      select: {
        userId: true,
        bandId: true,
        // include: { band: true } // You could include band details if the frontend needs them immediately
      },
    });

    console.log(`[API] User ${userId} successfully joined Band ${bandId}.`);

    // --- Return success response ---
    return NextResponse.json(
      {
        message: 'Successfully joined band',
        membership: newUserOnBand, // Return the new membership info
      },
      { status: 200 } // Return 200 on success
    );
  } catch (error: any) {
    // Use any for error type
    // Handle specific Prisma errors, e.g., if the membership doesn't exist
    if (error.code === 'P2025') {
      // P2025: Record not found
      console.warn(`[API] Attempted to join non-existent band or user: Band ${bandId}`);
      return NextResponse.json({ message: 'Band or user not found' }, { status: 404 });
    }
    console.error('Error joining band:', error);
    return NextResponse.json(
      { message: 'Failed to join band', error: error.message || 'An unknown error occurred' },
      { status: 500 } // Internal Server Error
    );
  }
}
