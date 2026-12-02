import { cp, rm } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { getBuildCatalogs } from "../../packages/i18n/src/build-catalogs.ts";
import { getPnpmCommand, runForegroundCommand } from "../dev/process.mts";

const app = process.argv[2];

if (app !== "main" && app !== "api") {
  throw new Error("Usage: node prepare-catalogs.mts <main|api>");
}

const pnpm = getPnpmCommand(process.env);
const { workspaces } = getBuildCatalogs({ app, e2e: true });

async function prepareCatalog({ scratch, source, workspace }: (typeof workspaces)[number]) {
  const destination = resolve(scratch);
  const currentDirectory = resolve(workspace);

  await rm(destination, { force: true, recursive: true });
  await cp(source, destination, { dereference: true, recursive: true });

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
