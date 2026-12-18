"use client";

import { type DuelDecision } from "@zoonk/core/checkpoints/checkpoint-contract";
import { TROPHY_TIERS, getTrophy } from "@zoonk/core/milestones/milestone-rules";
import { ChallengeMedal } from "@zoonk/ui/components/challenge-medal";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { Readout } from "../_components/finish-readout";
import { StageObject, StageReadouts, StageTitle } from "../_components/stage";
import { type AnswerMark, AnswerMarks, StageBrainPower } from "../_components/stage-readouts";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useChallengeWinsLabel } from "../collection/use-challenge-wins-label";
import { PathStageComplete, type WonPathStage } from "../session/story/story-stage-won";
import { getEndingBeat, getShieldCracks } from "./duel-ending";
import { TricksterArt } from "./trickster-art";

/** `href` opens the fight again, null once the rematch was won; `later` is where putting it off goes. */
export type DuelRematch = { href: string | null; later: string; title: string };

export type DuelShowdownFacts = {
  answered: number;
  badge: boolean;
  /** What the learner earned: their answers' Brain Power plus the prize on a win. */
  brainPower: number;
  /** The stage this win completed. */
  completes?: WonPathStage | null;
  correct: number;
  outcome: DuelDecision;
  passMark: number;
  rematch: DuelRematch | null;
  /** The challenges won once this win counted; absent from a story told before they were counted. */
  wins?: number;
};

const BUDDY_CLASS =
  "[--buddy-height:min(41cqw,8rem)] lg:[--buddy-height:--spacing(40)] [@media(height<36em)]:[--buddy-height:--spacing(22)]";

/** A win that reaches a new rim, which lands as this readout's beat. */
function reachesRim(wins: number): boolean {
  return TROPHY_TIERS.some(({ at }) => at > 1 && at === wins);
}

/** The Challenge wins medal at the tier this win reached, with the count it reached. */
function ChallengeWins({ arrives, wins }: { arrives: boolean; wins: number | undefined }) {
  const format = useFormatter();
  const label = useChallengeWinsLabel();
  const trophy = getTrophy(wins ?? 1);
  const lands = arrives && wins !== undefined && reachesRim(wins);

  return (
    <Readout label={label} size="stage">
      <span className="flex items-center gap-2.5">
        <span
          className={cn("flex", lands && "animate-settle [--settle-from:0.6]")}
          style={lands ? { animationDelay: `${BEAT_MS * 2}ms` } : undefined}
        >
          <ChallengeMedal className="size-11 lg:size-14" tier={trophy?.tier ?? "bronze"} />
        </span>
        {wins !== undefined && format.number(wins)}
      </span>
    </Readout>
  );
}

function RematchWon({ rematch }: { rematch: DuelRematch }) {
  return (
    <p
      className="text-muted-foreground flex basis-full items-center justify-center gap-1.5 text-sm lg:text-base"
      data-slot="duel-rematch"
    >
      <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
      {rematch.title}
    </p>
  );
}

/** The duel's answers as a task's end draws them, right ones first: it has no order to show. */
function getAnswerMarks({ answered, correct }: DuelShowdownFacts): AnswerMark[] {
  return Array.from({ length: answered }, (_, index) => (index < correct ? "right" : "wrong"));
}

function Won({
  arrives,
  buddy,
  facts,
}: {
  arrives: boolean;
  buddy: LearnBuddy | null;
  facts: DuelShowdownFacts;
}) {
  const t = useExtracted();

  return (
    <>
      <StageObject className="gap-1">
        <BuddyArt
          buddy={buddy}
          className={BUDDY_CLASS}
          expression="happy"
          fit="ink"
          reaction={arrives ? { act: "cheer", delayMs: BEAT_MS * 2 } : undefined}
        />
        <TricksterArt
          size="stage"
          className="size-[min(41cqw,8rem)] lg:size-40 [@media(height<36em)]:size-22"
          cracks={2}
          outcome="won"
          reaction={arrives ? { act: getEndingBeat(true).act } : undefined}
        />
      </StageObject>

      <StageTitle>{t("You beat the Trickster!")}</StageTitle>

      <StageReadouts>
        {facts.brainPower > 0 && <StageBrainPower arrives={arrives} points={facts.brainPower} />}
        <Readout
          label={t(
            "{correct, plural, =0 {# of {total} right} one {# of {total} right} other {# of {total} right}}",
            { correct: facts.correct, total: String(facts.answered) },
          )}
          size="stage"
        >
          <AnswerMarks arrives={arrives} delayMs={BEAT_MS} marks={getAnswerMarks(facts)} />
        </Readout>
        {facts.badge && <ChallengeWins arrives={arrives} wins={facts.wins} />}
      </StageReadouts>
    </>
  );
}

/** The stage he ended, won: he's the one beaten on it, and what comes after is under him. */
function WonPathStageEnd({ arrives, stage }: { arrives: boolean; stage: WonPathStage }) {
  return (
    <PathStageComplete arrives={arrives} stage={stage}>
      <TricksterArt
        cracks={2}
        outcome="won"
        reaction={arrives ? { act: getEndingBeat(true).act } : undefined}
        size="stage"
      />
    </PathStageComplete>
  );
}

function Lost({ arrives, facts }: { arrives: boolean; facts: DuelShowdownFacts }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <>
      <StageObject>
        <TricksterArt
          size="stage"
          cracks={getShieldCracks({ broken: facts.correct, segments: facts.passMark })}
          outcome="lost"
          reaction={arrives ? { act: getEndingBeat(false).act } : undefined}
        />
      </StageObject>

      <StageTitle>{t("The Trickster won this one")}</StageTitle>

      <StageReadouts>
        <Readout
          label={t({
            description:
              "Under a number, after a quiz duel the learner didn't win: how many answers they got right, such as “4” over “right”.",
            message: "{count, plural, one {right} other {right}}",
            values: { count: facts.correct },
          })}
          size="stage"
        >
          {format.number(facts.correct)}
        </Readout>
        <Readout
          label={t({
            description:
              "Under a number, beside how many the learner got right: how many right answers win the quiz duel, such as “5” over “to win”.",
            message: "to win",
          })}
          size="stage"
        >
          {format.number(facts.passMark)}
        </Readout>
        {facts.rematch && !facts.rematch.href && <RematchWon rematch={facts.rematch} />}
      </StageReadouts>
    </>
  );
}

/** `arrives` plays the ending once, for the press that opened it; a screen read back later is still. */
export function DuelShowdown({
  arrives,
  buddy,
  facts,
}: {
  arrives: boolean;
  buddy: LearnBuddy | null;
  facts: DuelShowdownFacts;
}) {
  if (facts.outcome === "lost") {
    return <Lost arrives={arrives} facts={facts} />;
  }

  return facts.completes ? (
    <WonPathStageEnd arrives={arrives} stage={facts.completes} />
  ) : (
    <Won arrives={arrives} buddy={buddy} facts={facts} />
  );
}
