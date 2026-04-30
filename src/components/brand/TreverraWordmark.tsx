import React from 'react';

interface TreverraWordmarkProps {
  variant?: 'light' | 'dark';
  className?: string;
  height?: number;
}

export const TreverraWordmark: React.FC<TreverraWordmarkProps> = ({
  variant = 'light',
  className = '',
  height = 28,
}) => {
  const fill = variant === 'light' ? '#1C1C1C' : '#F5EFE6';
  const sizingProps = className ? {} : { height };

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 180 32"
      {...sizingProps}
      className={className}
      aria-label="TREVERRA"
      role="img"
    >
      <text
        x="0"
        y="24"
        fontFamily="'DM Sans', sans-serif"
        fontWeight="500"
        fontSize="24px"
        fill={fill}
        letterSpacing="0.10em"
        textAnchor="start"
      >
        TREVERRA
      </text>
    </svg>
  );
};

export default TreverraWordmark;
