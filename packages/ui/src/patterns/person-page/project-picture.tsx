import { cn } from "@zoonk/ui/lib/utils";
import { getImageProps } from "next/image";

const WIDTH = 1200;
const HEIGHT = 800;

/** `getImageProps` sizes a picture as `next/image` does, with no component to load in the browser. */
export function ProjectPicture({
  className,
  imageUrl,
  isMain = false,
  sizes,
}: {
  className?: string;
  imageUrl: string | null;
  /** The largest thing on the first screen, so it loads before the rest. */
  isMain?: boolean;
  sizes: string;
}) {
  if (!imageUrl) {
    return null;
  }

  const { props } = getImageProps({
    alt: "",
    height: HEIGHT,
    preload: isMain,
    sizes,
    src: imageUrl,
    width: WIDTH,
  });

  return (
    // oxlint-disable-next-line next/no-img-element -- Its sizes are `next/image`'s own.
    <img
      {...props}
      alt=""
      className={cn("bg-muted aspect-3/2 w-full rounded-xl object-cover", className)}
      // React asks for every other picture as soon as a link to its page is prefetched.
      fetchPriority={isMain ? "high" : "low"}
    />
  );
}
