import { randomUUID } from "node:crypto";
import { type IncomingMessage, type ServerResponse, createServer } from "node:http";
import { text } from "node:stream/consumers";
import { TEST_LIVE_SDP_ANSWER } from "../../packages/e2e/src/live-call-providers.ts";

const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_UNAVAILABLE = 503;

/** An offer named so can only be answered by GPT-Live. */
const GEMINI_DOWN = "e2e-gemini-down";

const STANDINGS = ["ended", "held", "error"] as const;

/** What the provider says when our server checks how a call stands; only a test changes it. */
type Standing = (typeof STANDINGS)[number];

type Session = {
  /** A real browser's offer, held until the test's own peer answers it. */
  answer: ServerResponse | null;
  gptLive: boolean;
  id: string;
  sdp: string | null;
  standing: Standing;
  turns: number;
};

type Sessions = Map<string, Session>;

type Body = { sdp: string | null; standing: Standing | null; turns: number };

async function bodyOf(request: IncomingMessage): Promise<Body> {
  const body: unknown = JSON.parse(await text(request));

  if (!body || typeof body !== "object") {
    throw new TypeError("Invalid body");
  }

  return {
    sdp: "sdp" in body && typeof body.sdp === "string" ? body.sdp : null,
    standing:
      "standing" in body
        ? (STANDINGS.find((standing) => standing === body.standing) ?? null)
        : null,
    turns: "turns" in body && typeof body.turns === "number" ? body.turns : 0,
  };
}

function json(response: ServerResponse, body: unknown, status = HTTP_OK) {
  if (response.destroyed || response.writableEnded) {
    return;
  }

  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

function createSession({
  body,
  response,
  sessions,
}: {
  body: Body;
  response: ServerResponse;
  sessions: Sessions;
}) {
  const id = `live_e2e_${randomUUID()}`;

  sessions.set(id, {
    answer: null,
    gptLive: false,
    id,
    sdp: null,
    standing: "ended",
    turns: body.turns,
  });

  json(response, { sessionId: id });
}

function connectSession({
  gptLive,
  response,
  sdp,
  session,
}: {
  gptLive: boolean;
  response: ServerResponse;
  sdp: string;
  session: Session;
}) {
  session.gptLive = gptLive;
  session.sdp = sdp;

  if (!sdp.includes("e2e-browser-peer")) {
    session.answer = response;
    return;
  }

  // The browser's fake peer hears through its answer which model it plays, and how many earlier
  // turns reached the provider.
  const model = gptLive ? "a=x-e2e-gpt-live\r\n" : "";
  json(response, { sdp: `${TEST_LIVE_SDP_ANSWER}a=x-e2e-turns:${session.turns}\r\n${model}` });
}

function checkSession(session: Session | undefined, response: ServerResponse) {
  // A session it never made, such as an earlier run's, is over.
  const standing = session?.standing ?? "ended";
  json(response, { standing }, standing === "error" ? HTTP_UNAVAILABLE : HTTP_OK);
}

function answerOffer({
  response,
  sdp,
  session,
}: {
  response: ServerResponse;
  sdp: string;
  session: Session;
}) {
  if (!session.answer) {
    json(response, { error: "No offer is waiting" }, HTTP_CONFLICT);
    return;
  }

  json(session.answer, { sdp });
  session.answer = null;
  json(response, { ok: true });
}

function runOperation({
  body,
  operation,
  response,
  session,
}: {
  body: Body;
  operation: string;
  response: ServerResponse;
  session: Session;
}) {
  if (operation === "webrtc" && body.sdp?.includes(GEMINI_DOWN)) {
    json(response, { error: "Gemini Live is down" }, HTTP_UNAVAILABLE);
    return;
  }

  if ((operation === "webrtc" || operation === "gpt-live") && body.sdp) {
    connectSession({ gptLive: operation === "gpt-live", response, sdp: body.sdp, session });
    return;
  }

  if (operation === "control/answer" && body.sdp) {
    answerOffer({ response, sdp: body.sdp, session });
    return;
  }

  if (operation === "control/standing" && body.standing) {
    session.standing = body.standing;
    json(response, { ok: true });
    return;
  }

  json(response, { error: "Unknown test boundary operation" }, HTTP_BAD_REQUEST);
}

async function handle({
  request,
  response,
  sessions,
}: {
  request: IncomingMessage;
  response: ServerResponse;
  sessions: Sessions;
}) {
  const path = request.url ?? "";

  if (request.method === "GET" && path === "/sessions") {
    json(
      response,
      [...sessions.values()].map(({ gptLive, id, sdp }) => ({ gptLive, id, sdp })),
    );

    return;
  }

  const body = await bodyOf(request);

  if (path === "/sessions") {
    createSession({ body, response, sessions });
    return;
  }

  const route = /^\/sessions\/(?<id>[^/]+)\/(?<operation>.+)$/u.exec(path)?.groups;
  const session = sessions.get(route?.id ?? "");

  if (route?.operation === "check") {
    checkSession(session, response);
    return;
  }

  if (!route?.operation || !session) {
    json(response, { error: "Unknown session" }, HTTP_NOT_FOUND);
    return;
  }

  runOperation({ body, operation: route.operation, response, session });
}

export async function startLiveCallTestProvider() {
  const sessions: Sessions = new Map();

  const server = createServer((request, response) => {
    void handle({ request, response, sessions }).catch(() => {
      json(response, { error: "Invalid test boundary request" }, HTTP_BAD_REQUEST);
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();

  if (address === null || typeof address === "string") {
    throw new Error("Missing test bridge port");
  }

  return {
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
    url: `http://127.0.0.1:${address.port}`,
  };
}
