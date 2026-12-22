"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { type ListenerEvent } from "../listener";
import { COPY } from "./copy";
import { LevelBar } from "./level-bar";
import { type ListeningSession } from "./listening-session";
import { SPEAKER_ITEMS, type SpeakerAnswer, createSpeakerRun } from "./speaker-run";
import { type TestResult } from "./test-result";
import { useHeard } from "./use-heard";
import { useNames } from "./use-names";

function useSpeakerResult() {
  const { noteName, pitchNames } = useNames();

  function heardWords(answer: Exclude<ListenerEvent, { kind: "start" }>): string {
    if (answer.kind === "note") {
      return `${noteName(answer.midi)} ${answer.match}`;
    }

    return answer.isRight
      ? "right"
      : `missing ${pitchNames(answer.missing) || "nothing"}, extra ${pitchNames(answer.foreign) || "nothing"}`;
  }

  return ({ answers, isExpected, item, starts }: SpeakerAnswer): TestResult => {
    const [first] = answers;

    return {
      asked: `${item.sound} (should be ${item.truth})`,
      askedAt: starts[0] ?? 0,
      heard: item.beats
        ? `${starts.length} hits`
        : answers.map((answer) => heardWords(answer)).join(" → ") || "no answer",
      isGood: isExpected,
      levelDb: null,
      seconds: first ? first.heardAt - first.at : null,
      tries: answers.length,
    };
  };
}

export function SpeakerStep({
  onDone,
  session,
}: {
  onDone: (results: TestResult[]) => void;
  session: ListeningSession;
}) {
  const toResult = useSpeakerResult();
  const run = useMemo(() => createSpeakerRun(session.listener), [session]);
  const [place, setPlace] = useState({ good: 0, index: -1, isOver: false, isStarted: false });
  const [results, setResults] = useState<TestResult[]>([]);

  useHeard(session, ({ events, seconds }) => {
    const { answers, index, isOver, isStarted } = run.follow(events, seconds);

    if (index !== place.index || isStarted !== place.isStarted) {
      const good = answers.filter((answer) => answer.isExpected).length;
      setPlace({ good, index, isOver, isStarted });
      setResults(answers.map((answer) => toResult(answer)));
    }
  });

  const finish = useEffectEvent(() => onDone(results));

  useEffect(() => {
    if (place.isOver) {
      finish();
    }
  }, [place.isOver]);

  const done = Math.max(0, place.index);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-balance">
        {place.isStarted ? (SPEAKER_ITEMS[place.index]?.sound ?? COPY.listening) : COPY.waiting}
      </h1>
      <p className="text-muted-foreground">
        {place.isStarted ? `${place.good} / ${done}` : COPY.laptopHint}
      </p>
      <LevelBar session={session} />
    </div>
  );
}
