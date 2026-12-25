import { type Post, getPostNote } from "@/lib/posts";
import { Scene } from "@zoonk/ui/components/poster";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import Link from "next/link";
import { BuddyPiece, CoverPiece, Headline, type Placed, ScreenPiece } from "./scene";

/** A poster on the wall: its size in the design and how many of the wall's twelve columns it takes. */
const POSTERS = {
  half: { height: 460, span: 6, width: 590 },
  newest: { height: 440, span: 12, width: 1200 },
  third: { height: 460, span: 4, width: 387 },
} as const;

const PHONE_HEIGHT = 500;

export type PosterSize = keyof typeof POSTERS;

/** How far right a half poster's pieces lie, where its words leave room beside them. */
const HALF_SHIFT = 220;

/** From the end of the words, however many lines they take; the newest poster's lie beside them. */
const CARD_SCREEN: Placed = {
  at: { tilt: 3, width: 296, x: 46, y: 34 },
  phone: { tilt: 3, width: 286, x: 32, y: 34 },
};

const CARD_SCREEN_FLIPPED: Placed = {
  at: { tilt: -3, width: 296, x: 46, y: 34 },
  phone: { tilt: -3, width: 286, x: 32, y: 34 },
};

const CARD_COVER: Placed = {
  at: { tilt: -4, width: 392, x: 28, y: 56 },
  phone: { tilt: -4, width: 372, x: 20, y: 72 },
};

const CARD_BUDDY: Placed = {
  at: { tilt: 0, width: 172, x: 108, y: 40 },
  phone: { tilt: 0, width: 174, x: 88, y: 60 },
};

const NEWEST_FRONT: Placed = {
  at: { tilt: -4, width: 330, x: 610, y: 44 },
  phone: { tilt: 3, width: 286, x: 32, y: 34 },
};

const NEWEST_BACK: Placed = { at: { tilt: 5, width: 270, x: 876, y: 96 }, phone: null };

const NEWEST_COVER: Placed = {
  at: { tilt: 3, width: 600, x: 560, y: 60 },
  phone: { tilt: -4, width: 372, x: 20, y: 72 },
};

const NEWEST_BUDDY: Placed = { at: { tilt: -6, width: 170, x: 452, y: 214 }, phone: null };

function moveRight({ by, place }: { by: number; place: Placed }): Placed {
  return { at: { ...place.at, x: place.at.x + by }, phone: place.phone };
}

function PosterPieces({
  flip,
  newest,
  post,
  shift,
}: {
  flip: boolean;
  newest: boolean;
  post: Post;
  shift: number;
}) {
  const [front, back] = post.screens;
  const cardScreen = moveRight({ by: shift, place: flip ? CARD_SCREEN_FLIPPED : CARD_SCREEN });

  if (front) {
    return (
      <>
        {newest && back && <ScreenPiece place={NEWEST_BACK} post={post} screen={back} />}
        <ScreenPiece
          eager={newest}
          place={newest ? NEWEST_FRONT : cardScreen}
          post={post}
          screen={front}
        />
        {newest && post.buddy && (
          <BuddyPiece expression={post.buddy} place={NEWEST_BUDDY} tone={post.tone} />
        )}
      </>
    );
  }

  if (post.coverAlt) {
    return (
      <CoverPiece
        alt=""
        place={newest ? NEWEST_COVER : moveRight({ by: shift, place: CARD_COVER })}
        post={post}
      />
    );
  }

  return post.buddy ? (
    <BuddyPiece
      expression={post.buddy}
      place={moveRight({ by: shift, place: CARD_BUDDY })}
      tone={post.tone}
    />
  ) : null;
}

/** A post as a poster that opens it: its title in two parts, its release and day, and its screen. */
export function PostPoster({
  flip = false,
  post,
  size = "third",
}: {
  /** Tilts its card the other way, so neighbors never lean alike. */
  flip?: boolean;
  post: Post;
  /** A third or a half of the wall, or the whole row for the newest. */
  size?: PosterSize;
}) {
  const { height, span, width } = POSTERS[size];
  const newest = size === "newest";

  const style: CSSPropertiesWithVariables = {
    "--poster-h": String(height),
    "--poster-span": String(span),
    "--poster-w": String(width),
  };

  return (
    <Link
      className="st-poster blog-poster"
      data-newest={newest || undefined}
      data-tone={post.tone}
      href={`/${post.id}`}
      style={style}
    >
      <div className="st-poster-words">
        <Headline post={post} size={newest ? "newest" : "goal"} />
        <span className="st-poster-note">{getPostNote({ post })}</span>
      </div>
      <Scene height={height} phone={PHONE_HEIGHT} width={width}>
        <PosterPieces
          flip={flip}
          newest={newest}
          post={post}
          shift={size === "half" ? HALF_SHIFT : 0}
        />
      </Scene>
    </Link>
  );
}
