"use client";

import { type DuelDecision } from "@zoonk/core/checkpoints/checkpoint-contract";
import { TROPHY_TIERS, getTrophy } from "@zoonk/core/milestones/milestone-rules";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ChallengeMedal } from "@zoonk/ui/components/challenge-medal";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, SwordsIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { Readout } from "../_components/finish-readout";
import { StageObject, StageReadouts, StageTitle } from "../_components/stage";
import { type AnswerMark, AnswerMarks, StageBrainPower } from "../_components/stage-readouts";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useChallengeWinsLabel } from "../collection/use-challenge-wins-label";
import { LearnLink } from "../learn-link";
import { getEndingBeat, getShieldCracks } from "./duel-ending";
import { TricksterArt } from "./trickster-art";

/** `href` opens the fight again; null once the rematch was won. */
export type DuelRematch = { href: string | null; title: string };

export type DuelShowdownFacts = {
  answered: number;
  badge: boolean;
  /** What the learner earned: their answers' Brain Power plus the prize on a win. */
  brainPower: number;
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

function Rematch({ rematch }: { rematch: DuelRematch }) {
  if (!rematch.href) {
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

  return (
    <span className="flex basis-full justify-center" data-slot="duel-rematch">
      <LearnLink className={buttonVariants({ size: "sm", variant: "outline" })} href={rematch.href}>
        <SwordsIcon aria-hidden="true" data-icon="inline-start" />
        {rematch.title}
      </LearnLink>
    </span>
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

function Lost({ arrives, facts }: { arrives: boolean; facts: DuelShowdownFacts }) {
  const t = useExtracted();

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

      <StageTitle>
        {facts.correct > 0
          ? t({
              description:
                "The title after a quiz duel the learner didn't win: what they got right, said as something earned.",
              message: "{count, plural, one {# right answer} other {# right answers}}",
              values: { count: facts.correct },
            })
          : t("Not this time")}
      </StageTitle>

      <StageReadouts>
        {facts.brainPower > 0 && <StageBrainPower arrives={arrives} points={facts.brainPower} />}
        <p
          className="text-muted-foreground basis-full text-sm lg:text-base"
          data-slot="duel-pass-mark"
        >
          {t("{count, plural, one {# right to win} other {# right to win}}", {
            count: facts.passMark,
          })}
        </p>
        {facts.rematch && <Rematch rematch={facts.rematch} />}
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
  return facts.outcome === "won" ? (
    <Won arrives={arrives} buddy={buddy} facts={facts} />
  ) : (
    <Lost arrives={arrives} facts={facts} />
  );
}
