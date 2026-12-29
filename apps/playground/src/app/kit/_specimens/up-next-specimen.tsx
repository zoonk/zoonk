"use client";

import { LearnProvider } from "@zoonk/learn/learn-provider";
import { NextStopScreen, type NextStopView } from "@zoonk/learn/session/next-stop-screen";
import { ADAPTERS, ignore } from "../../design/moments/celebration-specimens";
import { picture } from "./learn-fixtures";

const start = () => Promise.resolve(true);

const LESSON: NextStopView = {
  facts: null,
  id: "lesson",
  kind: "lesson",
  lessonId: "lesson",
  line: "A window on one side, a lamp on the other. Get one skin color.",
  minutes: null,
  picture: picture("window"),
  start,
  started: false,
  title: "Mixed light sources",
};

function other(stop: Pick<NextStopView, "kind" | "line" | "title"> & Partial<NextStopView>) {
  return { ...LESSON, lessonId: null, picture: null, ...stop };
}

const STOPS: Readonly<Record<string, NextStopView>> = {
  call: other({
    kind: "conversation",
    line: "Giulia wants to meet for a coffee. Agree on a time with her.",
    title: "Call with Giulia",
  }),
  lesson: LESSON,
  long: {
    ...LESSON,
    line: "Warum ein weißer Teller unter der Küchenlampe orange aussieht und wie du das korrigierst.",
    picture: picture("light-bulb"),
    title: "Geschwindigkeitsbegrenzungen und Belichtungszeitverlängerung",
  },
  mock: other({ facts: "5 h 30 · 90 questions", kind: "mock", line: null, title: "Mock exam" }),
  plain: { ...LESSON, picture: null },
  trickster: other({
    kind: "challenge",
    line: "“Think you know light? Show me.”",
    title: "The Trickster",
  }),
};

export function UpNextSpecimen({ state }: { state: string }) {
  const stop = STOPS[state] ?? LESSON;

  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className="contents" lang={state === "long" ? "de" : undefined}>
        <NextStopScreen
          actions={{ refresh: ignore }}
          alternative={null}
          aside={{ children: null, label: "Up next" }}
          exitHref="/kit"
          generationId={null}
          goalId="goal"
          lesson="ready"
          menu={null}
          notWritten={null}
          stop={stop}
        />
      </div>
    </LearnProvider>
  );
}
