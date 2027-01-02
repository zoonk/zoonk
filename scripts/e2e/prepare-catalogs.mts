import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { getBuildCatalogs } from "../../packages/i18n/src/build-catalogs.ts";
import { getPnpmCommand, runForegroundCommand } from "../dev/process.mts";

const app = process.argv[2];

if (app !== "main" && app !== "api" && app !== "schools" && app !== "sites" && app !== "teams") {
  throw new Error("Usage: node prepare-catalogs.mts <main|api|schools|sites|teams>");
}

const pnpm = getPnpmCommand(process.env);
const { workspaces } = getBuildCatalogs({ app, e2e: true });

/** Copies only changed files so unchanged `.po` catalogs keep their mtimes for Turbopack's cache. */
async function syncDirectory(source: string, destination: string): Promise<void> {
  await mkdir(destination, { recursive: true });

  const [sourceEntries, destEntries] = await Promise.all([
    readdir(source, { withFileTypes: true }),
    readdir(destination, { withFileTypes: true }),
  ]);

  const sourceNames = new Set(sourceEntries.map((entry) => entry.name));

  await Promise.all([
    ...destEntries
      .filter((entry) => !sourceNames.has(entry.name))
      .map((entry) => rm(join(destination, entry.name), { force: true, recursive: true })),
    ...sourceEntries.map(async (entry) => {
      const sourcePath = join(source, entry.name);
      const destPath = join(destination, entry.name);

      if (entry.isDirectory()) {
        await syncDirectory(sourcePath, destPath);
        return;
      }

      const sourceBytes = await readFile(sourcePath);

      if (existsSync(destPath)) {
        const destBytes = await readFile(destPath);

        if (Buffer.compare(sourceBytes, destBytes) === 0) {
          return;
        }
      }

      await writeFile(destPath, sourceBytes);
    }),
  ]);
}

async function prepareCatalog({ scratch, source, workspace }: (typeof workspaces)[number]) {
  const destination = resolve(scratch);
  const currentDirectory = resolve(workspace);

  await syncDirectory(resolve(source), destination);

  const { code, signal } = await runForegroundCommand({
    args: [...pnpm.args, "exec", "eloqnt", "extract"],
    command: pnpm.command,
    currentDirectory,
    environment: { ...process.env, ELOQNT_MESSAGES_PATH: relative(currentDirectory, destination) },
  });

  if (code !== 0 || signal) {
    throw new Error(`Could not extract the E2E catalog in "${workspace}".`);
  }
}

await Promise.all(workspaces.map((catalog) => prepareCatalog(catalog)));
