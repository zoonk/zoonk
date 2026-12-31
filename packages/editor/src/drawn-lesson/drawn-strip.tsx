"use client";

import { type DrawnDetail, type LessonScreen } from "@zoonk/core/brands/courses/get-brand-lesson";
import { drawnExplanationSchema } from "@zoonk/core/library/drawings/drawn-contract";
import { SmallDrawing } from "@zoonk/player/drawings/small-drawing";
import { HorizontalScroll } from "@zoonk/ui/components/horizontal-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import {
  CircleHelpIcon,
  FlagIcon,
  ListIcon,
  type LucideIcon,
  MapIcon,
  PencilLineIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";

const TILE_CLASS =
  "press bg-muted/40 focus-visible:ring-ring/50 relative flex h-16 w-22 items-center justify-center overflow-hidden rounded-lg border ring-offset-background ring-offset-2 outline-none focus-visible:ring-3 aria-[current]:border-transparent aria-[current]:ring-foreground aria-[current]:ring-2";

const BOX = { height: 56, width: 80 };

const ICONS: Partial<Record<LessonScreen["kind"], LucideIcon>> = {
  activity: CircleHelpIcon,
  check: CircleHelpIcon,
  explanation: ListIcon,
  hook: FlagIcon,
  typedAnswer: PencilLineIcon,
};

function TilePicture({
  detail: { drawing },
  screen,
}: {
  detail: DrawnDetail;
  screen?: LessonScreen;
}) {
  const drawn = drawnExplanationSchema.safeParse(screen?.content.drawn);
  const Icon = (screen && ICONS[screen.kind]) ?? MapIcon;

  if (!drawn.success || drawn.data.kind === "tool" || drawn.data.kind === "uses") {
    return <Icon aria-hidden="true" className="text-muted-foreground size-5" />;
  }

  const place = drawn.data.kind === "try" ? drawn.data.start : drawn.data.place;
  const part = { height: drawing.height, width: drawing.width, x: 0, y: 0 };
  return <SmallDrawing box={BOX} drawing={drawing} part={part} place={place} />;
}

export type DrawnPlace = {
  hasProblem: boolean;
  isDropped: boolean;
  /** What it's called, for whoever can't see it. */
  name: string;
  screen?: LessonScreen;
};

function Tile({
  detail,
  isCurrent,
  onPick,
  place: { hasProblem, isDropped, name, screen },
}: {
  detail: DrawnDetail;
  isCurrent: boolean;
  onPick: () => void;
  place: DrawnPlace;
}) {
  const t = useExtracted();
  const tile = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isCurrent) {
      tile.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [isCurrent]);

  return (
    <button
      aria-current={isCurrent || undefined}
      aria-label={hasProblem ? t("{name}, not finished", { name }) : name}
      className={TILE_CLASS}
      onClick={onPick}
      ref={tile}
      type="button"
    >
      <span className={cn("contents", isDropped && "*:opacity-25")}>
        <TilePicture detail={detail} screen={screen} />
      </span>
      {hasProblem && (
        <span
          aria-hidden="true"
          className="bg-warning ring-background absolute top-1 right-1 size-2 rounded-full ring-2"
        />
      )}
    </button>
  );
}

/** Every screen, small and in order, and the lesson's map at its end. */
export function DrawnStrip({
  current,
  detail,
  onPick,
  places,
}: {
  current: number;
  detail: DrawnDetail;
  onPick: (index: number) => void;
  places: readonly DrawnPlace[];
}) {
  const t = useExtracted();

  return (
    <nav aria-label={t("Screens")}>
      <HorizontalScroll
        className="[--scroll-inset:var(--page-gutter)]"
        labels={{ left: t("Scroll left"), right: t("Scroll right") }}
      >
        <ol className="flex w-max items-start gap-2 px-(--scroll-inset) py-1.5">
          {places.map((place, index) => (
            <li key={place.screen?.id ?? "map"}>
              <Tile
                detail={detail}
                isCurrent={index === current}
                onPick={() => onPick(index)}
                place={place}
              />
            </li>
          ))}
        </ol>
      </HorizontalScroll>
    </nav>
  );
}
