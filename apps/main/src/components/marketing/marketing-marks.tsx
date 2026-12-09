import { FEATURE_MARKS, type FeatureTone } from "@/lib/public/feature-marks";
import { type FeatureSlug, type SolutionSlug } from "@/lib/public/marketing-pages";
import { SOLUTION_MARKS } from "@/lib/public/solution-marks";
import { KindIcon, type LearnKind } from "@zoonk/learn/_components/kind-tile";
import { cn } from "@zoonk/ui/lib/utils";

const TONE_ICON: Readonly<Record<FeatureTone, string>> = {
  neutral: "text-foreground",
  progress: "text-success",
  reward: "text-brain",
};

const TONE_TILE: Readonly<Record<FeatureTone, string>> = {
  neutral: "bg-muted",
  progress: "bg-success/15",
  reward: "bg-brain/15",
};

const KIND_TILE: Readonly<Record<LearnKind, string>> = {
  challenge: "bg-kind-mock/15",
  conversation: "bg-kind-conversation/15",
  essay: "bg-kind-conversation/15",
  lesson: "bg-muted",
  mindMap: "bg-kind-mind-map/15",
  mistakes: "bg-kind-review/15",
  mock: "bg-kind-mock/15",
  practice: "bg-kind-review/15",
  review: "bg-kind-review/15",
  test: "bg-kind-mock/15",
};

const MARK_CLASS = "size-4 shrink-0";

/** Under more contrast a tile is the page's own color, so its colored mark stays the cue. */
const TILE_CLASS =
  "grid size-9 shrink-0 place-items-center rounded-lg contrast-more:bg-transparent contrast-more:inset-ring contrast-more:inset-ring-border [&>svg]:size-4.5";

export function SolutionMark({ className, slug }: { className?: string; slug: SolutionSlug }) {
  const { icon: Icon, subject } = SOLUTION_MARKS[slug];

  return (
    <Icon
      aria-hidden="true"
      className={cn(MARK_CLASS, "text-subject", className)}
      data-subject={subject}
    />
  );
}

export function SolutionTile({ className, slug }: { className?: string; slug: SolutionSlug }) {
  const { icon: Icon, subject } = SOLUTION_MARKS[slug];

  return (
    <span
      aria-hidden="true"
      className={cn(TILE_CLASS, "bg-subject-tint text-subject-text dark:text-subject", className)}
      data-subject={subject}
    >
      <Icon />
    </span>
  );
}

function FeatureMark({ className, slug }: { className?: string; slug: FeatureSlug }) {
  const mark = FEATURE_MARKS[slug];

  if (typeof mark === "string") {
    return <KindIcon className={cn(MARK_CLASS, className)} kind={mark} />;
  }

  const Icon = mark.icon;
  return <Icon aria-hidden="true" className={cn(MARK_CLASS, TONE_ICON[mark.tone], className)} />;
}

export function FeatureTile({ className, slug }: { className?: string; slug: FeatureSlug }) {
  const mark = FEATURE_MARKS[slug];
  const tile = typeof mark === "string" ? KIND_TILE[mark] : TONE_TILE[mark.tone];

  return (
    <span aria-hidden="true" className={cn(TILE_CLASS, tile, className)}>
      <FeatureMark className="size-4.5" slug={slug} />
    </span>
  );
}
