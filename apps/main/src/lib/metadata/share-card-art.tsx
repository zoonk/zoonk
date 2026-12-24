import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { CAST, type CastName, getCastName } from "@/lib/public/cast";
import { type Art, FEATURE_LOOKS, type PropName, SOLUTION_LOOKS } from "@/lib/public/tones";
import { getPngDataUrl } from "@zoonk/core/images/drawable-image";

/** A figure's own square, twice the size a card draws it. */
const FIGURE_PIXELS = 960;

/** The belts' `--belt-*` colors in sRGB: sharp reads no CSS variables and no `lab()`. */
const BELT_COLORS = { blue: "#2b7fff", brown: "#973c00", purple: "#ad46ff", red: "#fb2c36" };
const GLASSES_INK = /var\(--glasses-ink,\s*(?<ink>[^)]+)\)/gu;

/** What the cards of more than one page draw, beside each page's own picture. */
const GROUP_ART = {
  brands: [{ prop: "pour-over-coffee" }, { cast: "zu-wow" }, { prop: "photography" }],
  courses: [{ prop: "music" }, { prop: "biology" }, { prop: "photography" }],
  features: [{ cast: "noodle-happy" }, { cast: "beep-happy" }, { cast: "zu-cheer" }],
  home: [{ cast: "zu-cheer" }],
  solutions: [{ prop: "economics" }, { prop: "history" }, { cast: "zu-think" }],
} as const satisfies Record<string, readonly Art[]>;

export type ArtGroup = keyof typeof GROUP_ART;

function getBeltColor(name: CastName): string {
  const pose = CAST.find((item) => getCastName(item) === name);
  return pose && "beltColor" in pose ? BELT_COLORS[pose.beltColor] : "none";
}

/** Without a size of its own a character is drawn at its viewBox's 120 pixels, then blown up. */
function toPlainSvg({ name, svg }: { name: CastName; svg: string }): string {
  return svg
    .replaceAll("var(--buddy-belt)", getBeltColor(name))
    .replaceAll(GLASSES_INK, "$<ink>")
    .replace("<svg", `<svg height="${FIGURE_PIXELS}" width="${FIGURE_PIXELS}"`);
}

/** Each folder is spelled out, so the build ships these two with the cards and no other of `public`. */
async function readCast(name: CastName) {
  const svg = await readFile(join(process.cwd(), "public/marketing/cast", `${name}.svg`), "utf8");
  return Buffer.from(toPlainSvg({ name, svg }));
}

function readProp(name: PropName) {
  return readFile(join(process.cwd(), "public/marketing/props", `${name}.webp`));
}

function getArtKey(art: Art): string {
  return "cast" in art ? art.cast : art.prop;
}

const SHOWN = new Map(
  [
    ...Object.values(FEATURE_LOOKS).map((look) => look.art),
    ...Object.values(SOLUTION_LOOKS).map((look) => look.art),
    ...Object.values(GROUP_ART).flat(),
  ].map((art: Art) => [getArtKey(art), art]),
);

/**
 * Every picture a card draws, read and converted while the module loads, as `shareCardFonts` are:
 * Next doesn't wait for a file read when it prerenders a card, and leaves one still waiting on it to
 * render on every request.
 */
const ART_SOURCES = new Map(
  await Promise.all(
    Array.from(SHOWN, async ([key, art]) => {
      const image = await ("cast" in art ? readCast(art.cast) : readProp(art.prop));
      return [key, await getPngDataUrl({ image })] as const;
    }),
  ),
);

type FigurePlace = { bottom: number; right: number; size: number; tilt?: number };

/** A character or an object standing on the field, placed from the card's bottom right corner. */
export function ShareCardFigure({
  art,
  bottom,
  right,
  size,
  tilt = 0,
}: FigurePlace & { art: Art }) {
  return (
    // oxlint-disable-next-line next/no-img-element -- ImageResponse renders plain img elements, not next/image.
    <img
      alt=""
      height={size}
      src={ART_SOURCES.get(getArtKey(art)) ?? undefined}
      style={{ bottom, position: "absolute", right, transform: `rotate(${tilt}deg)` }}
      width={size}
    />
  );
}

/** Three of a page's pictures: two behind and the largest in front. */
const GROUP_PLACES: readonly FigurePlace[] = [
  { bottom: 318, right: 262, size: 250, tilt: -8 },
  { bottom: 330, right: 16, size: 244, tilt: 8 },
  { bottom: 14, right: 64, size: 372, tilt: -3 },
];

export function ShareCardGroup({ name }: { name: ArtGroup }) {
  const arts: readonly Art[] = GROUP_ART[name];

  return (
    <div style={{ bottom: 0, display: "flex", position: "absolute", right: 0 }}>
      {GROUP_PLACES.map((place, index) => {
        const art = arts[index];
        return art && <ShareCardFigure art={art} key={getArtKey(art)} {...place} />;
      })}
    </div>
  );
}
