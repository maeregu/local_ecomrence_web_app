'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart, Share2 } from 'lucide-react';
import { ProductCard } from '../../../../components/product-card.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { DashboardCard, SectionHeader } from '../../../../components/dashboard/DashboardLayout.jsx';
import { useError } from '../../../../components/providers/ErrorProvider';
import * as marketplaceService from '../../../../services/marketplaceService.js';
import { formatEtb } from '../../../../lib/format.js';
import { AnalyticsEvents, trackEvent } from '../../../../lib/analytics.js';

export default function AccountWishlistPage() {
  const { handleError, showToast } = useError();
  const [collections, setCollections] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [items, setItems] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [shareUrl, setShareUrl] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [cols, stats] = await Promise.all([
        marketplaceService.getWishlistCollections(),
        marketplaceService.getWishlistAnalytics()
      ]);
      setCollections(cols);
      setAnalytics(stats);
      const id = activeId || cols[0]?.id;
      setActiveId(id);
      if (id) setItems(await marketplaceService.getWishlistCollectionItems(id));
    } catch (e) { handleError(e); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  async function selectCollection(id) {
    setActiveId(id);
    try {
      setItems(await marketplaceService.getWishlistCollectionItems(id));
      trackEvent(AnalyticsEvents.WISHLIST_UPDATED, { collectionId: id });
    } catch (e) { handleError(e); }
  }

  async function createCollection() {
    if (!newName.trim()) return;
    try {
      await marketplaceService.createWishlistCollection(newName.trim());
      setNewName('');
      await load();
      showToast({ type: 'success', message: 'Collection created.' });
    } catch (e) { handleError(e); }
  }

  async function shareCollection() {
    if (!activeId) return;
    try {
      const result = await marketplaceService.shareWishlistCollection(activeId);
      const url = `${window.location.origin}${result.shareUrl}`;
      setShareUrl(url);
      await navigator.clipboard.writeText(url);
      showToast({ type: 'success', message: 'Share link copied.' });
    } catch (e) { handleError(e); }
  }

  async function updateAlerts(productId, priceAlertEtb, backInStockAlert) {
    try {
      await marketplaceService.addToWishlistCollection({
        collectionId: activeId,
        productId,
        priceAlertEtb: priceAlertEtb ? Number(priceAlertEtb) : undefined,
        backInStockAlert
      });
      showToast({ type: 'success', message: 'Alerts updated.' });
      await selectCollection(activeId);
    } catch (e) { handleError(e); }
  }

  if (loading) return <PageSkeleton cards={3} />;

  const active = collections.find((c) => c.id === activeId);

  return (
    <>
      <SectionHeader title="Wishlist" description="Organize saved products into collections with price and stock alerts." action={<Link href="/products" className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">Continue shopping</Link>} />
      {analytics && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Collections', analytics.collection_count],
            ['Items', analytics.item_count],
            ['Price alerts', analytics.price_alerts],
            ['Stock alerts', analytics.stock_alerts]
          ].map(([label, value]) => (
            <DashboardCard key={label} className="text-center">
              <p className="text-xs font-bold uppercase text-ink/50">{label}</p>
              <p className="text-2xl font-black">{value}</p>
            </DashboardCard>
          ))}
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-2">
        {collections.map((col) => (
          <button key={col.id} type="button" onClick={() => selectCollection(col.id)} className={`focus-ring rounded px-3 py-2 text-sm font-bold ${activeId === col.id ? 'bg-leaf text-white' : 'border border-ink/10 bg-white'}`}>
            {col.name} ({col.item_count})
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New collection name" aria-label="New collection name" className="focus-ring h-10 rounded border border-ink/10 px-3" />
        <LoadingButton type="button" onClick={createCollection} className="focus-ring h-10 rounded bg-leaf px-4 font-bold text-white">Create</LoadingButton>
        {activeId && (
          <button type="button" onClick={shareCollection} className="focus-ring flex h-10 items-center gap-1 rounded border border-ink/10 px-4 font-bold"><Share2 size={16} /> Share</button>
        )}
      </div>
      {shareUrl && <p className="mb-4 text-sm text-ink/60">Share link: {shareUrl}</p>}
      {items.length === 0 ? (
        <DashboardCard className="text-center">
          <Heart className="mx-auto text-clay" size={48} aria-hidden="true" />
          <p className="mt-3 font-semibold text-ink/65">{active?.name || 'This collection'} is empty.</p>
        </DashboardCard>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((product) => (
            <div key={product.id} className="space-y-2 rounded border border-ink/10 bg-white p-3 shadow-soft">
              <ProductCard product={product} wishlistSaved />
              <div className="grid gap-2 text-sm">
                <label className="font-bold">
                  Price alert (ETB)
                  <input type="number" defaultValue={product.price_alert_etb || ''} onBlur={(e) => updateAlerts(product.id, e.target.value, product.back_in_stock_alert)} className="focus-ring mt-1 h-9 w-full rounded border border-ink/10 px-2" />
                </label>
                <label className="flex items-center gap-2 font-bold">
                  <input type="checkbox" defaultChecked={product.back_in_stock_alert} onChange={(e) => updateAlerts(product.id, product.price_alert_etb, e.target.checked)} />
                  Back-in-stock alert
                </label>
                <p className="text-xs text-ink/60">Current price: {formatEtb(product.price_etb)}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
