"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, Volume2Icon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { type ListenerEvent } from "../listener";
import { COPY } from "./copy";
import { ItemDrawing } from "./item-drawing";
import { LevelBar } from "./level-bar";
import { type Heard, type ListeningSession } from "./listening-session";
import { playTone } from "./play-tone";
import { type TestInstrument, type TestItem } from "./test-instruments";
import { type TestResult } from "./test-result";
import { useHeard } from "./use-heard";
import { useNames } from "./use-names";

const NEXT_MS = 900;

type Answer = Exclude<ListenerEvent, { kind: "start" }>;
type Said = { answer: Answer; levelDb: number };

function isRight(answer: Answer): boolean {
  return answer.kind === "chord" ? answer.isRight : answer.match === "right";
}

function verdictOf(last: Said | undefined): string {
  if (!last) {
    return "none";
  }

  return isRight(last.answer) ? "right" : "wrong";
}

function useAnswerWords(chord: TestItem["chord"]) {
  const { noteName, pitchNames } = useNames();

  return (answer: Answer): string => {
    if (answer.kind === "note") {
      const cents = `${answer.cents > 0 ? "+" : ""}${answer.cents}`;
      return `${noteName(answer.midi)} (${cents} cents)`;
    }

    if (answer.isRight) {
      return pitchNames(answer.sounding, chord);
    }

    return [
      answer.missing.length > 0 && `Missing ${pitchNames(answer.missing, chord)}`,
      answer.foreign.length > 0 && `Extra ${pitchNames(answer.foreign, chord)}`,
    ]
      .filter(Boolean)
      .join(". ");
  };
}

/** One thing to play. It ends on the right sound or on Skip, and says what it heard until then. */
function PlayItem({
  drawing,
  isSung,
  askedAt,
  item,
  onDone,
  session,
}: {
  askedAt: number;
  drawing: TestInstrument["drawing"];
  isSung: boolean;
  item: TestItem;
  onDone: (result: TestResult) => void;
  session: ListeningSession;
}) {
  const { itemName } = useNames();
  const words = useAnswerWords(item.chord);
  const [said, setSaid] = useState<Said[]>([]);
  const last = said.at(-1);
  const isDone = last !== undefined && isRight(last.answer);
  const { target } = item;

  const finish = () => {
    onDone({
      asked: itemName(item),
      askedAt,
      heard: said.map(({ answer }) => words(answer)).join(" → "),
      isGood: isDone,
      levelDb: last ? Math.round(last.levelDb) : null,
      seconds: last ? last.answer.heardAt - askedAt : null,
      tries: said.length,
    });
  };

  const hearNote = () => {
    if (target.kind === "note") {
      playTone({ midi: target.midi, session });
    }
  };

  const start = useEffectEvent(() => {
    session.listener.setTarget(target);

    if (isSung) {
      hearNote();
    }
  });

  useEffect(() => start(), []);

  useHeard(session, ({ events, level }: Heard) => {
    const answers = events.filter((event) => event.kind !== "start");

    if (!isDone && answers.length > 0) {
      setSaid([...said, ...answers.map((answer) => ({ answer, levelDb: level.db }))]);
    }
  });

  const next = useEffectEvent(finish);

  useEffect(() => {
    if (!isDone) {
      return;
    }

    session.listener.setTarget(null);
    const timer = setTimeout(() => next(), NEXT_MS);
    return () => clearTimeout(timer);
  }, [isDone, session]);

  return (
    <>
      <h1 className="text-center text-4xl font-semibold text-balance" data-asked={itemName(item)}>
        {itemName(item)}
      </h1>

      <ItemDrawing drawing={drawing} item={item} />

      <p
        aria-live="polite"
        className={cn(
          "flex min-h-14 items-center justify-center gap-2 text-center text-lg",
          isDone ? "text-success font-medium" : "text-muted-foreground",
        )}
        data-verdict={verdictOf(last)}
      >
        {isDone && <CheckIcon aria-hidden="true" className="size-5" />}
        {last && words(last.answer)}
      </p>

      <LevelBar session={session} />

      <div className="flex justify-between gap-3">
        {isSung && (
          <Button onClick={hearNote} variant="outline">
            <Volume2Icon aria-hidden="true" />
            {COPY.hearAgain}
          </Button>
        )}
        <Button className="ms-auto" disabled={isDone} onClick={finish} variant="ghost">
          {COPY.skip}
        </Button>
      </div>
    </>
  );
}

export function PlayStep({
  drawing,
  isSung = false,
  items,
  onDone,
  session,
}: {
  drawing?: TestInstrument["drawing"];
  isSung?: boolean;
  items: readonly TestItem[];
  onDone: (results: TestResult[]) => void;
  session: ListeningSession;
}) {
  const [results, setResults] = useState<TestResult[]>([]);
  const [askedAt, setAskedAt] = useState(() => session.listener.reading().seconds);
  const item = items[results.length];

  const addResult = (result: TestResult) => {
    const all = [...results, result];
    setResults(all);
    setAskedAt(session.listener.reading().seconds);

    if (all.length === items.length) {
      onDone(all);
    }
  };

  if (!item) {
    return null;
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted-foreground text-center text-sm tabular-nums">
        {`${results.length + 1} / ${items.length}`}
      </p>
      <PlayItem
        askedAt={askedAt}
        drawing={drawing}
        isSung={isSung}
        item={item}
        key={results.length}
        onDone={addResult}
        session={session}
      />
    </div>
  );
}
