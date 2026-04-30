import React from 'react';

interface TreverraBrandmarkProps {
  variant?: 'light' | 'dark';
  className?: string;
  size?: number;
}

export const TreverraBrandmark: React.FC<TreverraBrandmarkProps> = ({
  variant = 'light',
  className = '',
  size = 48,
}) => {
  const primary = variant === 'light' ? '#C4621D' : '#E8834A';
  const highlight = '#F5D8A8';
  const sizingProps = className
    ? {}
    : { width: size, height: size * 1.2 };

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="-46 -46 100 120"
      fill="none"
      {...sizingProps}
      className={className}
      aria-label="Treverra"
      role="img"
    >
      {/* Arc connecting waypoints */}
      <path
        d="M-36,-30 Q8,-36 30,-6 Q37,15 17,36"
        stroke={primary}
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.45"
      />

      {/* Origin dot */}
      <circle cx="-36" cy="-30" r="6" fill={primary} opacity="0.45" />

      {/* Gateway circle */}
      <circle cx="30" cy="-6" r="9" fill={primary} opacity="0.75" />
      <circle cx="30" cy="-6" r="3.5" fill={highlight} opacity="0.7" />

      {/* Destination pin */}
      <path
        d="M17,14 C27,14 35,22 35,32 C35,46 17,62 17,62 C17,62 -1,46 -1,32 C-1,22 7,14 17,14 Z"
        fill={primary}
      />
      <circle cx="17" cy="30" r="5.5" fill={highlight} />
    </svg>
  );
};

export default TreverraBrandmark;
