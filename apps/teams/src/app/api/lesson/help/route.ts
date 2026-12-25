import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { askHelp } from "@zoonk/core/teams/lessons/ask-help";
import { readPostedBody } from "@zoonk/learner-web/lib/http/read-posted-body";
import { httpStatus } from "@zoonk/utils/http-status";
import { z } from "zod";

const bodySchema = z.object({ company: z.string().min(1), input: z.unknown() });

const INVALID = 400;
const SIGNED_OUT = 401;
const TOO_MANY = 429;

const STATUS = new Map<string, number>([
  ["invalid", INVALID],
  ["unauthorized", SIGNED_OUT],
]);

const HEADERS = { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" };

/** Theirs for the day is back tomorrow. The company's own limit, its switch or its plan only says it's paused. */
function toRefusal(reason: string): Response {
  const period = reason === "personFull" ? "day" : "rolling30Days";
  const details = { limit: { availableAt: null, period, tier: "plus" } };
  const error = { code: LESSON_PLAYER_ERROR_CODES.usageLimitReached, details };
  return Response.json({ error }, { status: TOO_MANY });
}

/** Nobody keeps the answer. */
export async function POST(request: Request): Promise<Response> {
  const body = await readPostedBody(request, bodySchema);

  if (body instanceof Response) {
    return body;
  }

  const { company, input } = body;
  const asked = await askHelp({ company, sent: input });

  // The same question again: the first one has its answer.
  if (asked.status === "refused" && asked.reason === "busy") {
    return new Response(null, { status: httpStatus.conflict });
  }

  if (asked.status === "refused") {
    return toRefusal(asked.reason);
  }

  return asked.status === "ready"
    ? new Response(asked.data.stream.pipeThrough(new TextEncoderStream()), { headers: HEADERS })
    : new Response(null, { status: STATUS.get(asked.status) ?? httpStatus.notFound });
}
