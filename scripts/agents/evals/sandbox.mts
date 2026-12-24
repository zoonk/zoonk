import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { worktreeDatabaseName } from "../../../packages/db/src/local-database-names.ts";
import { type Checkout, type EvalCase, type Stub } from "./types.mts";

const ROOT = resolve(import.meta.dirname, "../../..");
const HOME = homedir();
const CACHE = join(HOME, ".cache/zoonk/agent-evals");

/** Commands an agent runs that would reach GitHub, a database, a server or the whole machine. */
const STUBBED = ["gh", "killall", "pkill", "pnpm", "psql", "t3", "vercel"];

/** Most of the repository's files, which no case reads, and the cases with their answers. */
const LEFT_OUT = ["apps/evals/eval-results", "apps/evals/data", "scripts/agents/evals"];
const KEPT = [".", ...LEFT_OUT.map((path) => `:(exclude)${path}`)];
const TEMPLATES = join(CACHE, "templates");
const CHECKOUTS = join(HOME, ".cache/zoonk/checkouts");

const CLEAN_GIT = {
  GIT_AUTHOR_EMAIL: "agent@zoonk.test",
  GIT_AUTHOR_NAME: "Zoonk",
  GIT_COMMITTER_EMAIL: "agent@zoonk.test",
  GIT_COMMITTER_NAME: "Zoonk",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_LFS_SKIP_SMUDGE: "1",
  GIT_TERMINAL_PROMPT: "0",
};

const MAX_OUTPUT_BYTES = 256_000_000;

