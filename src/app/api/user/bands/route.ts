// src/app/api/user/bands/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
// Adjust path based on your folder structure relative to api/user/bands
import { authOptions } from '../../auth/[...nextauth]/route';

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
  }

  try {
    // We don't need to get the userId from searchParams here if using getServerSession
    // const { searchParams } = new URL(request.url);
    // const userId = searchParams.get("userId"); // Remove this line

    // If you want to fetch by a different userId than the logged-in user,
    // you would keep the searchParams logic and add authorization checks.
    // For fetching the logged-in user's bands, session userId is enough.

    const userWithBands = await prisma.user.findUnique({
      where: { id: userId },
      // --- CORRECTED INCLUDE STRUCTURE (from previous steps) ---
      include: {
        memberOnBands: {
          include: {
            band: {
              select: {
                // Select the fields you need from the Band model
                id: true,
                name: true,
                // description: true, // REMOVED based on previous schema error
                // logoUrl: true, // REMOVED based on previous schema error
                albums: {
                  // Include albums and nested songs/versions
                  include: {
                    songs: {
                      include: {
                        versions: {
                          // *** IMPORTANT: Include tracks here for instrument count ***
                          include: { tracks: true },
                        },
                      },
                    },
                  },
                },
                // Include other Band fields listed in your schema if needed (createdAt, updatedAt, members, _count)
              },
            },
          },
        },
      },
      // --- END CORRECTED INCLUDE STRUCTURE ---
    });

    // Map the fetched memberOnBand entries to an array of Band objects
    const bands = userWithBands?.memberOnBands.map((mob) => mob.band) || [];

    return NextResponse.json({ bands }, { status: 200 });
  } catch (error) {
    console.error('Error fetching user bands:', error);
    // Return a 500 error response with details (but be cautious about exposing too much in production)
    return NextResponse.json(
      { message: 'Failed to fetch bands', error: (error as Error).message },
      { status: 500 }
    );
  }
}
