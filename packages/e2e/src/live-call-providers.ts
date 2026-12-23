import { randomUUID } from "node:crypto";
import { getString } from "@zoonk/utils/json";

const REQUEST_TIMEOUT_MS = 30_000;

export const TEST_LIVE_SDP_ANSWER = "v=0\r\ns=e2e-provider-peer\r\n";

function assertTestEnvironment() {
  if (process.env.E2E_TESTING !== "true") {
    throw new Error("The Live test provider is restricted to E2E builds.");
  }
}

function bridgeUrl() {
  const url = process.env.LIVE_CALL_TEST_PROVIDER_URL;

  if (!url) {
    return null;
  }

  const parsed = new URL(url);

  if (parsed.protocol !== "http:" || parsed.hostname !== "127.0.0.1") {
    throw new Error("The Live test provider must be a lane-owned loopback server.");
  }

  return parsed.origin;
}

/** Null without a bridge, as in the API's own suite. */
async function askBridge({
  body,
  path,
}: {
  body?: unknown;
  path: string;
}): Promise<{ answer: unknown } | null> {
  assertTestEnvironment();
  const bridge = bridgeUrl();

  if (!bridge) {
    return null;
  }

  const response = await fetch(`${bridge}${path}`, {
    body: JSON.stringify(body ?? {}),
    headers: { "Content-Type": "application/json" },
    method: "POST",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`The Live test provider refused ${path} (${response.status}).`);
  }

  return { answer: await response.json() };
}

function readField(answer: unknown, field: string): string {
  const value = getString(answer, field);

  if (!value) {
    throw new Error(`The Live test provider's answer has no ${field}.`);
  }

  return value;
}

/** @public Next E2E resolveAlias implements this compiler-owned provider interface. */
export function isGeminiLiveAvailable() {
  assertTestEnvironment();
  return true;
}

/** @public Next E2E resolveAlias implements this compiler-owned provider interface. */
export async function createGeminiLiveSession({
  turns,
}: {
  turns: readonly { speaker: string; text: string }[];
}): Promise<string> {
  const created = await askBridge({ body: { turns: turns.length }, path: "/sessions" });
  return created ? readField(created.answer, "sessionId") : `live_e2e_${randomUUID()}`;
}

/** @public Next E2E resolveAlias implements this compiler-owned provider interface. */
export async function connectGeminiLiveSession({
  sdp,
  sessionId,
}: {
  sdp: string;
  sessionId: string;
}): Promise<string> {
  const connected = await askBridge({ body: { sdp }, path: `/sessions/${sessionId}/webrtc` });
  return connected ? readField(connected.answer, "sdp") : TEST_LIVE_SDP_ANSWER;
}

/** @public Next E2E resolveAlias implements this compiler-owned provider interface. */
export async function closeGeminiLiveSession(sessionId: string): Promise<"ended" | "held"> {
  const checked = await askBridge({ path: `/sessions/${sessionId}/check` });
  return checked && getString(checked.answer, "standing") === "held" ? "held" : "ended";
}

/** @public Next E2E resolveAlias implements this compiler-owned provider interface. */
export function isGptLiveAvailable() {
  assertTestEnvironment();
  return true;
}

/** @public Next E2E resolveAlias implements this compiler-owned provider interface. */
export async function createGptLiveSession({
  sdp,
  turns,
}: {
  sdp: string;
  turns: readonly { speaker: string; text: string }[];
}): Promise<{ sdp: string; sessionId: string }> {
  const created = await askBridge({ body: { turns: turns.length }, path: "/sessions" });

  if (!created) {
    return { sdp: TEST_LIVE_SDP_ANSWER, sessionId: `live_e2e_${randomUUID()}` };
  }

  const sessionId = readField(created.answer, "sessionId");
  const answered = await askBridge({ body: { sdp }, path: `/sessions/${sessionId}/gpt-live` });
  return { sdp: readField(answered?.answer, "sdp"), sessionId };
}

/** @public Next E2E resolveAlias implements this compiler-owned provider interface. */
export async function hangUpGptLiveSession(sessionId: string): Promise<"alreadyEnded" | "hungUp"> {
  return (await isGptLiveSessionOn(sessionId)) ? "hungUp" : "alreadyEnded";
}

/** @public Next E2E resolveAlias implements this compiler-owned provider interface. */
export async function isGptLiveSessionOn(sessionId: string): Promise<boolean> {
  const checked = await askBridge({ path: `/sessions/${sessionId}/check` });
  return checked !== null && getString(checked.answer, "standing") === "held";
}

/** @public Next E2E resolveAlias implements this compiler-owned provider interface. */
export async function recordGptLiveUsage(): Promise<void> {
  assertTestEnvironment();
}
