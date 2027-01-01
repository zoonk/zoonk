import { type CastName } from "@/lib/public/cast";
import { getPieceShots } from "@/lib/public/piece-shots";
import { type PieceName } from "@/lib/public/pieces";
import { type Art, type PropName, getArtSrc } from "@/lib/public/tones";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import {
  FIGURE_SIZE,
  Figure,
  type Placed,
  PosterBody,
  Shot,
  drawingProps,
  posterProps,
} from "@zoonk/ui/components/poster";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { getExtracted } from "next-intl/server";
import { type ComponentProps, type ReactNode } from "react";

/** One of the site's pieces (`pieces.ts`), in the visitor's language. */
export async function Piece({
  name,
  ...props
}: Omit<ComponentProps<typeof Shot>, "shots"> & { name: PieceName }) {
  return <Shot shots={getPieceShots({ locale: await getAppLocale(), name })} {...props} />;
}

/** The app's colors as the site has them, since a drawn card is made of the app's own parts. */
const SITE_COLORS: CSSPropertiesWithVariables = {
  "--border": "var(--st-line2)",
  "--card": "var(--st-surface)",
  "--foreground": "var(--st-ink)",
  "--muted": "var(--st-fill2)",
  "--muted-foreground": "var(--st-muted)",
};

/**
 * A card drawn in its own letters, where a screen of ours would show another subject than the page's.
 * The words beside it say what it shows, unless it's `spoken`: then it holds what only it says.
 */
export function DrawnCard({
  children,
  letters = 23,
  spoken = false,
  ...placed
}: Placed & { children: ReactNode; letters?: number; spoken?: boolean }) {
  const { style, ...drawing } = drawingProps({ ...placed, letters });

  return (
    <div
      aria-hidden={spoken ? undefined : true}
      className="st-piece st-drawing"
      style={{ ...style, ...SITE_COLORS }}
      {...drawing}
    >
      {children}
    </div>
  );
}

export function Cast({ name, ...placed }: Placed & { eager?: boolean; name: CastName }) {
  return <Figure src={getArtSrc({ cast: name })} {...placed} />;
}

export function Prop({ name, ...placed }: Placed & { eager?: boolean; name: PropName }) {
  return <Figure src={getArtSrc({ prop: name })} {...placed} />;
}

/** A buddy is drawn 120 by 140, and the Trickster and the objects on a square. */
const BUDDY_HEIGHT = Math.round((FIGURE_SIZE * 140) / 120);

function getArtHeight(art: Art): number {
  return "cast" in art && !art.cast.startsWith("trickster") ? BUDDY_HEIGHT : FIGURE_SIZE;
}

/** A page's picture in a menu, where the tile places it. */
export function ArtImage({ art }: { art: Art }) {
  return (
    // oxlint-disable-next-line next/no-img-element -- As in `Figure`.
    <img
      alt=""
      decoding="async"
      height={getArtHeight(art)}
      loading="lazy"
      src={getArtSrc(art)}
      width={FIGURE_SIZE}
    />
  );
}

type PosterProps = ComponentProps<typeof PosterBody> &
  Parameters<typeof posterProps>[0] &
  Pick<ComponentProps<typeof Link>, "prefetch" | "rel"> & {
    href: ComponentProps<typeof Link>["href"];
  };

/** A poster that opens a page. */
export function Poster({
  height,
  href,
  prefetch,
  rel,
  room,
  span,
  tone,
  width,
  ...body
}: PosterProps) {
  return (
    <Link
      {...posterProps({ height, room, span, tone, width })}
      href={href}
      prefetch={prefetch}
      rel={rel}
    >
      <PosterBody height={height} width={width} {...body} />
    </Link>
  );
}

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
