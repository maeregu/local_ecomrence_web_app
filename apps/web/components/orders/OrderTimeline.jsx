'use client';

const STEPS = ['pending', 'confirmed', 'packed', 'shipped', 'delivered'];

const LABELS = {
  pending: 'Order placed',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled'
};

export function OrderTimeline({ timeline = [], currentStatus }) {
  const events = Array.isArray(timeline) ? timeline : [];
  const isCancelled = currentStatus === 'cancelled';

  if (isCancelled) {
    const cancelEvent = events.find((event) => event.status === 'cancelled');
    return (
      <ol className="space-y-3">
        {events.filter((event) => event.status !== 'cancelled').map((event) => (
          <li key={event.id} className="flex gap-3 text-sm">
            <span className="mt-1 h-2.5 w-2.5 rounded-full bg-leaf" />
            <div>
              <p className="font-bold">{LABELS[event.status] || event.status}</p>
              <p className="text-ink/60">{new Date(event.created_at).toLocaleString()}</p>
            </div>
          </li>
        ))}
        <li className="flex gap-3 text-sm">
          <span className="mt-1 h-2.5 w-2.5 rounded-full bg-clay" />
          <div>
            <p className="font-bold text-clay">{LABELS.cancelled}</p>
            <p className="text-ink/60">{cancelEvent ? new Date(cancelEvent.created_at).toLocaleString() : 'Cancelled'}</p>
            {cancelEvent?.reason && <p className="text-ink/65">{cancelEvent.reason}</p>}
          </div>
        </li>
      </ol>
    );
  }

  const reached = new Set(events.map((event) => event.status));
  const activeIndex = STEPS.indexOf(currentStatus);

  return (
    <ol className="space-y-3">
      {STEPS.map((step, index) => {
        const event = events.find((entry) => entry.status === step);
        const done = reached.has(step) || index <= activeIndex;
        return (
          <li key={step} className="flex gap-3 text-sm">
            <span className={`mt-1 h-2.5 w-2.5 rounded-full ${done ? 'bg-leaf' : 'bg-ink/15'}`} />
            <div>
              <p className={`font-bold ${done ? '' : 'text-ink/45'}`}>{LABELS[step]}</p>
              {event && <p className="text-ink/60">{new Date(event.created_at).toLocaleString()}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
