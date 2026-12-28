"use client";

import {
  rhythmHitSteps,
  rhythmStepMs,
  rhythmTapTimes,
} from "@zoonk/core/library/activities/templates/_utils/music";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { TryResult } from "../../lesson/feedback/try-result";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { ActivityBarAction } from "../_components/activity-bar-action";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ListenAction, ListenAgain } from "../_components/listen-action";
import { ShownResult } from "../_components/shown-result";
import { type ActivityRendererProps } from "../activity-renderer";
import { RhythmGrid } from "./rhythm-grid";
import { rhythmResults, worstHit } from "./rhythm-results";
import { RhythmTapPad } from "./rhythm-tap-pad";
import { useRhythmRun } from "./use-rhythm-run";
import { useSpaceToTap } from "./use-space-to-tap";

type RhythmTapperProps = ActivityRendererProps<"rhythmTapper">;

const NOTHING_TAPPED: ReturnType<typeof rhythmResults> = { extraTaps: 0, hits: [] };

function nothing() {
  return null;
}

/** What the taps did, in words: how many were on the beat, and the one furthest from it. */
function useTryWords({ extraTaps, hits }: ReturnType<typeof rhythmResults>) {
  const t = useExtracted();
  const onTime = hits.filter((hit) => hit.status === "onTime").length;
  const worst = worstHit(hits);
  const tap = String((worst?.index ?? 0) + 1);

  const lines = {
    early: t({
      description: "A tap is one beat the learner taps in a rhythm activity.",
      message: "Tap {tap} came early. Wait a little longer before it.",
      values: { tap },
    }),
    late: t({
      description: "A tap is one beat the learner taps in a rhythm activity.",
      message: "Tap {tap} came late. Go a little sooner.",
      values: { tap },
    }),
    missed: t({
      description: "A tap is one beat the learner taps in a rhythm activity.",
      message: "Tap {tap} was missed.",
      values: { tap },
    }),
    onTime: null,
  };

  // With every beat on time, what's wrong is a tap where there was none.
  const extra = t({
    description: "Rhythm result: the learner's taps on the screen that matched no beat",
    message: "{count, plural, one {# extra tap.} other {# extra taps.}}",
    values: { count: extraTaps },
  });

  return {
    line: worst ? lines[worst.hit.status] : extra,
    word: t({
      description: "A tap is one beat the learner taps in a rhythm activity.",
      message: "{onTime} of {total, plural, =0 {# taps} one {# tap} other {# taps}} on time.",
      values: { onTime: String(onTime), total: hits.length },
    }),
  };
}

/** The rhythm to hear, each of its hits lighting as it sounds. */
function ShownRhythm({ content: { fields }, labelId, shown }: RhythmTapperProps) {
  const t = useExtracted();
  const [hasHeard, setHasHeard] = useState(false);
  const run = useRhythmRun({ fields, onFinish: nothing });
  const isListening = run.phase === "listening";
  const isDone = (hasHeard || Boolean(shown?.isDone)) && !isListening;
  const listenAgain = () => void listen();

  async function listen() {
    await run.start("listen");
    setHasHeard(true);
  }

  return (
    <ActivityCanvas labelId={labelId}>
      <RhythmGrid
        pattern={fields.pattern}
        position={run.position}
        results={null}
        rounds={1}
        stepsPerBeat={fields.stepsPerBeat}
      />
      {isDone ? (
        <ShownResult
          onReplay={listenAgain}
          shown={shown}
          word={t({
            description: "How many times a rhythm is tapped, once the learner has heard it.",
            message: "{count, plural, one {# tap} other {# taps}}",
            values: { count: rhythmHitSteps(fields.pattern).length },
          })}
        />
      ) : (
        <ListenAction busy={isListening} onPress={listenAgain} />
      )}
    </ActivityCanvas>
  );
}

/**
 * A rhythm to tap over a click. A round starts from the bar, and when it ends each tap lands on the
 * grid where it was heard, so the learner sees which came early or late.
 */
function TappedRhythm({
  answer,
  content,
  labelId,
  missed = false,
  onAnswerChange,
  phase,
}: RhythmTapperProps) {
  const t = useExtracted();
  const { fields } = content;
  const isChecked = phase === "checked";
  const padRef = useRef<HTMLButtonElement>(null);
  const check = useCheckWhenAnswered(answer);

  const run = useRhythmRun({
    fields,
    onFinish: (taps) => {
      if (taps.length > 0) {
        onAnswerChange({ kind: "rhythm", tapTimesMs: taps });
        check();
      }
    },
  });

  const isRunning = run.phase === "countIn" || run.phase === "tapping";
  const isBusy = isRunning || run.phase === "listening";

  const results =
    !isBusy && answer?.kind === "rhythm"
      ? rhythmResults({
          beatMs: rhythmStepMs(fields) * fields.stepsPerBeat,
          deviceDelayMs: answer.deviceDelayMs,
          expectedMs: rhythmTapTimes(fields),
          tapsMs: answer.tapTimesMs,
          toleranceMs: fields.toleranceMs,
        })
      : null;

  const words = useTryWords(results ?? NOTHING_TAPPED);

  useSpaceToTap({ enabled: isRunning && !isChecked, onTap: run.tap });

  async function startTapping() {
    onAnswerChange(null);
    await run.start("tap");
    padRef.current?.focus();
  }

  return (
    <ActivityCanvas className="gap-4" labelId={labelId}>
      <RhythmGrid
        pattern={fields.pattern}
        position={run.position}
        results={results?.hits ?? null}
        rounds={fields.rounds}
        stepsPerBeat={fields.stepsPerBeat}
      />

      <RhythmTapPad
        isActive={isRunning && !isChecked}
        isCountingIn={run.phase === "countIn"}
        onTap={run.tap}
        ref={padRef}
      />

      {!isChecked && (
        <>
          {!isBusy && <ListenAgain onPress={() => void run.start("listen")} />}
          <ActivityBarAction disabled={isBusy} onPress={() => void startTapping()} plays>
            {t("Start tapping")}
          </ActivityBarAction>
        </>
      )}

      {missed && results && <TryResult line={words.line} word={words.word} />}

      <ActivityTextAlternative>
        {t(
          "A rhythm of {length} steps with a beat every {perBeat}. Tap on steps {hits}, over a click on every beat.",
          {
            hits: rhythmHitSteps(fields.pattern)
              .map((step) => String(step + 1))
              .join(", "),
            length: String(fields.pattern.length),
            perBeat: String(fields.stepsPerBeat),
          },
        )}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}

export function RhythmTapperActivity(props: RhythmTapperProps) {
  return props.preview ? <ShownRhythm {...props} /> : <TappedRhythm {...props} />;
}
