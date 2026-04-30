// Treverra Brand Colors — paste into tailwind.config.ts → theme.extend.colors
//
// Usage examples:
//   bg-treverra-sand        → warm light background
//   text-treverra-charcoal  → primary text on light
//   bg-treverra-terra       → primary brand accent
//   text-treverra-cream     → text on dark backgrounds
//   border-treverra-earth   → earthy mid-tone borders

const treverraColors = {
  treverra: {
    // Primary brand color — terracotta
    terra:        '#C4621D',
    // Lighter terracotta — hover states, secondary accent
    'terra-light': '#E8834A',
    // Darker terracotta — pressed states, depth
    'terra-dark':  '#A34E14',

    // Warm highlight — inner dots, glows, badges
    highlight:    '#F5D8A8',

    // Earthy mid-tone — borders, ground lines, subtle dividers
    earth:        '#8B5E3C',
    'earth-light': '#A0724A',

    // Light backgrounds
    sand:         '#F5EFE6',   // primary warm background
    cream:        '#FAF7F2',   // lighter variant for cards/surfaces

    // Dark backgrounds
    charcoal:     '#1C1A17',   // primary dark bg
    'charcoal-light': '#2A2520', // elevated surfaces on dark

    // Text colors
    ink:          '#1C1C1C',   // primary text on light bg
    'ink-muted':  '#6B5540',   // secondary text on light bg
    'ink-on-dark': '#F5EFE6',  // primary text on dark bg
    'ink-muted-dark': '#A0906E', // secondary text on dark bg
  },
};

export default treverraColors;

// ──────────────────────────────────────────────────
// Integration into tailwind.config.ts:
//
// import treverraColors from './treverra-colors';
//
// export default {
//   theme: {
//     extend: {
//       colors: {
//         ...treverraColors,
//       },
//       fontFamily: {
//         sans: ['"DM Sans"', 'sans-serif'],
//       },
//       letterSpacing: {
//         'brand': '0.10em',  // wordmark tracking
//       },
//     },
//   },
// };
// ──────────────────────────────────────────────────
