import type { CSSProperties, ReactNode } from "react";
import { textOnBrand } from "@/modules/tenancy";

/** Applies a tenant's brand color to everything inside (buttons, accents). */
export function TenantTheme({
  color,
  children,
  className,
}: {
  color: string;
  children: ReactNode;
  className?: string;
}) {
  const style = {
    "--tenant": color,
    "--tenant-text": textOnBrand(color),
  } as CSSProperties;
  return (
    <div style={style} className={className}>
      {children}
    </div>
  );
}
