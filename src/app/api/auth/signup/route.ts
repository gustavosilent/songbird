import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

export async function POST(request: Request) {
  try {
    const { name, email, password } = await request.json();

    if (!name || !email || !password) {
      return NextResponse.json({ message: 'Missing required fields' }, { status: 400 });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json({ message: 'User with this email already exists' }, { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const musicianRole = await prisma.role.findUnique({
      where: { name: 'MUSICIAN' },
    });

    if (!musicianRole) {
      console.error('MUSICIAN role not found in database. Please ensure seeding ran successfully.');
      return NextResponse.json(
        {
          message: 'Server configuration error: required user role not available',
        },
        { status: 500 }
      );
    }

    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        roleId: musicianRole.id,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: { select: { name: true } },
        createdAt: true,
      },
    });

    console.log('New user created successfully:', newUser.email);

    return NextResponse.json(
      { message: 'User created successfully', user: newUser },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error during user signup:', error);
    return NextResponse.json({ message: 'Internal server error during signup' }, { status: 500 });
  } finally {
    // await prisma.$disconnect();
  }
}
