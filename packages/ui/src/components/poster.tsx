import { Field, Headline, type HeadlineSize, type Tone } from "@zoonk/ui/components/poster-field";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { LETTER_SCALE } from "@zoonk/ui/lib/letter-scale";
import { cn } from "@zoonk/ui/lib/utils";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { type ReactNode } from "react";

/** The width every screen is captured at. */
const SHOT_WIDTH = 360;

/** A figure's own square, before its scene sizes it. */
export const FIGURE_SIZE = 440;

/** A buddy is drawn 120 by 140, and the Trickster on a square. */
export function getCastHeight(name: string): number {
  return name.startsWith("trickster") ? FIGURE_SIZE : Math.round((FIGURE_SIZE * 140) / 120);
}

/*
 * Its pictures are plain `<img>`s: every public page draws some, and `next/image` would add its
 * script to each.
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

type ShotFile = { height: number; src: string; width: number };

type Shots = {
  dark: ShotFile;
  /** Where nothing is drawn, from the top down, as a start and an end for each, at the screen's own 360 width. */
  gaps?: readonly number[];
  light: ShotFile;
};

/** A site's `pieces.json`, which `marketing:stills` and `marketing:site-stills` write. A tool has no words in it. */
export type Pieces = {
  screens: Readonly<Record<string, Partial<Record<string, Shots>>>>;
  tools?: Readonly<Record<string, Shots>>;
};

/** English until the visitor's language has a picture. */
export function findShots(
  { screens, tools }: Pieces,
  { locale, name }: { locale: string; name: string },
): Shots {
  const shots = tools?.[name] ?? screens[name]?.[locale] ?? screens[name]?.[DEFAULT_LOCALE];

  if (!shots) {
    throw new Error(`No picture of ${name}: capture the site's stills`);
  }

  return shots;
}

/** Room under the last line, in a gap that's taller than two of it. */
const ROOM_UNDER = 20;

/** One language's words take more lines than another's, so the end moves to the nearest place between two lines. */
function findEnd(cut: number, gaps: readonly number[] = []): number {
  const ends = gaps.flatMap((from, index) => {
    const to = gaps[index + 1];

    if (index % 2 > 0 || to === undefined) {
      return [];
    }

    const room = Math.min((to - from) / 2, ROOM_UNDER);
    return [Math.min(Math.max(cut, from + room), to - room)];
  });

  return ends.toSorted((one, other) => Math.abs(one - cut) - Math.abs(other - cut))[0] ?? cut;
}

/**
 * A real product screen as a card on the field, dark on a dark device. `alt` says what the screen
 * shows; one that only repeats another beside it leaves it out. `cut` ends a tall one about there,
 * counted at the screen's own 360 width. `device` draws the phone around a whole screen, where the
 * page is about the phone itself.
 */
export function Shot({
  alt = "",
  cut,
  device,
  eager,
  shots: { dark, gaps, light },
  ...placed
}: Placed & {
  alt?: string;
  cut?: number;
  device?: "android" | "iphone";
  eager?: boolean;
  shots: Shots;
}) {
  const end = cut === undefined ? Infinity : findEnd(cut, gaps);
  const shown = Math.min(light.height, (end * light.width) / SHOT_WIDTH);

  return (
    <div
      className="st-piece"
      data-device={device}
      data-no-phone={placed.phone ? undefined : true}
      style={{
        ...placeStyle(placed),
        aspectRatio: device ? undefined : `${light.width} / ${shown}`,
      }}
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

/** Something drawn in its own letters, so many of them (`em`) across its place. */
export function drawingProps({ letters, ...placed }: Placed & { letters: number }) {
  return {
    "data-no-phone": placed.phone ? undefined : true,
    style: { ...placeStyle(placed), ...LETTER_SCALE, "--letters": String(letters) },
  };
}

/**
 * What a visitor knows from elsewhere, drawn behind the product that answers it, with no card of its
 * own. The headline says what it shows, so it has no name.
 */
export function Drawing({ children, ...placed }: Placed & { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="st-drawing" {...drawingProps({ ...placed, letters: 19 })}>
      {children}
    </div>
  );
}

/** A character or a course's object standing among the pieces. Decoration, so it has no name. */
export function Figure({
  eager,
  height = FIGURE_SIZE,
  src,
  ...placed
}: Placed & {
  eager?: boolean;
  /** Its own, at `FIGURE_SIZE` wide, so it keeps its place while it loads. */
  height?: number;
  src: string;
}) {
  return (
    // oxlint-disable-next-line next/no-img-element -- A drawing served as its own file; the image service would only copy it.
    <img
      alt=""
      className="st-figure"
      data-no-phone={placed.phone ? undefined : true}
      decoding="async"
      height={height}
      loading={loadsAtOnce({ eager, placed })}
      src={src}
      style={placeStyle(placed)}
      width={FIGURE_SIZE}
    />
  );
}

/** The room a rail's poster keeps for its words, on a laptop and on a phone. */
const WORDS_ROOM = [200, 190] as const;

const POSTER_HEIGHT = 620;
const POSTER_WIDTH = 350;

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

/**
 * What an element needs to be a poster, a color card with its words at the top and its pieces under
 * them (`PosterBody`). In a rail it stands like a store's screenshot (350 × 620); in a wall it takes
 * the grid's `span` and `height`.
 */
export function posterProps({
  height = POSTER_HEIGHT,
  room = WORDS_ROOM,
  span,
  tone,
  width = POSTER_WIDTH,
}: {
  height?: number;
  /**
   * How far down the words may run before the scene moves down for them, on a laptop and on a phone:
   * where the first piece under them starts. At 0 the scene starts where the words end.
   */
  room?: readonly [laptop: number, phone: number];
  span?: number;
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

  return { className: "st-poster", "data-tone": tone, style };
}

export function PosterBody({
  children,
  height = POSTER_HEIGHT,
  note,
  size = "poster",
  title,
  width = POSTER_WIDTH,
}: {
  children: ReactNode;
  height?: number;
  note?: ReactNode;
  /** `goal` for a poster titled with a whole goal, `section` for one as big as a section. */
  size?: HeadlineSize;
  title: ReactNode;
  width?: number;
}) {
  return (
    <>
      <div className="st-poster-words">
        <Headline as="p" size={size}>
          {title}
        </Headline>
        {note && <span className="st-poster-note">{note}</span>}
      </div>
      <Scene height={height} phone={height} width={width}>
        {children}
      </Scene>
    </>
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
      <Scene height={410} phone={370} width={387}>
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
