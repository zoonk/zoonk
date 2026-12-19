import { MS_PER_MINUTE, MS_PER_SECOND } from "./date";

const RELEASE_PATH = "/api/release";

const RECHECK_MS = MS_PER_MINUTE;
const CHECK_TIMEOUT_MS = 10 * MS_PER_SECOND;
const RELOADED_FROM_KEY = "release-reloaded-from";

const writes = new Set<Promise<unknown>>();
let holds = 0;
let apiOrigin: string | null = null;
let checking: Promise<boolean> | null = null;
let lastCheck = 0;

/** Next.js sets it from `deploymentId`: Vercel's deployment id where Skew Protection is on, empty elsewhere. */
export function getRelease(): string {
  return process.env.NEXT_DEPLOYMENT_ID || "";
}

function readReloadedFrom(): string | null {
  try {
    return sessionStorage.getItem(RELOADED_FROM_KEY);
  } catch {
    return null;
  }
}

function noteReloadedFrom(release: string | null) {
  try {
    if (release) {
      sessionStorage.setItem(RELOADED_FROM_KEY, release);
    } else {
      sessionStorage.removeItem(RELOADED_FROM_KEY);
    }
  } catch {
    // A tab that can't keep the note still reloads; only the loop guard is lost.
  }
}

/**
 * Skew Protection sends a request naming the tab's deployment there while it's still served, and to
 * the live one once a release has cut it off (.github/DEPLOYMENTS.md). Then this tab's Server
 * Actions and requests reach code that doesn't know them, so nothing it sends can save.
 */
async function isReleaseGone(own: string): Promise<boolean> {
  try {
    const response = await fetch(RELEASE_PATH, {
      cache: "no-store",
      headers: { "x-deployment-id": own },
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });

    const served = response.ok ? await response.text() : "";
    return served !== "" && served !== own;
  } catch {
    return false;
  }
}

/** A write still on its way may hold the only copy of an answer, such as one sent before its run started. */
async function afterWrites(): Promise<void> {
  if (writes.size > 0) {
    await Promise.allSettled(writes);
    return afterWrites();
  }
}

function checkRelease(own: string): Promise<boolean> {
  checking ??= isReleaseGone(own).finally(() => {
    checking = null;
  });

  return checking;
}

/**
 * Reloads at the same address once the tab's writes settle, which keeps the learner's place: the
 * screens keep their place and sent answers, as they must for a phone that discards the tab. Once
 * per release, so a reload that came back on the same deployment doesn't repeat. `whenIdle` skips a
 * page busy with work only it keeps, which the next return tries again.
 */
async function reloadIfReleaseGone({ whenIdle }: { whenIdle: boolean }): Promise<void> {
  const own = getRelease();

  if (!own || readReloadedFrom() === own) {
    return;
  }

  lastCheck = Date.now();

  if (!(await checkRelease(own))) {
    return;
  }

  await afterWrites();

  if ((whenIdle && isBusy()) || readReloadedFrom() === own) {
    return;
  }

  noteReloadedFrom(own);
  location.reload();
}

const UNTYPED_INPUTS = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/** What a learner typed and hasn't sent, such as a question or an exam score, lives only in the page. */
function holdsTypedText(): boolean {
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    "input, textarea",
  );

  return [...fields].some(
    (field) =>
      !UNTYPED_INPUTS.has(field.type) && !field.readOnly && !field.disabled && field.value.trim(),
  );
}

/**
 * Held while a screen keeps work only in memory, such as a recording or a call under way, so a tab
 * that comes back into view reloads after it. Returns the release.
 */
export function holdReload(): () => void {
  let held = true;
  holds += 1;

  return () => {
    if (held) {
      held = false;
      holds -= 1;
    }
  };
}

function isBusy(): boolean {
  return holds > 0 || holdsTypedText();
}

function checkOnReturn() {
  if (document.visibilityState === "visible" && Date.now() - lastCheck >= RECHECK_MS && !isBusy()) {
    void reloadIfReleaseGone({ whenIdle: true });
  }
}

/** The app's own writes and the API's, such as a spoken answer's recording on its way. */
function isWrite(input: RequestInfo | URL, init: RequestInit | undefined) {
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const { origin } = new URL(input instanceof Request ? input.url : input, location.href);

  return (
    method !== "GET" && method !== "HEAD" && (origin === location.origin || origin === apiOrigin)
  );
}

/** A streamed answer, such as a code run's result, is still on its way after its headers arrive. */
async function arrivesWhole(response: Response): Promise<void> {
  await response.clone().body?.pipeTo(new WritableStream());
}

function sendWrite(request: Promise<Response>): Promise<Response> {
  const settled = request.then(arrivesWhole);
  const settle = () => writes.delete(settled);

  writes.add(settled);
  void settled.then(settle, settle);

  return request.then((response) => {
    if (!response.ok) {
      void reloadIfReleaseGone({ whenIdle: false });
    }

    return response;
  });
}

/**
 * A tab learns its release is gone before the learner acts: when it comes back into view, regains
 * focus or reconnects. A write that fails, a Server Action the server can't find included, checks at
 * once. Next.js already reloads a navigation that reaches another deployment. Runs once before
 * hydration (`instrumentation-client.ts`).
 */
export function watchRelease({ apiUrl }: { apiUrl?: string } = {}): void {
  const own = getRelease();

  if (!own) {
    return;
  }

  if (readReloadedFrom() !== own) {
    noteReloadedFrom(null);
  }

  apiOrigin = apiUrl ? new URL(apiUrl).origin : null;
  lastCheck = Date.now();

  document.addEventListener("visibilitychange", checkOnReturn);
  globalThis.addEventListener("focus", checkOnReturn);
  globalThis.addEventListener("online", checkOnReturn);
  globalThis.addEventListener("pageshow", checkOnReturn);

  const send = globalThis.fetch;

  globalThis.fetch = (input, init) => {
    const response = send(input, init);
    return isWrite(input, init) ? sendWrite(response) : response;
  };
}
