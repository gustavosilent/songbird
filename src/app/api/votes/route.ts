// src/app/api/votes/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route'; // Adjust path
import { VoteType } from '@prisma/client'; // Import the VoteType enum

// API route to handle creating or updating a vote
export async function POST(request: Request) {
  try {
    // 1. Authenticate User
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.id) {
      return NextResponse.json({ message: 'Authentication required' }, { status: 401 }); // Unauthorized
    }
    const userId = session.user.id; // Get the ID of the authenticated user

    // 2. Parse Request Body
    const { songVersionId, type } = await request.json(); // 'type' should be 'UPVOTE' or 'DOWNVOTE'

    // Basic validation
    if (!songVersionId || !type || (type !== 'UPVOTE' && type !== 'DOWNVOTE')) {
      return NextResponse.json(
        {
          message: 'Song version ID and a valid vote type ("UPVOTE" or "DOWNVOTE") are required',
        },
        { status: 400 }
      );
    }

    // 3. Verify Song Version Exists (Optional but Recommended)
    const songVersionExists = await prisma.songVersion.count({
      where: { id: songVersionId },
    });

    if (songVersionExists === 0) {
      return NextResponse.json(
        { message: `Song version with ID ${songVersionId} not found` },
        { status: 404 }
      );
    }

    console.log(
      `[API] Attempting to record vote "${type}" for song version ${songVersionId} by user ${userId}`
    );

    // 4. Create or Update the Vote in the Database
    // Use upsert to handle both creating a new vote or updating an existing one
    const vote = await prisma.vote.upsert({
      where: {
        // Unique constraint on the combination of songVersionId and userId
        songVersionId_userId: {
          songVersionId: songVersionId,
          userId: userId,
        },
      },
      update: {
        // If a vote exists for this user and song version, update its type
        type: type as VoteType, // Cast string type to Prisma enum type
      },
      create: {
        // If no vote exists, create a new one
        songVersionId: songVersionId,
        userId: userId,
        type: type as VoteType, // Cast string type to Prisma enum type
      },
    });

    console.log('[API] Vote recorded successfully:', vote.id, 'Type:', vote.type);

    // 5. Recalculate Total Votes for the Song Version (Optional but recommended)
    // Fetch counts for upvotes and downvotes for this song version
    const upvotes = await prisma.vote.count({
      where: { songVersionId: songVersionId, type: 'UPVOTE' },
    });
    const downvotes = await prisma.vote.count({
      where: { songVersionId: songVersionId, type: 'DOWNVOTE' },
    });

    // Return success response including the total counts
    return NextResponse.json(
      {
        message: 'Vote recorded successfully',
        vote: {
          id: vote.id,
          type: vote.type,
          songVersionId: vote.songVersionId,
          userId: vote.userId,
        },
        totalUpvotes: upvotes,
        totalDownvotes: downvotes,
      },
      { status: 200 } // 200 OK for upsert
    );
  } catch (error) {
    console.error('[API] Error recording vote:', error);

    // Return an error response
    return NextResponse.json(
      { message: 'Failed to record vote', error: (error as Error).message },
      { status: 500 }
    );
  }
}

// We might add a GET route later to get the current user's vote and total counts
// export async function GET(request: Request, { params }: { params: { songVersionId: string } }) {}
