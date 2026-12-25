import "server-only";

const NOT_FOUND = 404;

const HEADERS = { "Cache-Control": "no-store" };

export function refuseCall(status: number = NOT_FOUND): Response {
  return new Response(null, { headers: HEADERS, status });
}

export function answerCall(body: unknown, status?: number): Response {
  return Response.json(body, { headers: HEADERS, status });
}
