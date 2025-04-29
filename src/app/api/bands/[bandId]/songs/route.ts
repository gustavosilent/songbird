// src/app/api/bands/[bandId]/songs/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../../../api/auth/[...nextauth]/route'; // Adjust path

// API route to handle creating a new song within a specific band
// The bandId is received as a URL parameter
export async function POST(request: Request, { params }: { params: { bandId: string } }) {
  try {
    const bandId = params.bandId; // Get bandId from the URL parameters

    // 1. Authenticate User
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.id) {
      return NextResponse.json({ message: 'Authentication required' }, { status: 401 }); // Unauthorized
    }
    const creatorUserId = session.user.id;

    // 2. Verify User is a Member of the Band
    // Fetch the band and check if the user is a member
    const band = await prisma.band.findUnique({
      where: { id: bandId },
      include: {
        members: {
          where: { userId: creatorUserId }, // Filter members to find the creator
        },
      },
    });

    if (!band) {
      return NextResponse.json({ message: 'Band not found' }, { status: 404 }); // Band doesn't exist
    }

    if (band.members.length === 0) {
      // If the user is not found in the members include, they are not a member
      return NextResponse.json({ message: 'You are not a member of this band' }, { status: 403 }); // Forbidden
    }

    // 3. Parse Request Body
    const { songName, initialVersionName } = await request.json();

    // Basic validation
    if (!songName || !initialVersionName) {
      return NextResponse.json(
        { message: 'Song name and initial version name are required' },
        { status: 400 }
      );
    }

    console.log(
      `[API] Attempting to create song "${songName}" (Version: "${initialVersionName}") in Band ${band.name} (${bandId}) by user ${creatorUserId}`
    );

    // 4. Find or Create a Default Album for the Band
    // We need an album to link the song to, according to our schema.
    // Let's find a default album (e.g., named "Band Songs") or create one if it doesn't exist.
    const defaultAlbumName = 'Band Songs'; // Or use the band name + "Songs"
    let album = await prisma.album.findUnique({
      where: {
        bandId_name: {
          // Using the compound unique constraint
          bandId: bandId,
          name: defaultAlbumName,
        },
      },
    });

    // If the default album doesn't exist, create it
    if (!album) {
      console.log(
        `[API] Default album "${defaultAlbumName}" not found for band ${band.name}, creating it.`
      );
      album = await prisma.album.create({
        data: {
          name: defaultAlbumName,
          bandId: bandId,
        },
      });
    }

    // 5. Create Song and Initial Version in a Transaction
    // Use a transaction to ensure both song and version are created together
    const newSong = await prisma.$transaction(async (prisma) => {
      const song = await prisma.song.create({
        data: {
          name: songName,
          albumId: album!.id, // Link to the found or created album
        },
      });

      // Create the initial song version
      await prisma.songVersion.create({
        data: {
          name: initialVersionName,
          songId: song.id, // Link to the created song
          // Tracks will be added later (via upload feature)
        },
      });

      return song; // Return the created song object from the transaction
    });

    console.log(
      '[API] Song and initial version created successfully:',
      newSong.name,
      'ID:',
      newSong.id
    );

    // 6. Return Success Response
    return NextResponse.json(
      {
        message: 'Song created successfully',
        song: {
          id: newSong.id,
          name: newSong.name,
        },
      },
      { status: 201 } // 201 Created
    );
  } catch (error) {
    console.error(`[API] Error creating song in band ${params.bandId}:`, error);

    // Return an error response
    return NextResponse.json(
      { message: 'Failed to create song', error: (error as Error).message },
      { status: 500 } // Internal Server Error
    );
  }
}

// We won't need a GET handler here for now.
