import { NextResponse } from 'next/server';
// Import Prisma Client and types from Prisma
import { PrismaClient } from '@prisma/client';
// Import types from your types file
import { TrackSettings } from '@/types';
// Import NextAuth functions
import { getServerSession } from 'next-auth';
// Import your NextAuth configuration (assuming its location)
import { authOptions } from '../auth/[...nextauth]/route'; // Adjust path if necessary

// Instantiate the Prisma client
// It's generally recommended to instantiate PrismaClient once and reuse it
const prisma = new PrismaClient();

// This API route handles saving and loading mix settings for an authenticated user and song version.

// POST handler for saving settings
// API route to handle saving (upserting) mix settings for a user on a song version
export async function POST(request: Request) {
  try {
    // Get the user session from the server side
    const session = await getServerSession(authOptions);

    // Check if the user is authenticated
    if (!session || !session.user || !session.user.id) {
      return NextResponse.json({ message: 'Authentication required' }, { status: 401 }); // Unauthorized
    }

    // Get the authenticated user's ID from the session
    const userId = session.user.id;

    // Parse the request body to get the settings data sent from the frontend
    // trackSettings from the frontend is an object { trackId: { ...settings } }
    const { songVersionId, trackSettings, masterVolume } = await request.json();

    // Basic validation of received data
    if (
      !songVersionId ||
      typeof trackSettings !== 'object' ||
      trackSettings === null ||
      typeof masterVolume === 'undefined'
    ) {
      return NextResponse.json(
        {
          message: 'Missing required data: songVersionId, trackSettings (object), or masterVolume',
        },
        { status: 400 }
      ); // Bad Request
    }

    console.log(
      `Received mix settings for saving from authenticated user ${userId} on song version ${songVersionId}`
    );
    // console.log('Settings data:', { trackSettings, masterVolume }); // Uncomment to log the actual data received

    // TODO: Implement authorization check here:
    // Verify that the authenticated user (userId) has permission to save settings
    // for the given songVersionId (e.g., by checking if they are a member of the band that owns the song).
    // For now, we only check authentication.

    // --- Prepare data for TrackSettings creation ---
    // The frontend sends an object { trackId1: {...}, trackId2: {...} }
    // We need to transform this into an array of objects suitable for Prisma's create syntax:
    // [ { trackId: 'trackId1', volume: ..., pan: ..., isMuted: ..., isSoloed: ..., eqLowpassFrequency: ... }, ... ]
    const trackSettingsArrayForPrisma = Object.entries(trackSettings).map(
      ([trackId, settings]: [string, any]) => ({
        trackId: trackId,
        volume: settings.volume ?? 1.0,
        pan: settings.pan ?? 0.0,
        isMuted: settings.isMuted ?? false,
        isSoloed: settings.isSoloed ?? false,
        eqLowpassFrequency: settings.eqLowpassFrequency ?? 20000.0, // Include default if not provided
        // Add other EQ/effect fields here as you add them to the schema
      })
    );

    // --- Use Prisma upsert within a transaction ---
    // We'll upsert the main SavedSettings record first based on user and song version.
    // Then, within a transaction, we handle the related TrackSettings:
    // In the update case: Delete existing TrackSettings and create the new ones.
    // In the create case: The trackSettings will be created nestedly.

    const savedSettingResult = await prisma.$transaction(async (prisma) => {
      // 1. Upsert the main SavedSettings record
      const savedSettings = await prisma.savedSettings.upsert({
        where: {
          userId_songVersionId: {
            userId: userId,
            songVersionId: songVersionId,
          },
        },
        update: {
          // In the update case, just update the master volume directly.
          // TrackSettings are handled by deleting old and creating new below in the transaction.
          masterVolume: masterVolume,
          // Do NOT put trackSettings: trackSettings here
        },
        create: {
          // In the create case, create the main record and nest the creation of related TrackSettings
          userId: userId,
          songVersionId: songVersionId,
          masterVolume: masterVolume,
          // Use the nested create syntax for the relation
          trackSettings: {
            create: trackSettingsArrayForPrisma, // Array of data for related TrackSettings
          },
        },
        select: {
          // Select the ID to return
          id: true,
        },
      });

      // 2. Handle TrackSettings in the Update case (if it was an update, not a create)
      // If upsert found and updated an existing record, we need to delete its old track settings
      // and create the new ones.
      // We can check if it was an update by trying to find existing TrackSettings related to this SavedSettings ID.
      // A more direct check might involve checking if savedSettings.createdAt === savedSettings.updatedAt
      // or using the `$$operation` meta field in newer Prisma versions, but checking for existing related records is simpler here.

      // Since we always want to replace the TrackSettings on save, we can simply delete all
      // existing TrackSettings associated with this SavedSettings ID before creating the new ones,
      // this works for both create (deletes nothing) and update (deletes old ones).

      console.log(
        `[API] Deleting existing TrackSettings for SavedSettings ID: ${savedSettings.id}`
      );
      await prisma.trackSettings.deleteMany({
        where: {
          savedSettingsId: savedSettings.id,
        },
      });
      console.log(`[API] Existing TrackSettings deleted.`);

      // 3. Create the new TrackSettings for the SavedSettings ID
      // Use createMany for efficiency if there are many track settings
      console.log(
        `[API] Creating ${trackSettingsArrayForPrisma.length} new TrackSettings entries for SavedSettings ID: ${savedSettings.id}`
      );
      if (trackSettingsArrayForPrisma.length > 0) {
        await prisma.trackSettings.createMany({
          data: trackSettingsArrayForPrisma.map((ts) => ({
            ...ts,
            savedSettingsId: savedSettings.id, // Link each track setting to the SavedSettings ID
          })),
          // skipDuplicates: true, // Optional: Skip if a duplicate is somehow attempted (less likely here)
        });
        console.log(`[API] New TrackSettings created using createMany.`);
      } else {
        console.log(`[API] No new TrackSettings to create.`);
      }

      // Return the ID of the upserted SavedSettings record
      return savedSettings;
    }); // End of transaction

    console.log('Settings saved/updated successfully in DB:', savedSettingResult.id);

    // Return a success response with the ID of the saved/updated record
    return NextResponse.json(
      {
        message: 'Settings saved successfully',
        savedSettingId: savedSettingResult.id,
      },
      { status: 200 } // OK
    );
  } catch (error) {
    console.error('Error saving mix settings:', error);

    // Return an error response
    return NextResponse.json(
      { message: 'Failed to save settings', error: (error as Error).message },
      { status: 500 } // Internal Server Error
    );
  } finally {
    // PrismaClient connections are managed automatically in Next.js API routes.
  }
}

