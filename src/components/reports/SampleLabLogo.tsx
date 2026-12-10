'use client';

import React from 'react';

export function SampleLabLogo({
  label = 'PATHORA',
  className = 'h-16 w-16',
}: {
  label?: string;
  className?: string;
}) {
  const shortLabel = (label || 'PATHORA').slice(0, 8).toUpperCase();
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Diagnostic Lab Emblem"
    >
      {/* Outer navy ring */}
      <circle
        cx="60"
        cy="54"
        r="46"
        fill="#ffffff"
        stroke="#1e3a5f"
        strokeWidth="2.5"
      />
      <circle
        cx="60"
        cy="54"
        r="41"
        fill="#ffffff"
        stroke="#1e3a5f"
        strokeWidth="1"
      />

      {/* Crimson medical cross with horizontal scan accents */}
      <rect x="49" y="20" width="22" height="58" fill="#dc2626" />
      <rect x="26" y="43" width="68" height="20" fill="#dc2626" />
      <line x1="26" y1="47" x2="94" y2="47" stroke="#ffffff" strokeWidth="1.3" />
      <line x1="26" y1="53" x2="94" y2="53" stroke="#ffffff" strokeWidth="1.3" />
      <line x1="26" y1="59" x2="94" y2="59" stroke="#ffffff" strokeWidth="1.3" />
      <line x1="49" y1="26" x2="71" y2="26" stroke="#ffffff" strokeWidth="1.3" />
      <line x1="49" y1="33" x2="71" y2="33" stroke="#ffffff" strokeWidth="1.3" />
      <line x1="49" y1="68" x2="71" y2="68" stroke="#ffffff" strokeWidth="1.3" />

      {/* Framed bottom banner */}
      <rect
        x="14"
        y="76"
        width="92"
        height="22"
        fill="#ffffff"
        stroke="#1e3a5f"
        strokeWidth="2.2"
      />
      <text
        x="60"
        y="91.5"
        textAnchor="middle"
        fontFamily="Arial, Helvetica, sans-serif"
        fontWeight="bold"
        fontSize="13.5"
        letterSpacing="1.2"
        fill="#1e3a5f"
      >
        {shortLabel}
      </text>
    </svg>
  );
}

export function SampleAccreditationSeal({
  className = 'h-9 w-9',
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle
        cx="32"
        cy="32"
        r="28"
        fill="none"
        stroke="#334155"
        strokeWidth="2"
      />
      <circle
        cx="32"
        cy="32"
        r="21"
        fill="none"
        stroke="#334155"
        strokeWidth="1.2"
      />
      <path
        d="M32 14v36M14 32h36M20 20l24 24M44 20L20 44"
        stroke="#475569"
        strokeWidth="1.4"
      />
      <circle cx="32" cy="32" r="8" fill="#ffffff" stroke="#334155" strokeWidth="1.5" />
      <path d="M28 32h8M32 28v8" stroke="#334155" strokeWidth="1.8" />
    </svg>
  );
}
