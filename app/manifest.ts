import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/today', name: 'HackathonHub', short_name: 'HackHub', description: 'Hackathons worth applying to, and how your builds are going.',
    start_url: '/today', scope: '/', display: 'standalone', background_color: '#14213a', theme_color: '#14213a',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [{ name: 'Board', url: '/' }, { name: 'Builds', url: '/builds' }, { name: 'My list', url: '/tracker' }],
  };
}