// GET handler for loading settings
export async function GET(request: Request) {
  try {
    // Get the user session from the server side
    const session = await getServerSession(authOptions);

    // Check if the user is authenticated
    if (!session || !session.user || !session.user.id) {
      return NextResponse.json({ message: 'Authentication required' }, { status: 401 }); // Unauthorized
    }

    // Get the authenticated user's ID from the session
    const userId = session.user.id;

    // Parse query parameters to get the songVersionId
    const { searchParams } = new URL(request.url);
    const songVersionId = searchParams.get('songVersionId');

    // Validate songVersionId parameter
    if (!songVersionId) {
      return NextResponse.json(
        { message: 'Missing songVersionId query parameter' },
        { status: 400 } // Bad Request
      );
    }

    console.log(
      `Attempting to load settings for authenticated user ${userId} on Song Version: ${songVersionId}`
    );

    // TODO: Implement authorization check here:
    // Verify that the authenticated user (userId) has permission to load settings
    // for the given songVersionId.

    // Use Prisma to find the saved settings for the authenticated userId and songVersionId
    const savedSettings = await prisma.savedSettings.findUnique({
      where: {
        userId_songVersionId: {
          // Use the composite unique constraint
          userId: userId, // Use the ID from the session (SECURE)
          songVersionId: songVersionId, // Use the ID from the query parameter
        },
      },
      // --- Change 'select' to 'include' to fetch the related TrackSettings records ---
      include: {
        trackSettings: true, // This will fetch all TrackSettings records related to this SavedSettings
      },
      // You can still select other top-level fields if needed, but include is for relations
      // select: { id: true, masterVolume: true, trackSettings: true } // Include syntax is for relations
    });

    if (!savedSettings) {
      console.log('No saved settings found for this user and song version.');
      // Return 200 with settings: null if no settings are found.
      // This indicates that the request was successful, but there's no data.
      return NextResponse.json(
        { message: 'No saved settings found', settings: null },
        { status: 200 } // OK
      );
    }

    console.log('Settings loaded successfully from DB.');

    // Transform the fetched array of TrackSettings into an object keyed by trackId
    const trackSettingsObject: { [trackId: string]: TrackSettings } = {};
    if (savedSettings.trackSettings) {
      // Ensure trackSettings array exists
      savedSettings.trackSettings.forEach((ts) => {
        trackSettingsObject[ts.trackId] = {
          // Use trackId as the key
          volume: ts.volume,
          pan: ts.pan,
          isMuted: ts.isMuted,
          isSoloed: ts.isSoloed,
          eqLowpassFrequency: ts.eqLowpassFrequency, // Include EQ field
          // Include other EQ/effect fields here
        };
      });
    }

    // Return the loaded settings data
    return NextResponse.json(
      {
        message: 'Settings loaded successfully',
        settings: {
          // Structure the response data, returning trackSettings as an object
          trackSettings: trackSettingsObject, // Return the transformed object
          masterVolume: savedSettings.masterVolume,
        },
      },
      { status: 200 } // OK
    );
  } catch (error) {
    console.error('Error loading mix settings:', error);

    return NextResponse.json(
      { message: 'Failed to load settings', error: (error as Error).message },
      { status: 500 } // Internal Server Error
    );
  } finally {
    // await prisma.$disconnect();
  }
}
