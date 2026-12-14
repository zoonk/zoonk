"use client";

import { STAGGER_MS } from "@zoonk/ui/lib/motion";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StageLabel, StageObject, StageTitle } from "../../_components/stage";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { useMissionName } from "../../missions/mission-copy";
import { MissionMark } from "../../missions/mission-mark";
import { type StoryBeat } from "./story-beats";

export function MissionsBeat({
  arrives,
  beat,
  buddy,
}: {
  arrives: boolean;
  beat: Extract<StoryBeat, { kind: "missions" }>;
  buddy: LearnBuddy | null;
}) {
  const t = useExtracted();
  const name = useMissionName(buddy);
  const done = beat.offered.filter((mission) => mission.status === "done");

  return (
    <>
      <StageObject className="h-auto pt-6 lg:h-auto">
        <ul aria-label={t("Today")} className="flex w-full max-w-sm flex-col gap-3 text-start">
          {beat.offered.map((mission, index) => {
            const completed = mission.status === "done";
            const isNew = completed && beat.completed.includes(mission.kind);
            const Status = completed ? CheckIcon : CircleIcon;

            return (
              <li
                className={cn(
                  "flex items-center gap-3 @max-[18rem]/stage:gap-1.5",
                  isNew && "font-semibold",
                )}
                data-new={isNew || undefined}
                data-slot="story-mission"
                data-state={mission.status}
                key={mission.kind}
              >
                <span
                  aria-hidden="true"
                  className="bg-surface-2 flex size-11 shrink-0 items-center justify-center rounded-full @max-[18rem]/stage:size-7 [&_svg]:size-5"
                >
                  <MissionMark buddy={buddy} done={false} kind={mission.kind} />
                </span>
                <span className="min-w-0 flex-1 wrap-anywhere">{name(mission)}</span>
                <Status
                  aria-hidden="true"
                  className={cn(
                    "size-6 shrink-0 rounded-full @max-[18rem]/stage:size-5",
                    completed ? "bg-brain text-background p-1" : "text-muted-foreground",
                    isNew && arrives && "animate-settle",
                  )}
                  style={
                    isNew && arrives ? { animationDelay: `${index * STAGGER_MS}ms` } : undefined
                  }
                />
                <span className="sr-only">{completed ? t(", done") : t("Not done")}</span>
              </li>
            );
          })}
        </ul>
      </StageObject>
      <StageTitle>
        {t("{count, plural, one {Mission done} other {# missions done}}", {
          count: beat.completed.length,
        })}
      </StageTitle>
      <StageLabel>
        {t("Today")}
        {" · "}
        {t("{done, number} of {total, number} missions done", {
          done: done.length,
          total: beat.offered.length,
        })}
      </StageLabel>
    </>
  );
}
