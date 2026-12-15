import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import { describe, it } from "vitest";

const run = promisify(execFile);
const script = resolve(import.meta.dirname, "check-traced-files.mts");
const MIB = 1024 * 1024;
const LARGE = 64 * MIB;
const CERTIFICATE_IMAGE = "app/[lang]/(instant)/c/[code]/image/[variant]/route.js";
const SHARE_CARD = "app/[lang]/(instant)/share-card/route.js";
const HEALTH = "app/api/health/route.js";
const FONTS = "apps/main/src/lib/certificates/fonts";

const LIBVIPS =
  "node_modules/.pnpm/@img+sharp-libvips@1/node_modules/@img/sharp-libvips/lib/libvips.so";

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

  /** What Next records for routes that set their own limits, which Vercel deploys apart. */
  async function limit(routes: string[]) {
    await mkdir(join(dist, "server"), { recursive: true });

    await writeFile(
      join(dist, "server/functions-config-manifest.json"),
      JSON.stringify({
        functions: Object.fromEntries(
          routes.map((route, index) => [route, { maxDuration: index + 10 }]),
        ),
        version: 1,
      }),
    );
  }

  return {
    check: () => run(process.execPath, [script, "--dist", dist, "--root", root]),
    limit,
    link: (file: string, target: string) => symlink(target, join(root, file)),
    root,
    trace,
  };
}

describe("traced files gate", () => {
  it("counts the repository's own files across functions, naming the biggest, but not packages", async () => {
    const repo = await repository({
      "apps/main/src/fonts/Big.ttf": LARGE,
      "apps/main/src/icon.svg": 2000,
      "node_modules/.pnpm/prisma@7/node_modules/prisma/engine.wasm": LARGE,
    });

    try {
      await repo.trace(HEALTH, [
        "apps/main/src/icon.svg",
        "node_modules/.pnpm/prisma@7/node_modules/prisma/engine.wasm",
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
          /64\.00 MiB {2}apps\/main\/src\/fonts\/Big\.ttf {2}\(app\/\[lang\]\/\(instant\)\/share-card\/route\.js\)/u,
      });
    } finally {
      await rm(repo.root, { recursive: true });
    }
  });

  it("lets only the functions that draw images ship what draws them, however small", async () => {
    const repo = await repository({
      [`${FONTS}/Geist-400.ttf`]: 2000,
      [`${FONTS}/shaping/NotoSansCJK-650.otf`]: LARGE,
      [LIBVIPS]: LARGE,
      "node_modules/.pnpm/next@16/node_modules/next/dist/compiled/@vercel/og/index.node.js": 2000,
    });

    try {
      await repo.limit(["/[lang]/c/[code]/image/[variant]", "/[lang]/share-card"]);
      await repo.trace(CERTIFICATE_IMAGE, [`${FONTS}/shaping/NotoSansCJK-650.otf`, LIBVIPS]);
      await repo.trace(SHARE_CARD, [`${FONTS}/Geist-400.ttf`, LIBVIPS]);
      const { stdout } = await repo.check();
      assert.match(stdout, /PASS: restricted files outside the functions allowed them: 0 files/u);

      await repo.trace(SHARE_CARD, [`${FONTS}/shaping/NotoSansCJK-650.otf`]);

      await assert.rejects(repo.check(), {
        code: 1,
        stderr: /NotoSansCJK-650\.otf {2}\(app\/\[lang\]\/\(instant\)\/share-card\/route\.js\)/u,
      });

      await repo.trace(SHARE_CARD, []);

      await repo.trace(HEALTH, [
        "node_modules/.pnpm/next@16/node_modules/next/dist/compiled/@vercel/og/index.node.js",
      ]);

      await assert.rejects(repo.check(), {
        code: 1,
        stderr: /@vercel\/og\/index\.node\.js {2}\(app\/api\/health\/route\.js\)/u,
      });
    } finally {
      await rm(repo.root, { recursive: true });
    }
  });

  it("fails when a route that draws images is deployed with routes that don't", async () => {
    const repo = await repository({ [LIBVIPS]: LARGE, "apps/main/src/icon.svg": 2000 });

    try {
      await repo.trace(SHARE_CARD, [LIBVIPS]);
      await repo.trace(HEALTH, ["apps/main/src/icon.svg"]);

      await assert.rejects(repo.check(), {
        code: 1,
        stderr: /libvips\.so {2}\(app\/api\/health\/route\.js\)/u,
      });

      await repo.limit(["/[lang]/share-card"]);
      const { stdout } = await repo.check();
      assert.match(stdout, /PASS: restricted files outside the functions allowed them: 0 files/u);
    } finally {
      await rm(repo.root, { recursive: true });
    }
  });

  it("keeps what the pages trace together within budget, while a route may trace more", async () => {
    const engine = "node_modules/.pnpm/prisma@7/node_modules/prisma/engine.wasm";
    const repo = await repository({ [engine]: LARGE });

    try {
      await repo.trace(HEALTH, [engine]);
      const { stdout } = await repo.check();
      assert.match(stdout, /PASS: files every page traces together: 0 files/u);

      await repo.trace("app/[lang]/today/page.js", [engine]);

      await assert.rejects(repo.check(), {
        code: 1,
        stderr: /engine\.wasm {2}\(app\/\[lang\]\/today\/page\.js\)/u,
      });
    } finally {
      await rm(repo.root, { recursive: true });
    }
  });

  it("counts a file once however many links lead to it, and fails on one it can't read", async () => {
    const repo = await repository({ "apps/main/src/fonts/Big.ttf": 2 * MIB });

    try {
      await repo.link("apps/main/src/fonts/Link.ttf", "Big.ttf");
      await repo.trace(HEALTH, ["apps/main/src/fonts/Big.ttf", "apps/main/src/fonts/Link.ttf"]);
      const { stdout } = await repo.check();
      assert.match(stdout, /own folders, across every function: 1 files, 2\.00 MiB/u);

      await repo.trace(HEALTH, ["apps/main/src/gone.svg"]);

      await assert.rejects(repo.check(), {
        code: 1,
        stderr: /apps\/main\/src\/gone\.svg {2}\(app\/api\/health\/route\.js\)/u,
      });
    } finally {
      await rm(repo.root, { recursive: true });
    }
  });
});
