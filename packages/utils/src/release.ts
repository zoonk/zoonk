import { MS_PER_MINUTE } from "./date";

export const RELEASE_PATH = "/api/release";

const RECHECK_MS = MS_PER_MINUTE;
const RELOADED_FROM_KEY = "release-reloaded-from";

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

function noteReloadedFrom(release: string) {
  try {
    sessionStorage.setItem(RELOADED_FROM_KEY, release);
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
    });

    const served = response.ok ? await response.text() : "";
    return served !== "" && served !== own;
  } catch {
    return false;
  }
}

/**
 * Reloads at the same address, which keeps the learner's place: every screen keeps what it hasn't
 * sent on the device, as it must for a phone that discards the tab. Once per release, so a reload
 * that came back on the same deployment doesn't repeat.
 */
export function reloadIfReleaseGone(): Promise<boolean> {
  const own = getRelease();

  if (!own || readReloadedFrom() === own) {
    return Promise.resolve(false);
  }

  lastCheck = Date.now();

  checking ??= isReleaseGone(own)
    .then((gone) => {
      if (gone) {
        noteReloadedFrom(own);
        location.reload();
      }

      return gone;
    })
    .finally(() => {
      checking = null;
    });

  return checking;
}

function checkOnReturn() {
  if (document.visibilityState === "visible" && Date.now() - lastCheck >= RECHECK_MS) {
    void reloadIfReleaseGone();
  }
}

function isFailedWrite(input: RequestInfo | URL, init: RequestInit | undefined, response: Response) {
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const url = new URL(input instanceof Request ? input.url : input, location.href);
  return !response.ok && method !== "GET" && method !== "HEAD" && url.origin === location.origin;
}

/**
 * A tab learns its release is gone before the learner acts: when it comes back into view, regains
 * focus or reconnects. A write that fails, a Server Action the server can't find included, checks at
 * once. Next.js already reloads a navigation that reaches another deployment. Runs once before
 * hydration (`instrumentation-client.ts`).
 */
export function watchRelease(): void {
  if (!getRelease()) {
    return;
  }

  lastCheck = Date.now();

  document.addEventListener("visibilitychange", checkOnReturn);
  globalThis.addEventListener("focus", checkOnReturn);
  globalThis.addEventListener("online", checkOnReturn);
  globalThis.addEventListener("pageshow", checkOnReturn);

  const send = globalThis.fetch;

  globalThis.fetch = async (input, init) => {
    const response = await send(input, init);

    if (isFailedWrite(input, init, response)) {
      void reloadIfReleaseGone();
    }

    return response;
  };
}
