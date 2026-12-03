"use client";

import { type DuelDecision } from "@zoonk/core/checkpoints/checkpoint-contract";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { CheckIcon, RotateCcwIcon, SearchCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Readout } from "../_components/finish-readout";
import { StageObject, StageReadouts, StageTitle } from "../_components/stage";
import { StageBrainPower } from "../_components/stage-readouts";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { getEndingBeat, getShieldCracks } from "./duel-ending";
import { TricksterArt } from "./trickster-art";
import { TricksterShieldPlates } from "./trickster-shield";

export type DuelRematch = { passed: boolean; title: string };

export type DuelShowdownFacts = {
  answered: number;
  badge: boolean;
  /** What the learner earned: the prize on a win, their own answers' Brain Power on a loss. */
  brainPower: number;
  correct: number;
  outcome: DuelDecision;
  passMark: number;
  rematch: DuelRematch | null;
};

const BUDDY_CLASS =
  "[--buddy-height:--spacing(24)] lg:[--buddy-height:--spacing(28)] [@media(height<36em)]:[--buddy-height:--spacing(14)]";

/** Beside two other readouts on a phone the plates are narrower, so the row holds. */
function Shield({ broken, label, segments }: { broken: number; label: string; segments: number }) {
  return (
    <Readout label={label} size="stage">
      <TricksterShieldPlates
        aria-hidden="true"
        broken={broken}
        className="w-36 max-lg:in-[[data-slot=stage-readouts]:has(>:nth-child(3))]:w-24"
        segments={segments}
        size="band"
      />
    </Readout>
  );
}

function Badge() {
  const t = useExtracted();

  return (
    <Readout
      label={t({
        description: "A badge for catching the Trickster's traps.",
        message: "Trap hunter badge",
      })}
      size="stage"
    >
      <span className="bg-warning/25 text-warning-text flex size-11 items-center justify-center rounded-full">
        <SearchCheckIcon aria-hidden="true" className="size-5" />
      </span>
    </Readout>
  );
}

function Rematch({ rematch }: { rematch: DuelRematch }) {
  return (
    <p
      className="text-muted-foreground flex basis-full items-center justify-center gap-1.5 text-sm lg:text-base"
      data-slot="duel-rematch"
    >
      {rematch.passed ? (
        <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
      ) : (
        <RotateCcwIcon aria-hidden="true" className="size-4 shrink-0" />
      )}
      {rematch.title}
    </p>
  );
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
          <MeterParts
            as="span"
            className="h-5 w-36 max-w-full gap-1 max-lg:in-[[data-slot=stage-readouts]:has(>:nth-child(3))]:w-24 [@media(height<36em)]:h-3"
            data-slot="duel-answer-cells"
          >
            {Array.from({ length: facts.answered }, (_, index) => (
              <MeterPart
                as="span"
                className="data-[right=true]:bg-success min-w-0"
                data-right={index < facts.correct}
                key={index}
              />
            ))}
          </MeterParts>
        </Readout>
        {facts.badge && <Badge />}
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

      <StageTitle>{t("Not this time")}</StageTitle>

      <StageReadouts>
        {facts.brainPower > 0 && <StageBrainPower arrives={arrives} points={facts.brainPower} />}
        <Shield
          broken={facts.correct}
          label={t({
            description:
              "Under the shield of a lost quiz duel: the right answers the learner gave, of the number needed to win.",
            message:
              "{correct, plural, =0 {# of {passMark} to win} one {# of {passMark} to win} other {# of {passMark} to win}}",
            values: { correct: facts.correct, passMark: String(facts.passMark) },
          })}
          segments={facts.passMark}
        />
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
