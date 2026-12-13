import './globals.css';
import { Shell } from '../lib/app';
export const metadata = {
  title: 'Sharecosts',
  description: 'Dividi le spese di gruppo in modo semplice',
  appleWebApp: { capable: true, title: 'Sharecosts', statusBarStyle: 'default' },
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0f766e' };
export default function RootLayout({ children }) {
  return <html lang="it"><body><Shell>{children}</Shell></body></html>;
}
