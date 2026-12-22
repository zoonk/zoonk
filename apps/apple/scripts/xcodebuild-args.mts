// Imported transitively by scripts/worktree/sweep.mts, so nothing here may come from node_modules.

import { execFileSync } from "node:child_process";
import { closeSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { availableParallelism, homedir } from "node:os";
import path from "node:path";
import { openExclusiveLock } from "../../../scripts/dev/exclusive-lock.mts";
import { applyCommandExit, runForegroundCommand } from "../../../scripts/dev/process.mts";
import { queueSlots } from "../../../scripts/dev/queue.mts";
import { swiftPackagesArguments } from "./swift-packages.mts";

const appleDirectory = path.resolve(import.meta.dirname, "..");

const DEFAULT_CAS_LIMIT_MB = 16_384;
const MAX_DEFAULT_JOBS = 6;

export const xcodeCasDirectory = path.join(homedir(), ".cache", "zoonk", "xcode-cas");

/** Its mtime is when a local build last used this Xcode build's CAS, so the sweep prunes old ones. */
export const CAS_LAST_USED_FILE = ".last-used";

const MACOS_PRIVATE_SYMLINKS = ["/private/tmp", "/private/var", "/private/etc"];

let cachedXcodeBuild: string | undefined;

function resolveRealPath(target: string): string {
  const resolved = path.resolve(target);

  try {
    return realpathSync(resolved);
  } catch {
    const parent = path.dirname(resolved);

    return parent === resolved
      ? resolved
      : path.join(resolveRealPath(parent), path.basename(resolved));
  }
}

function macosPrivateAlias(canonical: string): string | undefined {
  const root = MACOS_PRIVATE_SYMLINKS.find(
    (prefix) => canonical === prefix || canonical.startsWith(`${prefix}/`),
  );

  return root ? canonical.slice("/private".length) : undefined;
}

function prefixMappingEntries({ alias, target }: { alias: string; target: string }): string[] {
  const logical = path.resolve(target);
  const real = resolveRealPath(logical);
  const privateAlias = macosPrivateAlias(real);

  // Emit canonical realpath first and logical/symlinked aliases after: swiftc and clang accept
  // multiple mappings for the same prefix, while compilation-prefix-map.json keeps the last value
  // per key, matching the logical path xcodebuild passes under symlinked directories such as /tmp.
  const uniquePaths = [
    ...new Set([real, privateAlias, logical].filter((value): value is string => Boolean(value))),
  ];

  return uniquePaths.map((prefix) => `${prefix}=${alias}`);
}

function logicalWorkingDirectory(environment: Record<string, string | undefined>): string {
  const { PWD: pwd } = environment;

  return pwd && path.isAbsolute(pwd) && resolveRealPath(pwd) === resolveRealPath(process.cwd())
    ? path.resolve(pwd)
    : process.cwd();
}

export function readXcodeBuildVersion(): string | undefined {
  if (cachedXcodeBuild !== undefined) {
    return cachedXcodeBuild || undefined;
  }

  try {
    const output = execFileSync("xcodebuild", ["-version"], { encoding: "utf8" });
    cachedXcodeBuild = /Build version\s+(?<build>\S+)/u.exec(output)?.groups?.build ?? "";
  } catch {
    cachedXcodeBuild = "";
  }

  return cachedXcodeBuild || undefined;
}

function parsePositiveInt(raw: string | undefined, name: string): number | undefined {
  if (!raw) {
    return undefined;
  }

  const parsed = Number(raw);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }

  return parsed;
}

export function computeXcodeJobs(
  options: { cpus?: number; override?: string; queueCores?: string; slots?: number } = {},
): number {
  const cpus = options.cpus ?? availableParallelism();
  const slots = options.slots ?? queueSlots;
  const override = "override" in options ? options.override : process.env.ZOONK_XCODE_JOBS;
  const queueCores = "queueCores" in options ? options.queueCores : process.env.ZOONK_QUEUE_CORES;
  const explicit = parsePositiveInt(override, "ZOONK_XCODE_JOBS");

  if (explicit !== undefined) {
    return explicit;
  }

  const parsedQueueCores = Number(queueCores);

  const byBudget =
    Number.isInteger(parsedQueueCores) && parsedQueueCores > 0
      ? parsedQueueCores
      : Math.floor(cpus / Math.max(1, slots));

  return Math.max(1, Math.min(MAX_DEFAULT_JOBS, byBudget));
}

