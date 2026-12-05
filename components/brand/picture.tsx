import { getImageProps } from "next/image";

type Source = { webp: string; fallback: string; width: number; height: number };

/**
 * A next/image picture with a WebP source and a PNG/JPG fallback for browsers
 * without WebP. Pass `fill` to cover a positioned parent (photo panels).
 */
export function BrandPicture({
  source,
  alt,
  sizes,
  fill,
  displayWidth,
  preload,
  className,
}: {
  source: Source;
  /** Empty for decorative photos. */
  alt: string;
  sizes?: string;
  fill?: boolean;
  /** Rendered width in CSS pixels when not `fill`; the height follows the aspect ratio. */
  displayWidth?: number;
  preload?: boolean;
  className?: string;
}) {
  const size = fill
    ? { fill: true as const }
    : { width: displayWidth ?? source.width, height: Math.round(((displayWidth ?? source.width) * source.height) / source.width) };
  const common = { alt, sizes, preload, ...size };
  const webp = getImageProps({ ...common, src: source.webp }).props;
  const { props: img } = getImageProps({ ...common, src: source.fallback });
  return (
    <picture>
      <source type="image/webp" srcSet={webp.srcSet} sizes={webp.sizes} />
      <img {...img} alt={alt} className={className} />
    </picture>
  );
}
