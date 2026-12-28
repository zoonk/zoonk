import { type Project } from "@/lib/person";
import { cn } from "@zoonk/ui/lib/utils";
import { getImageProps } from "next/image";

const WIDTH = 1200;
const HEIGHT = 800;

/** `getImageProps` sizes a picture like `next/image`, with no component to load in the browser. */
export function Picture({
  className,
  isFirst = false,
  project,
  sizes,
}: {
  className?: string;
  /** The largest thing on the first screen, so it loads before the rest. */
  isFirst?: boolean;
  project: Project;
  sizes: string;
}) {
  if (!project.imageUrl) {
    return null;
  }

  const { props } = getImageProps({
    alt: "",
    height: HEIGHT,
    preload: isFirst,
    sizes,
    src: project.imageUrl,
    width: WIDTH,
  });

  return (
    // oxlint-disable-next-line next/no-img-element -- Its sizes are `next/image`'s own.
    <img
      {...props}
      alt=""
      className={cn("bg-muted aspect-3/2 w-full rounded-xl object-cover", className)}
    />
  );
}
