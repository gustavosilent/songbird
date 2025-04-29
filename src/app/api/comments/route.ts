// src/app/api/comments/route.ts
import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '../auth/[...nextauth]/route'; // Adjust path

// API route to handle creating a new comment
export async function POST(request: Request) {
  try {
    // 1. Authenticate User
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.id) {
      return NextResponse.json({ message: 'Authentication required' }, { status: 401 }); // Unauthorized
    }
    const userId = session.user.id; // Get the ID of the authenticated user

    // 2. Parse Request Body
    const { songVersionId, content } = await request.json();

    // Basic validation
    if (!songVersionId || !content || content.trim() === '') {
      return NextResponse.json(
        { message: 'Song version ID and comment content are required' },
        { status: 400 }
      );
    }

    // 3. Verify Song Version Exists (Optional but Recommended)
    // You might want to check if the songVersionId is valid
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
      `[API] Attempting to create comment for song version ${songVersionId} by user ${userId}`
    );

    // 4. Create the Comment in the Database
    const newComment = await prisma.comment.create({
      data: {
        songVersionId: songVersionId,
        userId: userId,
        content: content.trim(), // Trim whitespace
      },
      // Select fields to return, potentially include user name/email for display
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true, // Or just name
          },
        },
      },
    });

    console.log('[API] Comment created successfully:', newComment.id);

    // 5. Return Success Response
    return NextResponse.json(
      {
        message: 'Comment created successfully',
        comment: {
          // Return the created comment with user info
          id: newComment.id,
          songVersionId: newComment.songVersionId,
          userId: newComment.userId,
          content: newComment.content,
          createdAt: newComment.createdAt,
          user: newComment.user,
        },
      },
      { status: 201 } // 201 Created
    );
  } catch (error) {
    console.error('[API] Error creating comment:', error);

    // Return an error response
    return NextResponse.json(
      { message: 'Failed to create comment', error: (error as Error).message },
      { status: 500 }
    );
  }
}