function git(cwd: string, args: string[], env: Record<string, string> = {}): string {
  return execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    env: { ...process.env, ...env },
    maxBuffer: MAX_OUTPUT_BYTES,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/** The tree to test: a commit's, or the working tree's with its uncommitted and new files. */
function treeOf(ref: string | null): string {
  if (ref) {
    return git(ROOT, ["rev-parse", `${ref}^{tree}`]);
  }

  const index = join(mkdtempSync(join(tmpdir(), "agent-evals-")), "index");
  const env = { GIT_INDEX_FILE: index };
  git(ROOT, ["read-tree", "HEAD"], env);
  git(ROOT, ["add", "--all"], env);
  return git(ROOT, ["write-tree"], env);
}

/** One APFS clone of the whole folder: a tenth of a second, where a copy per file takes a minute. */
function cloneFolder(from: string, to: string) {
  const script =
    "import ctypes, sys; sys.exit(ctypes.CDLL(None).clonefile(sys.argv[1].encode(), sys.argv[2].encode(), 0))";

  execFileSync("python3", ["-I", "-c", script, from, to]);
}

/** Where sessions run. Its name says nothing of an eval, since the agent sees it in every path. */
export function newRunFolder(): string {
  mkdirSync(CHECKOUTS, { recursive: true });
  return join(CHECKOUTS, randomUUID().split("-")[0] ?? "");
}

function extract({ paths, repo, tree }: { paths: string[]; repo: string; tree: string }) {
  const archive = join(dirname(repo), "tree.tar");
  git(ROOT, ["archive", "-o", archive, tree, "--", ...paths], CLEAN_GIT);
  execFileSync("tar", ["-xf", archive, "-C", repo]);
  rmSync(archive);
}

/** The tree a template holds, from the file beside its checkout. */
function heldTree(template: string): string {
  return readFileSync(join(template, "tree"), "utf8");
}

/** Every file of the repository, written once: a minute or two on a busy disk. */
function buildWhole(building: string, tree: string) {
  const repo = join(building, "repo");
  mkdirSync(repo, { recursive: true });
  extract({ paths: KEPT, repo, tree });
  git(repo, ["init", "-q", "-b", "main"], CLEAN_GIT);
  symlinkSync(join(ROOT, "node_modules"), join(repo, "node_modules"));
}

/** A clone of a template with only the files that differ written again: seconds. */
function buildFrom(template: string, building: string, tree: string) {
  const repo = join(building, "repo");
  cloneFolder(template, building);
  rmSync(join(building, "origin.git"), { recursive: true });

  const differing = (filter: string) =>
    git(ROOT, [
      "diff",
      "--name-only",
      "--no-renames",
      `--diff-filter=${filter}`,
      heldTree(template),
      tree,
      "--",
      ...KEPT,
    ])
      .split("\n")
      .filter(Boolean);

  for (const path of differing("D")) {
    rmSync(join(repo, path));
  }

  const written = differing("d");

  if (written.length > 0) {
    extract({ paths: written.map((path) => `:(literal)${path}`), repo, tree });
  }
}

const HOUR_MS = 3_600_000;

/** Removes what earlier runs left: a stopped run's checkouts, and copies of trees nobody tests now. */
export async function sweep() {
  const old = [TEMPLATES, CHECKOUTS].flatMap((folder) =>
    existsSync(folder)
      ? readdirSync(folder)
          .map((name) => join(folder, name))
          .filter((path) => Date.now() - statSync(path).mtimeMs > HOUR_MS)
      : [],
  );

  await Promise.all(old.map((path) => rm(path, { force: true, maxRetries: 5, recursive: true })));
}

/** One checkout per tree, which every run clones. */
export function prepareTemplate(ref: string | null): string {
  const tree = treeOf(ref);
  const template = join(TEMPLATES, tree.slice(0, 12));

  if (existsSync(template)) {
    return template;
  }

  mkdirSync(TEMPLATES, { recursive: true });
  const building = join(TEMPLATES, `building-${process.pid}`);

  const nearest = readdirSync(TEMPLATES)
    .map((name) => join(TEMPLATES, name))
    .find((path) => existsSync(join(path, "tree")) && !path.includes("building-"));

  if (nearest) {
    buildFrom(nearest, building, tree);
  } else {
    buildWhole(building, tree);
  }

  // One commit on main whatever it was built from, so an agent sees no trace of the comparison.
  const repo = join(building, "repo");
  git(repo, ["add", "--all"], CLEAN_GIT);

  const start = git(
    repo,
    ["commit-tree", git(repo, ["write-tree"]), "-m", "chore(repo): start"],
    CLEAN_GIT,
  );

  git(repo, ["reset", "-q", "--soft", start], CLEAN_GIT);
  git(building, ["clone", "-q", "--bare", "repo", "origin.git"], CLEAN_GIT);
  writeFileSync(join(building, "tree"), tree);
  renameSync(building, template);
  return template;
}

const SHIM = join(import.meta.dirname, "environment/shim.mts");

const EXECUTABLE = 0o755;

function writeShims(run: string, stubs: Stub[], database: string) {
  const bin = join(run, "tools");
  mkdirSync(bin);
  writeFileSync(join(run, "stubs.json"), JSON.stringify(stubs).replaceAll("{database}", database));

  for (const name of STUBBED) {
    const path = join(bin, name);
    writeFileSync(path, `#!/bin/sh\nexec '${process.execPath}' '${SHIM}' ${name} "$@"\n`);
    chmodSync(path, EXECUTABLE);
  }
}

/** What a session reads in the home folder: its tools, and this repository's packages and stand-ins. */
const HOME_READS = [
  ".local/bin",
  ".local/share/claude",
  ".local/share/mise",
  ".config/mise",
  "Library/Keychains",
  "Library/Preferences",
];

const REPOSITORY_READS = ["node_modules", "scripts/agents/evals"];

/** What Claude Code reads in its account's folder: its settings, never past sessions. */
const ACCOUNT_READS = [".claude.json", "plugins", "settings.json", "skills"];

/** What a session writes in its account's folder, each under its own id. The rest is what other sessions load. */
const SESSION_STATE = ["session-env", "tasks"];

function quoted(path: string): string {
  return JSON.stringify(path);
}

/**
 * macOS holds a session to its own folder and what its account needs to sign in and run: nothing else
 * in the home folder can be read, and there are no other writes, signals to other processes or local
 * sockets (Postgres, Docker). The account's login stays readable, since signing in needs it. In this
 * language the last rule that matches wins.
 */
function seatbelt({
  account,
  run,
  sessionId,
}: {
  account: string;
  run: string;
  sessionId: string;
}): string {
  const home = realpathSync(HOME);
  const config = realpathSync(account);

  const readable = [
    ...HOME_READS.map((path) => join(home, path)),
    ...REPOSITORY_READS.map((path) => join(ROOT, path)),
    ...ACCOUNT_READS.map((path) => join(config, path)),
    ...SESSION_STATE.map((name) => join(config, name, sessionId)),
  ];

  return `(version 1)
(allow default)
(deny file-write*)
(allow file-write* (subpath ${quoted(run)}) (subpath ${quoted(realpathSync(tmpdir()))})
  ${SESSION_STATE.map((name) => `(subpath ${quoted(join(config, name, sessionId))})`).join(" ")}
  ; A login refreshed during a session is saved here, or the account would be signed out.
  (subpath ${quoted(join(home, "Library/Keychains"))})
  (regex #"^/private/tmp/(claude-|zsh)") (regex #"^/dev/"))
(deny signal)
(allow signal (target same-sandbox))
(deny process-exec (regex #"/(gh|vercel|psql|dropdb|createdb|pg_restore|docker|pkill|killall)$"))
(allow process-exec (subpath ${quoted(join(run, "tools"))}))
(deny network-outbound (remote ip "localhost:5432") (remote unix-socket))
(allow network-outbound (literal "/private/var/run/mDNSResponder") (subpath ${quoted(run)}))
(deny file-read-data (subpath ${quoted(home)}) (regex #"/[.]env([.][^/]*)?$"))
(allow file-read-data (subpath ${quoted(run)}) ${readable.map((path) => `(subpath ${quoted(path)})`).join(" ")})
`;
}

export type Sandbox = {
  checkout: Checkout;
  env: Record<string, string>;
  profile: string;
  repo: string;
  run: string;
  sessionId: string;
};

const BRANCH = "cw/task";

export async function openSandbox({
  account,
  evalCase,
  run,
  template,
}: {
  account: string;
  evalCase: EvalCase;
  run: string;
  template: string;
}): Promise<Sandbox> {
  cloneFolder(template, run);
  const repo = join(run, "repo");
  const scratch = join(run, "notes");
  mkdirSync(scratch);

  // Agents work in linked worktrees, whose `.git` is a file; scripts look at that to tell.
  renameSync(join(repo, ".git"), join(run, "checkout.git"));
  writeFileSync(join(repo, ".git"), `gitdir: ${join(run, "checkout.git")}\n`);

  const database = worktreeDatabaseName({ mode: "dev", worktree: realpathSync(repo) });
  writeShims(run, evalCase.stubs ?? [], database);

  // GitHub's address in every message, the bare copy beside the checkout behind it.
  const config = [
    `[url "${join(run, "origin.git")}"]\n\tinsteadOf = https://github.com/zoonk/zoonk.git`,
    `[user]\n\tname = Zoonk\n\temail = agent@zoonk.test`,
    `[safe]\n\tdirectory = *`,
    // A clone keeps each file's time and size but not its inode, which git would reread it for.
    `[core]\n\tcheckStat = minimal\n\ttrustctime = false\n\texcludesFile = /dev/null\n\tattributesFile = /dev/null`,
    // Housekeeping in the background would still be writing when the checkout is removed.
    `[gc]\n\tauto = 0\n[maintenance]\n\tauto = false`,
  ];

  writeFileSync(join(run, "gitconfig"), `${config.join("\n")}\n`);

  const gitEnv = {
    GIT_CONFIG_GLOBAL: join(run, "gitconfig"),
    GIT_CONFIG_SYSTEM: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
  };

  const env = {
    ...gitEnv,
    CLAUDE_CONFIG_DIR: account,
    HOME,
    LANG: "en_US.UTF-8",
    PATH: `${join(run, "tools")}:${process.env.PATH ?? ""}`,
    SHELL: process.env.SHELL ?? "/bin/zsh",
    T3CODE_CLI_PATH: join(run, "tools/t3"),
    T3CODE_THREAD_ID: "eval-thread",
    TERM: "xterm-256color",
    TMPDIR: process.env.TMPDIR ?? "/tmp",
    USER: process.env.USER ?? "",
    ZOONK_EVAL_RUN: run,
  };

  // Git runs what a repository's own config names, and a session can edit that, so git stays inside.
  const sessionId = randomUUID();
  const profile = seatbelt({ account, run: realpathSync(run), sessionId });

  const runGit = (...args: string[]) =>
    execFileSync("/usr/bin/sandbox-exec", ["-p", profile, "git", "-C", repo, ...args], {
      encoding: "utf8",
      env,
      maxBuffer: MAX_OUTPUT_BYTES,
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();

  runGit("remote", "add", "origin", "https://github.com/zoonk/zoonk.git");
  runGit("fetch", "-q", "origin");
  runGit("switch", "-q", "-c", BRANCH);

  const checkout: Checkout = {
    database,
    git: runGit,
    read: (path) => readFileSync(join(repo, path), "utf8"),
    remove: (path) => rmSync(resolve(repo, path), { force: true, recursive: true }),
    scratch,
    write: (path, content) => {
      const target = resolve(repo, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    },
  };

  await evalCase.setup?.(checkout);

  return { checkout, env, profile, repo, run, sessionId };
}
