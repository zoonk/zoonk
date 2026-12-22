"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useEffect, useEffectEvent, useState } from "react";
import { scheduleClick } from "../../activities/_utils/activity-audio";
import { rhythmResults } from "../../activities/rhythm-tapper/rhythm-results";
import { COPY } from "./copy";
import { LevelBar } from "./level-bar";
import { type ListeningSession } from "./listening-session";
import { type TestResult } from "./test-result";
import { useHeard } from "./use-heard";

const BEAT_SECONDS = 0.7;
const COUNT_IN = 4;
const BEATS = 8;
const LEAD_SECONDS = 0.6;
const TOLERANCE_MS = 90;
const MS = 1000;
const ALL = Array.from({ length: COUNT_IN + BEATS }, (_, beat) => beat);

/** `firstBeat` counts seconds of microphone input, the clock the claps are timed on. */
type Run = { firstBeat: number; starts: readonly number[] };

function summarize({ firstBeat, starts }: Run): TestResult {
  const expected = ALL.slice(COUNT_IN).map((beat) => (firstBeat + beat * BEAT_SECONDS) * MS);

  const { extraTaps, hits } = rhythmResults({
    beatMs: BEAT_SECONDS * MS,
    expectedMs: expected,
    tapsMs: starts.map((at) => at * MS),
    toleranceMs: TOLERANCE_MS,
  });

  const onTime = hits.filter((hit) => hit.status === "onTime").length;

  return {
    asked: `${BEATS} claps`,
    askedAt: firstBeat,
    heard: `${hits.map((hit) => hit.offsetMs ?? "missed").join(", ")} ms, ${extraTaps} extra`,
    isGood: onTime === BEATS && extraTaps === 0,
    levelDb: null,
    seconds: null,
    tries: starts.length,
  };
}

function Dots({ beat }: { beat: number }) {
  return (
    <div aria-hidden="true" className="grid grid-cols-4 gap-4 self-center">
      {ALL.map((index) => (
        <span
          className={cn(
            "size-12 rounded-full border-2",
            index < COUNT_IN && "border-dashed",
            index <= beat && (index < COUNT_IN ? "bg-surface-3" : "bg-foreground"),
          )}
          key={index}
        />
      ))}
    </div>
  );
}

export function ClapStep({
  onDone,
  session,
}: {
  onDone: (results: TestResult[]) => void;
  session: ListeningSession;
}) {
  const [run, setRun] = useState<Run | null>(null);
  const [seconds, setSeconds] = useState(0);
  const beat = run ? Math.floor((seconds - run.firstBeat) / BEAT_SECONDS) : -1;
  const isOver = beat >= ALL.length;

  const start = () => {
    const { context, listener } = session;
    const first = context.currentTime + LEAD_SECONDS;

    ALL.slice(0, COUNT_IN).forEach((index) =>
      scheduleClick({ context, kind: "beat", time: first + index * BEAT_SECONDS }),
    );

    listener.setTarget({ kind: "rhythm" });
    listener.pause();
    setRun({ firstBeat: listener.reading().seconds + LEAD_SECONDS, starts: [] });
  };

  useHeard(session, (heard) => {
    setSeconds(heard.seconds);

    if (run && heard.seconds > run.firstBeat + (COUNT_IN - 1 / 2) * BEAT_SECONDS) {
      const starts = heard.events.filter((event) => event.kind === "start");

      if (starts.length > 0) {
        setRun({ ...run, starts: [...run.starts, ...starts.map((event) => event.at)] });
      }
    }
  });

  const isClapping = beat >= COUNT_IN - 1;

  useEffect(() => {
    if (isClapping) {
      session.listener.resume();
    }
  }, [isClapping, session]);

  const finish = useEffectEvent(() => run && onDone([summarize(run)]));

  useEffect(() => {
    if (isOver) {
      finish();
    }
  }, [isOver]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-balance">{COPY.clap}</h1>
      <p className="text-muted-foreground">{COPY.clapHint}</p>
      <Dots beat={beat} />
      <LevelBar session={session} />
      <Button disabled={run !== null} onClick={start} size="xl">
        {COPY.start}
      </Button>
    </div>
  );
}
