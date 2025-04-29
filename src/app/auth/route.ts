import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

export async function POST(request: Request) {
  try {
    const { name, email, password } = await request.json();

    // Basic validation
    if (!name || !email || !password) {
      return NextResponse.json({ message: 'Missing required fields' }, { status: 400 }); // Bad Request
    }

    // Check if a user with this email already exists in the database
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      // If user exists, return a conflict error
      return NextResponse.json({ message: 'User with this email already exists' }, { status: 409 }); // Conflict
    }

    // Hash the password securely
    const hashedPassword = await bcrypt.hash(password, 10); // Use a salt round like 10

    // Find the 'MUSICIAN' role ID from the database.
    // This assumes you have successfully seeded the 'Role' table with 'MUSICIAN' and 'ADMIN'.
    const musicianRole = await prisma.role.findUnique({
      where: { name: 'MUSICIAN' },
    });

    if (!musicianRole) {
      // If the MUSICIAN role is not found (seeding likely failed), return a server error
      console.error('MUSICIAN role not found in database. Please ensure seeding ran successfully.');
      return NextResponse.json(
        {
          message: 'Server configuration error: required user role not available',
        },
        { status: 500 } // Internal Server Error
      );
    }

    // Create the new user in the database
    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword, // Store the hashed password
        roleId: musicianRole.id, // Assign the MUSICIAN role ID
        // TODO: You might add logic here to automatically add the user to a default "My First Band"
        // or link them in some other way after creation.
      },
      // Select fields to return in the response (do not return password)
      select: {
        id: true,
        name: true,
        email: true,
        // You can include the role name if needed in the signup success response
        role: { select: { name: true } },
        createdAt: true,
      },
    });

    console.log('New user created successfully:', newUser.email);

    // Return a success response
    return NextResponse.json(
      { message: 'User created successfully', user: newUser },
      { status: 201 }
    ); // 201 Created
  } catch (error) {
    console.error('Error during user signup:', error);
    // Return a generic internal server error message for unexpected errors
    return NextResponse.json({ message: 'Internal server error during signup' }, { status: 500 });
  } finally {
    // Consider keeping the client open in development
    // await prisma.$disconnect();
  }
}
