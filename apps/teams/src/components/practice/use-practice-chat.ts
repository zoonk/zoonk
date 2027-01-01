"use client";

import { type PracticeEvent, practiceEventSchema } from "@/lib/practice-events";
import { type PracticeMood } from "@zoonk/core/practice/practice-person";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { useState } from "react";

export type ChatLine = Pick<SeenPractice["lines"][number], "side" | "words"> & { key: string };
type Pending = { requestId: string; text: string };
type Status = "failed" | "idle" | "over" | "waiting";

async function* readEvents(
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
): AsyncGenerator<PracticeEvent> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  const rest = { text: "" };

  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- A stream is read one piece after another.
    const { done, value } = await reader.read();
    const lines = `${rest.text}${value ?? ""}`.split("\n");
    rest.text = lines.pop() ?? "";

    for (const line of lines.filter(Boolean)) {
      yield practiceEventSchema.parse(JSON.parse(line));
    }

    if (done) {
      return;
    }
  }
}

function findUnanswered(lines: SeenPractice["lines"]): Pending | null {
  const last = lines.at(-1);

  return last?.side === "person" && last.requestId
    ? { requestId: last.requestId, text: last.words }
    : null;
}

export function usePracticeChat({
  company,
  onDanger,
  practice,
  runId,
}: {
  company: string;
  onDanger: () => void;
  practice: SeenPractice;
  runId: string;
}) {
  const [lines, setLines] = useState<ChatLine[]>(() =>
    practice.lines.map(({ position, side, words }) => ({ key: String(position), side, words })),
  );

  const [mood, setMood] = useState<PracticeMood>(practice.mood);
  const [answer, setAnswer] = useState("");
  const [pending, setPending] = useState<Pending | null>(() => findUnanswered(practice.lines));
  const [status, setStatus] = useState<Status>(pending ? "failed" : "idle");

  async function ask({ requestId, text }: Pending) {
    const response = await fetch("/api/practice/line", {
      body: JSON.stringify({ company, requestId, runId, text }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });

    if (!response.ok || !response.body) {
      throw new Error(`A practice line answered ${response.status}`);
    }

    const said = { words: "" };

    for await (const event of readEvents(response.body)) {
      if (event.kind === "danger") {
        onDanger();
        return;
      }

      if (event.kind === "mood") {
        setMood(event.mood);
        // oxlint-disable-next-line no-continue -- Their words are still to come.
        continue;
      }

      if (event.kind === "words") {
        said.words += event.words;
        setAnswer(said.words);
      } else {
        setLines((before) => [
          ...before,
          { key: `to-${requestId}`, side: "other", words: said.words },
        ]);

        setAnswer("");
        setPending(null);
        setStatus(event.leaves ? "over" : "idle");
        return;
      }
    }

    throw new Error("A practice answer was cut");
  }

  async function send(line: Pending) {
    setPending(line);
    setAnswer("");
    setStatus("waiting");

    await ask(line).catch(() => {
      setAnswer("");
      setStatus("failed");
    });
  }

  return {
    answer,
    lines,
    mood,
    retry: () => pending && send(pending),
    say: (text: string) => {
      const requestId = crypto.randomUUID();
      setLines((before) => [...before, { key: requestId, side: "person", words: text }]);
      return send({ requestId, text });
    },
    status,
  };
}
