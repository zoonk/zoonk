import "server-only";
import { type z } from "zod";
import { isSameOriginRequest } from "./is-same-origin-request";

const BAD_REQUEST = 400;
const FORBIDDEN = 403;

/** For a route only this app's own pages may post to, or what it answers anybody else and anything else. */
export async function readPostedBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.output<Schema> | Response> {
  if (!isSameOriginRequest(request.headers)) {
    return new Response(null, { status: FORBIDDEN });
  }

  const body = await request.json().then(
    (json: unknown) => schema.safeParse(json),
    () => null,
  );

  return body?.success ? body.data : new Response(null, { status: BAD_REQUEST });
}
