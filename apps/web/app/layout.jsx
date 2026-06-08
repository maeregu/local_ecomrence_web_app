import './globals.css';
import { CartProvider } from '../components/cart-provider';
import { Header } from '../components/header';

export const metadata = {
  title: 'Mekelle Market',
  description: 'Local eCommerce marketplace for Mekelle, Tigray vendors and shoppers.',
  keywords: ['Mekelle', 'Tigray', 'Ethiopia', 'eCommerce', 'ETB', 'local vendors']
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <CartProvider>
          <Header />
          {children}
        </CartProvider>
      </body>
    </html>
  );
}
