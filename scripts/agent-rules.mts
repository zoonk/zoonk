import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve } from "node:path";
import { z } from "zod";
import { committedSourceProblems } from "./verify/committed-source.mts";
import { instructionFileProblems } from "./verify/instruction-files.mts";
import { instructionNameProblems } from "./verify/instruction-names.mts";
import { thirdPartySkillProblems } from "./verify/third-party-skills.mts";

const ROOT = resolve(import.meta.dirname, "..");

const manifestSchema = z.object({ dependencies: z.record(z.string(), z.string()).default({}) });

function readOptional(path: string): string | null {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ? readFileSync(path, "utf8") : null;
}

function dependsOnNext(appDir: string): boolean {
  const manifest = readOptional(join(appDir, "package.json"));
  return manifest !== null && "next" in manifestSchema.parse(JSON.parse(manifest)).dependencies;
}

const NEXT_APPS = readdirSync(join(ROOT, "apps"))
  .map((name) => join(ROOT, "apps", name))
  .filter((appDir) => dependsOnNext(appDir));

const AGENT_FILES = [ROOT, ...NEXT_APPS].map((dir) => join(dir, "AGENTS.md"));

type NextAgentFileWriters = {
  writeAgentFeedbackFiles: (dir: string) => unknown;
  writeAgentFiles: (dir: string) => unknown;
};

function syncNextRules(appDir: string) {
  const require = createRequire(join(appDir, "package.json"));
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the writers `next dev` calls, which their blocks name.
  const writers = require("next/dist/server/lib/generate-agent-files.js") as NextAgentFileWriters;

  writers.writeAgentFiles(appDir);
  writers.writeAgentFeedbackFiles(appDir);
}

/** The learner's apps set it once, in the config they share. */
const SHARED_CONFIG = join(ROOT, "packages/learner-web/next-config.ts");

function setsAgentFeedback(path: string): boolean {
  return /^\s*agentFeedback: true,/mu.test(readOptional(path) ?? "");
}

function appsWithoutAgentFeedback(): string[] {
  return NEXT_APPS.filter((appDir) => {
    const config = join(appDir, "next.config.ts");
    const shared = readOptional(config)?.includes("createLearnerNextConfig(") ?? false;

    return !setsAgentFeedback(shared ? SHARED_CONFIG : config);
  }).map((appDir) => relative(ROOT, appDir));
}

function restore({ path, content }: { path: string; content: string | null }) {
  if (content === null) {
    rmSync(path, { force: true });
    return;
  }

  writeFileSync(path, content);
}

function syncAgentRules() {
  for (const appDir of NEXT_APPS) {
    syncNextRules(appDir);
  }
}

function findStaleAgentRules(): string[] {
  const before = AGENT_FILES.map((path) => ({ content: readOptional(path), path }));
  const changed = () => before.filter(({ content, path }) => readOptional(path) !== content);

  try {
    syncAgentRules();

    return changed().map(({ path }) => relative(ROOT, path));
  } finally {
    for (const file of changed()) {
      restore(file);
    }
  }
}

if (process.argv.includes("--check")) {
  const problems = committedSourceProblems(ROOT);

  if (problems.length > 0) {
    throw new Error(`Committed source checks failed:\n${problems.join("\n")}`);
  }

  const instructionProblems = [...instructionFileProblems(ROOT), ...instructionNameProblems(ROOT)];

  if (instructionProblems.length > 0) {
    throw new Error(`Instruction file checks failed:\n${instructionProblems.join("\n")}`);
  }

  const skillProblems = thirdPartySkillProblems(ROOT);

  if (skillProblems.length > 0) {
    throw new Error(`Third-party skill checks failed:\n${skillProblems.join("\n")}`);
  }

  const withoutFeedback = appsWithoutAgentFeedback();

  if (withoutFeedback.length > 0) {
    throw new Error(
      `Set experimental.agentFeedback: true in next.config.ts for ${withoutFeedback.join(", ")}. Every Next.js app keeps the Next.js feedback block in its AGENTS.md, and next dev removes it from an app that doesn't enable it.`,
    );
  }

  const stale = findStaleAgentRules();

  if (stale.length > 0) {
    throw new Error(
      `Agent rules are stale in ${stale.join(", ")}. Run pnpm agent-rules:sync and commit them.`,
    );
  }
} else {
  syncAgentRules();
}
