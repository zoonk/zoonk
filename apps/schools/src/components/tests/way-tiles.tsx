"use client";

import { changeTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestWay } from "@zoonk/core/schools/tests/test-rules";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { useTestReasons } from "./use-test-reasons";

const PICTURE = 64;

export function useWayNames(): Record<TestWay, string> {
  const t = useExtracted();

  return {
    cards: t({ description: "Paper cards a class holds up to answer.", message: "With cards" }),
    paper: t("On paper"),
    screens: t({
      description: "Students answer a test on their screens.",
      message: "On their screens",
    }),
  };
}

const PICTURES = {
  cards: getKindPicture("askClass"),
  paper: getKindPicture("papers"),
  screens: getSticker("laptop"),
} as const satisfies Record<TestWay, unknown>;

/** How the class answers a test, as pictures. With one way there's nothing to ask. */
export function WayTiles({
  assignmentId,
  hasScreens,
  way: saved,
}: {
  assignmentId: string;
  /** Students have lessons on a screen here, so a test may be on one too. */
  hasScreens: boolean;
  way: TestWay;
}) {
  const t = useExtracted();
  const { change } = useChange(useTestReasons());
  const [way, show] = useOptimistic(saved);
  const names = useWayNames();

  // Cards are rarer, so they're here only once picked.
  const ways: TestWay[] = [
    "paper",
    ...(hasScreens ? (["screens"] as const) : []),
    ...(way === "cards" ? (["cards"] as const) : []),
  ];

  return (
    ways.length > 1 && (
      <div aria-label={t("They answer on")} className="flex gap-3" role="radiogroup">
        {ways.map((one) => (
          <button
            aria-checked={one === way}
            className={cn(
              "bg-muted/60 hover:bg-muted focus-visible:ring-ring/50 press flex min-w-0 flex-1 flex-col items-center gap-2 rounded-xl px-2 py-3 text-center text-sm leading-5 font-medium outline-none focus-visible:ring-[3px] lg:gap-3 lg:py-6",
              one === way && "bg-muted ring-foreground ring-2 ring-inset",
            )}
            key={one}
            onClick={() =>
              change(() => changeTestAction({ assignmentId, change: { kind: "way", way: one } }), {
                show: () => show(one),
              })
            }
            role="radio"
            type="button"
          >
            <LessonPicture className="size-11 lg:size-16" picture={PICTURES[one]} size={PICTURE} />
            <span className="wrap-anywhere">{names[one]}</span>
          </button>
        ))}
      </div>
    )
  );
}
