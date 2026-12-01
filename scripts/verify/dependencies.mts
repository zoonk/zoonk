import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const advisorySchema = z.object({
  findings: z.array(z.object({ paths: z.array(z.string()), version: z.string() })),
  id: z.number(),
  module_name: z.string(),
  severity: z.string(),
  title: z.string(),
  url: z.string(),
});

const auditSchema = z.object({ advisories: z.record(z.string(), advisorySchema) });

type Advisory = z.infer<typeof advisorySchema>;

export type Exposure = { advisory: Advisory; path: string; version: string };

const SERIOUS = new Set(["critical", "high"]);
const OUTPUT_LIMIT_MB = 64;
const OUTPUT_LIMIT = OUTPUT_LIMIT_MB * 1024 * 1024;

const INSTALL_FILES = ["pnpm-lock.yaml", "pnpm-workspace.yaml", "package.json"];

/**
 * `pnpm audit` exits non-zero when it finds advisories. Null when it couldn't answer, such as the
 * registry being unreachable: that's unverified, not clean.
 */
function audit(directory: string): Exposure[] | null {
  const run = () => {
    try {
      return execFileSync("pnpm", ["audit", "--prod", "--json"], {
        cwd: directory,
        encoding: "utf8",
        maxBuffer: OUTPUT_LIMIT,
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch (error) {
      return error && typeof error === "object" && "stdout" in error ? String(error.stdout) : "";
    }
  };

  try {
    const report = auditSchema.safeParse(JSON.parse(run()));

    if (!report.success) {
      return null;
    }

    const advisories = Object.values(report.data.advisories);

    return advisories
      .filter((advisory) => SERIOUS.has(advisory.severity))
      .flatMap((advisory) =>
        advisory.findings.flatMap((finding) =>
          finding.paths.map((path) => ({ advisory, path, version: finding.version })),
        ),
      );
  } catch {
    return null;
  }
}

function auditBase(repository: string, base: string): Exposure[] | null {
  const directory = mkdtempSync(join(tmpdir(), "zoonk-audit-base-"));

  try {
    for (const file of INSTALL_FILES) {
      const content = execFileSync("git", ["show", `${base}:${file}`], {
        cwd: repository,
        encoding: "utf8",
        maxBuffer: OUTPUT_LIMIT,
      });

      writeFileSync(join(directory, file), content);
    }

    return audit(directory);
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
}

const key = ({ advisory, version }: Exposure) => `${advisory.id} ${version}`;

/**
 * Compared with the base's install by advisory and version, since `pnpm audit` lists only a sample of
 * a version's paths, and a different one on each run.
 */
export function describeExposures({
  before,
  now,
}: {
  before: Exposure[];
  now: Exposure[];
}): string[] {
  const known = new Set(before.map((exposure) => key(exposure)));

  return [...Map.groupBy(now, key).values()].flatMap(([exposure]) => {
    if (!exposure) {
      return [];
    }

    const { advisory, path, version } = exposure;

    const label = known.has(key(exposure))
      ? "**Vulnerable dependency already installed** (the weekly dependency update handles it; don't file an issue)"
      : "**must fix** **Vulnerable dependency this change adds**";

    return [
      `- [ ] ${label}: ${advisory.module_name}@${version} (${advisory.severity}) ${advisory.title}, ${advisory.url}, via ${path}`,
    ];
  });
}

export function auditDependencies(repository: string, base: string): string[] {
  const now = audit(repository);
  const before = auditBase(repository, base);

  if (!now || !before) {
    return [
      "## Dependencies",
      "",
      "- [ ] **must fix** **Dependencies unverified**: `pnpm audit --prod` gave no answer (registry unreachable?). Run it again before committing.",
      "",
    ];
  }

  if (now.length === 0) {
    return ["## Dependencies", "", "`pnpm audit --prod`: no high or critical advisories.", ""];
  }

  return ["## Dependencies", "", ...describeExposures({ before, now }), ""];
}

export function addsVulnerability(lines: string[]): boolean {
  return lines.some(
    (line) =>
      line.includes("Vulnerable dependency this change adds") ||
      line.includes("Dependencies unverified"),
  );
}
