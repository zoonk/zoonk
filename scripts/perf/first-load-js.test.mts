import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import { describe, it } from "vitest";

const run = promisify(execFile);
const SCRIPT = resolve(import.meta.dirname, "first-load-js.mts");

function firstLoadJs(args: string[]) {
  return run(process.execPath, [SCRIPT, ...args]);
}

async function writeBuild({
  app,
  chunks,
  routes,
}: {
  app: string;
  chunks: Record<string, string>;
  routes: Record<string, string[]>;
}) {
  await mkdir(join(app, ".next-e2e/diagnostics"), { recursive: true });
  await mkdir(join(app, ".next-e2e/static/chunks"), { recursive: true });

  await Promise.all(
    Object.entries(chunks).map(([name, content]) =>
      writeFile(join(app, ".next-e2e/static/chunks", name), content),
    ),
  );

  const stats = Object.entries(routes).map(([route, names]) => ({
    firstLoadChunkPaths: names.map((name) => `.next-e2e/static/chunks/${name}`),
    firstLoadUncompressedJsBytes: 0,
    route,
  }));

  await writeFile(
    join(app, ".next-e2e/diagnostics/route-bundle-stats.json"),
    JSON.stringify(stats),
  );
}

function gzipped(content: string) {
  return gzipSync(content).length;
}

describe("first-load JavaScript report", () => {
  it("sums each route's gzipped first-load chunks from the build's stats", async () => {
    const directory = await mkdtemp(join(tmpdir(), "zoonk-first-load-"));
    const out = join(directory, "report.json");
    const shared = "export const shared = 1;".repeat(50);
    const today = "export const today = 2;".repeat(80);

    try {
      await writeBuild({
        app: directory,
        chunks: { "shared.js": shared, "today.js": today },
        routes: { "/[lang]": ["shared.js"], "/[lang]/today": ["shared.js", "today.js"] },
      });

      await firstLoadJs(["measure", "--app", directory, "--out", out]);

      assert.deepEqual(JSON.parse(await readFile(out, "utf8")), {
        "/[lang]": gzipped(shared),
        "/[lang]/today": gzipped(shared) + gzipped(today),
      });
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });

  it("lists only pages that moved by 5 KB or more, biggest first", async () => {
    const directory = await mkdtemp(join(tmpdir(), "zoonk-first-load-"));
    const base = join(directory, "main.json");
    const head = join(directory, "head.json");
    const out = join(directory, "report.md");

    async function compare(reports: { base: object; head: object }) {
      await writeFile(base, JSON.stringify(reports.base));
      await writeFile(head, JSON.stringify(reports.head));

      const { stdout } = await firstLoadJs([
        "compare",
        "--base",
        base,
        "--head",
        head,
        "--base-commit",
        "abc1234",
        "--head-commit",
        "def5678",
        "--out",
        out,
      ]);

      return { changed: stdout.trim(), report: await readFile(out, "utf8") };
    }

    try {
      const moved = await compare({
        base: { "/[lang]": 600_000, "/[lang]/plan": 900_000, "/[lang]/today": 800_000 },
        head: {
          "/[lang]": 604_999,
          "/[lang]/new": 900_000,
          "/[lang]/plan": 894_000,
          "/[lang]/today": 860_000,
        },
      });

      assert.equal(moved.changed, "changed=true");
      assert.match(moved.report, /^<!-- first-load-js -->/u);

      const rows = moved.report.split("\n").filter((line) => line.startsWith("| `"));

      assert.deepEqual(rows, [
        "| `/[lang]/today` | 800.0 KB | 860.0 KB | +60.0 KB (+7.5%) |",
        "| `/[lang]/plan` | 900.0 KB | 894.0 KB | −6.0 KB (−0.7%) |",
      ]);

      const still = await compare({ base: { "/[lang]": 600_000 }, head: { "/[lang]": 604_999 } });

      assert.equal(still.changed, "changed=false");
      assert.doesNotMatch(still.report, /\| `/u);
      assert.match(still.report, /merged into `main` at abc1234, compared with `main` at abc1234/u);

      await rm(base);

      const { stdout } = await firstLoadJs([
        "compare",
        "--base",
        base,
        "--head",
        head,
        "--base-commit",
        "abc1234",
        "--head-commit",
        "def5678",
        "--out",
        out,
      ]);

      const waiting = await readFile(out, "utf8");

      assert.equal(stdout.trim(), "changed=unknown");
      assert.match(waiting, /^<!-- first-load-js -->/u);
      assert.match(waiting, /sits on `main` at abc1234, whose measurement isn't saved yet/u);
      assert.doesNotMatch(waiting, /KB/u);
    } finally {
      await rm(directory, { force: true, recursive: true });
    }
  });
});
