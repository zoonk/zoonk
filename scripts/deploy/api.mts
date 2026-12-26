import { setTimeout } from "node:timers/promises";
import { z } from "zod";
import { requiredEnv } from "./config.mts";

const API_TIMEOUT_MS = 60_000;
const HTTP_NOT_FOUND = 404;
const POLL_INTERVAL_MS = 10_000;
const WAIT_LIMIT_MS = 2_400_000;

export async function request({
  url,
  token,
  method = "GET",
  body,
  nullWhenMissing = method === "DELETE",
}: {
  url: URL;
  token: string;
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  nullWhenMissing?: boolean;
}): Promise<unknown> {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", authorization: `Bearer ${token}` },
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });

  if (nullWhenMissing && response.status === HTTP_NOT_FOUND) {
    return null;
  }

  if (!response.ok) {
    // Provider error bodies can echo credentials from the request.
    throw new Error(`${url.hostname}${url.pathname}: HTTP ${response.status}`);
  }

  // Some writes, such as a promotion, answer with an empty body.
  const text = await response.text();
  const data: unknown = text ? JSON.parse(text) : null;
  return data;
}

export function vercel({
  path,
  method,
  body,
  nullWhenMissing,
  query,
}: {
  path: string;
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  nullWhenMissing?: boolean;
  query?: Record<string, string>;
}): Promise<unknown> {
  const url = new URL(path, "https://api.vercel.com");
  url.search = new URLSearchParams({ teamId: requiredEnv("VERCEL_ORG_ID"), ...query }).toString();
  return request({ body, method, nullWhenMissing, token: requiredEnv("VERCEL_TOKEN"), url });
}

/** Null for a domain that serves nothing, as a new app's does until its first release. */
export function getServedDeployment(domain: string): Promise<unknown> {
  return vercel({ nullWhenMissing: true, path: `/v13/deployments/${domain}` });
}

export async function getTeamSlug(): Promise<string> {
  const team = z
    .object({ slug: z.string() })
    .parse(await vercel({ path: `/v2/teams/${requiredEnv("VERCEL_ORG_ID")}` }));

  return team.slug;
}

export function github(
  path: string,
  write: { body?: unknown; method?: "POST" | "DELETE" } = {},
): Promise<unknown> {
  return request({
    ...write,
    token: requiredEnv("GH_TOKEN"),
    url: new URL(`/repos/${requiredEnv("GITHUB_REPOSITORY")}/${path}`, "https://api.github.com"),
  });
}

const ciRunsSchema = z.object({
  workflow_runs: z.array(
    z.object({
      conclusion: z.string().nullable(),
      event: z.string(),
      head_branch: z.string(),
      id: z.number(),
      status: z.string(),
    }),
  ),
});

export async function getCIRuns(sha: string) {
  const response = await github(`actions/workflows/ci.yml/runs?head_sha=${sha}&per_page=100`);
  return ciRunsSchema.parse(response).workflow_runs;
}

export async function waitFor<T>({
  check,
  description,
  intervalMs = POLL_INTERVAL_MS,
  deadline = Date.now() + WAIT_LIMIT_MS,
}: {
  check: () => Promise<T | undefined>;
  description: string;
  intervalMs?: number;
  deadline?: number;
}): Promise<T> {
  if (Date.now() > deadline) {
    throw new Error(`Timed out waiting for ${description}`);
  }

  const result = await check();

  if (result !== undefined) {
    return result;
  }

  await setTimeout(intervalMs);
  return waitFor({ check, deadline, description, intervalMs });
}

/** Lets every task finish before one that failed throws, so it never stops the others halfway. */
export async function finishAll<T>({
  failure,
  tasks,
}: {
  failure: string;
  tasks: Promise<T>[];
}): Promise<T[]> {
  const results = await Promise.allSettled(tasks);
  const failures = results.filter((result) => result.status === "rejected");

  if (failures.length > 0) {
    throw new AggregateError(
      failures.map((result) => {
        const error: unknown = result.reason;
        return error;
      }),
      `${failures.length} ${failure}`,
    );
  }

  return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}
