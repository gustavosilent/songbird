// src/app/api/tracks/upload/route.ts
import { NextResponse } from 'next/server';
import { writeFile } from 'fs/promises'; // Node.js file system promises
import path from 'path'; // Node.js path module
import prisma from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route'; // Adjust path

export async function POST(request: Request) {
  try {
    // 1. Authenticate User
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.id) {
      return NextResponse.json({ message: 'Authentication required' }, { status: 401 });
    }
    const uploaderUserId = session.user.id;

    // 2. Get data from FormData
    const formData = await request.formData();
    const file = formData.get('audioFile') as File | null; // Get the file from the form data
    const songVersionId = formData.get('songVersionId') as string | null; // Get the song version ID
    const trackName = formData.get('trackName') as string | null; // Get the desired track name

    // Basic validation for required fields
    if (!file) {
      return NextResponse.json({ message: 'No audio file uploaded' }, { status: 400 });
    }
    if (!songVersionId) {
      return NextResponse.json({ message: 'Missing songVersionId' }, { status: 400 });
    }
    if (!trackName) {
      return NextResponse.json({ message: 'Track name is required' }, { status: 400 });
    }

    console.log(
      `[API] Received file upload for song version ${songVersionId}, track "${trackName}" from user ${uploaderUserId}`
    );
    console.log(`[API] File details: name="${file.name}", type="${file.type}", size=${file.size}`);

    // 3. Verify Song Version Exists and User is a Member of the Band (Optional but Recommended)
    // Fetch the song version and check if the user is a member of the associated band
    const songVersion = await prisma.songVersion.findUnique({
      where: { id: songVersionId },
      include: {
        song: {
          include: {
            album: {
              include: {
                band: {
                  include: {
                    members: {
                      where: { userId: uploaderUserId }, // Check if uploader is a member
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!songVersion) {
      return NextResponse.json(
        { message: `Song version with ID ${songVersionId} not found` },
        { status: 404 }
      );
    }

    if (songVersion.song.album.band.members.length === 0) {
      return NextResponse.json(
        { message: 'You are not a member of the band for this song version' },
        { status: 403 }
      );
    }

    // 4. Save the File to the Public Directory
    // Generate a unique file name to prevent collisions
    const fileExtension = path.extname(file.name); // Get original extension
    const uniqueFileName = `${Date.now()}-${Math.random().toString(36).substring(2, 15)}${fileExtension}`;
    // Define the target path within the public directory
    // In a real app, use a dedicated uploads folder (e.g., public/uploads/audio)
    const uploadDir = path.join(process.cwd(), 'public', 'audio'); // Save directly to public/audio for simplicity

    // Ensure the directory exists (optional, public/audio should exist already)
    // try { await fs.promises.mkdir(uploadDir, { recursive: true }); } catch (e) {}

    const filePath = path.join(uploadDir, uniqueFileName);

    // Read the file data as a Buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    console.log(`[API] Saving file to: ${filePath}`);
    // Write the buffer to the file system
    await writeFile(filePath, buffer);
    console.log(`[API] File saved successfully.`);

    // 5. Create a New Track Entry in the Database
    // The fileUrl is relative to the public directory for browser access
    const fileUrl = `/audio/${uniqueFileName}`; // URL browsers will use to access the file

    console.log(
      `[API] Creating new track entry in DB for song version ${songVersionId} with URL: ${fileUrl}`
    );
    const newTrack = await prisma.track.create({
      data: {
        name: trackName,
        fileUrl: fileUrl,
        songVersionId: songVersionId, // Link to the song version
        // icon: '🎵', // Optional default icon
      },
    });

    console.log('[API] Track entry created successfully:', newTrack.name, 'ID:', newTrack.id);

    // 6. Return Success Response
    return NextResponse.json(
      {
        message: 'File uploaded and track created successfully',
        track: {
          id: newTrack.id,
          name: newTrack.name,
          fileUrl: newTrack.fileUrl,
          songVersionId: newTrack.songVersionId,
        },
      },
      { status: 201 } // 201 Created
    );
  } catch (error) {
    console.error('[API] Error handling file upload:', error);

    // Return an error response
    return NextResponse.json(
      {
        message: 'Failed to upload file and create track',
        error: (error as Error).message,
      },
      { status: 500 }
    );
  }
}

// We won't need other HTTP methods for this route for now.
// export async function GET(request: Request) {}
// export async function PUT(request: Request, { params }: { params: { trackId: string } }) {} // To update track details
// export async function DELETE(request: Request, { params }: { params: { trackId: string } }) {} // To delete a track
