// src/app/bands/[bandId]/not-found.tsx
import Link from 'next/link';

export default function BandNotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen py-2 bg-gray-900 text-white">
      <h2 className="text-2xl font-bold">Band Not Found</h2>
      <p className="mt-3 text-xl">Could not find the requested band.</p>
      <Link href="/dashboard" className="mt-6 text-blue-500 hover:underline">
        Return to Dashboard
      </Link>
    </div>
  );
}
