import "server-only";
import { isSameOriginRequest } from "@zoonk/learner-web/lib/http/is-same-origin-request";
import { type z } from "zod";

const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;

const HEADERS = { "Cache-Control": "no-store" };

export function refuseCall(status: number = NOT_FOUND): Response {
  return new Response(null, { headers: HEADERS, status });
}

export function answerCall(body: unknown, status?: number): Response {
  return Response.json(body, { headers: HEADERS, status });
}

/** The body of a request from our own page, or the answer to any other. */
export async function readCallBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.output<Schema> | Response> {
  if (!isSameOriginRequest(request.headers)) {
    return refuseCall(FORBIDDEN);
  }

  const body = await request.json().then(
    (json: unknown) => schema.safeParse(json),
    () => null,
  );

  return body?.success ? body.data : refuseCall(BAD_REQUEST);
}
