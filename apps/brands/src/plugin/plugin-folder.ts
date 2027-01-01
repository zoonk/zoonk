import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { z } from "zod";
import { getPluginFiles } from "./plugin-files.ts";

const APP = join(import.meta.dirname, "../..");
const SKILL = join(APP, "public/.well-known/agent-skills/zoonk-brands/SKILL.md");

/** Names every file the plugin wrote, so a later version takes away only what an earlier one left. */
const WRITTEN = ".plugin-files";

export async function readPluginFiles(): Promise<Record<string, string>> {
  const [skill, logo, license] = await Promise.all(
    [SKILL, join(APP, "src/app/icon.svg"), join(APP, "../../LICENSE")].map((path) =>
      readFile(path, "utf8"),
    ),
  );

  const files = {
    ...getPluginFiles(skill ?? ""),
    LICENSE: license ?? "",
    "assets/logo.svg": logo ?? "",
  };

  const paths = [...Object.keys(files), WRITTEN].toSorted();
  return { ...files, [WRITTEN]: `${paths.join("\n")}\n` };
}

async function readPublished(to: string, path: string): Promise<string | null> {
  const file = join(to, path);
  return existsSync(file) ? readFile(file, "utf8") : null;
}

function versionOf(manifest = "{}"): string | undefined {
  return z.object({ version: z.string().optional() }).parse(JSON.parse(manifest)).version;
}

/** The files an earlier version wrote there, never one outside the folder. */
async function listWritten(to: string): Promise<string[]> {
  const written = await readPublished(to, WRITTEN);

  return (written ?? "").split("\n").filter((path) => {
    const inside = relative(to, resolve(to, path));
    return inside !== "" && !inside.startsWith("..");
  });
}

/** Writes the plugin in `to`, an empty folder or a copy of the plugin whose other files stay. */
export async function writePlugin(to: string): Promise<void> {
  const files = await readPluginFiles();

  await mkdir(to, { recursive: true });

  const [names, manifest, written, published] = await Promise.all([
    readdir(to),
    readPublished(to, "plugin.json"),
    listWritten(to),
    Promise.all(
      Object.entries(files).map(async ([path, text]) => (await readPublished(to, path)) === text),
    ),
  ]);

  if (names.some((name) => name !== ".git") && manifest === null) {
    throw new Error(`${to} holds something else. Name an empty folder or a copy of the plugin.`);
  }

  const gone = written.filter((path) => !Object.hasOwn(files, path));

  const isPublished = manifest !== null && versionOf(manifest) === versionOf(files["plugin.json"]);

  if (isPublished && (published.includes(false) || gone.length > 0)) {
    throw new Error(
      "Raise VERSION in plugin-files.ts: tools keep the copy they have until it does.",
    );
  }

  await Promise.all(gone.map((path) => rm(join(to, path), { force: true })));

  await Promise.all(
    Object.entries(files).map(async ([path, text]) => {
      await mkdir(dirname(join(to, path)), { recursive: true });
      await writeFile(join(to, path), text);
    }),
  );
}
