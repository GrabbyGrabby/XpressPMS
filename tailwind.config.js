// tailwind.config.js (ESM)
import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      boxShadow: {
        soft: '0 6px 24px rgba(0,0,0,0.06)',
      },
      borderRadius: {
        xl2: '1.25rem',   // your original token
        '2.5xl': '1.25rem', // alternate readable token
      },
      fontFamily: {
        poppins: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [
    // Use class strategy so the plugin won’t inject base light styles that
    // fight with your dark overrides. Add `form-input`, `form-select`, etc. where needed.
    forms({ strategy: 'class' }),
  ],
};