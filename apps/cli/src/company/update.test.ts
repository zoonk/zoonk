import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { build } from "esbuild";
import { afterEach, describe, expect, it } from "vitest";
import manifest from "../../package.json" with { type: "json" };

const NEWER = "99.0.0";
const cleanups: (() => void)[] = [];

/** The published file, installed in `folder` of a home where npm, pnpm, Bun and Yarn only note what they're asked. */
async function installedIn(folder: string, { latest, works = true }: Options) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "zoonk-update-")));
  const file = join(home, folder, "node_modules/zoonk/zoonk.js");
  const asked = join(home, "asked");

  await build({
    bundle: true,
    entryPoints: [join(import.meta.dirname, "main.ts")],
    format: "esm",
    outfile: file,
    platform: "node",
  });

  writeFileSync(join(dirname(file), "package.json"), JSON.stringify({ type: "module" }));
  writeFileSync(asked, "");
  mkdirSync(join(home, "tools"));

  for (const manager of ["bun", "npm", "pnpm", "yarn"]) {
    writeFileSync(
      join(home, "tools", manager),
      `#!/bin/sh\necho "${manager} $*" >> "${asked}"\nexit ${works ? 0 : 1}\n`,
      { mode: 0o755 },
    );
  }

  const server = createServer((request, response) => {
    response.statusCode = latest && request.url === "/zoonk/latest" ? 200 : 503;
    response.end(JSON.stringify({ version: latest }));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  cleanups.push(
    () => server.close(),
    () => rmSync(home, { force: true, recursive: true }),
  );

  const { port } = server.address() as AddressInfo;

  const run = (command: string) =>
    new Promise<{ asked: string; code: number | null; said: string }>((resolve) => {
      const child = spawn(process.execPath, [file, command], {
        env: {
          HOME: home,
          NODE_OPTIONS: process.env.NODE_OPTIONS,
          PATH: [join(home, "tools"), process.env.PATH].join(delimiter),
          npm_config_registry: `http://127.0.0.1:${port}`,
        },
      });

      const said: Buffer[] = [];
      child.stderr.on("data", (chunk: Buffer) => said.push(chunk));

      child.on("close", (code) =>
        resolve({
          asked: readFileSync(asked, "utf8").trim(),
          code,
          said: Buffer.concat(said).toString(),
        }),
      );
    });

  return { home, run };
}

type Options = { latest: string | null; works?: boolean };

/** npm's own global folder, with the launcher it puts beside it. */
async function installedByNpm(options: Options) {
  const installed = await installedIn("lib", options);
  mkdirSync(join(installed.home, "bin"));
  writeFileSync(join(installed.home, "bin/zoonk"), "");
  return installed;
}

describe("zoonk update", () => {
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it.each([
    ["Library/pnpm/global/v11/1f0c", `pnpm add -g zoonk@${NEWER}`],
    [".bun/install/global", `bun add -g zoonk@${NEWER}`],
    [".config/yarn/global", `yarn global add zoonk@${NEWER}`],
  ])("updates the copy in %s with what installed it", async (folder, command) => {
    const { run } = await installedIn(folder, { latest: NEWER });

    await expect(run("update")).resolves.toStrictEqual({
      asked: command,
      code: 0,
      said: `Updated from ${manifest.version} to ${NEWER}.\n`,
    });
  });

  it("updates npm's copy where it is, and stops when it's the latest", async () => {
    const [old, current] = await Promise.all([
      installedByNpm({ latest: NEWER }),
      installedByNpm({ latest: manifest.version }),
    ]);

    await expect(old.run("upgrade")).resolves.toMatchObject({
      asked: `npm install -g --prefix ${old.home} zoonk@${NEWER}`,
      code: 0,
    });

    await expect(current.run("upgrade")).resolves.toMatchObject({ asked: "", code: 0 });
  });

  it.each([
    [".npm/_npx/d226", "npx zoonk@latest"],
    ["Library/Caches/pnpm/dlx/de42/my0l", "pnpm dlx zoonk@latest"],
    ["bunx-501-zoonk@latest", "bunx zoonk@latest"],
  ])("installs nothing for the copy in %s", async (folder, command) => {
    const { run } = await installedIn(folder, { latest: NEWER });

    await expect(run("update")).resolves.toMatchObject({
      asked: "",
      code: 0,
      said: expect.stringContaining(command),
    });
  });

  it("says what to run when it can't update", async () => {
    const [silent, refused, project] = await Promise.all([
      installedByNpm({ latest: null }),
      installedByNpm({ latest: NEWER, works: false }),
      installedIn("shop", { latest: NEWER }),
    ]);

    await expect(silent.run("update")).resolves.toMatchObject({
      asked: "",
      code: 1,
      said: expect.stringContaining(`npm install -g --prefix ${silent.home} zoonk@latest`),
    });

    await expect(refused.run("update")).resolves.toMatchObject({
      code: 1,
      said: expect.stringContaining(`npm install -g --prefix ${refused.home} zoonk@${NEWER}`),
    });

    await expect(project.run("update")).resolves.toMatchObject({
      asked: "",
      code: 1,
      said: expect.stringContaining(`npm install -g zoonk@${NEWER}`),
    });
  });
});
