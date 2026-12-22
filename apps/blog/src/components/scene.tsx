import { type Post, type PostScreen, type Tone } from "@/lib/posts";
import { Buddy } from "@zoonk/ui/components/buddy";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { getImageProps } from "next/image";
import { type ReactNode } from "react";

/** The phone screen every post's screenshots are taken of, and the pictures' own pixels. */
const SCREEN = { height: 844, width: 390 };
const SHOT = { height: 1688, width: 780 };
const COVER = { height: 900, width: 1600 };

/** In the design's pixels (a scene's own width at 1440, 390 on a phone), with its tilt in degrees. */
type Place = { tilt: number; width: number; x: number; y: number };

/** Where a piece lies at each size; `phone` is `null` where a phone leaves it out. */
export type Placed = { at: Place; phone: Place | null };

function placeStyle({ at, phone }: Placed): CSSPropertiesWithVariables {
  const small = phone ?? at;

  return {
    "--at-r": String(at.tilt),
    "--at-w": String(at.width),
    "--at-x": String(at.x),
    "--at-y": String(at.y),
    "--phone-r": String(small.tilt),
    "--phone-w": String(small.width),
    "--phone-x": String(small.x),
    "--phone-y": String(small.y),
  };
}

export function Headline({
  as: Tag = "p",
  post,
  size,
}: {
  as?: "h1" | "p";
  post: Post;
  size: "goal" | "hero" | "newest";
}) {
  const [first, second] = post.poster;

  return (
    <Tag className="st-headline" data-size={size}>
      <span className="sr-only">{post.title}</span>
      <span aria-hidden="true">
        {first} <em>{second}</em>
      </span>
    </Tag>
  );
}

export function Scene({
  children,
  height,
  phone,
  width,
}: {
  children: ReactNode;
  height: number;
  phone: number;
  width: number;
}) {
  const style: CSSPropertiesWithVariables = {
    "--scene-h": String(height),
    "--scene-phone": String(phone),
    "--scene-wide": String(width),
  };

  return (
    <div className="st-scene" data-slot="scene" style={style}>
      {children}
    </div>
  );
}

/** One screenshot in the reader's theme, cut to the part the post is about. */
export function ScreenPiece({
  eager = false,
  place,
  post,
  screen,
}: {
  eager?: boolean;
  place: Placed;
  post: Post;
  screen: PostScreen;
}) {
  const src = `/blog/${post.id}/${screen.name}`;
  const sizes = `(width < 64rem) ${Math.round(((place.phone ?? place.at).width / SCREEN.width) * 100)}vw, ${place.at.width}px`;
  const shared = { ...SHOT, alt: "", loading: eager ? "eager" : "lazy", sizes } as const;

  const { props: light } = getImageProps({
    ...shared,
    fetchPriority: eager ? "high" : undefined,
    src: `${src}.webp`,
  });

  const { props: dark } = getImageProps({ ...shared, src: `${src}-dark.webp` });

  return (
    <div
      className="st-piece"
      data-no-phone={place.phone ? undefined : true}
      style={{
        ...placeStyle(place),
        aspectRatio: `${SCREEN.width} / ${Math.min(screen.to, SCREEN.height) - screen.from}`,
      }}
    >
      <picture>
        <source media="(prefers-color-scheme: dark)" sizes={dark.sizes} srcSet={dark.srcSet} />
        <img {...light} alt="" style={{ marginTop: `${-(100 * screen.from) / SCREEN.width}%` }} />
      </picture>
    </div>
  );
}

/** An essay's painted cover, whole. */
export function CoverPiece({
  alt,
  eager = false,
  place,
  post,
}: {
  alt: string;
  eager?: boolean;
  place: Placed;
  post: Post;
}) {
  const { props } = getImageProps({
    ...COVER,
    alt,
    fetchPriority: eager ? "high" : undefined,
    loading: eager ? "eager" : "lazy",
    sizes: `(width < 64rem) 100vw, ${place.at.width}px`,
    src: `/blog/${post.id}/cover.webp`,
  });

  return (
    <div
      className="st-piece"
      data-no-phone={place.phone ? undefined : true}
      style={placeStyle(place)}
    >
      {/* oxlint-disable-next-line next/no-img-element -- getImageProps already gives it the optimized sources, and `st-piece` sizes it. */}
      <img {...props} alt={alt} />
    </div>
  );
}

const BELTS = {
  blue: "white",
  mint: "orange",
  peach: "blue",
  sky: "orange",
  violet: "yellow",
} as const satisfies Record<Tone, string>;

/** Zu among the pieces, behind the card when there is one. */
export function BuddyPiece({
  expression,
  place,
  tone,
}: {
  expression: NonNullable<Post["buddy"]>;
  place: Placed;
  tone: Tone;
}) {
  return (
    <div
      className="st-figure"
      data-no-phone={place.phone ? undefined : true}
      style={{ ...placeStyle(place), zIndex: 1 }}
    >
      <Buddy
        aria-hidden="true"
        beltColor={BELTS[tone]}
        energy={null}
        expression={expression}
        fit="ink"
        kind="zu"
        style={{ height: "auto", width: "100%" }}
      />
    </div>
  );
}
