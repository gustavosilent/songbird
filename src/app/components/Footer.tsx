// src/components/Footer.tsx

export const Footer = () => {
  return (
    <footer className="bg-gray-800 text-gray-400 p-4 text-center text-sm mt-8">
      {' '}
      {/* Added mt-8 for space */}
      <div className="container mx-auto">
        <p>&copy; {new Date().getFullYear()} Songbird. All rights reserved.</p>
        {/* Add other footer links here */}
      </div>
    </footer>
  );
};
