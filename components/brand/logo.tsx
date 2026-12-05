import Image from "next/image";
import { cn } from "@/lib/cn";
import { LOGO_ALT, LOGO_BADGE, LOGO_EMBLEM } from "@/lib/brand";

/**
 * The school logo (DESIGN.md §14). Below 40 px the lettering cannot be read,
 * so small sizes use the central emblem; larger sizes show the full badge.
 * Both are round with transparent corners, so no square shows on any background.
 */
export function Logo({
  size,
  preload,
  decorative,
  className,
}: {
  /** Displayed size in CSS pixels (the image is square). */
  size: number;
  /** Above the fold on first load (login, /enroll header). */
  preload?: boolean;
  /** Empty alt when the school name is the accessible name of the parent (e.g. a labelled link). */
  decorative?: boolean;
  className?: string;
}) {
  return (
    <Image
      src={size < 40 ? LOGO_EMBLEM : LOGO_BADGE}
      alt={decorative ? "" : LOGO_ALT}
      width={size}
      height={size}
      preload={preload}
      className={cn("shrink-0 rounded-full", className)}
      style={{ width: size, height: size }}
    />
  );
}
