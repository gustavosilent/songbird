// src/app/api/songs/[songId]/versions/[versionId]/download/route.ts

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '../../../../../auth/[...nextauth]/route';
import prisma from '@/lib/prisma';
import path from 'path';
import fs from 'fs';
import ffmpeg from 'fluent-ffmpeg';
import { PassThrough } from 'stream';

// Interfaces remain the same...
interface RouteParams {
    params: {
        songId: string;
        versionId: string;
    };
}

interface IncomingTrackSettings {
    trackId: string;
    volume: number; // 0.0 to potentially > 1.0 (let ffmpeg handle clipping if needed, or cap it)
    pan: number;    // -1.0 (L) to 1.0 (R)
    isMuted: boolean;
    isSoloed: boolean;
}

export const dynamic = 'force-dynamic';

export async function POST(request: Request, { params }: RouteParams) {
    console.log('[API Download] POST /api/songs/[songId]/versions/[versionId]/download called');
    const session = await getServerSession(authOptions);

    if (!session) {
        console.warn('[API Download] Unauthorized access attempt: No active session.');
        return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
    }

    try {
        const resolvedParams = await params;
        const versionId = resolvedParams.versionId;
        const userId = session.user.id;

        console.log(`[API Download] Received download request for SongVersion ${versionId} by User ${userId}`);

        // Ensure body is read and parsed correctly
        let body;
        try {
             body = await request.json();
        } catch (parseError: any) {
             console.warn('[API Download] Failed to parse request body:', parseError.message);
             return NextResponse.json({ message: 'Invalid JSON in request body' }, { status: 400 });
        }

        const { masterVolume, trackSettings } = body as { masterVolume: number, trackSettings: IncomingTrackSettings[] }; // Type assertion

        if (masterVolume === undefined || typeof masterVolume !== 'number' || !Array.isArray(trackSettings)) {
            console.warn('[API Download] Invalid request body structure.');
            return NextResponse.json({ message: 'Invalid request body: Missing masterVolume or trackSettings array' }, { status: 400 });
        }
        console.log(`[API Download] Received settings: Master Volume=${masterVolume}, Tracks=${trackSettings.length}`);

        // --- Authorization Check ---
        const songVersion = await prisma.songVersion.findUnique({
             where: { id: versionId },
             include: {
                  song: { include: { album: { include: { band: { include: { members: { where: { userId: userId } } } } } } } },
                  tracks: { orderBy: { name: 'asc' } }, // Fetch tracks, maybe order them consistently
             }
        });

        if (!songVersion) {
             console.warn(`[API Download] Song version ${versionId} not found.`);
             return NextResponse.json({ message: 'Song version not found' }, { status: 404 });
        }

        const isBandMember = songVersion.song?.album?.band?.members?.length > 0;

        if (!isBandMember) {
             console.warn(`[API Download] User ${userId} not authorized for SongVersion ${versionId}.`);
             return NextResponse.json({ message: 'Unauthorized to download this mix' }, { status: 403 });
        }
        console.log(`[API Download] User ${userId} is authorized for SongVersion ${versionId}.`);

        const dbTracks = songVersion.tracks;
        const songName = songVersion.song?.name || 'Mixed Song';

        // --- Prepare FFmpeg Command ---

        // Map settings by trackId for easy lookup
        const settingsMap = new Map<string, IncomingTrackSettings>();
        trackSettings.forEach(setting => {
            // Basic validation for each setting object
            if (setting && typeof setting.trackId === 'string' &&
                typeof setting.volume === 'number' && typeof setting.pan === 'number' &&
                typeof setting.isMuted === 'boolean' && typeof setting.isSoloed === 'boolean') {
                 settingsMap.set(setting.trackId, setting);
            } else {
                 console.warn(`[API Download] Invalid setting object received:`, setting);
            }
        });

        // Determine if any track is soloed
        const isSoloActive = trackSettings.some(setting => setting.isSoloed === true);
        console.log(`[API Download] Solo active: ${isSoloActive}`);

        const command = ffmpeg();
        const filterGraphSegments: string[] = []; // Stores individual filter chains (track processing, amix, master volume)
        const amixInputLabels: string[] = []; // Stores labels of streams going into amix (e.g., '[f0]', '[f1]')
        let inputIndex = 0; // Tracks the ffmpeg input index (0, 1, 2...)

        // 1. Process each track from the database
        for (const track of dbTracks) {
            const settings = settingsMap.get(track.id);

            if (!settings) {
                console.warn(`[API Download] Skipping track ${track.id} (${track.name}): No settings provided in request.`);
                continue; // Skip tracks not included in the request settings
            }

            // Determine if this track should be included in the mix
            let includeTrack = false;
            if (isSoloActive) {
                // If solo is active, only include tracks explicitly soloed
                includeTrack = settings.isSoloed === true;
            } else {
                // If solo is not active, include tracks that are NOT muted
                includeTrack = settings.isMuted === false;
            }

            if (!includeTrack) {
                console.log(`[API Download] Skipping track ${track.id} (${track.name}): Muted=${settings.isMuted}, Soloed=${settings.isSoloed} (Solo mode active: ${isSoloActive})`);
                continue; // Skip this track based on mute/solo status
            }

            // Track should be included, process its file and filters
            const fileUrl = track.fileUrl;
            if (!fileUrl) {
                 console.warn(`[API Download] Skipping included track ${track.id} (${track.name}): No fileUrl provided.`);
                 continue;
            }
            const filePath = path.join(process.cwd(), 'public', fileUrl);

             if (!fs.existsSync(filePath)) {
                  console.warn(`[API Download] Skipping included track ${track.id} (${track.name}): File not found at ${filePath}`);
                  continue;
             }

            // Add input to ffmpeg command
            command.input(filePath);
            const inputStreamLabel = `[${inputIndex}:a]`; // Input label (e.g., [0:a])
            const processedStreamLabel = `[f${inputIndex}]`; // Output label for this track's filter chain (e.g., [f0])

            console.log(`[API Download] Processing track ${track.id} (${track.name}) as input ${inputIndex}: Vol=${settings.volume}, Pan=${settings.pan}`);

            // --- Build individual track filter chain ---
            const trackFilters: string[] = [];

            // Add volume filter
            // Clamp volume at 0 to avoid negative values which ffmpeg might not like
            const trackVolume = Math.max(0, settings.volume).toFixed(1); // Ensure non-negative and format
            trackFilters.push(`volume=${trackVolume}`);

            // Add pan filter (using constant power panning)
            // Clamp pan between -1 and 1
            const panSetting = Math.max(-1.0, Math.min(1.0, settings.pan));
            const panLeftGain = Math.sqrt(0.5 * (1 - panSetting)).toFixed(1); // Use .toFixed for clean command
            const panRightGain = Math.sqrt(0.5 * (1 + panSetting)).toFixed(1);
            trackFilters.push(`pan=stereo|FL=${panLeftGain}*FL|FR=${panRightGain}*FR`);

            // Combine filters for this track
            const trackFilterChain = `${inputStreamLabel}${trackFilters.join(',')}${processedStreamLabel}`;
            filterGraphSegments.push(trackFilterChain);
            console.log(`[API Download]   Filter chain: ${trackFilterChain}`);

            // Add the processed label to the list of inputs for amix
            amixInputLabels.push(processedStreamLabel);

            inputIndex++; // Increment for the next included track
        } // End of track processing loop

        // 2. Check if any tracks are left to mix
        if (amixInputLabels.length === 0) {
            console.error("[API Download] No tracks included in the mix after applying mute/solo rules or file checks.");
            // Option 1: Return silence?
            // Option 2: Return error
            return NextResponse.json({ message: 'No audio tracks available for mixing based on current settings (Mute/Solo/Missing Files).' }, { status: 400 });
        }

        console.log(`[API Download] Mixing ${amixInputLabels.length} tracks: ${amixInputLabels.join(', ')}`);

        // 3. Build the amix filter
        const amixOutputLabel = '[mixed_audio]';
        // duration=first: Stop mixing when the first input ends. 'longest' is another option.
        // dropout_transition=0: Avoids volume changes when inputs stop, might be desirable or not. Default is 2 seconds. Use 0 for abrupt stop.
        const amixFilter = `${amixInputLabels.join('')}amix=inputs=${amixInputLabels.length}:duration=first:dropout_transition=0${amixOutputLabel}`;
        filterGraphSegments.push(amixFilter);
        console.log(`[API Download] Generated amix filter: ${amixFilter}`);

        // 4. Apply Master Volume
        let finalOutputLabel = amixOutputLabel; // Start with amix output label
        // Clamp master volume too, ensure it's non-negative
        const safeMasterVolume = Math.max(0, masterVolume);

        if (safeMasterVolume !== 1.0) { // Only apply if not exactly 1.0
            const masterVolumeOutputLabel = '[final_output]';
            const volumeFilter = `${amixOutputLabel}volume=${safeMasterVolume.toFixed(2)}${masterVolumeOutputLabel}`;
            filterGraphSegments.push(volumeFilter);
            finalOutputLabel = masterVolumeOutputLabel;
            console.log(`[API Download] Applying master volume filter: ${volumeFilter}`);
        } else {
            console.log(`[API Download] Master volume is 1.0. Using direct amix output.`);
        }

        // 5. Combine filter segments and apply to command
        const finalComplexFilterString = filterGraphSegments.join(';');
        console.log('[API Download] Final complex filter string:', finalComplexFilterString);

        command.complexFilter(finalComplexFilterString);

        // --- Set Output Options ---
        command.outputOptions('-map', finalOutputLabel); // Map the final processed audio stream
        command.audioCodec('libmp3lame');
        command.audioBitrate(192); // Or make configurable
        command.format('mp3');
        command.outputOptions('-map_metadata', '-1'); // Remove source metadata

        // --- Stream Output to Response ---
        const passthroughStream = new PassThrough();

        command.pipe(passthroughStream, { end: true });

        // --- FFmpeg Event Listeners ---
        command.on('start', (commandLine) => {
            console.log('[API Download] FFmpeg process started. Command:', commandLine);
        })
        .on('progress', (progress) => {
             // console.log('[API Download] FFmpeg progress:', progress.timemark);
        })
        .on('end', () => {
            console.log('[API Download] FFmpeg process finished successfully.');
        })
        .on('error', (err, stdout, stderr) => {
            console.error('[API Download] FFmpeg error:', err.message);
            // Log stderr for more detailed ffmpeg errors if needed during debugging
            // console.error('[API Download] FFmpeg stderr:', stderr);
            if (!passthroughStream.writableEnded) {
                 passthroughStream.end();
            }
        });

        // --- Send Response Headers ---
        const headers = new Headers();
        headers.set('Content-Type', 'audio/mpeg');
        headers.set('Content-Disposition', `attachment; filename="${songName}.mp3"`);

        console.log('[API Download] Streaming MP3 output to client...');
        return new Response(passthroughStream as any, {
            status: 200,
            headers: headers,
        });

    } catch (error: any) {
        console.error('[API Download] Unhandled error during download request processing:', error);
        // Check if it's an error we threw intentionally (like JSON parse error)
        if (error instanceof SyntaxError && error.message.includes('JSON')) {
             // Already handled basically, but maybe ensure status 400
             return NextResponse.json({ message: 'Invalid JSON in request body' }, { status: 400 });
        }
        return NextResponse.json({ message: 'Failed to prepare download', error: error.message || 'An unknown error occurred' }, { status: 500 });
    }
}