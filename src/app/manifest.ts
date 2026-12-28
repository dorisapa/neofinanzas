import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'NeoFinanzas',
    short_name: 'NeoFinanzas',
    description: 'Control personal de ingresos, gastos, ahorros y deudas multimoneda',
    start_url: '/',
    display: 'standalone',
    background_color: '#05070c',
    theme_color: '#05070c',
    icons: [
      { src: '/logo.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}