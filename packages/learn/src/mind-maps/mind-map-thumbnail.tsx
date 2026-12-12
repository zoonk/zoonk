"use client";

import {
  type MindMapImage,
  type MindMapOutline as Outline,
} from "@zoonk/core/mind-maps/mind-map-contract";
import { MIND_MAP_THUMBNAIL_WIDTH } from "@zoonk/core/mind-maps/mind-map-thumbnail";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps } from "react";
import { toMindMapSrc } from "./_utils/mind-map-urls";
import { useMindMapAlt } from "./mind-map-description";

/** A map's picture where it's read small: the stored thumbnail until the place is wider than it. */
export function MindMapThumbnail({
  className,
  image,
  outline,
  sizes,
  title,
}: {
  className?: string;
  image: MindMapImage;
  outline: Outline;
  sizes: string;
  title: string;
}) {
  const alt = useMindMapAlt({ outline, title });

  return <MindMapBitmap alt={alt} className={className} image={image} sizes={sizes} />;
}

export function MindMapBitmap({
  alt,
  className,
  image,
  sizes,
  ...props
}: Pick<
  ComponentProps<"img">,
  "aria-describedby" | "className" | "draggable" | "fetchPriority" | "sizes" | "style"
> & { alt: string; image: MindMapImage }) {
  const thumbnail = toMindMapSrc(image.thumbnailUrl);
  const original = toMindMapSrc(image.url);

  return (
    // oxlint-disable-next-line next/no-img-element -- Stored, optimized webp files.
    <img
      {...props}
      alt={alt}
      className={cn("bg-muted bg-contain bg-center bg-no-repeat", className)}
      decoding="async"
      height={image.height}
      key={original}
      ref={(node) => {
        if (!node || node.complete || thumbnail === original) {
          return;
        }

        // Reuse the list's picture without starting a second download on a direct visit.
        const url = new URL(thumbnail, document.baseURI).href;

        if ([...document.images].some((img) => img.currentSrc === url && img.naturalWidth > 0)) {
          node.style.backgroundImage = `url("${url}")`;
        }
      }}
      sizes={sizes}
      src={original}
      srcSet={
        sizes ? `${thumbnail} ${MIND_MAP_THUMBNAIL_WIDTH}w, ${original} ${image.width}w` : undefined
      }
      width={image.width}
    />
  );
}
