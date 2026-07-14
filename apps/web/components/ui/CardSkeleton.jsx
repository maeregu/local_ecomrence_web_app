export function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded border border-ink/10 bg-white shadow-soft">
      <div className="aspect-[4/3] bg-mist" />
      <div className="space-y-3 p-3">
        <div className="h-3 w-20 rounded bg-ink/10" />
        <div className="h-4 w-full rounded bg-ink/10" />
        <div className="h-4 w-2/3 rounded bg-ink/10" />
        <div className="flex gap-2">
          <div className="h-10 w-10 rounded bg-ink/10" />
          <div className="h-10 flex-1 rounded bg-ink/10" />
        </div>
      </div>
    </div>
  );
}
