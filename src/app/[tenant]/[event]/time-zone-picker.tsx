"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";

/**
 * Shows times in the visitor's zone. On first visit it adds ?tz= with the
 * browser's zone; the select lets people change it.
 */
export function TimeZonePicker({ current }: { current: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const go = (tz: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("tz", tz);
    next.delete("slot");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the URL changes; go() is recreated every render
  useEffect(() => {
    if (params.get("tz")) return;
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected && detected !== current) go(detected);
  }, [params]);

  const zones = useMemo(() => {
    const all = Intl.supportedValuesOf?.("timeZone") ?? [];
    return all.includes(current) ? all : [current, ...all];
  }, [current]);

  return (
    <label className="flex items-center gap-2 text-sm text-ink-soft">
      <span>Zona horaria</span>
      <select
        value={current}
        onChange={(e) => go(e.currentTarget.value)}
        className="input min-h-0 w-auto py-1 text-sm"
      >
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone.replace(/_/g, " ")}
          </option>
        ))}
      </select>
    </label>
  );
}
