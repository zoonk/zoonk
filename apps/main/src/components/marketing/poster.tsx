import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { type CastName } from "@/lib/public/cast";
import {
  type ExampleMindMapId,
  getExampleMindMap,
} from "@/lib/public/examples/mind-maps/example-mind-maps";
import { getPieceShots } from "@/lib/public/piece-shots";
import { type PieceName } from "@/lib/public/pieces";
import { type Art, type PropName, type Tone, getArtSrc } from "@/lib/public/tones";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import Image, { getImageProps } from "next/image";
import { type ComponentProps, type ReactNode } from "react";
import { Field, Headline, type HeadlineSize } from "./poster-field";

/** The width every screen was captured at. */
const PIECE_WIDTH = 360;

/** A figure's own square, before its scene sizes it. */
const FIGURE_SIZE = 440;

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
    <div className={cn("st-scene", className)} style={style}>
      {children}
    </div>
  );
}

/**
 * A real product screen as a card on the field, in the visitor's language, dark on a dark device.
 * `alt` says what the screen shows; one that only repeats another beside it leaves it out. `cut`
 * ends a tall one at that height, counted at the screen's own 360 width.
 */
export async function Piece({
  alt = "",
  cut,
  eager = false,
  name,
  ...placed
}: Placed & { alt?: string; cut?: number; eager?: boolean; name: PieceName }) {
  const { dark, light } = getPieceShots({ locale: await getAppLocale(), name });
  const shown = Math.min(light.height, ((cut ?? Infinity) * light.width) / PIECE_WIDTH);

  // The file itself is served: one capture per theme, sharp at every size a poster draws it.
  const { props } = getImageProps({
    alt,
    fetchPriority: eager ? "high" : undefined,
    height: light.height,
    loading: "eager",
    src: light.src,
    unoptimized: true,
    width: light.width,
  });

  return (
    <div
      className="st-piece"
      data-no-phone={placed.phone ? undefined : true}
      style={{ ...placeStyle(placed), aspectRatio: `${light.width} / ${shown}` }}
    >
      <picture>
        <source media="(prefers-color-scheme: dark)" srcSet={dark.src} />
        <img {...props} alt={alt} />
      </picture>
    </div>
  );
}

/** A character or a course's object standing among the pieces. Decoration, so it has no name. */
function Figure({ src, ...placed }: Placed & { src: string }) {
  const { props } = getImageProps({
    alt: "",
    height: FIGURE_SIZE,
    loading: "eager",
    src,
    unoptimized: true,
    width: FIGURE_SIZE,
  });

  return (
    // oxlint-disable-next-line next/no-img-element -- A drawing served as its own file; the image service would only copy it.
    <img
      {...props}
      alt=""
      className="st-figure"
      data-no-phone={placed.phone ? undefined : true}
      style={placeStyle(placed)}
    />
  );
}

export function Cast({ name, ...placed }: Placed & { name: CastName }) {
  return <Figure src={getArtSrc({ cast: name })} {...placed} />;
}

export function Prop({ name, ...placed }: Placed & { name: PropName }) {
  return <Figure src={getArtSrc({ prop: name })} {...placed} />;
}

/** A page's picture in a menu, where the tile places it. */
export function ArtImage({ art }: { art: Art }) {
  const { props } = getImageProps({
    alt: "",
    height: FIGURE_SIZE,
    src: getArtSrc(art),
    unoptimized: true,
    width: FIGURE_SIZE,
  });

  // oxlint-disable-next-line next/no-img-element -- As in `Figure`.
  return <img {...props} alt="" />;
}

/** One of the two real mind maps, a page laid on the field: always whole, and white in dark too. */
export async function MapPiece({
  alt = "",
  id,
  ...placed
}: Placed & { alt?: string; id: ExampleMindMapId }) {
  const { picture } = getExampleMindMap({ id, locale: await getAppLocale() });

  if (!picture) {
    return null;
  }

  return (
    <div
      className="st-piece st-piece-map"
      data-no-phone={placed.phone ? undefined : true}
      style={placeStyle(placed)}
    >
      <Image
        alt={alt}
        height={picture.height}
        sizes="(width < 64rem) 100vw, 800px"
        src={picture.url}
        width={picture.width}
      />
    </div>
  );
}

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

/** Posters side by side that scroll across the page, the way a store shows its screenshots. */
export function PosterRail({ children, label }: { children: ReactNode; label: string }) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A scrolling region needs a stop for the keyboard's arrows.
    <div aria-label={label} className="st-rail" role="region" tabIndex={0}>
      {children}
    </div>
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

/** "I want to" and a goal, as the two halves of a headline. */
export async function GoalWords({ goal }: { goal: string }) {
  const t = await getExtracted("publicGoal");

  return (
    <>
      <span className="st-want">{t("I want to")}</span>
      <em>{goal}</em>
    </>
  );
}
