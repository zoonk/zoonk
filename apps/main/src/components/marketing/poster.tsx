import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { type CastName } from "@/lib/public/cast";
import { getPieceShots } from "@/lib/public/piece-shots";
import { type PieceName } from "@/lib/public/pieces";
import { type Art, type PropName, type Tone, getArtSrc } from "@/lib/public/tones";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { type ComponentProps, type ReactNode } from "react";
import { Field, Headline, type HeadlineSize } from "./poster-field";

/** The width every screen was captured at. */
const PIECE_WIDTH = 360;

/** A figure's own square, before its scene sizes it. */
const FIGURE_SIZE = 440;

/*
 * Its pictures are plain `<img>`s: every public page draws some, and `next/image` would add its
 * script to each. A mind map, which is resized, is in `poster-map.tsx`.
 */

/**
 * Where a piece lies in its scene: x, y and width in the design's pixels (a scene's own width at
 * 1440, 390 on a phone), then its tilt in degrees. The scene scales them with the page.
 */
type Place = readonly [x: number, y: number, width: number, tilt?: number];

export type Placed = {
  at: Place;
  /** Which piece lies over which; 2 when left out. */
  layer?: number;
  /** Its place on a phone, or `null` where a phone leaves it out. */
  phone: Place | null;
};

export function placeStyle({ at, layer, phone }: Placed): CSSPropertiesWithVariables {
  const [x, y, width, tilt = 0] = at;
  const [phoneX, phoneY, phoneWidth, phoneTilt = 0] = phone ?? at;

  return {
    "--at-r": String(tilt),
    "--at-w": String(width),
    "--at-x": String(x),
    "--at-y": String(y),
    "--phone-r": String(phoneTilt),
    "--phone-w": String(phoneWidth),
    "--phone-x": String(phoneX),
    "--phone-y": String(phoneY),
    zIndex: layer,
  };
}

/**
 * The ground pieces lie on. `width` is its width in the design at 1440 (600 beside text, 1440 across
 * the page); on a phone every scene is the page's 390. Heights are the design's too.
 */
export function Scene({
  children,
  className,
  height,
  phone,
  width = 600,
}: {
  children: ReactNode;
  className?: string;
  height: number;
  phone: number;
  width?: number;
}) {
  const style: CSSPropertiesWithVariables = {
    "--scene-h": String(height),
    "--scene-phone": String(phone),
    "--scene-wide": String(width),
  };

  return (
    <div className={cn("st-scene", className)} data-slot="scene" style={style}>
      {children}
    </div>
  );
}

/** A first screen's pictures load with the page, except one a phone leaves out. */
function loadsAtOnce({ eager, placed }: { eager?: boolean; placed: Placed }) {
  return eager && placed.phone ? "eager" : "lazy";
}

/**
 * A real product screen as a card on the field, in the visitor's language, dark on a dark device.
 * `alt` says what the screen shows; one that only repeats another beside it leaves it out. `cut`
 * ends a tall one at that height, counted at the screen's own 360 width.
 */
export async function Piece({
  alt = "",
  cut,
  eager,
  name,
  ...placed
}: Placed & { alt?: string; cut?: number; eager?: boolean; name: PieceName }) {
  const { dark, light } = getPieceShots({ locale: await getAppLocale(), name });
  const shown = Math.min(light.height, ((cut ?? Infinity) * light.width) / PIECE_WIDTH);

  return (
    <div
      className="st-piece"
      data-no-phone={placed.phone ? undefined : true}
      style={{ ...placeStyle(placed), aspectRatio: `${light.width} / ${shown}` }}
    >
      <picture>
        <source media="(prefers-color-scheme: dark)" srcSet={dark.src} />
        <img
          alt={alt}
          decoding="async"
          height={light.height}
          loading={loadsAtOnce({ eager, placed })}
          src={light.src}
          width={light.width}
        />
      </picture>
    </div>
  );
}

/** A character or a course's object standing among the pieces. Decoration, so it has no name. */
function Figure({ eager, src, ...placed }: Placed & { eager?: boolean; src: string }) {
  return (
    // oxlint-disable-next-line next/no-img-element -- A drawing served as its own file; the image service would only copy it.
    <img
      alt=""
      className="st-figure"
      data-no-phone={placed.phone ? undefined : true}
      decoding="async"
      height={FIGURE_SIZE}
      loading={loadsAtOnce({ eager, placed })}
      src={src}
      style={placeStyle(placed)}
      width={FIGURE_SIZE}
    />
  );
}

export function Cast({ name, ...placed }: Placed & { eager?: boolean; name: CastName }) {
  return <Figure src={getArtSrc({ cast: name })} {...placed} />;
}

