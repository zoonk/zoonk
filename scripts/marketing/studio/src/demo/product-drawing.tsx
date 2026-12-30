"use client";

import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { type CSSProperties, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/** A real picture of a made-up company's product: a photo, or a screen drawn here. */
export type ProductPictureFile = { height: number; url: string; width: number };

const PHOTO = { height: 720, width: 1080 };

export function photo(name: string): ProductPictureFile {
  return { ...PHOTO, url: `/marketing/brand-courses/${name}.webp` };
}

/**
 * One picture file, as a company's own screenshot is, so every scene that shows its product draws
 * the same one. A picture can't load our fonts, so the product keeps a look of its own.
 */
export function drawScreen({
  children,
  height,
  style,
  width,
}: {
  children: ReactNode;
  height: number;
  style: CSSProperties;
  width: number;
}): ProductPictureFile {
  const svg = renderToStaticMarkup(
    <svg
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      xmlns="http://www.w3.org/2000/svg"
    >
      <foreignObject height={height} width={width}>
        <div
          {...{ xmlns: "http://www.w3.org/1999/xhtml" }}
          style={{
            boxSizing: "border-box",
            fontFamily: "system-ui, sans-serif",
            height,
            overflow: "hidden",
            position: "relative",
            width,
            ...style,
          }}
        >
          {children}
        </div>
      </foreignObject>
    </svg>,
  );

  return { height, url: `data:image/svg+xml,${encodeURIComponent(svg)}`, width };
}

type Size = { height: number; width: number };

/** Around what to press, with some room between them. */
export function ringOn({
  box,
  picture,
  room,
}: {
  box: Size & { x: number; y: number };
  picture: Size;
  room: number;
}): PictureArea {
  return {
    height: (box.height + 2 * room) / picture.height,
    width: (box.width + 2 * room) / picture.width,
    x: (box.x - room) / picture.width,
    y: (box.y - room) / picture.height,
  };
}
