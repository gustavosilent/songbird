// src/app/api/albums/[albumId]/songs/route.ts
import { PrismaClient } from '@prisma/client';
import { NextResponse } from 'next/server';

const prisma = new PrismaClient();

// --- Add dynamic export ---
export const dynamic = 'force-dynamic';
// --- End Add dynamic export ---

// Define the expected parameters from the URL
interface RouteParams {
  params: {
    albumId: string;
  };
}

export async function POST(request: Request, { params }: RouteParams) {
  const { albumId } = params;

  if (!albumId) {
    await prisma.$disconnect();
    return NextResponse.json({ message: 'Album ID is required' }, { status: 400 });
  }

  try {
    // Parse the request body to get the song data, including new metadata fields
    const body = await request.json();
    const { name, lyrics, bpm, key, authors } = body; // --- Extract all fields ---

    // --- Basic validation for required fields ---
    if (!name || typeof name !== 'string') {
      await prisma.$disconnect();
      return NextResponse.json(
        { message: 'Song name is required and must be a string' },
        { status: 400 }
      );
    }
    // Optional: Add validation for type of other fields if necessary
    // if (bpm !== undefined && bpm !== null && typeof bpm !== 'number') { ... }
    // --- End validation ---

    // Create the new song in the database with all provided metadata
    const newSong = await prisma.song.create({
      data: {
        name: name,
        albumId: albumId,
        // --- Include all other metadata fields in the create data ---
        lyrics: lyrics, // Allow saving null/undefined if not provided
        bpm: bpm, // Allow saving null/undefined if not provided
        key: key, // Allow saving null/undefined if not provided
        authors: authors, // Allow saving null/undefined if not provided
        // --- End include other fields ---
      },
    });

    await prisma.$disconnect();

    // Return the newly created song data (including its ID)
    // The frontend needs the ID for the subsequent file upload step
    return NextResponse.json(newSong, { status: 201 }); // 201 Created
  } catch (error: any) {
    console.error('Error creating song:', error);

    await prisma.$disconnect();

    // Handle potential errors, like unique constraint violation (song name within album)
    if (error.code === 'P2002') {
      // Prisma unique constraint violation code
      // Check if the error specifically relates to the albumId and name unique constraint
      if (
        error.meta &&
        Array.isArray(error.meta.target) &&
        error.meta.target.includes('albumId') &&
        error.meta.target.includes('name')
      ) {
        return NextResponse.json(
          {
            message: `A song with the name "${name || 'provided name'}" already exists in this album.`,
          },
          { status: 409 }
        ); // 409 Conflict
      }
      // Handle other potential unique constraints if any exist on Song model
      return NextResponse.json(
        { message: 'Failed to create song: Duplicate entry found.', error: error.message },
        { status: 409 }
      );
    }

    // Handle foreign key constraint error if albumId is invalid
    if (error.code === 'P2003') {
      // Foreign key constraint failed
      return NextResponse.json(
        { message: 'Album not found or invalid Album ID provided' },
        { status: 404 }
      ); // 404 Not Found
    }

    // Generic error response
    return NextResponse.json(
      { message: 'Failed to create song', error: error.message },
      { status: 500 }
    ); // 500 Internal Server Error
  }
  // No finally block needed if disconnecting in both try and catch
}
