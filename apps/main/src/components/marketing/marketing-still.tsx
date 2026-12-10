import { getAppLocale } from "@/i18n/locale";
import { type StillCrop, getStill } from "@/lib/public/examples/stills";
import { cn } from "@zoonk/ui/lib/utils";
import { getImageProps } from "next/image";

/**
 * A captured screen of the product, in the visitor's language, with the dark capture when their
 * device is in dark mode (Main follows the device's theme). Returns null for a screen with no
 * capture yet, so the caller draws what it has instead.
 */
export async function MarketingStill({
  alt,
  className,
  crop = "hero",
  priority = false,
  screen,
  sizes,
}: {
  alt: string;
  className?: string;
  crop?: StillCrop;
  priority?: boolean;
  screen: string;
  sizes: string;
}) {
  const still = getStill({ crop, locale: await getAppLocale(), screen });

  if (!still) {
    return null;
  }

  const common = { alt, height: still.light.height, sizes, width: still.light.width };
  const dark = getImageProps({ ...common, src: still.dark.src }).props;

  const { srcSet, ...light } = getImageProps({
    ...common,
    fetchPriority: priority ? "high" : undefined,
    loading: priority ? "eager" : undefined,
    src: still.light.src,
  }).props;

  return (
    <picture className="contents">
      <source media="(prefers-color-scheme: dark)" sizes={sizes} srcSet={dark.srcSet} />
      <img {...light} alt={alt} className={cn("block h-auto w-full", className)} srcSet={srcSet} />
    </picture>
  );
}