export function Prop({ name, ...placed }: Placed & { eager?: boolean; name: PropName }) {
  return <Figure src={getArtSrc({ prop: name })} {...placed} />;
}

/** A page's picture in a menu, where the tile places it. */
export function ArtImage({ art }: { art: Art }) {
  return (
    // oxlint-disable-next-line next/no-img-element -- As in `Figure`.
    <img
      alt=""
      decoding="async"
      height={FIGURE_SIZE}
      loading="lazy"
      src={getArtSrc(art)}
      width={FIGURE_SIZE}
    />
  );
}

/** The room a rail's poster keeps for its words, on a laptop and on a phone. */
const WORDS_ROOM = [200, 190] as const;

/** Half of a wall's twelve columns, which a poster takes when it names no span. */
const WALL_HALF = 6;

/** Something to play with, lying among the pieces. */
export function Play({
  children,
  title,
  ...placed
}: Placed & { children: ReactNode; title?: string }) {
  return (
    <div className="st-play" style={placeStyle(placed)}>
      {title && <p className="st-play-title">{title}</p>}
      {children}
    </div>
  );
}

type PosterLink = ComponentProps<typeof Link>["href"];

/**
 * A poster: a color card that is a link, its words at the top and its pieces under them. In a rail
 * it stands like a store's screenshot (350 × 620); in a wall it takes the grid's `span` and `height`.
 */
export function Poster({
  children,
  height = 620,
  href,
  note,
  prefetch,
  rel,
  room = WORDS_ROOM,
  size = "poster",
  span,
  title,
  tone,
  width = 350,
}: {
  children: ReactNode;
  height?: number;
  href: PosterLink;
  note?: ReactNode;
  prefetch?: ComponentProps<typeof Link>["prefetch"];
  rel?: string;
  /**
   * How far down the words may run before the scene moves down for them, on a laptop and on a phone:
   * where the first piece under them starts. At 0 the scene starts where the words end.
   */
  room?: readonly [laptop: number, phone: number];
  /** `goal` for a poster titled with a whole goal, `section` for one as big as a section. */
  size?: HeadlineSize;
  span?: number;
  title: ReactNode;
  tone: Exclude<Tone, "paper">;
  /** The scene's width in the design, which is the card's. */
  width?: number;
}) {
  const style: CSSPropertiesWithVariables = {
    "--poster-h": String(height),
    "--poster-span": String(span ?? WALL_HALF),
    "--poster-w": String(width),
    "--room": String(room[0]),
    "--room-phone": String(room[1]),
  };

  return (
    <Link
      className="st-poster"
      data-tone={tone}
      href={href}
      prefetch={prefetch}
      rel={rel}
      style={style}
    >
      <div className="st-poster-words">
        <Headline as="p" size={size}>
          {title}
        </Headline>
        {note && <span className="st-poster-note">{note}</span>}
      </div>
      <Scene height={height} phone={height} width={width}>
        {children}
      </Scene>
    </Link>
  );
}

/** A wall's card that opens nothing: a tool or a step, in a list. */
export function StillPoster({
  children,
  name,
  note,
  tone,
}: {
  children: ReactNode;
  name: string;
  note: string;
  tone: Exclude<Tone, "paper">;
}) {
  return (
    <li className="st-poster" data-tone={tone}>
      <div className="st-poster-words">
        <Headline as="p" size="goal">
          {name}
        </Headline>
        <span className="st-poster-note">{note}</span>
      </div>
      <Scene height={460} phone={380} width={387}>
        {children}
      </Scene>
    </li>
  );
}

export function PosterWall({ children }: { children: ReactNode }) {
  return <div className="st-wall">{children}</div>;
}

/** The problem a page solves: the first sentence steps back, the second answers it. */
export function Say({ children }: { children: ReactNode }) {
  return (
    <Field tone="paper">
      <div className="st-wrap st-room">
        <p className="st-say">{children}</p>
      </div>
    </Field>
  );
}

/** A `Say`'s first sentence, a step back from the second. */
export const back = (chunks: ReactNode) => <span>{chunks}</span>;

const LAST_TWO_WORDS = /\S+\s+\S+$/u;

/**
 * "I want to" and a goal, as the two halves of a headline. The goal's last two words wrap as one
 * piece, so a line never leaves the last one alone, and still break between them where they don't
 * fit together.
 */
export async function GoalWords({ goal }: { goal: string }) {
  const t = await getExtracted("publicGoal");
  const [end] = LAST_TWO_WORDS.exec(goal) ?? [goal];

  return (
    <>
      <span className="st-want">{t("I want to")}</span>
      <em>
        {goal.slice(0, -end.length)}
        <span className="inline-block">{end}</span>
      </em>
    </>
  );
}
