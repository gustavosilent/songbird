// src/app/api/tracks/[trackId]/route.ts
// Assuming GET or DELETE methods might also be in this file

import { PrismaClient } from '@prisma/client';
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '../../auth/[...nextauth]/route'; // Adjust path relative to api/admin/albums

const prisma = new PrismaClient();

export const dynamic = 'force-dynamic';

// Define the expected parameters for the route handler
interface RouteParams {
    params: {
        trackId: string;
    };
}

// Existing GET handler (if any) might be here...
// export async function GET(request: Request, { params }: RouteParams) { ... }

// Existing DELETE handler (from previous interactions) might be here...
// export async function DELETE(request: Request, { params }: RouteParams) { ... }


// --- PATCH handler for updating a track's properties (e.g., name) ---
export async function PATCH(request: Request, { params }: RouteParams) {
    const { trackId } = params;

    // --- Basic validation for trackId ---
    if (!trackId) {
        await prisma.$disconnect(); // Disconnect before returning
        return NextResponse.json({ message: 'Track ID is required' }, { status: 400 });
    }
    // --- End validation ---

    // Get the user session
    const session = await getServerSession(authOptions);

    // Check if the user is authenticated
    if (!session) {
        await prisma.$disconnect();
        return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
    }

    console.log(`[API Update Track] Received PATCH request for trackId: ${trackId} by user ${session.user.id}`);

    try {
        // --- Authorization Check ---
        // Crucial: Ensure the logged-in user has permission to update this track.
        // Fetch the track and its related song, album, and band to check user membership.
        const trackToUpdateCheck = await prisma.track.findUnique({
            where: { id: trackId },
            select: { // Select only necessary fields for the check
                 id: true,
                 songVersion: {
                      select: {
                           song: {
                                select: {
                                     album: {
                                          select: {
                                               band: {
                                                    select: {
                                                         members: { // Include members to check authorization via UserOnBands
                                                              where: {
                                                                   userId: session.user.id,
                                                              },
                                                         },
                                                    },
                                               },
                                          },
                                     },
                                },
                           },
                      },
                 },
            },
        });

        if (!trackToUpdateCheck) {
            console.warn(`[API Update Track] Track with ID ${trackId} not found.`);
            await prisma.$disconnect();
            return NextResponse.json({ message: 'Track not found' }, { status: 404 });
        }

        // Check if the authenticated user is a member of the band that owns the track's song/album
        const isBandMember = trackToUpdateCheck.songVersion?.song?.album?.band?.members && trackToUpdateCheck.songVersion.song.album.band.members.length > 0;

        if (!isBandMember) {
            console.warn(`[API Update Track] User ${session.user.id} is not authorized to update Track ${trackId}. Not a band member.`);
            await prisma.$disconnect();
            return NextResponse.json({ message: 'Unauthorized to update this track' }, { status: 403 });
        }
        console.log(`[API Update Track] User ${session.user.id} is authorized to update Track ${trackId}.`);
        // --- End Authorization Check ---


        // --- Read the request body ---
        let body;
        try {
             body = await request.json();
        } catch (parseError: any) {
             console.warn('[API Update Track] Failed to parse request body:', parseError.message);
             await prisma.$disconnect();
             return NextResponse.json({ message: 'Invalid JSON in request body' }, { status: 400 });
        }

        // Extract fields that can be updated. For now, only 'name'.
        // Add validation for the incoming data.
        const { name } = body;

        if (name === undefined || typeof name !== 'string' || name.trim().length === 0) {
             console.warn('[API Update Track] Invalid update data: Name is required and must be a non-empty string.');
             await prisma.$disconnect();
             return NextResponse.json({ message: 'Invalid update data: Name is required and must be a non-empty string.' }, { status: 400 });
        }

        console.log(`[API Update Track] Updating name for track ${trackId} to: "${name}"`);


        // --- Update the track record in the database ---
        const updatedTrack = await prisma.track.update({
            where: { id: trackId },
            data: {
                name: name.trim(), // Trim whitespace from the name
                // Add other fields to update here later if needed (e.g., icon, etc.)
            },
             // Select fields to return in the response (optional)
             select: {
                  id: true,
                  name: true,
                  // Select other fields if the client needs them after update
             }
        });

        console.log(`[API Update Track] Track ${updatedTrack.id} updated successfully.`);

        // Disconnect Prisma client on success
        await prisma.$disconnect();

        // Return the updated track data or a success message
        return NextResponse.json({ message: 'Track updated successfully', track: updatedTrack }, { status: 200 });

    } catch (error: any) {
        console.error('[API Update Track] Error updating track:', error);

        // Disconnect Prisma client on error
        await prisma.$disconnect();

        // Handle potential errors, like the track record not being found (Prisma P2025 error)
        if (error.code === 'P2025') { // Prisma record not found code
             console.warn(`[API Update Track] Track with ID ${trackId} not found during update attempt.`);
            return NextResponse.json({ message: 'Track not found', error: error.message }, { status: 404 });
        }

        // Generic error response
        return NextResponse.json({ message: 'Failed to update track', error: error.message }, { status: 500 }); // 500 Internal Server Error

    }
    // No finally block needed if disconnecting in both try and catch
}
// --- End PATCH handler ---
