import { NextRequest, NextResponse } from 'next/server'; // Use NextRequest
import prisma from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../../auth/[...nextauth]/route';

// Type the second argument object directly
export async function GET(request: NextRequest, context: { params: { albumId: string } }) {
  const { params } = context;
  const albumId = params.albumId; // Access params.albumId BEFORE the await

  // Ensure the user is authenticated
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.id) {
    return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
  }

  const userId = session.user.id;

  // ... rest of your function remains the same ...

  // Basic validation
  if (!albumId) {
    // This validation is technically redundant because TypeScript ensures params.albumId exists
    // based on the route structure, but keeping it for runtime safety is fine.
    return NextResponse.json({ message: 'Missing albumId in path' }, { status: 400 });
  }

  console.log(`[API] Fetching details for Album: ${albumId} for user ${userId}`);

  try {
    // ... rest of your prisma query and logic ...
     const albumDetails = await prisma.album.findUnique({
      where: {
        id: albumId,
      },
       select: {
        id: true,
        name: true,
        bandId: true,
        band: {
          select: {
            id: true,
            name: true,
          },
        },
        songs: {
          select: {
            id: true,
            name: true,
            versions: {
               select: {
                id: true,
                name: true,
                tracks: {
                  select: {
                    id: true,
                  },
                },
              },
            },
          },
          orderBy: { name: 'asc' },
        },
      },
    });


    if (!albumDetails) {
      return NextResponse.json({ message: 'Album not found' }, { status: 404 });
    }

    const bandId = albumDetails.bandId;
    const userIsBandMember = await prisma.userOnBands.findUnique({
      where: {
        userId_bandId: {
          userId: userId,
          bandId: bandId,
        },
      },
    });

    if (!userIsBandMember) {
      console.warn(
        `[API] Unauthorized access attempt: User ${userId} tried to access Album ${albumId} in Band ${bandId}`
      );
      return NextResponse.json(
        { message: 'Unauthorized: You are not a member of the band that owns this album.' },
        { status: 403 }
      );
    }
     console.log(`[API] User ${userId} is authorized to access Album ${albumId}.`);


    console.log(`[API] Found details for Album: ${albumDetails.name}`);

    return NextResponse.json({ album: albumDetails }, { status: 200 });

  } catch (error) {
    console.error('Error fetching album details:', error);
    return NextResponse.json(
      { message: 'Failed to fetch album details', error: (error as Error).message },
      { status: 500 }
    );
  }
}