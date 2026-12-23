import { spawnSync } from "node:child_process";
import { accessSync, constants, existsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { getString } from "../../../../packages/utils/src/json.ts";
import manifest from "../../package.json" with { type: "json" };
import { CliError } from "../errors.ts";
import { sendRequest, unexpectedResponse } from "../http.ts";

export const VERSION = manifest.version;

/** npm's own setting, for a company with a registry of its own. */
const REGISTRY = process.env.npm_config_registry ?? "https://registry.npmjs.org";
const REGISTRY_TIMEOUT_MS = 10_000;

/** It ends up in a command, so nothing but a version gets through. */
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/u;

const IS_WINDOWS = process.platform === "win32";

const RUNNERS = [
  { command: "npx", folder: /[\\/]_npx[\\/]/u },
  { command: "pnpm dlx", folder: /[\\/]dlx[\\/]/u },
  { command: "bunx", folder: /[\\/]bunx-/u },
];

const MANAGERS = [
  { folder: /[\\/]global[\\/]v?\d+[\\/]/u, install: ["pnpm", "add", "-g"] },
  { folder: /[\\/]install[\\/]global[\\/]node_modules[\\/]/u, install: ["bun", "add", "-g"] },
  { folder: /[\\/]yarn[\\/](?:data[\\/])?global[\\/]/iu, install: ["yarn", "global", "add"] },
];

type Install = { args: string[]; needsRoot: boolean };

function canWrite(folder: string): boolean {
  try {
    accessSync(folder, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * npm has a global folder for each Node.js on the computer, so the one that holds this copy is named.
 * A project's own copy has no launcher there.
 */
function findNpmInstall(file: string): Install | null {
  const modules = dirname(dirname(file));
  const parent = dirname(modules);
  const prefix = !IS_WINDOWS && basename(parent) === "lib" ? dirname(parent) : parent;
  const launcher = IS_WINDOWS ? join(prefix, "zoonk.cmd") : join(prefix, "bin", "zoonk");

  return existsSync(launcher)
    ? {
        args: ["npm", "install", "-g", "--prefix", prefix],
        needsRoot: !IS_WINDOWS && !canWrite(modules),
      }
    : null;
}

function findInstall(file: string, places: string): Install | null {
  const manager = MANAGERS.find(({ folder }) => folder.test(places));
  return manager ? { args: manager.install, needsRoot: false } : findNpmInstall(file);
}

function toCommand(args: readonly string[]): string {
  return args.map((arg) => (/^[\w@%+=:,./\\-]+$/u.test(arg) ? arg : `"${arg}"`)).join(" ");
}

function byHand(problem: string, args: readonly string[]): CliError {
  return new CliError(`${problem} To do it yourself, run:\n  ${toCommand(args)}`);
}

async function findLatest(): Promise<string> {
  const url = new URL("zoonk/latest", REGISTRY.endsWith("/") ? REGISTRY : `${REGISTRY}/`);

  const result = await sendRequest(url, { signal: AbortSignal.timeout(REGISTRY_TIMEOUT_MS) });
  const version = getString(result.body, "version");

  if (!result.ok || !version || !VERSION_PATTERN.test(version)) {
    throw unexpectedResponse(result);
  }

  return version;
}

/** From the home folder, since a project's own settings can refuse or redirect a global install. */
function runInstall(args: readonly string[]) {
  const [command = "", ...rest] = args;
  const options = { cwd: homedir(), encoding: "utf8" } as const;

  // On Windows these are scripts, which only a shell can start.
  return IS_WINDOWS
    ? spawnSync(toCommand(args), { ...options, shell: true })
    : spawnSync(command, rest, options);
}

/**
 * The exact version, never `@latest`: on a version's first day, pnpm answers that with the one before
 * and calls it done.
 */
export async function update() {
  const file = import.meta.filename;

  // pnpm runs a link, and what it points to doesn't say whether the package is installed.
  const places = `${process.argv[1] ?? ""}\n${file}`;
  const runner = RUNNERS.find(({ folder }) => folder.test(places));

  if (runner) {
    process.stderr.write(
      `Nothing to update: ${runner.command} runs zoonk without installing it. ` +
        `To always run the latest version: ${runner.command} zoonk@latest\n`,
    );

    return;
  }

  const install = findInstall(file, places);
  const args = install?.args ?? ["npm", "install", "-g"];

  const latest = await findLatest().catch((error: unknown) => {
    const problem = error instanceof CliError ? error.message : String(error);
    throw byHand(`Couldn't ask npm for the latest version. ${problem}`, [...args, "zoonk@latest"]);
  });

  if (latest === VERSION) {
    process.stderr.write(`Already on the latest version, ${VERSION}.\n`);
    return;
  }

  const wanted = [...args, `zoonk@${latest}`];

  if (!install) {
    throw byHand(
      `Version ${latest} is out, and this is ${VERSION}. Can't tell how it was installed, at ${file}.`,
      wanted,
    );
  }

  if (install.needsRoot) {
    throw byHand(
      `Version ${latest} is out, and this is ${VERSION}. Your account can't change ${dirname(import.meta.dirname)}.`,
      ["sudo", ...wanted],
    );
  }

  const result = runInstall(wanted);

  if (result.error) {
    throw byHand(`Version ${latest} is out, but ${args[0]} didn't start.`, wanted);
  }

  if (result.status !== 0) {
    process.stderr.write(`${result.stdout}${result.stderr}`);
    throw byHand(`Couldn't update from ${VERSION} to ${latest}.`, wanted);
  }

  process.stderr.write(`Updated from ${VERSION} to ${latest}.\n`);
}
