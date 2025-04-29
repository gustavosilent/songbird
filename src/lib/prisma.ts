// src/lib/prisma.ts
import { PrismaClient } from '@prisma/client';

// Declare a global variable for the Prisma client in development to prevent
// creating multiple instances during hot-reloading.
const globalForPrisma = global as unknown as { prisma: PrismaClient };

const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    log: ['query', 'error', 'warn'], // Optional: log Prisma queries and errors
  });

// In development, store the Prisma client instance globally
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;
