import React from 'react';

export function ClubCrest({ className = 'w-20 h-20' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Dharti Cricket Club Official Crest"
    >
      {/* Outer Shield */}
      <path
        d="M60 6L108 22V62C108 92.5 87.2 114.8 60 122C32.8 114.8 12 92.5 12 62V22L60 6Z"
        fill="#0F7A3E"
        stroke="#B45309"
        strokeWidth="4"
      />
      {/* Inner Highlight Rim */}
      <path
        d="M60 13L100 26.5V61.5C100 87.5 82.5 106.8 60 113.5C37.5 106.8 20 87.5 20 61.5V26.5L60 13Z"
        fill="#0B5E2F"
        stroke="#FCD34D"
        strokeWidth="1.5"
      />
      {/* Crossed Cricket Bats */}
      <g stroke="#FDE68A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M36 82L78 36" strokeWidth="6" stroke="#F59E0B" />
        <path d="M36 82L47 70" strokeWidth="8" stroke="#FDE68A" />
        <path d="M84 82L42 36" strokeWidth="6" stroke="#F59E0B" />
        <path d="M84 82L73 70" strokeWidth="8" stroke="#FDE68A" />
      </g>
      {/* Cricket Stumps Silhouette */}
      <g stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round">
        <line x1="53" y1="30" x2="53" y2="54" />
        <line x1="60" y1="28" x2="60" y2="54" />
        <line x1="67" y1="30" x2="67" y2="54" />
        <line x1="51" y1="29" x2="69" y2="29" stroke="#FCD34D" strokeWidth="2.5" />
      </g>
      {/* Cricket Ball */}
      <circle cx="60" cy="68" r="13" fill="#B91C1C" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M51 61C56 66 64 70 69 75" stroke="#FECACA" strokeWidth="1.5" strokeDasharray="2 2" />
      <path d="M54 58C59 63 67 67 72 72" stroke="#FECACA" strokeWidth="1.2" strokeDasharray="2 2" />
      {/* Club Monogram Banner */}
      <rect x="26" y="88" width="68" height="16" rx="4" fill="#FFFFFF" stroke="#B45309" strokeWidth="1.5" />
      <text
        x="60"
        y="99"
        textAnchor="middle"
        fill="#0F7A3E"
        fontSize="9.5"
        fontWeight="800"
        fontFamily="Oswald, sans-serif"
        letterSpacing="1.2"
      >
        DHARTI CC
      </text>
    </svg>
  );
}
