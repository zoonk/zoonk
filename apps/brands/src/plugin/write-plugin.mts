import { existsSync } from "node:fs";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { getPluginFiles } from "./plugin-files.ts";

const APP = join(import.meta.dirname, "../..");
const SKILL = join(APP, "public/.well-known/agent-skills/zoonk-brands/SKILL.md");

const to = resolve(process.env.INIT_CWD ?? ".", process.argv[2] ?? join(APP, "dist/plugin"));

async function readPublished(path: string): Promise<string | null> {
  const file = join(to, path);
  return existsSync(file) ? readFile(file, "utf8") : null;
}

const files = getPluginFiles(await readFile(SKILL, "utf8"));

await mkdir(to, { recursive: true });

const names = await readdir(to);
const there = names.filter((name) => name !== ".git");
const manifest = await readPublished("plugin.json");

if (there.length > 0 && manifest === null) {
  throw new Error(`${to} holds something else. Name an empty folder or a copy of the plugin.`);
}

const published = await Promise.all(
  Object.entries(files).map(async ([path, text]) => (await readPublished(path)) === text),
);

if (manifest === files["plugin.json"] && published.includes(false)) {
  throw new Error("Raise VERSION in plugin-files.ts: tools keep the copy they have until it does.");
}

await Promise.all(there.map((name) => rm(join(to, name), { recursive: true })));

await Promise.all(
  Object.entries(files).map(async ([path, text]) => {
    await mkdir(dirname(join(to, path)), { recursive: true });
    await writeFile(join(to, path), text);
  }),
);

await Promise.all([
  cp(join(APP, "src/app/icon.svg"), join(to, "assets/logo.svg")),
  cp(join(APP, "../../LICENSE"), join(to, "LICENSE")),
]);

process.stdout.write(`${to}\n`);
