// Instant loading state for panel pages (see src/app/panel/**/loading.tsx).
export function PanelSkeleton() {
  return (
    <div role="status" aria-live="polite" className="motion-safe:animate-pulse">
      <span className="sr-only">Cargando…</span>
      <div aria-hidden="true">
        <div className="mb-6 space-y-2">
          <div className="h-9 w-48 rounded-xl bg-line" />
          <div className="h-5 w-72 max-w-full rounded-lg bg-line/70" />
        </div>
        <div className="space-y-3">
          {["a", "b", "c"].map((key) => (
            <div key={key} className="card h-24" />
          ))}
        </div>
      </div>
    </div>
  );
}
