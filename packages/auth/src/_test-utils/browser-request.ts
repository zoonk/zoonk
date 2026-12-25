import { BETTER_AUTH_BASE_PATH } from "../config";

const ORIGIN = "http://localhost:3000";

export function browserRequest(
  auth: { handler: (request: Request) => Promise<Response> },
  {
    body,
    cookie,
    method = "POST",
    path,
  }: { body?: unknown; cookie?: string; method?: "GET" | "POST"; path: string },
): Promise<Response> {
  const headers = new Headers({ "content-type": "application/json", origin: ORIGIN });

  if (cookie) {
    headers.set("cookie", cookie);
  }

  return auth.handler(
    new Request(`${ORIGIN}${BETTER_AUTH_BASE_PATH}${path}`, {
      body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
      headers,
      method,
    }),
  );
}
