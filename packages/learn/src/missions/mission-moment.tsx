"use client";

import { type Mission } from "@zoonk/core/sessions/missions";
import { useCelebration } from "@zoonk/ui/hooks/use-celebration";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { MissionTrack } from "./mission-track";

/**
 * Says the missions moved, with the day's as a track; the list itself stays on Today and the buddy's
 * page, where each mission opens.
 */
export function MissionMoment({
  completed,
  missions,
}: {
  completed: readonly Mission["kind"][];
  missions: readonly Mission[];
}) {
  const t = useExtracted();
  const titleId = useId();
  const celebrate = useCelebration();

  const justDone = missions.filter(
    (mission) => mission.status === "done" && completed.includes(mission.kind),
  );

  if (justDone.length === 0) {
    return null;
  }

  const done = missions.filter((mission) => mission.status === "done").length;

  // The track fills each mission this work completed from the step before it.
  const from = missions.map((mission) =>
    justDone.includes(mission) ? { ...mission, done: Math.max(0, mission.total - 1) } : mission,
  );

  return (
    <section
      aria-labelledby={titleId}
      className="border-brain/25 bg-brain/5 dark:bg-brain/10 contrast-more:bg-card flex w-full flex-col rounded-xl border p-4"
      data-slot="mission-moment"
    >
      <div role="status">
        <h3 className="text-lg leading-tight font-semibold text-balance" id={titleId}>
          {t("{count, plural, one {Mission done!} other {# missions done!}}", {
            count: justDone.length,
          })}
        </h3>
      </div>

      <MissionTrack
        className="mt-4"
        delayMs={BEAT_MS}
        from={celebrate ? from : undefined}
        label={t("{done, number} of {total, number} missions done", {
          done,
          total: missions.length,
        })}
        missions={missions}
      />
    </section>
  );
}