const parseCasLimitMb = (raw: string | undefined) =>
  parsePositiveInt(raw, "ZOONK_XCODE_CAS_LIMIT_MB") ?? DEFAULT_CAS_LIMIT_MB;

function prepareCasDirectory({
  baseDirectory = xcodeCasDirectory,
  xcodeBuild,
}: {
  baseDirectory?: string;
  xcodeBuild: string;
}): string {
  const directory = path.join(baseDirectory, xcodeBuild);
  const lock = openExclusiveLock({ lockPath: `${directory}.lock` });

  try {
    mkdirSync(directory, { recursive: true });
    writeFileSync(path.join(directory, CAS_LAST_USED_FILE), "");
  } finally {
    closeSync(lock);
  }

  return directory;
}

/**
 * Shared local xcodebuild flags: lockfile-keyed Swift packages, IDE index store disabled for CLI
 * builds, bounded `-jobs`, and for Debug builds Xcode's shared LLVM CAS with canonical prefix
 * mappings so fresh worktrees and separate DerivedData folders reuse compiled modules.
 */
export function xcodebuildLocalArguments({
  casBaseDirectory = xcodeCasDirectory,
  configuration = "Debug",
  cpus = availableParallelism(),
  derivedDataPath,
  environment = process.env,
  packagesArgs,
  projectDirectory = appleDirectory,
  slots = queueSlots,
  xcodeBuild,
}: {
  casBaseDirectory?: string;
  configuration?: string;
  cpus?: number;
  derivedDataPath: string;
  environment?: Record<string, string | undefined>;
  packagesArgs?: string[];
  projectDirectory?: string;
  slots?: number;
  xcodeBuild?: string;
}): string[] {
  if (environment.CI) {
    return [];
  }

  const resolvedPackages = packagesArgs ?? swiftPackagesArguments();

  const jobs = computeXcodeJobs({
    cpus,
    override: environment.ZOONK_XCODE_JOBS,
    queueCores: environment.ZOONK_QUEUE_CORES,
    slots,
  });

  const base = [...resolvedPackages, "COMPILER_INDEX_STORE_ENABLE=NO", "-jobs", String(jobs)];

  if (configuration === "Release" || environment.ZOONK_XCODE_CAS === "0") {
    return base;
  }

  const buildVersion = xcodeBuild ?? readXcodeBuildVersion();

  if (!buildVersion) {
    return base;
  }

  const casPath = prepareCasDirectory({
    baseDirectory: casBaseDirectory,
    xcodeBuild: buildVersion,
  });

  const limitMb = parseCasLimitMb(environment.ZOONK_XCODE_CAS_LIMIT_MB);
  const packagesDirIndex = resolvedPackages.indexOf("-clonedSourcePackagesDirPath");
  const packagesDir = packagesDirIndex === -1 ? undefined : resolvedPackages[packagesDirIndex + 1];

  const mappings = [
    ...prefixMappingEntries({ alias: "/^dd", target: derivedDataPath }),
    ...prefixMappingEntries({ alias: "/^apple", target: projectDirectory }),
    ...(packagesDir ? prefixMappingEntries({ alias: "/^packages", target: packagesDir }) : []),
  ].join(" ");

  return [
    ...base,
    "COMPILATION_CACHE_ENABLE_CACHING=YES",
    `COMPILATION_CACHE_CAS_PATH=${casPath}`,
    `COMPILATION_CACHE_LIMIT_SIZE=${limitMb}M`,
    "CLANG_ENABLE_PREFIX_MAPPING=YES",
    "CLANG_ENABLE_PROJECT_PREFIX_MAPPING=YES",
    "SWIFT_ENABLE_PREFIX_MAPPING=YES",
    "SWIFT_ENABLE_PROJECT_PREFIX_MAPPING=YES",
    `SWIFT_OTHER_PREFIX_MAPPINGS=${mappings}`,
    `CLANG_OTHER_PREFIX_MAPPINGS=${mappings}`,
  ];
}

export type SplitXcodebuildTestArgs = {
  buildArgs: string[];
  configuration: string;
  derivedDataPath: string;
  hasResultBundlePath: boolean;
  testArgs: string[];
};

