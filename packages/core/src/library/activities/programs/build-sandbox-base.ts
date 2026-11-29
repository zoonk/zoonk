import "server-only";
import { randomUUID } from "node:crypto";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { logInfo } from "@zoonk/utils/logger";
import { executeSandboxProgram } from "./execute-sandbox-program";
import { type SandboxLanguage } from "./program-languages";
import { baseRecipe } from "./sandbox-bases";
import {
  type ProgramSandbox,
  type SandboxOptions,
  createSandboxDriver,
  sandboxBase,
} from "./sandbox-driver";
import {
  SANDBOX_TOOLCHAINS,
  compileSeconds,
  runBudgetMs,
  sandboxCostMicros,
} from "./sandbox-languages";
import { SANDBOX_STAGING_DIR, SANDBOX_WRAPPER_PATH } from "./sandbox-wrapper";

const EXPECTED_SETUID = [
  "/usr/bin/chfn",
  "/usr/bin/chsh",
  "/usr/bin/gpasswd",
  "/usr/bin/mount",
  "/usr/bin/passwd",
  "/usr/bin/su",
  "/usr/bin/sudo.ws",
  "/usr/bin/umount",
].join(" ");

const CHECK_SECONDS = 20;
const CHECK_OUTPUT_BYTES = 65_536;
const TIMED_OUT = 137;
const ERROR_LINE = 3;
const MIN_COMPILE_HEADROOM = 0.5;

type VerifyFork = "all" | "new" | "none";

/** Run as the learner through the wrapper; prints each way out it finds and fails if there is one. */
const ISOLATION_CHECK = `
run=$1
failures=()
sudo -n true >/dev/null 2>&1 && failures+=("sudo runs")
for target in /vercel/sandbox ${SANDBOX_STAGING_DIR} "${SANDBOX_STAGING_DIR}/$run" /usr/local/bin /opt /usr /usr/bin; do
  if (: > "$target/.zoonk-isolation") 2>/dev/null; then
    failures+=("writes $target")
    rm -f "$target/.zoonk-isolation"
  fi
done
[[ -w ${SANDBOX_WRAPPER_PATH} ]] && failures+=("writes the wrapper")
setuid=$(find / \\( -path /proc -o -path /sys \\) -prune -o -perm -4000 -type f -print 2>/dev/null | sort | paste -sd ' ')
[[ "$setuid" == "${EXPECTED_SETUID}" ]] || failures+=("setuid binaries are: $setuid")
timeout 3 bash -c ': > /dev/tcp/1.1.1.1/443' 2>/dev/null && failures+=("connects out")
printf '%s\\n' "\${failures[@]}"
(( \${#failures[@]} == 0 ))
`;

/** A learner in a real fork can't escalate, change what runs them, or reach the network, and a run past its limit times out. */
async function checkIsolation({
  language,
  sandbox,
}: {
  language: SandboxLanguage;
  sandbox: ProgramSandbox;
}) {
  const runId = randomUUID();
  const staged = `${SANDBOX_STAGING_DIR}/${runId}`;
  const wrapper = (args: string[]) => sandbox.run({ args, cmd: SANDBOX_WRAPPER_PATH, sudo: true });
  const cap = String(CHECK_OUTPUT_BYTES);

  await sandbox.write([{ content: ISOLATION_CHECK, path: `${staged}/isolation.sh` }]);

  try {
    if ((await wrapper(["prepare", runId, "isolation.sh"])) !== 0) {
      throw new Error(`${language} isolation check could not start`);
    }

    if (
      (await wrapper(["run", runId, String(CHECK_SECONDS), cap, "bash", "isolation.sh", runId])) !==
      0
    ) {
      const found = await sandbox.read(`${staged}/run.stdout`);
      throw new Error(`${language} fork lets the learner out: ${found}`);
    }

    const looping = await wrapper([
      "compile",
      runId,
      "1",
      cap,
      "bash",
      "-c",
      "while :; do :; done",
    ]);

    if (looping !== TIMED_OUT) {
      throw new Error(
        `${language} fork reported a run past its limit as ${looping}, not a time-out`,
      );
    }
  } finally {
    await wrapper(["clean", runId]);
  }
}

