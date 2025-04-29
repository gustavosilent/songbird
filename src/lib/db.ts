// src/lib/db.ts
import { PrismaClient } from '@prisma/client';

// Declare a global variable for PrismaClient in development
// This prevents hot-reloading from creating new instances constantly
// and also makes the client accessible globally in dev mode.
const globalForPrisma = global as unknown as {
  prisma: PrismaClient | undefined;
};

// Create the PrismaClient instance.
// In production, a new instance is created on each module load.
// In development, we reuse the global instance if it exists.
const prisma = globalForPrisma.prisma ?? new PrismaClient();

// In development, attach the PrismaClient instance to the global object.
// This ensures the same instance is reused across hot-reloads.
if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

// Export the Prisma client instance for use throughout your application.
// This is the default export that other files will import.
export default prisma;
