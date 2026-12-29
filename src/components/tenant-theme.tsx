import type { CSSProperties, ReactNode } from "react";
import { textOnBrand } from "@/modules/tenancy";

/**
 * Applies a tenant's brand color to everything inside (buttons, accents).
 * --tenant-shade moves the color away from its text color, so a gradient
 * from --tenant to it never lowers the contrast of the text on top.
 */
export function TenantTheme({
  color,
  children,
  className,
}: {
  color: string;
  children: ReactNode;
  className?: string;
}) {
  const text = textOnBrand(color);
  const style = {
    "--tenant": color,
    "--tenant-text": text,
    "--tenant-shade":
      text === "#FFFFFF"
        ? `color-mix(in srgb, ${color} 72%, black)`
        : `color-mix(in srgb, ${color} 65%, white)`,
  } as CSSProperties;
  return (
    <div style={style} className={className}>
      {children}
    </div>
  );
}