const TEST_ONLY_VALUE_FLAGS = new Set([
  "-resultBundlePath",
  "-test-iterations",
  "-maximum-test-iterations",
  "-test-repetition-relaunch-enabled",
  "-test-timeouts-enabled",
  "-default-test-execution-time-allowance",
  "-parallel-testing-enabled",
]);

const TEST_ONLY_BOOLEAN_FLAGS = new Set(["-retry-tests-on-failure", "-run-tests-until-failure"]);

const SHARED_VALUE_FLAGS = new Set(["-only-testing", "-skip-testing"]);

function classifyTestArg({
  arg,
  args,
  cwd,
  index,
  state,
}: {
  arg: string;
  args: string[];
  cwd: string;
  index: number;
  state: SplitXcodebuildTestArgs;
}): number {
  const next = args[index + 1];

  if (arg === "test" && index === args.length - 1) {
    return 1;
  }

  if (arg === "-derivedDataPath" && next) {
    state.derivedDataPath = path.resolve(cwd, next);
    state.buildArgs.push(arg, next);
    return 2;
  }

  if (arg === "-configuration" && next) {
    state.configuration = next;
    state.buildArgs.push(arg, next);
    return 2;
  }

  if (TEST_ONLY_VALUE_FLAGS.has(arg) && next) {
    if (arg === "-resultBundlePath") {
      state.hasResultBundlePath = true;
    }

    state.testArgs.push(arg, next);
    return 2;
  }

  if (TEST_ONLY_BOOLEAN_FLAGS.has(arg)) {
    state.testArgs.push(arg);
    return 1;
  }

  if (SHARED_VALUE_FLAGS.has(arg) && next) {
    state.buildArgs.push(arg, next);
    state.testArgs.push(arg, next);
    return 2;
  }

  if (arg === "-quiet" || arg.startsWith("-only-testing:") || arg.startsWith("-skip-testing:")) {
    state.buildArgs.push(arg);
    state.testArgs.push(arg);
    return 1;
  }

  state.buildArgs.push(arg);
  return 1;
}

/**
 * Splits a single `xcodebuild ... test` invocation into Phase 1 (`build-for-testing` without a
 * simulator) and Phase 2 (`test-without-building` on a leased simulator). Keeps execution-only
 * flags (result bundles, repetition policies) on Phase 2.
 */
export function splitXcodebuildTestArgs({
  args,
  cwd = logicalWorkingDirectory(process.env),
}: {
  args: string[];
  cwd?: string;
}): SplitXcodebuildTestArgs {
  const state: SplitXcodebuildTestArgs = {
    buildArgs: [],
    configuration: "Debug",
    derivedDataPath: path.join(cwd, "DerivedData", "Make"),
    hasResultBundlePath: false,
    testArgs: [],
  };

  let index = 0;

  while (index < args.length) {
    index += classifyTestArg({ arg: args[index] ?? "", args, cwd, index, state });
  }

  return state;
}

function parseWrapperArgs({ argv, cwd }: { argv: string[]; cwd: string }) {
  let configuration = "Debug";
  let derivedDataPath = path.join(cwd, "DerivedData", "Make");
  let index = 0;

  while (index < argv.length) {
    const [arg, next] = [argv[index], argv[index + 1]];

    if (arg === "--derived-data" && next) {
      derivedDataPath = path.resolve(cwd, next);
      index += 2;
    } else if (arg === "--configuration" && next) {
      configuration = next;
      index += 2;
    } else {
      break;
    }
  }

  const [command, ...commandArgs] = argv.slice(index);
  return { command, commandArgs, configuration, derivedDataPath };
}

// With a command, injects local flags into xcodebuild; alone, prints them.
if (import.meta.main) {
  const cwd = logicalWorkingDirectory(process.env);

  const { command, commandArgs, configuration, derivedDataPath } = parseWrapperArgs({
    argv: process.argv.slice(2),
    cwd,
  });

  const projectDirectory =
    resolveRealPath(cwd) === resolveRealPath(appleDirectory) ? cwd : appleDirectory;

  const localArgs = xcodebuildLocalArguments({ configuration, derivedDataPath, projectDirectory });

  if (command) {
    applyCommandExit(
      await runForegroundCommand({
        args: [...localArgs, ...commandArgs],
        command,
        currentDirectory: process.cwd(),
        environment: process.env,
      }),
    );
  } else {
    process.stdout.write(`${localArgs.join(" ")}\n`);
  }
}
