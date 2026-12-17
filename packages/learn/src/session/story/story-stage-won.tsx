"use client";

import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { useExtracted } from "next-intl";
import { StageObject, StageReadouts, StageTitle } from "../../_components/stage";
import { StageBrainPower } from "../../_components/stage-readouts";
import { Surface } from "../../_components/surface";
import { BuddyArt } from "../../buddies/buddy-art";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { usePathStageName } from "../../journey/path-stage-row";
import { STORY_BUDDY_CLASS } from "./story-done";
import { LessonsDone } from "./story-set-done";

export type WonPathStage = NonNullable<
  Extract<CompletionStory["beats"][number], { kind: "duelOutcome" }>["completes"]
>;

/** The stage that comes next: its number, its first chapter and how long it is. */
function NextPathStage({ next }: { next: NonNullable<WonPathStage["next"]> }) {
  const t = useExtracted();
  const stageName = usePathStageName();

  return (
    <Surface className="flex items-center gap-3 p-4 text-start" data-slot="next-path-stage">
      <span
        aria-hidden="true"
        className="bg-foreground text-background flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg px-1.5 text-sm font-semibold tabular-nums"
      >
        {next.number}
      </span>
      <span className="sr-only">{stageName(next.number)}</span>
      <span className="min-w-0 flex-1 text-sm font-semibold text-balance">{next.title}</span>
      <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
        {t("{count, plural, one {# lesson} other {# lessons}}", { count: next.lessons })}
      </span>
    </Surface>
  );
}

/** A stage of the plan completed, under whoever is there for it: the beaten Trickster or the buddy. */
export function PathStageComplete({
  arrives,
  children,
  stage,
}: {
  arrives: boolean;
  children: React.ReactNode;
  stage: WonPathStage;
}) {
  const t = useExtracted();

  return (
    <>
      <StageObject>{children}</StageObject>
      <StageTitle>
        {t({
          description:
            "The learner finished one of the numbered parts of their plan, each about ten lessons long.",
          message: "Stage {number, number} complete",
          values: { number: stage.number },
        })}
      </StageTitle>
      <div className="row-start-5 flex w-full flex-col gap-8 self-start [@media(height<36em)]:gap-4">
        <StageReadouts>
          {stage.lessonsDone > 0 && <LessonsDone count={stage.lessonsDone} />}
          {stage.brainPower > 0 && <StageBrainPower arrives={arrives} points={stage.brainPower} />}
        </StageReadouts>
        {stage.next && <NextPathStage next={stage.next} />}
      </div>
    </>
  );
}

/** A stage completed by a practice, a call or its last lesson; a fight's win has its own showdown. */
export function StageWonScreen({
  arrives,
  beat,
  buddy,
}: {
  arrives: boolean;
  beat: WonPathStage;
  buddy: LearnBuddy | null;
}) {
  return (
    <PathStageComplete arrives={arrives} stage={beat}>
      <BuddyArt
        buddy={buddy}
        className={STORY_BUDDY_CLASS}
        expression="happy"
        fit="ink"
        reaction={arrives ? { act: "cheer", delayMs: 0 } : undefined}
      />
    </PathStageComplete>
  );
}
