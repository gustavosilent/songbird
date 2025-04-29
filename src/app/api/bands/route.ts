// src/app/api/bands/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Import your Prisma client instance
import { getServerSession } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route'; // Adjust path if necessary

// API route to handle creating a new band
export async function POST(request: Request) {
  try {
    // Ensure the user is authenticated
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.id) {
      return NextResponse.json({ message: 'Authentication required' }, { status: 401 }); // Unauthorized
    }

    const creatorUserId = session.user.id; // Get the ID of the authenticated user

    // Parse the request body for band details
    const { name, description } = await request.json();

    // Basic validation
    if (!name) {
      return NextResponse.json({ message: 'Band name is required' }, { status: 400 }); // Bad Request
    }

    console.log(`[API] Attempting to create band "${name}" by user ${creatorUserId}`);

    // Check if a band with this name already exists
    const existingBand = await prisma.band.findUnique({
      where: { name },
    });

    if (existingBand) {
      return NextResponse.json({ message: 'Band with this name already exists' }, { status: 409 }); // Conflict
    }

    // Create the new band AND link the creator as the first member in a single transaction
    const newBand = await prisma.$transaction(async (prisma) => {
      const band = await prisma.band.create({
        data: {
          name,
          description,
        },
      });

      // Link the creator to the band in the UserOnBands table
      await prisma.userOnBands.create({
        data: {
          userId: creatorUserId,
          bandId: band.id,
          // You could add a 'role' field here in UserOnBands like 'OWNER', 'MEMBER' etc.
          // role: 'OWNER' // Example if you add a role field to UserOnBands
        },
      });

      return band; // Return the created band object from the transaction
    });

    console.log('[API] Band created successfully:', newBand.name, 'ID:', newBand.id);

    // Return a success response with the created band details
    return NextResponse.json(
      {
        message: 'Band created successfully',
        band: {
          id: newBand.id,
          name: newBand.name,
          description: newBand.description,
        },
      },
      { status: 201 } // 201 Created
    );
  } catch (error) {
    console.error('[API] Error creating band:', error);

    // Return an error response
    return NextResponse.json(
      { message: 'Failed to create band', error: (error as Error).message },
      { status: 500 } // Internal Server Error
    );
  } finally {
    // In Next.js API routes, PrismaClient connections are managed automatically,
    // explicit disconnect is usually not needed unless in specific serverless environments.
    // await prisma.$disconnect();
  }
}

// We will add a GET handler here later to get ALL bands (maybe for searching/Browse)
// export async function GET(request: Request) { ... }
