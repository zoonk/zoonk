"use client";

import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import {
  type MicrophoneProblem,
  getMicrophoneProblem,
} from "@zoonk/learn/speech/use-voice-recorder";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { type InstrumentEar, openInstrumentEar } from "./instrument-ear";
import { keepListened } from "./microphone-note";
import { createPlaySession } from "./play-session";
import { type PlayWork, newPlayWork } from "./play-work";
import { keepTuned, needsTuning } from "./tuned-on-device";
import { useInstrumentSound } from "./use-instrument-sound";
import { isRunningStage, useRunningSet } from "./use-running-set";

const SOUND_WAIT_MS = 4000;

function waitForSound(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, SOUND_WAIT_MS);
  });
}

/** One set on this device: its microphone, its speaker, and letting both go. */
export function usePlaySet({
  onDone,
  onWork,
  score,
  work,
}: {
  onDone: (work: PlayWork) => void;
  /** `isMidPart`: the next sound comes in a moment, and brings the next work with it. */
  onWork: (work: PlayWork, isMidPart: boolean) => void;
  score: PlayScore;
  work: PlayWork;
}) {
  const { drawing, id } = score.instrument;
  const sound = useInstrumentSound(id);

  const openSession = (from: PlayWork) =>
    createPlaySession({
      now: () => performance.now(),
      onTuned: () => keepTuned(id),
      score,
      sound,
      work: from,
    });

  const [session, setSession] = useState(() => openSession(work));
  const snapshot = useSyncExternalStore(session.subscribe, session.read, session.read);
  const [isOpening, setIsOpening] = useState(false);
  const [problem, setProblem] = useState<MicrophoneProblem | null>(null);
  const ear = useRef<InstrumentEar | null>(null);
  /** Counts starts, so a microphone that opens after the learner left is closed at once. */
  const starts = useRef(0);
  const savedPart = useRef<number | null>(null);
  const { listened, marks, part, stage, transpose } = snapshot;

  const isAlongToTheEnd = snapshot.isAlong && !snapshot.listensNext;
  const isRunning = useRunningSet({ onHide: () => pause(), session, stage });

  function close() {
    starts.current += 1;
    ear.current?.stop();
    ear.current = null;
  }

  function pause(current = session) {
    if (isRunningStage(current.read().stage)) {
      current.pause();
    }

    close();
    setIsOpening(false);
  }

  /** From a tap: browsers only sound and listen after one. */
  async function start({ again = false, along = false } = {}) {
    close();
    const started = starts.current;
    const next = again ? openSession(newPlayWork(score)) : session;
    setSession(next);
    setIsOpening(true);

    const [opened] = await Promise.all([
      along
        ? null
        : safeAsync(() =>
            openInstrumentEar({ onEnded: () => pause(next), onHeard: (heard) => next.hear(heard) }),
          ),
      Promise.race([sound.open().catch(() => null), waitForSound()]),
    ]);

    if (starts.current !== started) {
      opened?.data?.stop();
      return;
    }

    ear.current = opened?.data ?? null;

    if (ear.current) {
      keepListened();
    }

    setProblem(opened?.error ? getMicrophoneProblem(opened.error) : null);
    setIsOpening(false);
    next.start({ ear: ear.current, tunes: "strings" in drawing && needsTuning(id) });
  }

  function playAlong() {
    if (isRunning) {
      session.playAlong();
    } else {
      void start({ along: true });
    }
  }

  const saveWork = useEffectEvent(onWork);
  const finish = useEffectEvent(onDone);
  const letGo = useEffectEvent(() => pause());
  const closeEar = useEffectEvent(close);

  const hasStarted = stage !== "idle";

  // A set only opened again saves nothing: that would count as work, and keep out newer notes on their way.
  useEffect(() => {
    if (hasStarted && (listened || isAlongToTheEnd)) {
      const isMidPart = isRunning && part === savedPart.current;
      savedPart.current = part;

      saveWork(
        {
          isAlong: isAlongToTheEnd,
          listened,
          marks: marks.map((own) => [...own]),
          part,
          transpose,
        },
        isMidPart,
      );
    }
  }, [hasStarted, isAlongToTheEnd, isRunning, listened, marks, part, transpose]);

  useEffect(() => {
    if (isAlongToTheEnd || stage === "done" || stage === "paused") {
      closeEar();
    }

    if (stage === "done") {
      finish(session.read());
    }
  }, [isAlongToTheEnd, session, stage]);

  useEffect(() => () => letGo(), []);

  return {
    isAlongToTheEnd,
    isOpening,
    pause,
    playAlong,
    problem,
    readLevel: () => ear.current?.readLevel() ?? 0,
    readPitch: () => ear.current?.readPitch() ?? null,
    session,
    snapshot,
    start,
  };
}

export type PlaySet = ReturnType<typeof usePlaySet>;
