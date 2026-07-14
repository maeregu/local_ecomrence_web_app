/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}', './lib/**/*.{js,jsx}', './context/**/*.{js,jsx}', './services/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#17201b',
        leaf: '#21735b',
        saffron: '#f3b23f',
        clay: '#b55335',
        mist: '#f4f7f5'
      },
      boxShadow: {
        soft: '0 16px 40px rgba(23, 32, 27, 0.08)'
      }
    }
  },
  plugins: []
};
