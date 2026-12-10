import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180,
};
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0f766e',
          borderRadius: 40,
        }}
      >
        <svg
          width="124"
          height="124"
          viewBox="0 0 128 128"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M44 30h40M52 30v26l-18 32a12 12 0 0 0 10.4 18h39.2A12 12 0 0 0 94 88L76 56V30"
            stroke="#ffffff"
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M41 78h46"
            stroke="#99f6e4"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <circle cx="58" cy="91" r="4.5" fill="#99f6e4" />
          <circle cx="72" cy="87" r="3.5" fill="#ffffff" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
