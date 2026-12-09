"use client";

import { type DuelDecision } from "@zoonk/core/checkpoints/checkpoint-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { CheckIcon, RotateCcwIcon, SearchCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Readout } from "../_components/finish-readout";
import { StageObject, StageReadouts, StageTitle } from "../_components/stage";
import { type AnswerMark, AnswerMarks, StageBrainPower } from "../_components/stage-readouts";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { LearnLink } from "../learn-link";
import { getEndingBeat, getShieldCracks } from "./duel-ending";
import { TricksterArt } from "./trickster-art";
import { TricksterShieldPlates } from "./trickster-shield";

/** `href` opens the fight again; null once the rematch was won. */
export type DuelRematch = { href: string | null; title: string };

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
        <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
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
        <Readout
          label={t("{count, plural, one {# right to win} other {# right to win}}", {
            count: facts.passMark,
          })}
          size="stage"
        >
          <TricksterShieldPlates
            broken={facts.correct}
            className="w-36"
            segments={facts.passMark}
            size="band"
          />
        </Readout>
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
