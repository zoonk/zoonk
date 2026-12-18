import {
  PROGRAM_TIME_LIMIT_MS,
  type ProgramKind,
} from "@zoonk/core/library/activities/programs/program-limits";
import {
  JAVASCRIPT_WORKER_SOURCE,
  PYTHON_WORKER_SOURCE,
  REGEX_WORKER_SOURCE,
  SQL_WORKER_SOURCE,
} from "./sandbox-sources";

type SandboxKind = ProgramKind | "regex";

export type SampleMatch = { end: number; start: number } | null;

type DoneResult = {
  readLines?: number;
  matches?: SampleMatch[];
  table?: { columns: string[]; rows: unknown[][] };
};

export type SandboxMessage =
  | { type: "ready" }
  | { type: "loadError"; message: string }
  | { type: "output"; id: number; stream: "stderr" | "stdout"; text: string }
  | { type: "log"; id: number; stream: "stderr" | "stdout"; args: unknown[] }
  | ({ type: "done"; id: number } & DoneResult)
  | { type: "error"; readLines?: number; id: number; line?: number | null; message: string };

type SandboxOutcome =
  | ({ status: "done" } & DoneResult)
  | { status: "error"; readLines?: number; line: number | null; message: string }
  | { status: "timeout" }
  | { status: "unavailable" };

type Host = { ready: Promise<boolean>; worker: Worker };

/** Grading stops a regex after 50 ms on the server, so one still running after a second on a phone fails there too. @internal */
export const REGEX_TIME_LIMIT_MS = 1000;

const TIME_LIMIT_MS: Record<SandboxKind, number> = {
  ...PROGRAM_TIME_LIMIT_MS,
  regex: REGEX_TIME_LIMIT_MS,
};

const SOURCES: Record<SandboxKind, { module: boolean; reused: boolean; source: string }> = {
  javascript: { module: false, reused: false, source: JAVASCRIPT_WORKER_SOURCE },
  python: { module: true, reused: true, source: PYTHON_WORKER_SOURCE },
  regex: { module: false, reused: false, source: REGEX_WORKER_SOURCE },
  sql: { module: false, reused: true, source: SQL_WORKER_SOURCE },
};

const LOAD_TIMEOUT_MS = 180_000;

const hosts = new Map<SandboxKind, Host>();
const runIds = { next: 1 };

function createHost(kind: SandboxKind): Host {
  const { module, source } = SOURCES[kind];
  // A data URL gives the worker no origin, so learner code can't send the learner's cookies or
  // read the page's data; a Blob URL would share the page's origin.
  const url = `data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`;
  const worker = new Worker(url, { name: `zoonk-${kind}`, type: module ? "module" : "classic" });

  const ready = new Promise<boolean>((resolve) => {
    function finish(isReady: boolean) {
      clearTimeout(timer);
      worker.removeEventListener("message", handleMessage);
      worker.removeEventListener("error", fail);

      if (!isReady) {
        discardHost(kind, worker);
      }

      resolve(isReady);
    }

    function fail() {
      finish(false);
    }

    function handleMessage(event: MessageEvent<SandboxMessage>) {
      if (event.data.type === "ready" || event.data.type === "loadError") {
        finish(event.data.type === "ready");
      }
    }

    const timer = setTimeout(fail, LOAD_TIMEOUT_MS);
    worker.addEventListener("message", handleMessage);
    worker.addEventListener("error", fail);
  });

  return { ready, worker };
}

function getHost(kind: SandboxKind): Host {
  const existing = hosts.get(kind);

  if (existing) {
    return existing;
  }

  const host = createHost(kind);

  if (SOURCES[kind].reused) {
    hosts.set(kind, host);
  }

  return host;
}

function discardHost(kind: SandboxKind, worker: Worker) {
  worker.terminate();

  if (hosts.get(kind)?.worker === worker) {
    hosts.delete(kind);
  }
}

export async function warmUpSandbox(kind: ProgramKind): Promise<boolean> {
  if (!SOURCES[kind].reused) {
    return true;
  }

  return getHost(kind).ready;
}

type RunRequest = {
  kind: SandboxKind;
  payload: Record<string, unknown>;
  /** Called with every `output`/`log` message; return false to stop the run (too much output). */
  onMessage: (message: SandboxMessage) => boolean;
};

export async function runInSandbox({
  kind,
  onMessage,
  payload,
}: RunRequest): Promise<SandboxOutcome> {
  const host = getHost(kind);

  if (!(await host.ready)) {
    return { status: "unavailable" };
  }

  const id = runIds.next;
  runIds.next += 1;

  return new Promise<SandboxOutcome>((resolve) => {
    function finish(outcome: SandboxOutcome, keepWorker: boolean) {
      clearTimeout(timer);
      host.worker.removeEventListener("message", handleMessage);

      if (!keepWorker || !SOURCES[kind].reused) {
        discardHost(kind, host.worker);
      }

      resolve(outcome);
    }

    function handleMessage(event: MessageEvent<SandboxMessage>) {
      const message = event.data;

      if (!("id" in message) || message.id !== id) {
        return;
      }

      if (message.type === "done") {
        finish(
          {
            matches: message.matches,
            readLines: message.readLines,
            status: "done",
            table: message.table,
          },
          true,
        );

        return;
      }

      if (message.type === "error") {
        finish(
          {
            line: message.line ?? null,
            message: message.message,
            readLines: message.readLines,
            status: "error",
          },
          true,
        );

        return;
      }

      if (!onMessage(message)) {
        finish({ status: "done" }, false);
      }
    }

    const timer = setTimeout(() => finish({ status: "timeout" }, false), TIME_LIMIT_MS[kind]);

    host.worker.addEventListener("message", handleMessage);
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- A Worker's postMessage has no target origin; the rule is for windows.
    host.worker.postMessage({ ...payload, id });
  });
}
