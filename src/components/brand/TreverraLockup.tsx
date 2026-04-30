import React from 'react';

interface TreverraLockupProps {
  variant?: 'light' | 'dark';
  className?: string;
  height?: number;
}

export const TreverraLockup: React.FC<TreverraLockupProps> = ({
  variant = 'light',
  className = '',
  height = 40,
}) => {
  const primary = variant === 'light' ? '#C4621D' : '#E8834A';
  const highlight = '#F5D8A8';
  const textFill = variant === 'light' ? '#1C1C1C' : '#F5EFE6';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 380 60"
      height={height}
      className={className}
      aria-label="Treverra"
      role="img"
    >
      {/* Brandmark */}
      <g transform="translate(32, 30) scale(0.45)">
        <path
          d="M-36,-30 Q8,-36 30,-6 Q37,15 17,36"
          stroke={primary}
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.45"
          fill="none"
        />
        <circle cx="-36" cy="-30" r="6" fill={primary} opacity="0.45" />
        <circle cx="30" cy="-6" r="9" fill={primary} opacity="0.75" />
        <circle cx="30" cy="-6" r="3.5" fill={highlight} opacity="0.7" />
        <path
          d="M17,14 C27,14 35,22 35,32 C35,46 17,62 17,62 C17,62 -1,46 -1,32 C-1,22 7,14 17,14 Z"
          fill={primary}
        />
        <circle cx="17" cy="30" r="5.5" fill={highlight} />
      </g>

      {/* Wordmark */}
      <text
        x="90"
        y="38"
        fontFamily="'DM Sans', sans-serif"
        fontWeight="400"
        fontSize="22px"
        fill={textFill}
        letterSpacing="0.10em"
      >
        TREVERRA
      </text>
    </svg>
  );
};

export default TreverraLockup;
