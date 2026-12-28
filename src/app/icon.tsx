import { ImageResponse } from 'next/og';

export const size = { width: 512, height: 512 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #05070c 0%, #0c101b 100%)',
          position: 'relative',
          padding: '64px',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            position: 'absolute',
            width: '380px',
            height: '380px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(16, 185, 129, 0.15) 0%, rgba(6, 182, 212, 0) 70%)',
            top: '66px',
            left: '66px',
          }}
        />

        <svg
          width="320"
          height="320"
          viewBox="0 0 112 112"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="fintechGradLg" x1="24" y1="92" x2="88" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="45%" stopColor="#34d399" />
              <stop offset="80%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#22d3ee" />
            </linearGradient>
            <filter id="glowLg" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="5" stdDeviation="7" floodColor="#10b981" floodOpacity="0.28" />
            </filter>
          </defs>

          <path
            d="M 28 86 
               V 38 
               C 28 30, 36 24, 44 24 
               C 50 24, 55 28, 59 34 
               L 75 58 
               C 79 64, 84 68, 90 68 
               C 96 68, 100 62, 100 54 
               V 38"
            stroke="url(#fintechGradLg)"
            strokeWidth="11"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#glowLg)"
          />

          <path
            d="M 32 68 
               C 42 68, 54 62, 62 52 
               L 84 26"
            stroke="url(#fintechGradLg)"
            strokeWidth="11"
            strokeLinecap="round"
            filter="url(#glowLg)"
          />

          <path
            d="M 68 24 L 86 24 L 86 42"
            stroke="url(#fintechGradLg)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#glowLg)"
          />
        </svg>
      </div>
    ),
    { ...size }
  );
}