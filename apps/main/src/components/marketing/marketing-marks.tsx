import { FEATURE_MARKS } from "@/lib/public/feature-marks";
import { getHueAttributes } from "@/lib/public/marketing-hues";
import { type MarketingSlug, isSolutionSlug } from "@/lib/public/marketing-pages";
import { SOLUTION_MARKS } from "@/lib/public/solution-marks";
import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { Buddy } from "@zoonk/ui/components/buddy";
import { Trickster } from "@zoonk/ui/components/trickster";
import { cn } from "@zoonk/ui/lib/utils";

/** Under more contrast a tile is the page's own color in a ring, so its colored mark stays the cue. */
const TILE_CLASS = {
  lg: "size-10 rounded-xl [&>svg]:size-5",
  md: "size-8 rounded-lg [&>svg]:size-4.5",
  sm: "size-7 rounded-lg [&>svg]:size-4",
} as const;

export type MarkSize = keyof typeof TILE_CLASS;

function MarkArt({ slug }: { slug: MarketingSlug }) {
  if (isSolutionSlug(slug)) {
    const Icon = SOLUTION_MARKS[slug].icon;
    return <Icon aria-hidden="true" />;
  }

  const mark = FEATURE_MARKS[slug];

  if (mark === "buddy") {
    return (
      <Buddy
        aria-hidden="true"
        beltColor="white"
        className="size-[112%]! max-w-none"
        energy={null}
        kind={DEFAULT_BUDDY.kind}
        view="face"
      />
    );
  }

  if (mark === "trickster") {
    return (
      <Trickster
        aria-hidden="true"
        className="size-[112%]! max-w-none"
        expression="sly"
        view="face"
      />
    );
  }

  const Icon = mark;
  return <Icon aria-hidden="true" />;
}

/**
 * A page's mark: its icon, or the face a learner meets in the app, in the page's hue on a soft
 * tile of that hue. Never gray, so the menus and cards read alive.
 */
export function MarketingMark({
  className,
  size = "md",
  slug,
}: {
  className?: string;
  size?: MarkSize;
  slug: MarketingSlug;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-hue/15 text-hue grid shrink-0 place-items-center overflow-hidden",
        "contrast-more:inset-ring-border contrast-more:bg-transparent contrast-more:inset-ring",
        TILE_CLASS[size],
        className,
      )}
      {...getHueAttributes(slug)}
    >
      <MarkArt slug={slug} />
    </span>
  );
}
