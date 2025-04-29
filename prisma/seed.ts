import { PrismaClient } from '@prisma/client';
// Add bcrypt if you plan to seed an admin user with a password
// import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting database seeding...');

  // Seed Roles
  const roles = ['MUSICIAN', 'ADMIN'];
  for (const roleName of roles) {
    await prisma.role.upsert({
      // Use upsert to avoid errors if roles already exist
      where: { name: roleName },
      update: {}, // No update needed if it exists
      create: { name: roleName },
    });
    console.log(`Seeded role: ${roleName}`);
  }

  // TODO: Optionally seed a default ADMIN user here
  // You would need to hash a password for the admin user
  // const adminPassword = await bcrypt.hash('your_admin_password', 10);
  // const adminRole = await prisma.role.findUnique({ where: { name: 'ADMIN' } });
  // if (adminRole) {
  //    await prisma.user.upsert({
  //       where: { email: 'admin@yourplatform.com' },
  //       update: {},
  //       create: {
  //          name: 'Admin User',
  //          email: 'admin@yourplatform.com',
  //          password: adminPassword,
  //          roleId: adminRole.id,
  //       },
  //    });
  //    console.log('Seeded admin user.');
  // }

  console.log('Database seeding finished.');
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
