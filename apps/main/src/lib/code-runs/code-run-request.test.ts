import { readFile } from "node:fs/promises";
import { type CodeRunPhase } from "@zoonk/core/library/activities/programs/sandbox-contract";
import { afterEach, describe, expect, it, vi } from "vitest";
import { requestCodeRun } from "./code-run-request";

const api = vi.hoisted(() => ({ response: null as Response | null }));

vi.mock(import("@zoonk/learner-web/lib/api/browser-api"), () => ({
  postFromBrowser: async () => api.response,
}));

const RUN_ID = "ec8eedd5-7adf-48aa-b686-ed38e40340b5";
const REQUEST_ID = "afff9e26-a25b-4dba-adb3-18673729ab25";

const done = { error: null, errorOutput: "", output: "hello\n", runId: RUN_ID, stop: "done" };

async function sharedStream(): Promise<string> {
  const fixture = await readFile(
    new URL(
      "../../../../../packages/core/src/library/activities/programs/code-run-events.json",
      import.meta.url,
    ),
    "utf8",
  );

  return asStreamText(JSON.parse(fixture));
}

function asStreamText(value: unknown): string {
  if (typeof value !== "string") {
    throw new TypeError("The shared code run stream is a JSON string");
  }

  return value;
}

function frame(event: "phase" | "result", data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** Sent in pieces of a few bytes, so an event arrives split across reads as it does on a phone. */
function streamOf(text: string, { breaksOff = false } = {}): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);

  const pieces = Array.from({ length: Math.ceil(bytes.length / 7) }, (_, index) =>
    bytes.slice(index * 7, index * 7 + 7),
  );

  return new ReadableStream({
    pull(controller) {
      const piece = pieces.shift();

      if (piece) {
        controller.enqueue(piece);
      } else if (breaksOff) {
        controller.error(new TypeError("network connection was lost"));
      } else {
        controller.close();
      }
    },
  });
}

function respond(body: BodyInit | null, init: ResponseInit = {}) {
  api.response = new Response(body, init);
}

async function run() {
  const phases: CodeRunPhase[] = [];

  const outcome = await requestCodeRun({
    code: 'class Main { public static void main(String[] a) { System.out.println("hello"); } }',
    input: [],
    language: "java",
    onPhase: (phase) => phases.push(phase),
    requestId: REQUEST_ID,
  });

  return { outcome, phases };
}

describe("a program run on our servers", () => {
  afterEach(() => {
    api.response = null;
    vi.useRealTimers();
  });

  it("reports each phase of the shared stream in order, then its result", async () => {
    respond(streamOf(await sharedStream()));

    await expect(run()).resolves.toStrictEqual({
      outcome: { result: done, status: "finished" },
      phases: ["starting", "compiling", "running"],
    });
  });

  it("counts a stream that breaks off before its result as offline, so the same run is asked again", async () => {
    const started = frame("phase", { phase: "starting" }) + frame("phase", { phase: "compiling" });
    respond(streamOf(started, { breaksOff: true }));

    await expect(run()).resolves.toStrictEqual({
      outcome: { status: "offline" },
      phases: ["starting", "compiling"],
    });
  });

  it.each([500])(
    "counts a %i as a server error, since the request may still have run",
    async (status) => {
      respond("Bad Gateway", { status });

      await expect(run()).resolves.toMatchObject({ outcome: { status: "serverError" } });
    },
  );
});
