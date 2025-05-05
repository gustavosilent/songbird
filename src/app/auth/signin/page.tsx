// app/auth/signin/page.tsx
// This file is a Server Component by default in the App Router.
// Its purpose is to define the route and render the necessary components.

import { Suspense } from 'react'; // Import Suspense from React

// Import your client component
// Make sure the import path matches where you saved SignInPage.tsx
import SignInPage from './SignInPage';

// The default export is the Page component for the /auth/signin route.
export default function SignInServerPage() {
  // We wrap the SignInPage client component in <Suspense> because it uses
  // `useSearchParams`, which accesses dynamic data only available on the client
  // or during a dynamic server request, not during static prerendering.
  // The 'fallback' prop is shown while the dynamic part loads on the client.
  return (
    // You can customize the fallback div or replace it with null
    <Suspense fallback={<div>Loading sign-in page...</div>}>
      {/* Render your client component */}
      <SignInPage />
    </Suspense>
  );
}