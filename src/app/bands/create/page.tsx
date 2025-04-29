// src/app/bands/create/page.tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '../../components/ui/Button'; // Assuming you have this component
import Link from 'next/link';

export default function CreateBandPage() {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null); // State for success message
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); // Clear previous errors
    setSuccess(null); // Clear previous success messages
    setLoading(true);

    console.log('[Client] Submitting create band form:', { name, description });

    try {
      // Send a POST request to the /api/bands route
      const response = await fetch('/api/bands', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name, description }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Handle API errors (e.g., 400, 401, 409, 500)
        setError(data.message || 'Failed to create band.'); // Use message from API or generic
        console.error('[Client] API Error creating band:', data);
      } else {
        // Success
        setSuccess('Band created successfully!'); // Set success message
        console.log('[Client] Band created successfully:', data.band);
        // Clear form fields
        setName('');
        setDescription('');
        // Optionally redirect to the new band's page or dashboard after a delay
        setTimeout(() => {
          // router.push(`/bands/${data.band.id}`); // Redirect to the new band's page
          router.push('/dashboard'); // Or redirect to dashboard
        }, 2000); // Redirect after 2 seconds
      }
    } catch (err) {
      // Handle network errors or other unexpected issues
      console.error('[Client] Network error creating band:', err);
      setError('An unexpected error occurred.');
    } finally {
      setLoading(false); // End loading
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-gray-800 p-10 rounded-lg shadow-lg">
        <h1 className="text-3xl font-bold text-center">Create a New Band</h1>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="rounded-md shadow-sm -space-y-px">
            <div>
              <label htmlFor="band-name" className="sr-only">
                Band Name
              </label>
              <input
                id="band-name"
                name="name"
                type="text"
                required
                className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-t-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                placeholder="Band Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="band-description" className="sr-only">
                Description (Optional)
              </label>
              <textarea
                id="band-description"
                name="description"
                rows={3} // Give it a few rows
                className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-b-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                placeholder="Description (Optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          {/* Display error or success messages */}
          {error && <p className="text-red-500 text-sm text-center">{error}</p>}
          {success && <p className="text-green-500 text-sm text-center">{success}</p>}

          <div>
            <Button
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
            >
              {loading ? 'Creating...' : 'Create Band'}
            </Button>
          </div>
        </form>
        {/* Link back to dashboard */}
        <div className="text-center text-sm mt-4">
          <Link href="/dashboard" className="font-medium text-blue-500 hover:text-blue-400">
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
