// src/app/api/bands/search/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
// You might want to require authentication for search eventually,
// but for simplicity now, let's allow anyone to search public band names.
// import { getServerSession } from 'next-auth';
// import { authOptions } from '../../../auth/[...nextauth]/route';

export async function GET(request: Request) {
  // Optional: Require authentication
  // const session = await getServerSession(authOptions);
  // if (!session) {
  //     return NextResponse.json({ message: "Authentication required" }, { status: 401 });
  // }

  const { searchParams } = new URL(request.url);
  const searchTerm = searchParams.get('name'); // Get the search term from the query parameter

  // Basic validation
  if (!searchTerm || searchTerm.trim() === '') {
    // Return an empty list if no search term provided
    return NextResponse.json({ bands: [] }, { status: 200 });
  }

  console.log(`[API] Searching for bands with name like: "${searchTerm}"`);

  try {
    // Search for bands where the name contains the search term (case-insensitive)
    // Using 'contains' and 'mode: "insensitive"' for a basic search
    const bands = await prisma.band.findMany({
      where: {
        name: {
          contains: searchTerm.trim(),
          // REMOVE THIS LINE: mode: 'insensitive', // This option is not supported by your database
        },
      },
      // Select only the necessary fields for the search results list
      select: {
        id: true,
        name: true,
        // Add other basic fields you might want to show in autocomplete results
        // description: true, // Include if it exists and you want to show it
      },
      take: 10, // Limit the number of results for performance
    });

    console.log(`[API] Found ${bands.length} matching bands.`);

    return NextResponse.json({ bands }, { status: 200 });
  } catch (error) {
    console.error('Error searching for bands:', error);
    // Return a 500 error response
    return NextResponse.json(
      { message: 'Failed to search bands', error: (error as Error).message },
      { status: 500 }
    );
  }
}
