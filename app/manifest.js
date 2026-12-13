export default function manifest() {
  return {
    name: 'Sharecosts', short_name: 'Sharecosts', lang: 'it',
    description: 'Dividi le spese di gruppo in modo semplice',
    start_url: '/', display: 'standalone', background_color: '#f6f7f9', theme_color: '#0f766e',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
