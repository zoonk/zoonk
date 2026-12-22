import { readFileSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { GatewayInvalidRequestError } from "@ai-sdk/gateway";
import { logWarning } from "@zoonk/utils/logger";
import { MISSING_LOCAL_KEY } from "./local-budget";

/**
 * Production and preview deployments run on Vercel. Everything else (an eval, a re-read, a dev
 * server, a script, a cloud agent) runs on a contributor's machine and spends the local budget;
 * `vercel dev` sets `VERCEL` too, with `VERCEL_ENV=development`.
 */
export function isLocalRun(): boolean {
  return !process.env.VERCEL || process.env.VERCEL_ENV === "development";
}

/** AI Gateway takes tags of 1 to 64 characters. */
const MAX_TAG = 64;

/** The checkout's branch, read from `.git` without starting git on every call. */
function readBranch(start: string): string {
  let directory = start;

  while (true) {
    const git = join(directory, ".git");
    const info = statSync(git, { throwIfNoEntry: false });

    if (info) {
      const gitDirectory = info.isFile()
        ? readFileSync(git, "utf8")
            .replace(/^gitdir:\s*/u, "")
            .trim()
        : git;

      const head = readFileSync(join(gitDirectory, "HEAD"), "utf8").trim();
      return head.replace(/^ref: refs\/heads\//u, "") || basename(directory);
    }

    const parent = dirname(directory);

    if (parent === directory) {
      return basename(start);
    }

    directory = parent;
  }
}

let branchTag: string | undefined;

/** `pnpm ai:spend` groups the month's spend by this tag, so each branch's work shows apart. */
function localSpendTag(): string {
  if (branchTag === undefined) {
    try {
      branchTag = readBranch(process.cwd());
    } catch (error) {
      logWarning("Couldn't read the checkout's branch for the spend tag; using its folder", {
        error,
      });

      branchTag = basename(process.cwd());
    }

    branchTag = branchTag.slice(0, MAX_TAG) || "unknown";
  }

  return branchTag;
}

/**
 * Every gateway call from a contributor's machine carries these headers. It goes out only with the
 * local AI key, whose budget AI Gateway enforces across machines (a Vercel login's spend has
 * none), and carries its branch as a reporting tag. A stop is a non-retryable error, since the
 * Gateway SDK retries unknown fetch failures.
 */
export function toLocalGatewayHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);

  if (headers.get("ai-gateway-auth-method") === "oidc" || !headers.get("authorization")) {
    throw new GatewayInvalidRequestError({ message: MISSING_LOCAL_KEY });
  }

  headers.set("ai-reporting-tags", localSpendTag());
  return headers;
}

export function withLocalGateway(send: typeof fetch = globalThis.fetch): typeof fetch {
  return async (input, init) =>
    send(input, { ...init, headers: toLocalGatewayHeaders(init?.headers) });
}
