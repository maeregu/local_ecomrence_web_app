import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { AuthProvider } from '../../context/AuthContext.jsx';
import { CartProvider } from '../../context/CartContext.jsx';
import { WishlistProvider } from '../../context/WishlistContext.jsx';
import { ErrorProvider } from '../../components/providers/ErrorProvider';
import { Header } from '../../components/header';
import { routing } from '../../i18n/routing.js';

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'seo' });
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  return {
    title: t('title'),
    description: t('description'),
    keywords: t('keywords').split(',').map((k) => k.trim()),
    alternates: {
      canonical: `${site}/${locale}`,
      languages: Object.fromEntries(routing.locales.map((l) => [l, `${site}/${l}`]))
    },
    openGraph: {
      title: t('ogTitle'),
      description: t('ogDescription'),
      locale,
      alternateLocale: routing.locales.filter((l) => l !== locale)
    }
  };
}

export default async function LocaleLayout({ children, params }) {
  const { locale } = await params;
  if (!routing.locales.includes(locale)) notFound();

  setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <AuthProvider>
            <ErrorProvider>
              <WishlistProvider>
                <CartProvider>
                  <Header />
                  {children}
                </CartProvider>
              </WishlistProvider>
            </ErrorProvider>
          </AuthProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
