import { type Page, type Route } from "@playwright/test";

export type StreamEvent = {
  at?: number;
  entityId?: string;
  lessonId?: string;
  lessonTitle?: string;
  reason?: string;
  status: string;
  step: string;
  warmUpId?: string;
};

function reply(route: Route, response: Parameters<Route["fulfill"]>[0]) {
  const request = route.request();
  const headers = request.headers();

  const cors = {
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": headers["access-control-request-headers"] ?? "",
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-expose-headers": "date",
    date: new Date().toUTCString(),
    ...(headers.origin && { "access-control-allow-origin": headers.origin }),
  };

  return route.fulfill(
    request.method() === "OPTIONS"
      ? { headers: cors, status: 204 }
      : { ...response, headers: cors },
  );
}

/** The step stream is read afresh on every connection, so events pushed later arrive when the page reconnects. */
export async function followRun({
  events,
  page,
  runId,
  status = "running",
}: {
  events: StreamEvent[];
  page: Page;
  runId: string;
  status?: "completed" | "failed" | "running";
}) {
  await page.route(`**/v1/generations/${runId}/events**`, (route) =>
    reply(route, {
      body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
      contentType: "text/event-stream",
      status: 200,
    }),
  );

  await page.route(`**/v1/generations/${runId}`, (route) =>
    reply(route, { json: { id: runId, status }, status: 200 }),
  );
}

const ANY_RUN_EVENTS = "**/v1/generations/*/events**";
const ANY_RUN_STATUS = /\/v1\/generations\/[^/]+$/u;

/**
 * E2E runs wait on a model that never answers, and the server's own calls to the API are out of
 * `page.route`'s reach. Returns what lifts it.
 */
export async function stopRuns({ entityId, page }: { entityId?: string; page: Page }) {
  const stopped: StreamEvent = {
    entityId,
    reason: "aiGenerationFailed",
    status: "error",
    step: "workflowError",
  };

  await page.route(ANY_RUN_EVENTS, (route) =>
    reply(route, {
      body: `data: ${JSON.stringify(stopped)}\n\n`,
      contentType: "text/event-stream",
      status: 200,
    }),
  );

  await page.route(ANY_RUN_STATUS, (route) =>
    reply(route, { json: { status: "failed" }, status: 200 }),
  );

  return () => Promise.all([page.unroute(ANY_RUN_EVENTS), page.unroute(ANY_RUN_STATUS)]);
}

/** The API can't find a run faked with `followRun`, so this answers its readiness as for a live run. */
export async function confirmLessonWriter({
  lessonId,
  page,
  runId,
}: {
  lessonId: string;
  page: Page;
  runId: string;
}) {
  await page.route(`**/v1/library/lessons/${lessonId}/readiness`, (route) =>
    reply(route, {
      json: {
        alternative: null,
        generationId: runId,
        kind: "lesson",
        setAside: false,
        status: "generating",
        warmUpId: null,
      },
      status: 200,
    }),
  );
}
