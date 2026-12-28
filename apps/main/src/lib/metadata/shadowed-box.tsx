import "server-only";
import { getPngDataUrl } from "@zoonk/core/images/drawable-image";

type Shadow = { height: number; offset: number; reach: number; src: string; width: number };

/** How far a blur shows past its box, for each pixel of blur. */
const BLUR_REACH = 1.5;

/**
 * A box's soft shadow as a picture, drawn while the module loads, as `shareCardFonts` are read.
 * `next/og` blurs a `boxShadow` again for every card, over five times the box's width and height,
 * which took three quarters of a card's time.
 */
export async function drawShadow({
  blur,
  color,
  height,
  offset,
  radius,
  width,
}: {
  blur: number;
  color: string;
  height: number;
  offset: number;
  radius: number;
  width: number;
}): Promise<Shadow> {
  const reach = blur * BLUR_REACH;
  const canvas = `height="${height + reach * 2}" width="${width + reach * 2}"`;

  const image = Buffer.from(`<svg ${canvas} xmlns="http://www.w3.org/2000/svg">
    <filter ${canvas} filterUnits="userSpaceOnUse" id="blur" x="0" y="0">
      <feGaussianBlur stdDeviation="${blur / 2}"/>
    </filter>
    <rect fill="${color}" filter="url(#blur)" height="${height}" rx="${radius}" width="${width}" x="${reach}" y="${reach}"/>
  </svg>`);

  return { height, offset, reach, src: (await getPngDataUrl({ image })) ?? "", width };
}

/** The place of a box and the shadow under it. The box itself is the child, and fills it. */
export function ShadowedBox({
  children,
  shadow: { height, offset, reach, src, width },
  style,
}: React.PropsWithChildren<{ shadow: Shadow; style: React.CSSProperties }>) {
  return (
    <div style={{ display: "flex", height, position: "absolute", width, ...style }}>
      {/* oxlint-disable-next-line next/no-img-element -- ImageResponse renders plain img elements, not next/image. */}
      <img
        alt=""
        height={height + reach * 2}
        src={src}
        style={{ left: -reach, position: "absolute", top: offset - reach }}
        width={width + reach * 2}
      />
      {children}
    </div>
  );
}
