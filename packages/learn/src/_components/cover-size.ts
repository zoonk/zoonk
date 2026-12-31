import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";

/** One rem where the shelf has room, which is where `@min-[32rem]/cover:` starts, and none on a phone. */
export const COVER_ROOM: CSSPropertiesWithVariables = {
  "--cover-room": "clamp(0rem, (100cqw - 32rem + 0.02px) * 9999, 1rem)",
};

/**
 * So many rem on a phone and so many where the cover's shelf has room. As a class, each size used
 * once would be in the stylesheet every page waits for.
 */
export function coverSize({ phone, wide }: { phone: number; wide: number }): string {
  return `calc(${phone}rem + var(--cover-room, 0rem) * ${wide - phone})`;
}

export function coverSquare(size: { phone: number; wide: number }): React.CSSProperties {
  return { height: coverSize(size), width: coverSize(size) };
}

/** The picture's part of a card's width, in rem. */
export const COVER_ART_WIDTH = 13;
