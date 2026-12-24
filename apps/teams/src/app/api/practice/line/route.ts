import { type PracticeEvent } from "@/lib/practice-events";
import { answerLine } from "@zoonk/core/practice/answer-line";
import { practiceLineInput } from "@zoonk/core/practice/claim-line";
import { hearLine } from "@zoonk/core/practice/hear-line";
import { isSameOriginRequest } from "@zoonk/learner-web/lib/http/is-same-origin-request";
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
  stream,
}: {
  leaves: boolean;
  stream: ReadableStream<string>;
}): ReadableStream<string> {
  return stream.pipeThrough(
    new TransformStream<string, string>({
      flush: (controller) => controller.enqueue(toLine({ kind: "done", leaves })),
      transform: (words, controller) => controller.enqueue(toLine({ kind: "words", words })),
    }),
  );
}

const HEADERS = { "Cache-Control": "no-store", "Content-Type": "application/x-ndjson" };

/** One line of a chat, and the other person's answer as it's written. */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) {
    return new Response(null, { status: 403 });
  }

  const body = await request.json().then(
    (json: unknown) => bodySchema.safeParse(json),
    () => null,
  );

  if (!body?.success) {
    return new Response(null, { status: INVALID });
  }

  const { company, requestId, runId } = body.data;
  const heard = await hearLine(body.data);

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

  if (answer.data.kind === "saved") {
    const words = toLine({ kind: "words", words: answer.data.words });
    const done = toLine({ kind: "done", leaves });
    return new Response(`${words}${done}`, { headers: HEADERS });
  }

  const { saved, stream } = answer.data;

  after(() =>
    saved.catch((error: unknown) => {
      reportFailure("Failed to keep the answer to a practice line", { error, key: "practice" });
    }),
  );

  return new Response(toEvents({ leaves, stream }).pipeThrough(new TextEncoderStream()), {
    headers: HEADERS,
  });
}
