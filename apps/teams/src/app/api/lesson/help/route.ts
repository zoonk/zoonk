import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { askHelp } from "@zoonk/core/teams/lessons/ask-help";
import { isSameOriginRequest } from "@zoonk/learner-web/lib/http/is-same-origin-request";
import { httpStatus } from "@zoonk/utils/http-status";
import { z } from "zod";

const bodySchema = z.object({ company: z.string().min(1), input: z.unknown() });

const FORBIDDEN = 403;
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

/** An answer about the lesson on the screen, as it's written. Nobody keeps it. */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) {
    return new Response(null, { status: FORBIDDEN });
  }

  const body = await request.json().then(
    (json: unknown) => bodySchema.safeParse(json),
    () => null,
  );

  if (!body?.success) {
    return new Response(null, { status: INVALID });
  }

  const { company, input } = body.data;
  const asked = await askHelp({ company, sent: input });

  if (asked.status === "refused") {
    return toRefusal(asked.reason);
  }

  return asked.status === "ready"
    ? new Response(asked.data.stream.pipeThrough(new TextEncoderStream()), { headers: HEADERS })
    : new Response(null, { status: STATUS.get(asked.status) ?? httpStatus.notFound });
}
