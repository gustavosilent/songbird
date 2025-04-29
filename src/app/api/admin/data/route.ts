// src/app/api/admin/data/route.ts
// Assuming this file exists and contains the GET handler for admin data

import { NextResponse } from 'next/server';
import prisma from '@/lib/db'; // Adjust path if necessary
// Import auth if you need admin check (e.g., { getServerSession } from 'next-auth'; { authOptions } from '../auth/[...nextauth]/route';)

export const dynamic = 'force-dynamic'; // Ensure dynamic behavior if needed

export async function GET() {
  // --- CRUCIAL: Implement Admin/Authentication Check Here ---
  // (Keep your authentication and authorization logic here)
  /*
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user || !session.user.id) {
             console.warn("[API Admin Data] Unauthorized access attempt: No active session.");
             return NextResponse.json({ message: "Authentication required" }, { status: 401 });
        }

        const userWithRole = await prisma.user.findUnique({
             where: { id: session.user.id },
             include: { role: { select: { name: true } } },
        });

        if (!userWithRole || userWithRole.role.name !== 'ADMIN') {
             console.warn(`[API Admin Data] Unauthorized access attempt: User ${session.user.id} (Role: ${userWithRole?.role?.name}) tried to access admin data.`);
             return NextResponse.json({ message: "Unauthorized: Requires ADMIN role." }, { status: 403 });
        }
        console.log(`[API Admin Data] Admin data requested by authorized user: ${session.user.id}`);

    } catch (authError: any) {
         console.error("[API Admin Data] Error during authentication/authorization check:", authError);
         return NextResponse.json({ message: "Authentication/Authorization failed", error: authError.message }, { status: 500 });
    }
    */
  // --- End Admin/Authentication Check ---

  try {
    // Fetch data: Bands including members, albums, songs, versions, and tracks
    const bandsWithDetails = await prisma.band.findMany({
      // --- CORRECTED: Use top-level 'select' for all fields and includes on Band ---
      select: {
        // Use select to specify which scalar fields and relations to fetch for each band
        id: true,
        name: true,
        description: true, // Assuming description is a field on Band
        // logoUrl: true, // If you have a logoUrl field

        members: {
          // Include members relation
          include: {
            // Include the related User details
            user: {
              select: {
                // Select fields needed for display
                id: true,
                name: true,
                email: true,
                // Add other user fields you want to see here
              },
            },
          },
        },
        albums: {
          // Include albums relation
          select: {
            // Use select for fields and includes within albums
            id: true,
            name: true,
            bandId: true, // Include foreign key if needed

            songs: {
              // Include songs relation within albums
              select: {
                // Use select for fields and includes within songs
                id: true,
                name: true,
                albumId: true, // Include foreign key if needed

                // Select song metadata fields directly on the Song model
                lyrics: true,
                bpm: true,
                key: true,
                authors: true,

                versions: {
                  // Include the 'versions' relation
                  orderBy: { createdAt: 'asc' }, // Optional: Order versions
                  include: {
                    tracks: {
                      // Include tracks within versions
                      select: {
                        // Select track fields for display
                        id: true,
                        name: true,
                        fileUrl: true, // Include file URL
                        icon: true,
                        mimeType: true, // Include metadata
                        size: true,
                        originalFilename: true, // If stored
                      },
                    },
                  },
                },
              },
            },
          },
          // Optional: Order albums if needed
          orderBy: { name: 'asc' },
        },
      },
      // Optional: Order bands if needed
      orderBy: { name: 'asc' },
      // --- End CORRECTED ---
    });

    console.log(`[API Admin Data] Fetched ${bandsWithDetails.length} bands with nested data.`);

    // Disconnect Prisma client on success
    await prisma.$disconnect();

    // Return the fetched data
    return NextResponse.json({ bands: bandsWithDetails }, { status: 200 });
  } catch (error: any) {
    console.error('Error fetching admin data:', error);

    // Disconnect Prisma client on error
    await prisma.$disconnect();

    // Handle potential errors
    // No specific Prisma errors expected for findMany without complex conditions,
    // but log any unexpected errors.

    return NextResponse.json(
      {
        message: 'Failed to fetch admin data',
        error: error.message || 'An unknown error occurred',
      },
      { status: 500 } // Internal Server Error
    );
  }
}
