// Imported transitively by scripts/worktree/setup.mts and scripts/worktree/sweep.mts before
// node_modules exist, so nothing here may come from node_modules.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, homedir, tmpdir } from "node:os";
import path from "node:path";
import { openExclusiveLock } from "../../../scripts/dev/exclusive-lock.mts";
import { queueSlots } from "../../../scripts/dev/queue.mts";
import { computeXcodeJobs } from "./xcodebuild-args.mts";

const HASH_DIGITS = 16;
const queueScript = path.resolve(import.meta.dirname, "../../../scripts/dev/queue.mts");

export const apiClientToolDirectory = path.join(homedir(), ".cache", "zoonk", "api-client-tool");

/** Its mtime is when a build last used the entry, which is how the sweep prunes old versions. */
export const API_CLIENT_READY_FILE = ".ready";

export type ToolBinaries = { generator: string; splitter: string };

export function listSwiftFiles(directory: string): string[] {
  if (!existsSync(directory)) {
    return [];
  }

  return readdirSync(directory)
    .filter((name) => name.endsWith(".swift"))
    .toSorted();
}

export function computeToolHash({
  generatorDirectory,
  xcodeBuild,
}: {
  generatorDirectory: string;
  xcodeBuild: string;
}): string {
  const hash = createHash("sha256");
  hash.update(`xcode:${xcodeBuild}\0`);
  hash.update(`arch:${process.arch}\0`);

  for (const name of ["Package.swift", "Package.resolved"]) {
    hash.update(`${name}\0`);
    hash.update(readFileSync(path.join(generatorDirectory, name)));
    hash.update("\0");
  }

  const sourcesDirectory = path.join(generatorDirectory, "Sources", "GenerateSplitSources");

  for (const name of listSwiftFiles(sourcesDirectory)) {
    hash.update(`Sources/GenerateSplitSources/${name}\0`);
    hash.update(readFileSync(path.join(sourcesDirectory, name)));
    hash.update("\0");
  }

  return hash.digest("hex").slice(0, HASH_DIGITS);
}

function runSwiftBuild({
  environment,
  generatorDirectory,
  jobs,
  product,
  scratchDirectory,
}: {
  environment: Record<string, string | undefined>;
  generatorDirectory: string;
  jobs: number;
  product: string;
  scratchDirectory: string;
}): void {
  const swiftArgs = [
    "build",
    "--package-path",
    generatorDirectory,
    "--scratch-path",
    scratchDirectory,
    "-c",
    "release",
    "--only-use-versions-from-resolved-file",
    "--netrc",
    "-j",
    String(jobs),
    "--product",
    product,
  ];

  const [command, args] = environment.CI
    ? ["swift", swiftArgs]
    : [process.execPath, [queueScript, "swift", ...swiftArgs]];

  const result = spawnSync(command, args, { stdio: "inherit" });

  if (result.status !== 0) {
    throw new Error(`Building ${product} failed (exit ${result.status ?? 1}).`);
  }
}

