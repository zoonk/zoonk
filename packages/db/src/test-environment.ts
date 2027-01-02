import { existsSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { asAppRole } from "./app-role.ts";
import { getLocalDatabaseUrl } from "./local-database.ts";

function readEnvironment(path: string): Record<string, string> {
  const values = existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};

  return Object.fromEntries(
    Object.entries(values).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}

type TestEnvironment = Record<string, string> & {
  DATABASE_URL: string;
  DATABASE_URL_UNPOOLED: string;
};

function pairDatabaseUrls(
  source: NodeJS.Dict<string>,
  fallback: TestEnvironment,
): Pick<TestEnvironment, "DATABASE_URL" | "DATABASE_URL_UNPOOLED"> {
  return {
    DATABASE_URL: source.DATABASE_URL || source.DATABASE_URL_UNPOOLED || fallback.DATABASE_URL,
    DATABASE_URL_UNPOOLED:
      source.DATABASE_URL_UNPOOLED || source.DATABASE_URL || fallback.DATABASE_URL_UNPOOLED,
  };
}

/**
 * Nothing on any machine answers here: port 0 can't be listened on, and browsers refuse it as a bad
 * port (https://fetch.spec.whatwg.org/#bad-port). Without an address, an app takes the live one.
 */
const NO_APP_URL = "http://localhost:0";

/** `pnpm e2e:main` and `pnpm e2e:sites` start an API beside the app and name both addresses. */
function withRunApps(environment: TestEnvironment): TestEnvironment {
  const { E2E_API_URL: api, MAIN_APP_URL: main } = process.env;

  return {
    ...environment,
    ...(api && { MAIN_APP_URL: main || NO_APP_URL, NEXT_PUBLIC_API_URL: api }),
  };
}

/**
 * Production closes an idle connection within milliseconds. A test that pauses for longer would open another for its
 * next query, and Postgres plans every query of a new one from nothing.
 */
const IDLE_MS = 1000;

/** Overrides a development URL in the shell, so migrations, Vitest, Playwright and E2E share one. */
export function getTestEnvironment(mode: "test" | "e2e"): TestEnvironment {
  const directory = resolve(import.meta.dirname, "..");
  const url = getLocalDatabaseUrl(mode);

  const defaults = {
    DATABASE_IDLE_MS: String(IDLE_MS),
    DATABASE_URL: url,
    DATABASE_URL_UNPOOLED: url,
    MAIN_APP_URL: NO_APP_URL,
    ...readEnvironment(resolve(directory, `.env.${mode}`)),
  };

  if (process.env.CI) {
    return withRunApps({
      ...Object.fromEntries(
        Object.entries(defaults).map(([key, value]) => [key, process.env[key] ?? value]),
      ),
      ...pairDatabaseUrls(process.env, defaults),
    });
  }

  const local = readEnvironment(resolve(directory, `.env.${mode}.local`));

  return withRunApps({
    // An app's own `.env` names its development address, which a build would bake in: as in CI, a
    // server's address is the port it listens on.
    ...(mode === "e2e" && { NEXT_PUBLIC_APP_DOMAIN: "" }),
    ...defaults,
    ...local,
    ...pairDatabaseUrls(local, defaults),
  });
}

export const TEST_RUN_DATABASE_MARKER = "_run_";

/** Core, API and Auth can share local PostgreSQL. CI runs two suites per database. */
const LOCAL_DATABASE_WORKERS = 3;
const CI_DATABASE_WORKERS = 4;
export const DATABASE_TEST_WORKERS = Math.min(
  process.env.CI ? CI_DATABASE_WORKERS : LOCAL_DATABASE_WORKERS,
  availableParallelism(),
);

/** For a stuck test, and not for one of GitHub's machines in a bad minute, when everything takes ten times as long. */
const CI_DATABASE_TIMEOUT_MS = 60_000;
/** While other agents build, a test can take ten times as long here. CI finds the stuck ones. */
const LOCAL_DATABASE_TIMEOUT_MS = 120_000;
export const DATABASE_TEST_TIMEOUT_MS = process.env.CI
  ? CI_DATABASE_TIMEOUT_MS
  : LOCAL_DATABASE_TIMEOUT_MS;

/** How long `expect.poll` looks: Vitest's 1 s runs out when a loaded machine starts a step late. */
export const DATABASE_TEST_POLL = { timeout: 10_000 };

/** Postgres cuts longer names short. */
const MAX_DATABASE_NAME_LENGTH = 63;

function toRunDatabaseUrl(url: string): string {
  const run = new URL(url);
  const name = `${decodeURIComponent(run.pathname.slice(1))}${TEST_RUN_DATABASE_MARKER}${process.pid}`;

  if (name.length > MAX_DATABASE_NAME_LENGTH) {
    throw new Error(`The test run's database name ${name} is longer than Postgres allows.`);
  }

  run.pathname = `/${encodeURIComponent(name)}`;
  return run.toString();
}

/**
 * The copy is named after the process, which runs both this config and the `test-database.ts`
 * global setup that creates it.
 */
export function getTestRunEnvironment(): TestEnvironment {
  const environment = getTestEnvironment("test");

  return {
    ...environment,
    DATABASE_URL: toRunDatabaseUrl(environment.DATABASE_URL),
    DATABASE_URL_UNPOOLED: toRunDatabaseUrl(environment.DATABASE_URL_UNPOOLED),
  };
}

export function getAppRunEnvironment(): TestEnvironment {
  const environment = getTestRunEnvironment();

  return {
    ...environment,
    DATABASE_URL: asAppRole(environment.DATABASE_URL),
    DATABASE_URL_UNPOOLED: asAppRole(environment.DATABASE_URL_UNPOOLED),
    TEST_OWNER_DATABASE_URL: environment.DATABASE_URL_UNPOOLED,
  };
}

export function getTestOwnerUrl(): string {
  const url = new URL(process.env.TEST_OWNER_DATABASE_URL ?? "");
  const app = new URL(process.env.DATABASE_URL ?? "");

  if (
    url.host !== app.host ||
    url.pathname !== app.pathname ||
    !url.pathname.includes(TEST_RUN_DATABASE_MARKER)
  ) {
    throw new Error("Owner access requires this suite's disposable database");
  }

  return url.href;
}
