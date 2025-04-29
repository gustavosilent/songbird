// src/app/api/song-versions/[songVersionId]/comments/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
// Authentication is optional for viewing comments, depends on requirements.
// For now, let's allow anyone (even unauthenticated) to view comments.
// import { getServerSession } from 'next-auth';
// import { authOptions } from '../../../../auth/[...nextauth]/route';

// API route to handle fetching comments for a specific song version
// The songVersionId is received as a URL parameter
export async function GET(request: Request, { params }: { params: { songVersionId: string } }) {
  try {
    const songVersionId = params.songVersionId; // Get songVersionId from the URL parameters

    // Basic validation
    if (!songVersionId) {
      return NextResponse.json({ message: 'Song version ID is required' }, { status: 400 });
    }

    console.log(`[API] Attempting to fetch comments for song version: ${songVersionId}`);

    // Fetch comments for the given song version
    // Include the user who posted the comment (optional, but good for display)
    const comments = await prisma.comment.findMany({
      where: { songVersionId: songVersionId },
      orderBy: { createdAt: 'asc' }, // Order comments chronologically
      include: {
        user: {
          // Include user details for the comment
          select: {
            id: true,
            name: true,
            email: true, // Or just name
          },
        },
      },
    });

    console.log(`[API] Found ${comments.length} comments for song version ${songVersionId}.`);

    // Return the list of comments
    return NextResponse.json({ comments: comments }, { status: 200 });
  } catch (error) {
    console.error(`[API] Error fetching comments for song version ${params.songVersionId}:`, error);

    // Return an error response
    return NextResponse.json(
      { message: 'Failed to fetch comments', error: (error as Error).message },
      { status: 500 }
    );
  }
}
