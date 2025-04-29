This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

Stop your development server (Ctrl + C).
Delete the prisma/dev.db file. (Only this file, not schema.prisma).
Delete the entire prisma/migrations folder. (This will remove the history of applied migrations).
Run the migration command again from your project root. This will recreate the migrations folder and the dev.db file based on your schema.prisma.
Bash

npx prisma migrate dev --name recreate_db # Use a new name like 'recreate_db'

# or yarn prisma migrate dev --name recreate_db

Confirm the action when prompted (y).
Run the seed command again to repopulate the Role table.
Bash

npx prisma db seed

# or yarn prisma db seed

Run your development server:
Bash

npm run dev

# or yarn dev