export function ensureGeneratorTools({
  environment = process.env,
  generatorDirectory,
  toolBaseDirectory = apiClientToolDirectory,
  toolHash,
}: {
  environment?: Record<string, string | undefined>;
  generatorDirectory: string;
  toolBaseDirectory?: string;
  toolHash: string;
}): ToolBinaries {
  const directory = path.join(toolBaseDirectory, toolHash);
  const binDirectory = path.join(directory, "bin");
  const ready = path.join(directory, API_CLIENT_READY_FILE);

  const binaries: ToolBinaries = {
    generator: path.join(binDirectory, "swift-openapi-generator"),
    splitter: path.join(binDirectory, "GenerateSplitSources"),
  };

  mkdirSync(toolBaseDirectory, { recursive: true });
  const lock = openExclusiveLock({ lockPath: `${directory}.lock` });

  try {
    if (!existsSync(ready) || !existsSync(binaries.generator) || !existsSync(binaries.splitter)) {
      process.stderr.write("Building the Swift OpenAPI generator once for this toolchain…\n");
      rmSync(directory, { force: true, recursive: true });
      const scratchDirectory = mkdtempSync(path.join(tmpdir(), "zoonk-api-generator-"));

      try {
        const jobs = computeXcodeJobs({
          cpus: availableParallelism(),
          override: environment.ZOONK_XCODE_JOBS,
          queueCores: environment.ZOONK_QUEUE_CORES,
          slots: queueSlots,
        });

        runSwiftBuild({
          environment,
          generatorDirectory,
          jobs,
          product: "swift-openapi-generator",
          scratchDirectory,
        });

        runSwiftBuild({
          environment,
          generatorDirectory,
          jobs,
          product: "GenerateSplitSources",
          scratchDirectory,
        });

        mkdirSync(binDirectory, { recursive: true });

        copyFileSync(
          path.join(scratchDirectory, "release", "swift-openapi-generator"),
          binaries.generator,
        );

        copyFileSync(
          path.join(scratchDirectory, "release", "GenerateSplitSources"),
          binaries.splitter,
        );
      } finally {
        rmSync(scratchDirectory, { force: true, recursive: true });
      }
    }

    writeFileSync(ready, "");
  } finally {
    closeSync(lock);
  }

  return binaries;
}

export type GenerateCallback = (params: {
  configPath: string;
  documentPath: string;
  outputDirectory: string;
}) => void;

export function runGenerator({
  binaries,
  configPath,
  documentPath,
  outputDirectory,
}: {
  binaries: ToolBinaries;
  configPath: string;
  documentPath: string;
  outputDirectory: string;
}): void {
  const result = spawnSync(
    binaries.splitter,
    [binaries.generator, documentPath, configPath, outputDirectory],
    { stdio: "inherit" },
  );

  if (result.status !== 0) {
    throw new Error(`Generating ZoonkAPI client failed (exit ${result.status ?? 1}).`);
  }
}

export function generateIntoCache({
  cacheEntryDirectory,
  cacheGeneratedDirectory,
  configBytes,
  documentBytes,
  environment,
  generate,
  generatorDirectory,
  toolBaseDirectory,
  toolHash,
}: {
  cacheEntryDirectory: string;
  cacheGeneratedDirectory: string;
  configBytes: Buffer;
  documentBytes: Buffer;
  environment: Record<string, string | undefined>;
  generate?: GenerateCallback;
  generatorDirectory: string;
  toolBaseDirectory: string;
  toolHash: string;
}): void {
  rmSync(cacheEntryDirectory, { force: true, recursive: true });
  const inputsDirectory = path.join(cacheEntryDirectory, ".inputs");
  const stagingDirectory = path.join(cacheEntryDirectory, ".staging");
  const snapshotDocument = path.join(inputsDirectory, "openapi.json");
  const snapshotConfig = path.join(inputsDirectory, "openapi-generator-config.yaml");

  mkdirSync(inputsDirectory, { recursive: true });
  writeFileSync(snapshotDocument, documentBytes);
  writeFileSync(snapshotConfig, configBytes);

  try {
    if (generate) {
      generate({
        configPath: snapshotConfig,
        documentPath: snapshotDocument,
        outputDirectory: stagingDirectory,
      });
    } else {
      const binaries = ensureGeneratorTools({
        environment,
        generatorDirectory,
        toolBaseDirectory,
        toolHash,
      });

      runGenerator({
        binaries,
        configPath: snapshotConfig,
        documentPath: snapshotDocument,
        outputDirectory: stagingDirectory,
      });
    }
  } finally {
    rmSync(inputsDirectory, { force: true, recursive: true });
  }

  if (listSwiftFiles(stagingDirectory).length === 0) {
    throw new Error("OpenAPI generation produced no Swift files.");
  }

  renameSync(stagingDirectory, cacheGeneratedDirectory);
}
