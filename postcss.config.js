// postcss.config.js
module.exports = {
  plugins: {
    // --- FIX: Use the correct plugin package name ---
    '@tailwindcss/postcss': {}, // Ensure @tailwindcss/postcss is included
    // --- End FIX ---
    autoprefixer: {}, // Autoprefixer is also standard for adding vendor prefixes
    // Add other PostCSS plugins here if you use them
  },
};
