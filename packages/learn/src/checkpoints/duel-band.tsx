"use client";

import { type DuelDecision } from "@zoonk/core/checkpoints/checkpoint-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import {
  VerdictBar,
  VerdictBarHeader,
  VerdictBarStreak,
  VerdictBarVerdict,
  VerdictBarWord,
} from "../_components/verdict-bar";
import { getAnswerBeat, getShieldCracks } from "./duel-ending";
import { TricksterArt } from "./trickster-art";
import { TricksterShieldPlates, TricksterShieldRings } from "./trickster-shield";
import { useDuelCount, useIsDuel } from "./use-duel-count";

const STREAK_FROM = 2;

/** The answer that decided the fight says how, in the shield's words. */
export function DuelDecisionLine({ decision }: { decision: DuelDecision }) {
  const t = useExtracted();

  return decision === "won"
    ? t({
        description:
          "In a quiz duel against a character called the Trickster: the learner's last right answer just broke his shield, so the learner won.",
        message: "Shield broken",
      })
    : t({
        description:
          "In a quiz duel against a character called the Trickster: the learner ran out of misses before breaking his shield, so he won.",
        message: "His shield held",
      });
}

/**
 * How far the fight is from its end, as one number that counts down. The answer that decides it
 * says so instead, and the ending itself plays on the showdown.
 */
function DuelCount({ isCorrect }: { isCorrect: boolean }) {
  const t = useExtracted();
  const { broken, chances, decision, misses, plates } = useDuelCount();

  if (decision) {
    return (
      <p className="text-xl leading-7 font-semibold tracking-[-0.02em]" data-slot="duel-count">
        <DuelDecisionLine decision={decision} />
      </p>
    );
  }

  return (
    <p data-slot="duel-count">
      <BigQuantity className="text-3xl leading-8 [@media(height<36em)]:text-xl">
        {isCorrect
          ? t("{count, plural, one {# more to win} other {# more to win}}", {
              count: plates - broken,
            })
          : t({
              description:
                "In a quiz duel against a character called the Trickster (he): how many more wrong answers from the learner make him win. Keep the number first.",
              message: "{count, plural, one {# more and he wins} other {# more and he wins}}",
              values: { count: chances - misses },
            })}
      </BigQuantity>
    </p>
  );
}

/**
 * A duel's answer as a beat of the fight, in the bar: he takes the hit or blocks it beside the
 * score it changed. No "Correct" or "Not quite", and never the right answer, which waits for the
 * end. On a computer he reacts in the side panel, beside the same score, so the band is its words.
 */
function BattleBand({ isCorrect }: { isCorrect: boolean }) {
  const t = useExtracted();
  const { beat, broken, chances, misses, plates, streak } = useDuelCount();

  return (
    <VerdictBar tone={isCorrect ? "right" : "wrong"}>
      <div className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className="with-aside:hidden flex size-32 shrink-0 items-center justify-center [@media(height<36em)]:size-16"
          data-slot="duel-band-trickster"
        >
          <TricksterArt
            className="size-32 sm:size-32 [@media(height<36em)]:size-16"
            cracks={getShieldCracks({ broken, segments: plates })}
            reaction={{ act: getAnswerBeat(isCorrect).act }}
          />
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-3 [@media(height<36em)]:gap-1.5">
          <div className="flex min-h-5 items-center gap-2">
            <VerdictBarWord>
              {isCorrect
                ? t({
                    description:
                      "In a quiz duel against a character called the Trickster: the learner's right answer hit his shield. One short word, as in a game.",
                    message: "Hit!",
                  })
                : t({
                    description:
                      "In a quiz duel against a character called the Trickster: the learner's answer was wrong, so his shield blocked it. One short word, as in a game.",
                    message: "Blocked",
                  })}
            </VerdictBarWord>
            {isCorrect && streak >= STREAK_FROM && <VerdictBarStreak count={streak} />}
          </div>

          {isCorrect ? (
            <TricksterShieldPlates
              aria-hidden="true"
              beat={beat}
              broken={broken}
              className="with-aside:hidden"
              segments={plates}
              size="band"
            />
          ) : (
            <TricksterShieldRings
              aria-hidden="true"
              beat={beat}
              chances={chances}
              className="with-aside:hidden"
              misses={misses}
              size="band"
            />
          )}

          <DuelCount isCorrect={isCorrect} />
        </div>
      </div>
    </VerdictBar>
  );
}

/** The bar's band once an answer is checked: a beat of the fight, or a plain verdict where there's no duel. */
export function DuelBand({ isCorrect }: { isCorrect: boolean }) {
  const isDuel = useIsDuel();

  if (isDuel) {
    return <BattleBand isCorrect={isCorrect} />;
  }

  return (
    <VerdictBar tone={isCorrect ? "right" : "wrong"}>
      <VerdictBarHeader>
        <VerdictBarVerdict verdict={isCorrect ? "correct" : "incorrect"} />
      </VerdictBarHeader>
    </VerdictBar>
  );
}
