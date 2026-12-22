"use client";

import { getMicrophoneProblem } from "@zoonk/learn/speech/use-voice-recorder";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClapStep } from "./clap-step";
import { COPY } from "./copy";
import { type ListeningSession, openListening } from "./listening-session";
import { type Pick, PickStep } from "./pick-step";
import { PlayStep } from "./play-step";
import { ResultsStep } from "./results-step";
import { SingStep } from "./sing-step";
import { SpeakerStep } from "./speaker-step";
import { notesFrom, testItems } from "./test-items";
import { type TestResult } from "./test-result";
import { TuneStep } from "./tune-step";

type Test = { pick: Pick; session: ListeningSession };

function RunStep({ onDone, test }: { onDone: (results: TestResult[]) => void; test: Test }) {
  const { pick, session } = test;
  const [isTuned, setIsTuned] = useState(false);

  if (pick.kind === "speaker") {
    return <SpeakerStep onDone={onDone} session={session} />;
  }

  const { drawing, kind, strings } = pick.instrument;

  if (kind === "sing") {
    return <SingStep onDone={onDone} session={session} />;
  }

  if (kind === "clap") {
    return <ClapStep onDone={onDone} session={session} />;
  }

  if (strings && !isTuned) {
    return (
      <TuneStep onDone={() => setIsTuned(true)} session={session} strings={notesFrom(strings)} />
    );
  }

  return (
    <PlayStep
      drawing={drawing}
      items={testItems(pick.instrument, pick.play)}
      onDone={onDone}
      session={session}
    />
  );
}

/** Temporary, to hear how the listener does on real phones; it goes before the change ships. */
export function ListeningTestPage() {
  const [test, setTest] = useState<Test | null>(null);
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [isOpening, setIsOpening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const open = useRef<ListeningSession | null>(null);

  const close = useCallback(() => {
    open.current?.stop();
    open.current = null;
  }, []);

  useEffect(() => close, [close]);

  const start = async (pick: Pick) => {
    setIsOpening(true);
    setProblem(null);

    try {
      const session = await openListening({
        onEnded: () => {
          close();
          setTest(null);
          setProblem(COPY.unavailable);
        },
      });

      open.current = session;
      setTest({ pick, session });
    } catch (error) {
      setProblem(COPY[getMicrophoneProblem(error)]);
    } finally {
      setIsOpening(false);
    }
  };

  const finish = (finished: TestResult[]) => {
    close();
    setResults(finished);
  };

  const again = () => {
    setTest(null);
    setResults(null);
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 py-8">
      {!test && <PickStep isOpening={isOpening} onPick={start} problem={problem} />}
      {test && !results && <RunStep onDone={finish} test={test} />}
      {test && results && (
        <ResultsStep
          name={test.pick.kind === "speaker" ? "Laptop" : test.pick.instrument.name}
          onAgain={again}
          results={results}
          session={test.session}
        />
      )}
    </main>
  );
}
