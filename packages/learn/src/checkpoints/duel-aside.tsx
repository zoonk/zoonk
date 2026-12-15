"use client";

import { type ActorHandle, type TricksterActName } from "@zoonk/ui/components/trickster-actor";
import { BrainIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useEffect, useRef } from "react";
import { StepRow, StepRows } from "../_components/step-card";
import { TaskMeta } from "../_components/task-meta";
import { type TaskFrameAside } from "../shell/task-frame";
import { useCheckpointScreen } from "./checkpoint-context";
import { useChallengeName } from "./checkpoint-labels";
import { getAnswerBeat, getShieldCracks } from "./duel-ending";
import { TricksterArt } from "./trickster-art";
import { TricksterShieldPlates, TricksterShieldRings } from "./trickster-shield";
import { useDuelCount, useDuelQuestions, useIsDuel } from "./use-duel-count";

function useAsideReactions() {
  const { duel } = useCheckpointScreen();
  const trickster = useRef<ActorHandle<TricksterActName>>(null);
  const reactedTo = useRef<string | null>(null);
  const { feedback } = duel.state;

  useEffect(() => {
    if (feedback && reactedTo.current !== feedback.itemId) {
      reactedTo.current = feedback.itemId;
      void trickster.current?.play(getAnswerBeat(feedback.isCorrect).act);
    }
  }, [feedback]);

  return trickster;
}

function PrizeRow() {
  const t = useExtracted();
  const { checkpoint } = useCheckpointScreen();
  const isDuel = useIsDuel();
  const points = useFormatter().number(checkpoint.reward.brainPower);

  return (
    <StepRows>
      <StepRow>
        <BrainIcon aria-hidden="true" />
        <span className="min-w-0 flex-1 font-medium">
          {isDuel
            ? t({
                description:
                  "Heading of a reward row: the Brain Power that winning this challenge earns. Not something still to win.",
                message: "Winning",
              })
            : t({
                description:
                  "Heading of a reward row: the Brain Power that finishing this challenge earns. Not something still to finish.",
                message: "Finishing",
              })}
        </span>
        <span className="text-brain-text shrink-0 font-mono text-xs tabular-nums">
          {t("+{points}", { points })}
        </span>
      </StepRow>
    </StepRows>
  );
}

function TricksterPanel() {
  const t = useExtracted();
  const { question, score, total } = useDuelQuestions();
  const { beat, broken, chances, decision, misses, plates } = useDuelCount();
  const trickster = useAsideReactions();

  return (
    <>
      <div className="flex flex-col gap-4">
        <TricksterArt
          className="size-40 sm:size-40"
          cracks={getShieldCracks({ broken, segments: plates })}
          key={question?.itemId}
          outcome={decision ?? undefined}
          ref={decision ? undefined : trickster}
        />

        <section className="flex flex-col gap-3">
          <h3 className="sr-only">{t("The Trickster's shield")}</h3>
          <TricksterShieldPlates beat={beat} broken={broken} segments={plates} size="band" />
          <TricksterShieldRings beat={beat} chances={chances} misses={misses} size="band" />

          <TaskMeta
            facts={[
              decision === "won" && t("You won"),
              decision === "lost" &&
                t({
                  description:
                    "Said when the learner lost a quiz duel to a character called the Trickster. Don't give the Trickster a gender where your language can avoid it.",
                  message: "The Trickster won",
                }),
              !decision &&
                t({
                  description: "Right answers the learner still needs to beat the Trickster.",
                  message: "{count, plural, one {# more to win} other {# more to win}}",
                  values: { count: plates - broken },
                }),
              !decision &&
                t(
                  "{count, plural, =0 {No questions left} one {# question left} other {# questions left}}",
                  { count: total - score.answered },
                ),
            ]}
          />
        </section>
      </div>

      {decision !== "lost" && <PrizeRow />}
    </>
  );
}

export function useDuelAside(): TaskFrameAside {
  const t = useExtracted();
  const { checkpoint } = useCheckpointScreen();
  const name = useChallengeName(checkpoint);
  const isDuel = useIsDuel();

  return {
    children: isDuel ? <TricksterPanel /> : <PrizeRow />,
    label: name,
    meta: isDuel
      ? t("{count, plural, one {# right to win} other {# right to win}}", {
          count: checkpoint.passMark,
        })
      : null,
    title: name,
  };
}
