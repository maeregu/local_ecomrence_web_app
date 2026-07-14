import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';

export const metadata = { title: 'Access denied | Mekelle Market' };

export default function ForbiddenPage() {
  return (
    <main className="mx-auto grid max-w-2xl place-items-center px-4 py-16">
      <div className="w-full rounded border border-ink/10 bg-white p-8 text-center shadow-soft">
        <ShieldAlert className="mx-auto text-clay" size={52} />
        <h1 className="mt-4 text-3xl font-black">403 — Access denied</h1>
        <p className="mt-2 text-ink/70">You do not have permission to view this page. Sign in with the correct account or return to the storefront.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/auth" className="focus-ring inline-flex h-11 items-center rounded bg-leaf px-5 font-bold text-white">Sign in</Link>
          <Link href="/products" className="focus-ring inline-flex h-11 items-center rounded border border-ink/10 px-5 font-bold">Browse products</Link>
        </div>
      </div>
    </main>
  );
}
