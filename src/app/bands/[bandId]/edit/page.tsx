// src/app/bands/[bandId]/edit/page.tsx
'use client';

import { useState, useEffect, FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

// Import the Band type (assuming it's defined in your types file)
import { Band } from '@/types'; // Adjust path as necessary

// Define the expected parameters from the URL
interface BandEditPageParams {
  bandId: string;
}

export default function BandEditPage() {
  const params = useParams<BandEditPageParams>();

  const bandId = params.bandId; // Get bandId from URL

  // State to hold the band data fetched from the API
  const [band, setBand] = useState<Band | null>(null);
  // State for form input values
  const [formData, setFormData] = useState({
    name: '',
    genre: '', // Add other fields you want to edit
    description: '',
  });
  // State for loading and error states
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Effect to fetch band data when the component mounts or bandId changes
  useEffect(() => {
    if (!bandId) {
      setIsLoading(false);
      setError('Band ID is missing from URL.');
      return;
    }

    setIsLoading(true);
    setError(null);

    const fetchBand = async () => {
      console.log(`[BandEditPage] Fetching band details for ID: ${bandId}`);
      try {
        // Call the GET API route for the specific band
        const response = await fetch(`/api/bands/${bandId}`);
        const data = await response.json();

        if (!response.ok) {
          console.error('[BandEditPage] API Error fetching band:', data);
          throw new Error(data.message || 'Failed to fetch band details');
        }

        console.log('[BandEditPage] Fetched band data:', data.band);
        setBand(data.band); // Store the fetched band data
        // Initialize form data with fetched band data
        setFormData({
          name: data.band.name || '',
          genre: data.band.genre || '',
          description: data.band.description || '',
          // Initialize other fields here
        });
      } catch (err: any) {
        console.error('[BandEditPage] Error fetching band:', err);
        setError(`Could not load band details: ${err.message || 'An unknown error occurred'}`);
        setBand(null); // Clear band data on error
      } finally {
        setIsLoading(false); // End loading
      }
    };

    fetchBand();
  }, [bandId]); // Dependency array: re-run effect if bandId changes

  // Handle form input changes
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prevData) => ({
      ...prevData,
      [name]: value,
    }));
  };

  // Handle form submission
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); // Prevent default form submission

    if (!bandId) {
      setError('Cannot save: Band ID is missing.');
      return;
    }

    setIsSaving(true);
    setError(null);
    setSaveSuccess(false);

    console.log(`[BandEditPage] Attempting to save band updates for ID: ${bandId}`);
    try {
      // Call the PUT API route to update the band
      const response = await fetch(`/api/bands/${bandId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData), // Send updated form data
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('[BandEditPage] API Error saving band:', data);
        throw new Error(data.message || 'Failed to save band details');
      }

      console.log('[BandEditPage] Band saved successfully:', data.band);
      setSaveSuccess(true); // Indicate success
      // Optional: Update the local band state with the saved data
      setBand(data.band);

      // Optional: Redirect after a short delay
      // setTimeout(() => {
      //     router.push(`/bands/${bandId}`); // Redirect to band details page
      // }, 2000);
    } catch (err: any) {
      console.error('[BandEditPage] Error saving band:', err);
      setError(`Could not save band details: ${err.message || 'An unknown error occurred'}`);
      setSaveSuccess(false); // Ensure success state is false
    } finally {
      setIsSaving(false); // End saving
    }
  };

  // Render logic: Show loading, error, or the form
  if (isLoading) {
    return (
      <div className="container mx-auto p-8 text-white text-center">
        <p>Loading band details...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-8 text-red-500 text-center">
        <p>Error: {error}</p>
        <div className="mt-4">
          {/* Link back to dashboard or band list */}
          <Link href="/dashboard" className="text-blue-400 hover:underline">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (!band) {
    return (
      <div className="container mx-auto p-8 text-yellow-500 text-center">
        <p>Band not found.</p>
        <div className="mt-4">
          <Link href="/dashboard" className="text-blue-400 hover:underline">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 text-white">
      {/* Navigation links */}
      <div className="mb-6">
        {/* Link back to the band details page (if you have one) or dashboard */}
        <Link href={`/bands/${bandId}`} className="text-blue-400 hover:underline mr-4">
          Back to Band Details
        </Link>
        <Link href="/dashboard" className="text-blue-400 hover:underline">
          Back to Dashboard
        </Link>
      </div>

      <h1 className="text-2xl font-bold mb-6">Edit Band: {band.name}</h1>

      <form
        onSubmit={handleSubmit}
        className="bg-gray-800 p-6 rounded-lg shadow-xl max-w-md mx-auto"
      >
        {/* Display success or error messages */}
        {saveSuccess && (
          <div className="bg-green-500 text-white p-3 rounded mb-4">Band updated successfully!</div>
        )}
        {error && <div className="bg-red-500 text-white p-3 rounded mb-4">Error: {error}</div>}

        {/* Band Name Input */}
        <div className="mb-4">
          <label htmlFor="name" className="block text-sm font-medium text-gray-300 mb-1">
            Band Name
          </label>
          <input
            type="text"
            id="name"
            name="name"
            value={formData.name}
            onChange={handleInputChange}
            required
            className="w-full px-3 py-2 bg-gray-700 text-white border border-gray-600 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            disabled={isSaving} // Disable input while saving
          />
        </div>

        {/* Genre Input */}
        <div className="mb-4">
          <label htmlFor="genre" className="block text-sm font-medium text-gray-300 mb-1">
            Genre
          </label>
          <input
            type="text"
            id="genre"
            name="genre"
            value={formData.genre}
            onChange={handleInputChange}
            className="w-full px-3 py-2 bg-gray-700 text-white border border-gray-600 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            disabled={isSaving}
          />
        </div>

        {/* Description Textarea */}
        <div className="mb-6">
          <label htmlFor="description" className="block text-sm font-medium text-gray-300 mb-1">
            Description
          </label>
          <textarea
            id="description"
            name="description"
            value={formData.description}
            onChange={handleInputChange}
            rows={4} // Adjust rows as needed
            className="w-full px-3 py-2 bg-gray-700 text-white border border-gray-600 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            disabled={isSaving}
          ></textarea>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={isSaving} // Disable button while saving
        >
          {isSaving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </div>
  );
}
