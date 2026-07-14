import { CardSkeleton } from './CardSkeleton.jsx';

export function PageSkeleton({ cards = 4 }) {
  return (
    <main className="mx-auto max-w-7xl animate-pulse px-4 py-6">
      <div className="mb-6 h-10 w-64 rounded bg-ink/10" />
      <div className="mb-4 h-5 w-96 max-w-full rounded bg-ink/10" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: cards }).map((_, index) => (
          <CardSkeleton key={index} />
        ))}
      </div>
    </main>
  );
}
