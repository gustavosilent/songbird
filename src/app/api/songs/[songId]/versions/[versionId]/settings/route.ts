// src/app/api/songs/[songId]/versions/[versionId]/settings/route.ts

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../../../../auth/[...nextauth]/route'; // Adjust path if necessary
import prisma from '@/lib/prisma'; // Adjust path as necessary

export const dynamic = 'force-dynamic'; // Ensure dynamic behavior

// Define the expected parameters from the URL
interface RouteParams {
    params: {
        songId: string; // Not directly used in this route, but part of the path
        versionId: string;
    };
}

// GET handler to fetch user's saved settings for a specific song version
export async function GET(request: Request, { params }: RouteParams) {
    console.log('[API Settings] GET /api/songs/[songId]/versions/[versionId]/settings called'); // Added logging
    const session = await getServerSession(authOptions);
    if (!session) {
        console.warn('[API Settings] Unauthorized access attempt: No active session.'); // Added logging
        return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
    }

    try {
        const resolvedParams = await params;
        const versionId = resolvedParams.versionId;
        const userId = session.user.id;

        console.log(`[API Settings] Fetching settings for User ${JSON.stringify(session)} on SongVersion ${versionId}`); // Added logging

        // --- Add logging before Prisma call ---
        console.log(`[API Settings] Prisma findUnique where clause values: userId = "${userId}", songVersionId = "${versionId}"`);
        console.log(`[API Settings] Type of userId: ${typeof userId}, Type of versionId: ${typeof versionId}`);
        // --- End logging ---


        // Find the SavedSettings entry for this user and song version
        const savedSettings = await prisma.savedSettings.findUnique({
            where: {
                userId_songVersionId: { // Use the composite unique constraint defined in schema.prisma
                    userId: userId,
                    songVersionId: versionId,
                },
            },
            include: {
                // Include the related TrackSettings
                trackSettings: true,
            },
        });

        if (!savedSettings) {
            console.log(`[API Settings] No saved settings found for User ${userId} on SongVersion ${versionId}.`); // Added logging
            // Return 200 with null or empty data if no settings are found,
            // so the frontend knows there's no saved mix but the request was successful.
            return NextResponse.json({ settings: null, message: 'No saved settings found' }, { status: 200 });
        }

        console.log(`[API Settings] Found saved settings for User ${userId} on SongVersion ${versionId}.`); // Added logging

        return NextResponse.json({ settings: savedSettings }, { status: 200 });

    } catch (error: any) {
        console.error('[API Settings] Error fetching settings:', error); // Added logging
        // Handle specific Prisma errors if needed (e.g., validation errors)
        return NextResponse.json({ message: 'Failed to fetch settings', error: error.message || 'An unknown error occurred' }, { status: 500 });
    }
}

// PUT handler to save/update user's settings for a specific song version
// This will receive the current state of all track settings and master volume
export async function PUT(request: Request, { params }: RouteParams) {
    console.log('[API Settings] PUT /api/songs/[songId]/versions/[versionId]/settings called'); // Added logging
    const session = await getServerSession(authOptions);

    if (!session) {
         console.warn('[API Settings] Unauthorized access attempt (PUT): No active session.'); // Added logging
        return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
    }

    try {
        const resolvedParams = await params;
        const versionId = resolvedParams.versionId;
        const userId = session.user.id;

        console.log(`[API Settings] Saving settings for User ${userId} on SongVersion ${versionId}`); // Added logging

        const body = await request.json();
        // Expected body structure: { masterVolume: number, trackSettings: Array<{ trackId: string, volume: number, pan: number, isMuted: boolean, isSoloed: boolean }> }
        const { masterVolume, trackSettings } = body;

        // Basic validation
        if (masterVolume === undefined || typeof masterVolume !== 'number' || !Array.isArray(trackSettings)) {
            console.warn('[API Settings] Invalid request body for saving settings.'); // Added logging
            return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
        }
         console.log('[API Settings] Request body parsed:', { masterVolume, trackSettingsCount: trackSettings.length }); // Added logging


        // Use a transaction to ensure atomicity: update SavedSettings and all related TrackSettings
        const result = await prisma.$transaction(async (prisma) => {
            console.log(`[API Settings] Starting transaction for saving settings. userId: "${userId}", versionId: "${versionId}"`); // Added logging
            // Find or create the SavedSettings entry for this user and song version
            const savedSettings = await prisma.savedSettings.upsert({
                where: {
                    userId_songVersionId: { // Use the composite unique constraint defined in schema.prisma
                        userId: userId,
                        songVersionId: versionId,
                    },
                },
                update: {
                    masterVolume: masterVolume,
                    // Track settings will be handled separately below
                },
                create: {
                    userId: userId,
                    songVersionId: versionId,
                    masterVolume: masterVolume,
                    // Track settings will be created below
                },
                include: {
                    trackSettings: true, // Include existing track settings to compare/update
                },
            });
            console.log(`[API Settings] SavedSettings upserted. ID: ${savedSettings.id}`); // Added logging


            // Handle TrackSettings: update existing, create new, delete removed (though tracks shouldn't be removed from a version easily)
            const existingTrackSettings = savedSettings.trackSettings;
            const incomingTrackSettings = trackSettings;

            // For simplicity, let's delete all existing track settings and recreate them based on the incoming data
            // A more optimized approach would compare and only update/delete/create necessary ones.
            if (existingTrackSettings.length > 0) {
                 console.log(`[API Settings] Deleting ${existingTrackSettings.length} existing track settings for SavedSettings ${savedSettings.id}.`); // Added logging
                 await prisma.trackSettings.deleteMany({
                     where: {
                         savedSettingsId: savedSettings.id,
                     },
                 });
                 console.log(`[API Settings] Finished deleting existing track settings.`); // Added logging
            }


            // Create new TrackSettings entries based on the incoming data
            console.log(`[API Settings] Creating ${incomingTrackSettings.length} new track settings.`); // Added logging
            const createTrackSettingsPromises = incomingTrackSettings.map((ts: any) =>
                prisma.trackSettings.create({
                    data: {
                        savedSettingsId: savedSettings.id,
                        trackId: ts.trackId,
                        volume: ts.volume,
                        pan: ts.pan,
                        isMuted: ts.isMuted,
                        isSoloed: ts.isSoloed,
                        // Include other track setting fields if you add them (e.g., EQ)
                    },
                })
            );

            const createdTrackSettings = await Promise.all(createTrackSettingsPromises);
            console.log(`[API Settings] Created ${createdTrackSettings.length} new track settings.`); // Added logging


            // Return the updated SavedSettings with the new track settings
            console.log('[API Settings] Transaction complete. Returning updated settings.'); // Added logging
            return { ...savedSettings, trackSettings: createdTrackSettings };
        });

        console.log(`[API Settings] Settings saved successfully for User ${userId} on SongVersion ${versionId}.`); // Added logging

        return NextResponse.json({ settings: result, message: 'Settings saved successfully' }, { status: 200 });

    } catch (error: any) {
        console.error('[API Settings] Error saving settings:', error); // Added logging
        // Handle specific Prisma errors if needed (e.g., validation errors)
        return NextResponse.json({ message: 'Failed to save settings', error: error.message || 'An unknown error occurred' }, { status: 500 });
    }
}

// Optional: Add other handlers like DELETE if a user should be able to delete their saved mix
// export async function DELETE(request: Request, { params }: RouteParams) { /* ... */ }
