import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import { describe, it } from "vitest";

const run = promisify(execFile);
const script = resolve(import.meta.dirname, "check-traced-files.mts");
const LARGE = 64 * 1024 * 1024;
const CERTIFICATE_IMAGE = "app/[lang]/c/[code]/image/[variant]/route.js";
const SHARE_CARD = "app/[lang]/share-card/route.js";
const CERTIFICATE_FONT = "apps/main/src/lib/certificates/fonts/shaping/NotoSansCJK-650.otf";

async function repository(files: Record<string, number>) {
  const root = await mkdtemp(join(tmpdir(), "zoonk-traced-files-"));
  const dist = join(root, "apps/main/.next-e2e");

  await Promise.all(
    Object.entries(files).map(async ([file, bytes]) => {
      const path = join(root, file);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, "");
      await truncate(path, bytes);
    }),
  );

  async function trace(functionName: string, traced: string[]) {
    const path = join(dist, "server", `${functionName}.nft.json`);
    await mkdir(dirname(path), { recursive: true });

    await writeFile(
      path,
      JSON.stringify({
        files: traced.map((file) => relative(dirname(path), join(root, file))),
        version: 1,
      }),
    );
  }

  return {
    check: () => run(process.execPath, [script, "--dist", dist, "--root", root]),
    root,
    trace,
  };
}

describe("traced files gate", () => {
  it("counts the repository's own files across functions, naming the biggest, but not packages", async () => {
    const repo = await repository({
      "apps/main/src/fonts/Big.ttf": LARGE,
      "apps/main/src/icon.svg": 2000,
      "node_modules/sharp/vendor/libvips.so": LARGE,
    });

    try {
      await repo.trace(SHARE_CARD, [
        "apps/main/src/icon.svg",
        "node_modules/sharp/vendor/libvips.so",
      ]);

      const { stdout } = await repo.check();

      assert.match(
        stdout,
        /PASS: files from the repository's own folders, across every function: 1 files/u,
      );

      await repo.trace(SHARE_CARD, ["apps/main/src/fonts/Big.ttf", "apps/main/src/icon.svg"]);

      await assert.rejects(repo.check(), {
        code: 1,
        stderr:
          /64\.00 MiB {2}apps\/main\/src\/fonts\/Big\.ttf {2}\(app\/\[lang\]\/share-card\/route\.js\)/u,
      });
    } finally {
      await rm(repo.root, { recursive: true });
    }
  });

  it("lets only the certificate image trace the certificate fonts", async () => {
    const repo = await repository({ [CERTIFICATE_FONT]: LARGE });

    try {
      await repo.trace(CERTIFICATE_IMAGE, [CERTIFICATE_FONT]);
      const { stdout } = await repo.check();
      assert.match(stdout, /PASS/u);

      await repo.trace(SHARE_CARD, [CERTIFICATE_FONT]);

      await assert.rejects(repo.check(), {
        code: 1,
        stderr: /NotoSansCJK-650\.otf {2}\(app\/\[lang\]\/share-card\/route\.js\)/u,
      });
    } finally {
      await rm(repo.root, { recursive: true });
    }
  });

  it("keeps what the pages trace together within budget, while a route may trace more", async () => {
    const repo = await repository({ "node_modules/sharp/vendor/libvips.so": LARGE });

    try {
      await repo.trace(SHARE_CARD, ["node_modules/sharp/vendor/libvips.so"]);
      const { stdout } = await repo.check();
      assert.match(stdout, /PASS: files every page traces together: 0 files/u);

      await repo.trace("app/[lang]/today/page.js", ["node_modules/sharp/vendor/libvips.so"]);

      await assert.rejects(repo.check(), {
        code: 1,
        stderr: /libvips\.so {2}\(app\/\[lang\]\/today\/page\.js\)/u,
      });
    } finally {
      await rm(repo.root, { recursive: true });
    }
  });
});
