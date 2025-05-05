// Example .eslintrc.js snippet
module.exports = {
  extends: [
    // 'next/core-web-vitals',
    // 'next/typescript',
    // 'prettier', // Ensure prettier is last
  ],
  plugins: [
    // 'prettier',
    // 'unused-imports',
  ],
  rules: {
    'prettier/prettier': 'off', // This rule is auto-fixable
    'unused-imports/no-unused-imports': 'off', // This rule is auto-fixable
    'unused-imports/no-unused-vars': 'off', // This rule is NOT auto-fixable (only reports)
    "no-extra-semi": "off", // Fixable
    "prefer-const": "off", // Fixable
    "@typescript-eslint/no-explicit-any": "off",
    // ... other rules
    "@typescript-eslint/no-explicit-any": "off"
  },
};