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
          background: 'linear-gradient(135deg, #34d399 0%, #06b6d4 100%)',
          color: '#09090b',
          fontSize: 230,
          fontWeight: 900,
          letterSpacing: '-0.04em',
          borderRadius: 112,
          fontFamily: 'sans-serif',
        }}
      >
        NF
      </div>
    ),
    { ...size }
  );
}