async function smokePrograms({
  began,
  language,
  sandbox,
}: {
  began: number;
  language: SandboxLanguage;
  sandbox: ProgramSandbox;
}) {
  const { hello, invalid } = SANDBOX_TOOLCHAINS[language].smoke;
  const timings = { compileMs: 0, firstOutputMs: 0 };
  const runId = randomUUID();

  const observed: ProgramSandbox = {
    ...sandbox,
    read: async (path) => {
      const output = await sandbox.read(path);

      if (path === `${SANDBOX_STAGING_DIR}/${runId}/run.stdout`) {
        timings.firstOutputMs = performance.now() - began;
      }

      return output;
    },
    run: async (command) => {
      const started = performance.now();
      const exitCode = await sandbox.run(command);

      if (command.args[0] === "compile") {
        timings.compileMs = performance.now() - started;
      }

      return exitCode;
    },
  };

  const good = await executeSandboxProgram({ code: hello, language, runId, sandbox: observed });

  if (good.stop !== "done" || good.output.trim() !== "hello") {
    throw new Error(`${language} hello smoke failed (${good.stop}): ${good.errorOutput}`);
  }

  const bad = await executeSandboxProgram({
    code: invalid,
    language,
    runId: randomUUID(),
    sandbox,
  });

  if (bad.stop !== "error" || bad.error?.line !== ERROR_LINE) {
    throw new Error(
      `${language} syntax smoke expected line ${ERROR_LINE}, got ${bad.error?.line ?? "no line"} (${bad.stop}): ${bad.errorOutput}`,
    );
  }

  const compileLimitMs = compileSeconds(language) * MS_PER_SECOND;
  const compileMs = Math.round(timings.compileMs);

  if (timings.compileMs > compileLimitMs * (1 - MIN_COMPILE_HEADROOM)) {
    throw new Error(
      `${language} hello compile took ${compileMs} ms of its ${compileLimitMs} ms limit`,
    );
  }

  return {
    compileHeadroomMs: compileLimitMs - compileMs,
    compileLimitMs,
    compileMs,
    firstOutputMs: Math.round(timings.firstOutputMs),
  };
}

async function buildBase({
  base,
  began,
  language,
}: {
  base: Awaited<ReturnType<typeof sandboxBase>>;
  began: number;
  language: SandboxLanguage;
}) {
  try {
    const sandbox = await base.install(baseRecipe(language));
    await smokePrograms({ began, language, sandbox });
    const snapshotBytes = await base.seal();
    logInfo(language, { buildMs: Math.round(performance.now() - began), snapshotBytes });
  } catch (error) {
    await safeAsync(() => base.stop());
    throw error;
  }
}

async function smokeSandboxFork({
  language,
  options,
}: {
  language: SandboxLanguage;
  options?: SandboxOptions;
}) {
  const began = performance.now();

  const sandbox = await createSandboxDriver(options).fork({
    deleteOnStop: true,
    language,
    name: `check-${randomUUID()}`,
    timeoutMs: 2 * runBudgetMs(language),
  });

  try {
    const smoke = await smokePrograms({ began, language, sandbox });
    await checkIsolation({ language, sandbox });
    logInfo(language, { ...smoke, sandboxCostMicros: sandboxCostMicros(language) });
  } finally {
    await sandbox.stop();
  }
}

export async function buildSandboxBase({
  language,
  options,
  verifyFork,
}: {
  language: SandboxLanguage;
  options?: SandboxOptions;
  verifyFork: VerifyFork;
}) {
  const began = performance.now();
  const base = await sandboxBase({ language, options });

  if (!base.alreadyBuilt) {
    await buildBase({ base, began, language });
  }

  if (
    verifyFork === "all" ||
    (verifyFork === "new" && (!base.alreadyBuilt || !base.alreadyVerified))
  ) {
    await smokeSandboxFork({ language, options });
    await base.markVerified();
  }

  logInfo(`${language} base ready`);
}
