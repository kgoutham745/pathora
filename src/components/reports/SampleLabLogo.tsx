'use client';

import React from 'react';

export function SampleLabLogo({
  className = 'h-16 w-16',
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 128 128"
      fill="none"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Pathora Default Lab Logo"
    >
      <rect width="128" height="128" rx="28" fill="#0f766e" />
      <path
        d="M44 30h40M52 30v26l-18 32a12 12 0 0 0 10.4 18h39.2A12 12 0 0 0 94 88L76 56V30"
        stroke="#ffffff"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M41 78h46"
        stroke="#99f6e4"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <circle cx="58" cy="91" r="4" fill="#99f6e4" />
      <circle cx="72" cy="87" r="3" fill="#ffffff" />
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
