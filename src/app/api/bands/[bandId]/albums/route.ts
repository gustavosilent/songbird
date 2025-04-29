// src/app/api/bands/[bandId]/albums/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
import { authOptions } from '../../../auth/[...nextauth]/route'; // Adjust path relative to api/bands/[bandId]/albums

export async function GET(request: Request, { params }: { params: { bandId: string } }) {
  // Ensure the user is authenticated
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.id) {
    return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
  }

  const bandId = params.bandId;

  // Basic validation
  if (!bandId) {
    return NextResponse.json({ message: 'Missing bandId in path' }, { status: 400 });
  }

  console.log(`[API] Fetching albums for Band: ${bandId}`);

  try {
    // TODO: Implement authorization check here:
    // Verify that the authenticated user (session.user.id) is a member of this band (bandId).
    // This is CRUCIAL for security. For now, we only check authentication.
    /*
        const userIsBandMember = await prisma.userOnBand.findUnique({
             where: {
                 userId_bandId: {
                     userId: session.user.id,
                     bandId: bandId,
                 },
             },
        });
        if (!userIsBandMember) {
             return NextResponse.json({ message: "Unauthorized: Not a member of this band" }, { status: 403 });
        }
        */
    console.warn(
      '[API] Authorization check (user is band member) is NOT implemented for fetching albums!'
    );

    // Fetch albums for the specified band
    const albums = await prisma.album.findMany({
      where: {
        bandId: bandId,
      },
      // Select fields needed by the frontend (CreateBandSongPage)
      select: {
        id: true,
        name: true,
        // Include other fields if needed, e.g., coverImageUrl
        // coverImageUrl: true,
      },
      orderBy: { name: 'asc' }, // Order albums alphabetically
    });

    console.log(`[API] Found ${albums.length} albums for Band ${bandId}.`);

    return NextResponse.json({ albums }, { status: 200 });
  } catch (error) {
    console.error('Error fetching albums:', error);
    return NextResponse.json(
      { message: 'Failed to fetch albums', error: (error as Error).message },
      { status: 500 } // Internal Server Error
    );
  }
}
