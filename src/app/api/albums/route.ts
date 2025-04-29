// src/app/api/albums/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
import { getServerSession } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route'; // Adjust path relative to api/albums

export async function POST(request: Request) {
  // Ensure the user is authenticated
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.id) {
    return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
  }

  const userId = session.user.id; // User creating the album

  try {
    // Parse the request body to get album details
    const { name, bandId } = await request.json(); // Expecting name and bandId

    // Basic validation
    if (!name || !bandId) {
      return NextResponse.json(
        { message: 'Missing required data: name or bandId' },
        { status: 400 }
      );
    }

    console.log(`[API] User ${userId} attempting to create album "${name}" for Band ${bandId}`);

    // TODO: Implement authorization check here:
    // Verify that the authenticated user (userId) is a member of the band (bandId).
    // This is CRUCIAL for security. For now, we only check authentication.
    /*
        const userIsBandMember = await prisma.userOnBand.findUnique({
             where: {
                 userId_bandId: {
                     userId: userId,
                     bandId: bandId,
                 },
             },
        });
        if (!userIsBandMember) {
             return NextResponse.json({ message: "Unauthorized: Not a member of this band" }, { status: 403 });
        }
        */
    console.warn(
      '[API] Authorization check (user is band member) is NOT implemented for album creation!'
    );

    // Check if an album with this name already exists for this band (unique constraint)
    const existingAlbum = await prisma.album.findUnique({
      where: {
        bandId_name: {
          // Use the composite unique constraint
          bandId: bandId,
          name: name,
        },
      },
      select: { id: true }, // Select a minimal field
    });

    if (existingAlbum) {
      return NextResponse.json(
        { message: `An album named "${name}" already exists in this band.` },
        { status: 409 }
      ); // 409 Conflict
    }

    // *** Implement Album Creation Logic using Prisma ***
    const newAlbum = await prisma.album.create({
      data: {
        name: name,
        band: { connect: { id: bandId } }, // Link to the band
        // Add other default fields for Album if your schema has them (e.g., coverImageUrl)
        // coverImageUrl: null, // Default value
      },
      // Select fields you want to return to the frontend
      select: {
        id: true,
        name: true,
        bandId: true,
        // coverImageUrl: true, // Include if added to schema and selected
      },
    });

    console.log('[API] Album created successfully:', newAlbum.id);

    // --- Return success response ---
    return NextResponse.json(
      {
        message: 'Album created successfully!',
        album: newAlbum, // Return the created album data
      },
      { status: 200 } // Return 200 on success
    );
  } catch (error) {
    console.error('Error creating album:', error);
    return NextResponse.json(
      { message: 'Failed to create album', error: (error as Error).message },
      { status: 500 } // Internal Server Error
    );
  }
}
