// src/app/api/albums/[albumId]/details/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
import { authOptions } from '../../../auth/[...nextauth]/route'; // Adjust path relative to api/albums/[albumId]/details

export async function GET(request: Request, { params }: { params: { albumId: string } }) {
  // Ensure the user is authenticated
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.id) {
    return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
  }

  const albumId = params.albumId;
  const userId = session.user.id;

  // Basic validation
  if (!albumId) {
    return NextResponse.json({ message: 'Missing albumId in path' }, { status: 400 });
  }

  console.log(`[API] Fetching details for Album: ${albumId} for user ${userId}`);

  try {
    // Fetch the album and include its songs, versions, tracks, and the parent band
    const albumDetails = await prisma.album.findUnique({
      where: {
        id: albumId,
      },
      // Use select at the top level and nest selections
      select: {
        id: true,
        name: true, // Include album name
        bandId: true, // Include bandId for authorization check
        band: {
          // Include the parent band
          select: {
            // Select specific fields from the band
            id: true,
            name: true, // Include band name
          },
        },
        songs: {
          // Include songs within the album
          select: {
            // Select song fields
            id: true,
            name: true, // Include song name
            versions: {
              // Include versions within songs
              // --- CORRECTED: Use select here and include tracks within its select ---
              select: {
                id: true,
                name: true, // Include version name
                tracks: {
                  // Include tracks within the version select
                  select: {
                    // Select track fields if needed, or just id
                    id: true,
                    // name: true, // Include track name if needed
                    // fileUrl: true, // Include fileUrl if needed
                  },
                },
              },
              // --- End CORRECTED ---
            },
          },
          orderBy: { name: 'asc' }, // Order songs alphabetically
        },
      },
    });

    if (!albumDetails) {
      return NextResponse.json({ message: 'Album not found' }, { status: 404 });
    }

    // --- Authorization Check ---
    // Verify that the authenticated user is a member of the band that owns this album.
    // This is CRUCIAL for security.
    const bandId = albumDetails.bandId; // Get the bandId from the fetched data
    const userIsBandMember = await prisma.userOnBands.findUnique({
      // Use userOnBands (plural)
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
    // --- End Authorization Check ---

    console.log(`[API] Found details for Album: ${albumDetails.name}`);

    // Return the fetched album details (including band name and nested songs/versions/tracks)
    return NextResponse.json({ album: albumDetails }, { status: 200 });
  } catch (error) {
    console.error('Error fetching album details:', error);
    return NextResponse.json(
      { message: 'Failed to fetch album details', error: (error as Error).message },
      { status: 500 } // Internal Server Error
    );
  }
}
