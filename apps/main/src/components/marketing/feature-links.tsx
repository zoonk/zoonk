import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { getStill } from "@/lib/public/examples/stills";
import { FEATURE_CARD_SCREENS } from "@/lib/public/feature-card-screens";
import { getHueAttributes } from "@/lib/public/marketing-hues";
import {
  type FeatureSlug,
  type MarketingSlug,
  getMarketingHref,
} from "@/lib/public/marketing-pages";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";
import { type MarkSize, MarketingMark } from "./marketing-marks";
import { getMarketingName } from "./marketing-names";
import { MarketingStill } from "./marketing-still";

/**
 * A page's mark and name, with its one line when there's room: the menus' rows, a solution page's
 * "Explore the features" and a beat's way to its feature are all this one piece.
 */
export async function FeatureLink({
  className,
  current = false,
  line = false,
  name,
  size = "md",
  slug,
}: {
  className?: string;
  current?: boolean;
  line?: boolean;
  /** Another name for the page, such as a free tool's ("Mind map maker"). */
  name?: string;
  size?: MarkSize;
  slug: MarketingSlug;
}) {
  const page = await getMarketingName(slug);

  return (
    <Link
      aria-current={current ? "page" : undefined}
      className={cn(
        "hover:bg-muted aria-[current=page]:bg-muted focus-visible:ring-ring/50 flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 outline-none focus-visible:ring-[3px]",
        className,
      )}
      href={getMarketingHref(slug)}
      prefetch
    >
      <MarketingMark size={size} slug={slug} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base leading-6 font-medium sm:text-sm sm:leading-5">
          {name ?? page.name}
        </span>
        {line && (
          <span className="text-muted-foreground text-compact max-sm:hidden">{page.line}</span>
        )}
      </span>
    </Link>
  );
}

/** The picture area of a card: the feature's screen on its stage, or its mark there until one is captured. */
async function CardPicture({
  alt,
  screen,
  size,
  slug,
  wideOnPhone,
}: {
  alt: string;
  screen?: string;
  size: "compact" | "large";
  slug: MarketingSlug;
  wideOnPhone: boolean;
}) {
  const locale = await getAppLocale();

  const still =
    screen && getStill({ crop: "detail", locale, screen }) ? (
      <MarketingStill
        alt={alt}
        className="bg-background size-full object-cover object-top"
        crop="detail"
        screen={screen}
        sizes={
          size === "large"
            ? "(min-width: 64rem) 20rem, 60vw"
            : "(min-width: 64rem) 14rem, (min-width: 40rem) 35vw, 60vw"
        }
      />
    ) : null;

  return (
    <span
      className={cn(
        "bg-stage contrast-more:ring-border relative flex items-center justify-center overflow-hidden rounded-2xl contrast-more:ring-1 contrast-more:ring-inset",
        size === "large" && "aspect-16/10",
        size === "compact" &&
          (wideOnPhone ? "aspect-16/10 lg:aspect-4/3" : "aspect-16/10 sm:aspect-4/3"),
      )}
    >
      {still ? (
        <span className="aspect-square h-[82%] overflow-hidden rounded-xl shadow-lg transition-transform duration-150 group-hover/card:-translate-y-0.5 motion-reduce:transition-none dark:ring-1 dark:ring-white/10">
          {still}
        </span>
      ) : (
        <MarketingMark className="size-16 rounded-2xl [&>svg]:size-8" slug={slug} />
      )}
    </span>
  );
}

/** Every feature has a card's screen. */
const CARD_SCREENS: Readonly<Record<FeatureSlug, string>> = FEATURE_CARD_SCREENS;

/**
 * A feature as a picture card: its screen on its stage, its name and its line. The whole card is
 * the link, and the line keeps two lines' room, so names in a row share one height.
 */
export async function FeatureCard({
  className,
  size = "compact",
  slug,
  wideOnPhone = false,
}: {
  className?: string;
  size?: "compact" | "large";
  slug: FeatureSlug;
  /** A compact card alone on a two-up row's end, which takes the row's whole width. */
  wideOnPhone?: boolean;
}) {
  const page = await getMarketingName(slug);

  return (
    <li className={cn("min-w-0", className)}>
      <Link
        className="group/card focus-visible:ring-ring/50 flex h-full flex-col gap-3 rounded-2xl outline-none focus-visible:ring-[3px]"
        href={getMarketingHref(slug)}
        prefetch
      >
        <HueScope slug={slug}>
          <CardPicture
            alt={page.line}
            screen={CARD_SCREENS[slug]}
            size={size}
            slug={slug}
            wideOnPhone={wideOnPhone}
          />
        </HueScope>
        <span className="flex flex-col gap-0.5">
          <span
            className={cn(
              "long-words font-semibold tracking-[-0.01em] group-hover/card:underline",
              size === "large" ? "text-lg" : "text-base",
            )}
          >
            {page.name}
          </span>
          <span className="text-muted-foreground text-compact min-h-[2lh]">{page.line}</span>
        </span>
      </Link>
    </li>
  );
}

/** Sets a page's hue on what's inside, so `bg-stage` and `text-hue` there take it. */
export function HueScope({ children, slug }: { children: ReactNode; slug: MarketingSlug }) {
  return (
    <span className="contents" {...getHueAttributes(slug)}>
      {children}
    </span>
  );
}
