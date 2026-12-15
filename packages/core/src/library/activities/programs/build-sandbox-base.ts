import "server-only";
import { randomUUID } from "node:crypto";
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
import { SANDBOX_TOOLCHAINS, runBudgetMs } from "./sandbox-languages";
import { RUNTIME_SMOKE } from "./sandbox-runtime-smoke";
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

type SmokeTarget = { language: SandboxLanguage; sandbox: ProgramSandbox };

async function checkDiagnostic({
  code,
  kind,
  language,
  message,
  sandbox,
}: SmokeTarget & { code: string; kind: "syntax" | "runtime"; message: string }) {
  const result = await executeSandboxProgram({ code, language, runId: randomUUID(), sandbox });

  if (
    result.stop !== "error" ||
    result.error?.line !== ERROR_LINE ||
    result.error.message !== message
  ) {
    throw new Error(
      `${language} ${kind} smoke expected line ${ERROR_LINE}: ${message}. Got ${result.stop} ${JSON.stringify(result.error)}. Output: ${result.errorOutput}`,
    );
  }
}

async function smokePrograms({ language, sandbox }: SmokeTarget) {
  const { hello, invalid, message } = SANDBOX_TOOLCHAINS[language].smoke;
  const good = await executeSandboxProgram({ code: hello, language, runId: randomUUID(), sandbox });

  if (good.stop !== "done" || good.output.trim() !== "hello" || good.errorOutput !== "") {
    throw new Error(`${language} hello smoke failed (${good.stop}): ${good.errorOutput}`);
  }

  await checkDiagnostic({ code: invalid, kind: "syntax", language, message, sandbox });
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
    await smokePrograms({ language, sandbox });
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
  const runtimeSmoke = RUNTIME_SMOKE[language];

  const sandbox = await createSandboxDriver(options).fork({
    deleteOnStop: true,
    language,
    name: `check-${randomUUID()}`,
    timeoutMs: (runtimeSmoke ? 3 : 2) * runBudgetMs(language),
  });

  try {
    await smokePrograms({ language, sandbox });

    if (runtimeSmoke) {
      await checkDiagnostic({ ...runtimeSmoke, kind: "runtime", language, sandbox });
    }

    await checkIsolation({ language, sandbox });
  } finally {
    await sandbox.stop();
  }
}

/**
 * Builds a language's base when its recipe is new, then checks a fork of it the way a learner's
 * run forks it, until one passes. A base that passed once isn't checked again.
 */
export async function buildSandboxBase({
  language,
  options,
}: {
  language: SandboxLanguage;
  options?: SandboxOptions;
}) {
  const began = performance.now();
  const base = await sandboxBase({ language, options });

  if (!base.alreadyBuilt) {
    await buildBase({ base, began, language });
  }

  if (!base.alreadyBuilt || !base.alreadyVerified) {
    await smokeSandboxFork({ language, options });
    await base.markVerified();
  }

  logInfo(`${language} base ready`);
}
