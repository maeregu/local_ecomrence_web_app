'use client';

import { Minus, Plus } from 'lucide-react';
import { LoadingSpinner } from '../ui/LoadingSpinner.jsx';

export function CartQuantityControls({
  quantity,
  stock,
  syncing = false,
  onDecrease,
  onIncrease,
  compact = false
}) {
  const atMax = quantity >= Number(stock);

  if (compact) {
    return (
      <div className="flex flex-1 items-center gap-2">
        <button
          type="button"
          title="Decrease quantity"
          disabled={syncing}
          onClick={onDecrease}
          className="focus-ring grid h-10 w-10 place-items-center rounded border border-ink/10 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Minus size={16} />
        </button>
        <span className="min-w-6 text-center font-bold">{syncing ? <LoadingSpinner size={16} /> : quantity}</span>
        <button
          type="button"
          title="Increase quantity"
          disabled={syncing || atMax}
          onClick={onIncrease}
          className="focus-ring grid h-10 w-10 place-items-center rounded border border-ink/10 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus size={16} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        title="Decrease quantity"
        disabled={syncing}
        onClick={onDecrease}
        className="focus-ring grid h-9 w-9 place-items-center rounded border border-ink/10 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Minus size={16} />
      </button>
      <span className="w-6 text-center font-bold">{syncing ? <LoadingSpinner size={16} /> : quantity}</span>
      <button
        type="button"
        title="Increase quantity"
        disabled={syncing || atMax}
        onClick={onIncrease}
        className="focus-ring grid h-9 w-9 place-items-center rounded border border-ink/10 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
