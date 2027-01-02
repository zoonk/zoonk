import { type PracticeEvent } from "@/lib/practice-events";
import { answerLine } from "@zoonk/core/practice/answer-line";
import { practiceLineInput } from "@zoonk/core/practice/claim-line";
import { hearLine } from "@zoonk/core/practice/hear-line";
import { readPostedBody } from "@zoonk/learner-web/lib/http/read-posted-body";
import { toError, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { after } from "next/server";
import { z } from "zod";

const bodySchema = practiceLineInput.extend({ company: z.string().min(1) });

const INVALID = 400;
const SIGNED_OUT = 401;
const REFUSED = 409;

const STATUS = new Map([
  ["invalid", INVALID],
  ["refused", REFUSED],
  ["signInRequired", SIGNED_OUT],
]);

const NOT_FOUND = 404;

function toStatus(status: string): number {
  return STATUS.get(status) ?? NOT_FOUND;
}

function toLine(event: PracticeEvent): string {
  return `${JSON.stringify(event)}\n`;
}

function toEvents({
  leaves,
  mood,
  stream,
}: Pick<Extract<PracticeEvent, { kind: "done" }>, "leaves"> &
  Pick<Extract<PracticeEvent, { kind: "mood" }>, "mood"> & {
    stream: ReadableStream<string>;
  }): ReadableStream<string> {
  return stream.pipeThrough(
    new TransformStream<string, string>({
      flush: (controller) => controller.enqueue(toLine({ kind: "done", leaves })),
      start: (controller) => controller.enqueue(toLine({ kind: "mood", mood })),
      transform: (words, controller) => controller.enqueue(toLine({ kind: "words", words })),
    }),
  );
}

const HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/x-ndjson" };

export async function POST(request: Request): Promise<Response> {
  const body = await readPostedBody(request, bodySchema);

  if (body instanceof Response) {
    return body;
  }

  const { company, requestId, runId } = body;
  const heard = await hearLine(body);

  if (heard.status !== "ready") {
    return new Response(null, { status: toStatus(heard.status) });
  }

  if (heard.data.danger) {
    return new Response(toLine({ kind: "danger" }), { headers: HEADERS });
  }

  const answer = await answerLine({ company, requestId, runId });

  if (answer.status !== "ready") {
    return new Response(null, { status: toStatus(answer.status) });
  }

  const leaves = heard.data.leaves !== null;
  const { mood } = heard.data.turn;

  if (answer.data.kind === "saved") {
    const events: PracticeEvent[] = [
      { kind: "mood", mood },
      { kind: "words", words: answer.data.words },
      { kind: "done", leaves },
    ];

    return new Response(events.map((event) => toLine(event)).join(""), { headers: HEADERS });
  }

  const { saved, stream } = answer.data;

  after(() =>
    saved.catch((error: unknown) => {
      reportFailure("Failed to keep the answer to a practice line", {
        error: withoutPayload(toError(error)),
        key: "practice",
      });
    }),
  );

  return new Response(toEvents({ leaves, mood, stream }).pipeThrough(new TextEncoderStream()), {
    headers: HEADERS,
  });
}
