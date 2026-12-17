import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { applyCommandExit, runForegroundCommand } from "../dev/process.mts";
import { sendToGitHubWhenBusy, waitForTurn } from "../dev/queue.mts";
import { claimServicePort } from "../dev/service-port.mts";
import { startLiveCallApi } from "./live-call-api.mts";
import { startLiveCallTestProvider } from "./live-call-provider-bridge.mts";

/**
 * `pnpm e2e:main`, in any checkout with its own E2E database. CI's `e2e:suite` passes `--prebuilt`:
 * its job migrated the database and restored both apps from turbo's cache first (`e2e-main.yml`).
 */
const repository = resolve(import.meta.dirname, "../..");
const prebuilt = process.argv.includes("--prebuilt");
const playwrightArgs = process.argv.slice(2).filter((arg) => arg !== "--prebuilt");

/** Unallocated port range below macOS's 49152 ephemeral range: 4,000 even/odd pairs. */
const CHECKOUT_PORT_BASE = 41_000;
const CHECKOUT_PORT_PAIRS = 4000;
const DETERMINISTIC_PAIR_ATTEMPTS = 16;

if (process.env.CODEX_SANDBOX && process.env.CODEX_SANDBOX !== "none") {
  throw new Error("Refusing Main E2E startup under the restricted sandbox.");
}

if (playwrightArgs.length === 0) {
  sendToGitHubWhenBusy("ci.yml");
}

const turn = await waitForTurn();
// The build and Playwright's own queued step start inside this turn instead of waiting behind it.
Object.assign(process.env, turn?.environment);

const bridge = await startLiveCallTestProvider();
process.env.LIVE_CALL_TEST_PROVIDER_URL = bridge.url;

async function run({
  args,
  environment = process.env,
}: {
  args: string[];
  environment?: NodeJS.ProcessEnv;
}): Promise<boolean> {
  const result = await runForegroundCommand({
    args,
    command: "pnpm",
    currentDirectory: repository,
    environment,
  });

  if (result.code === 0 && !result.signal) {
    return true;
  }

  applyCommandExit(result);
  return false;
}

function getCheckoutPairIndex(checkout: string): number {
  const digest = createHash("sha256").update(realpathSync(checkout)).digest();
  return digest.readUInt32BE(0) % CHECKOUT_PORT_PAIRS;
}

async function tryClaimPair({
  apiPort,
  mainPort,
  stateDirectory,
}: {
  apiPort: number;
  mainPort: number;
  stateDirectory: string;
}): Promise<{ api: number; main: number; release: () => void } | null> {
  let apiClaim: { port: number; release: () => void } | null = null;

  try {
    apiClaim = await claimServicePort({ fixedPort: String(apiPort), stateDirectory });
    const mainClaim = await claimServicePort({ fixedPort: String(mainPort), stateDirectory });

    return {
      api: apiClaim.port,
      main: mainClaim.port,
      release: () => {
        mainClaim.release();
        apiClaim?.release();
      },
    };
  } catch {
    apiClaim?.release();
    return null;
  }
}

async function claimCheckoutPorts(
  checkout: string,
): Promise<{ api: string; main: string; release: () => void }> {
  const stateDirectory =
    process.env.E2E_PORT_STATE_DIR || join(homedir(), ".portless-zoonk", "app-ports");

  const startPair = getCheckoutPairIndex(checkout);

  for (let offset = 0; offset < DETERMINISTIC_PAIR_ATTEMPTS; offset += 1) {
    const pairIndex = (startPair + offset) % CHECKOUT_PORT_PAIRS;
    const apiPort = CHECKOUT_PORT_BASE + pairIndex * 2;

    // oxlint-disable-next-line no-await-in-loop -- try the next deterministic pair only when this one is claimed
    const claimed = await tryClaimPair({ apiPort, mainPort: apiPort + 1, stateDirectory });

    if (claimed) {
      return {
        api: `http://localhost:${claimed.api}`,
        main: `http://localhost:${claimed.main}`,
        release: claimed.release,
      };
    }
  }

  const apiClaim = await claimServicePort({ stateDirectory });

  try {
    const mainClaim = await claimServicePort({ stateDirectory });

    return {
      api: `http://localhost:${apiClaim.port}`,
      main: `http://localhost:${mainClaim.port}`,
      release: () => {
        mainClaim.release();
        apiClaim.release();
      },
    };
  } catch (error) {
    apiClaim.release();
    throw error;
  }
}

/**
 * Each app's build bakes in the other's address, so a local run claims deterministic per-checkout
 * ports (keeping turbo's `build:e2e` cache warm across runs) and a prebuilt run uses the ones it
 * was built with.
 */
async function getServiceUrls(): Promise<{ api: string; main: string; release: () => void }> {
  if (!prebuilt) {
    return claimCheckoutPorts(repository);
  }

  const { E2E_API_URL: api, MAIN_APP_URL: main } = process.env;

  if (!api || !main) {
    throw new Error(
      "A prebuilt run needs the E2E_API_URL and MAIN_APP_URL the apps were built with.",
    );
  }

  return {
    api,
    main,
    release: () => {
      // Prebuilt runs reuse externally managed addresses and hold no port claims.
    },
  };
}

async function build(): Promise<boolean> {
  const migrated = await run({ args: ["--filter", "@zoonk/db", "db:setup:e2e"] });

  if (!migrated) {
    return false;
  }

  return run({
    args: [
      "turbo",
      "run",
      "build:e2e",
      // The build bakes in this checkout's ports and E2E env, so no other machine can replay it.
      "--cache=local:rw",
      "--filter",
      "main",
      "--filter",
      "api",
      "--env-mode=loose",
      "--log-order=stream",
      "--log-prefix=none",
    ],
  });
}

async function runMain() {
  const urls = await getServiceUrls();

  try {
    process.env.E2E_API_URL = urls.api;
    process.env.MAIN_APP_URL = urls.main;

    if (!prebuilt && !(await build())) {
      return;
    }

    const api = await startLiveCallApi({ port: Number(new URL(urls.api).port), repository });

    try {
      await run({ args: ["--filter", "main", "e2e", ...playwrightArgs] });
    } finally {
      await api.close();
    }
  } finally {
    urls.release();
  }
}

try {
  await runMain();
} finally {
  await bridge.close();
}
