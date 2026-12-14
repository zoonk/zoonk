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
import { StageBrainPower } from "../_components/stage-readouts";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useChallengeWinsLabel } from "../collection/use-challenge-wins-label";
import { LearnLink } from "../learn-link";
import { useDuelDecisionLabel } from "./checkpoint-labels";
import { getEndingBeat, getShieldCracks } from "./duel-ending";
import { TricksterArt } from "./trickster-art";

/** `href` opens the fight again; null once the rematch was won. */
export type DuelRematch = { href: string | null; title: string };

export type DuelShowdownFacts = {
  answered: number;
  badge: boolean;
  /** What the learner earned: the sum of the answers and any win prize. */
  brainPower: number;
  correct: number;
  outcome: DuelDecision;
  passMark: number;
  prizeBrainPower?: number;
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
        className="text-muted-foreground flex items-center justify-center gap-1.5 text-sm lg:text-base"
        data-slot="duel-rematch"
      >
        <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
        {rematch.title}
      </p>
    );
  }

  return (
    <span className="flex justify-center" data-slot="duel-rematch">
      <LearnLink className={buttonVariants({ size: "sm", variant: "outline" })} href={rematch.href}>
        <SwordsIcon aria-hidden="true" data-icon="inline-start" />
        {rematch.title}
      </LearnLink>
    </span>
  );
}

export function DuelShowdown({
  arrives,
  buddy,
  facts,
}: {
  arrives: boolean;
  buddy: LearnBuddy | null;
  facts: DuelShowdownFacts;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const decision = useDuelDecisionLabel();
  const won = facts.outcome === "won";
  const { brainPower, prizeBrainPower } = facts;

  const gain = (points: number) =>
    t("{points} Brain Power", { points: format.number(points, { signDisplay: "always" }) });

  return (
    <>
      <StageObject className="gap-2">
        {won && (
          <BuddyArt
            buddy={buddy}
            className={BUDDY_CLASS}
            expression="happy"
            fit="ink"
            reaction={arrives ? { act: "cheer", delayMs: BEAT_MS * 2 } : undefined}
          />
        )}
        <TricksterArt
          size="stage"
          className={
            won
              ? "size-[min(41cqw,8rem)] lg:size-40 [@media(height<36em)]:size-22"
              : "size-[min(80cqw,14rem)] lg:size-64 [@media(height<36em)]:size-28"
          }
          cracks={won ? 2 : getShieldCracks({ broken: facts.correct, segments: facts.passMark })}
          outcome={facts.outcome}
          reaction={arrives ? { act: getEndingBeat(won).act } : undefined}
        />
      </StageObject>
      <StageTitle>{decision(facts.outcome)}</StageTitle>
      <div className="row-start-5 flex w-full flex-col items-center gap-4 self-start">
        <StageReadouts>
          {brainPower > 0 && <StageBrainPower arrives={arrives} points={brainPower} />}
          <Readout
            label={t("{count, plural, one {# right to win} other {# right to win}}", {
              count: facts.passMark,
            })}
            size="stage"
          >
            <span className="sr-only">
              {t("{correct} of {total} right", {
                correct: format.number(facts.correct),
                total: format.number(facts.answered),
              })}
            </span>
            <span aria-hidden="true" data-slot="duel-pass-mark">
              {`${format.number(facts.correct)}/${format.number(facts.answered)}`}
            </span>
          </Readout>
          {facts.badge && <ChallengeWins arrives={arrives} wins={facts.wins} />}
        </StageReadouts>
        {prizeBrainPower !== undefined && prizeBrainPower > 0 && (
          <p
            className="text-muted-foreground flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm tabular-nums lg:text-base"
            data-slot="duel-earnings"
          >
            <span>
              {t("Win bonus")} <strong className="text-brain-text">{gain(prizeBrainPower)}</strong>
            </span>
            <span>
              {t("Answers")}{" "}
              <strong className="text-brain-text">{gain(brainPower - prizeBrainPower)}</strong>
            </span>
          </p>
        )}
        {!won && facts.rematch && <Rematch rematch={facts.rematch} />}
      </div>
    </>
  );
}
