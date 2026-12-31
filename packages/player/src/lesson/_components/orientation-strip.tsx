"use client";

import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { LessonIconImage } from "@zoonk/learn/_components/lesson-icon";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PlayerContentFrame } from "../../components/step-layouts";
import { isLanguageStep } from "../_utils/lesson-steps";
import { useLessonPlayerConfig } from "../lesson-player-context";
import { type PlayableLibraryStep } from "../lesson-player-types";
import { IdeaMiniMap } from "./idea-mini-map";

export function OrientationStrip({ step }: { step: PlayableLibraryStep }) {
  const t = useExtracted();
  const { lesson } = useLessonPlayerConfig();
  const ideas = lesson.summary?.ideas ?? [];
  const index = isLanguageStep(step) ? null : (step.marks?.ideaIndex ?? null);
  const idea = index === null ? undefined : ideas[index];

  if (index === null || !idea) {
    return null;
  }

  return (
    <PlayerContentFrame // In a phone's browser what a lesson draws or runs and its words come first.
      className={cn("pt-4", (lesson.drawing ?? lesson.icons) && "[@media(height<50rem)]:hidden")}
    >
      <div
        className="border-border @container/strip flex items-center gap-3 border-b pb-3"
        data-slot="orientation-strip"
      >
        <IdeaMiniMap current={index} ideas={ideas} />

        <div className="flex min-h-11 min-w-0 flex-col items-start justify-center gap-1.5">
          <Eyebrow>
            {t({
              description:
                "Above a lesson screen: which of the lesson map's ideas the screen teaches, such as 'Idea 2 of 4'.",
              message: "Idea {current} of {total}",
              values: { current: String(index + 1), total: String(ideas.length) },
            })}
          </Eyebrow>
          {idea.label && (
            <p className="text-foreground text-base leading-snug font-semibold wrap-break-word">
              {idea.label}
            </p>
          )}
        </div>

        {idea.icon && (
          <LessonIconImage
            className="ms-auto hidden size-11 shrink-0 @[16rem]/strip:block"
            icon={idea.icon}
            size={44}
          />
        )}
      </div>
    </PlayerContentFrame>
  );
}
