// Imported by scripts/worktree/setup.mts and scripts/worktree/sweep.mts before node_modules exist,
// so nothing here may come from node_modules.

import { createHash } from "node:crypto";
import {
  closeSync,
  copyFileSync,
  existsSync,
  constants as fsConstants,
  lutimesSync,
  mkdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { openExclusiveLock, tryExclusiveLock } from "../../../scripts/dev/exclusive-lock.mts";
import { projectContract } from "../../api/contract/project.mts";
import {
  API_CLIENT_READY_FILE,
  type GenerateCallback,
  apiClientToolDirectory,
  computeToolHash,
  generateIntoCache,
  listSwiftFiles,
} from "./api-client-tool.mts";
import { contentTime } from "./reuse-build.mts";
import { readXcodeBuildVersion } from "./xcodebuild-args.mts";

const appleDirectory = path.resolve(import.meta.dirname, "..");

const HASH_DIGITS = 16;

export const apiClientCacheDirectory = path.join(homedir(), ".cache", "zoonk", "api-client");

type Client = { contract: string; package: string };

const LEARNERS: Client = { contract: "openapi.json", package: "ZoonkAPI" };

/** The schools' app reads both: a lesson and an adult's sign-in are the learners'. */
const SCHOOLS: Client = { contract: "schools-openapi.json", package: "ZoonkSchoolsAPI" };
const CLIENTS = [LEARNERS, SCHOOLS];

function defaultPaths(rootDirectory = appleDirectory, client = LEARNERS) {
  const apiDirectory = path.join(rootDirectory, client.package);
  const sourcesDirectory = path.join(apiDirectory, "Sources", client.package);

  return {
    configPath: path.join(sourcesDirectory, "openapi-generator-config.yaml"),
    contractPath: path.resolve(rootDirectory, "../api/contract", client.contract),
    generatedDirectory: path.join(apiDirectory, "Generated"),
    generatorDirectory: path.join(rootDirectory, "ZoonkAPIGenerator"),
    stampPath: path.join(apiDirectory, ".generated-hash"),
  };
}

function hashBytes(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function readAppleContract(contractPath: string): Buffer {
  return Buffer.from(projectContract(readFileSync(contractPath, "utf8"), "apple"));
}

/** `ZoonkTests` reads the contract the client comes from here, since a simulator can't project it. */
function keepContractForTests({
  documentBytes,
  stampPath,
}: {
  documentBytes: Buffer;
  stampPath: string;
}) {
  const kept = path.join(path.dirname(stampPath), ".generated-contract.json");

  if (!existsSync(kept) || !readFileSync(kept).equals(documentBytes)) {
    mkdirSync(path.dirname(kept), { recursive: true });
    writeFileSync(kept, documentBytes);
  }
}

function computeApiClientHash({
  configBytes,
  documentBytes,
  toolHash,
}: {
  configBytes: Buffer;
  documentBytes: Buffer;
  toolHash: string;
}): string {
  const hash = createHash("sha256");
  hash.update(`tool:${toolHash}\0openapi.json\0`);
  hash.update(documentBytes);
  hash.update("\0openapi-generator-config.yaml\0");
  hash.update(configBytes);
  return hash.digest("hex").slice(0, HASH_DIGITS);
}

/**
 * Syncs generated Swift files into the checkout under a checkout lock, clearing the stamp first so
 * an interrupted sync can never leave a mixed client marked up to date. Unchanged shards keep their
 * mtime locally; CI applies content-derived mtimes matching `reuse-build.mts`.
 */
function syncCheckout({
  cacheGeneratedDirectory,
  destinationDirectory,
  deterministicTimes = false,
  inputHash,
  stampPath,
}: {
  cacheGeneratedDirectory: string;
  destinationDirectory: string;
  deterministicTimes?: boolean;
  inputHash: string;
  stampPath: string;
}): number {
  mkdirSync(path.dirname(stampPath), { recursive: true });
  const checkoutLock = openExclusiveLock({ lockPath: `${stampPath}.lock` });

  try {
    rmSync(stampPath, { force: true });
    mkdirSync(destinationDirectory, { recursive: true });

    const expectedFiles = listSwiftFiles(cacheGeneratedDirectory);
    const expectedSet = new Set(expectedFiles);

    for (const name of expectedFiles) {
      const sourcePath = path.join(cacheGeneratedDirectory, name);
      const destinationPath = path.join(destinationDirectory, name);

      if (existsSync(destinationPath)) {
        const sourceBytes = readFileSync(sourcePath);
        const destinationBytes = readFileSync(destinationPath);

        if (Buffer.compare(sourceBytes, destinationBytes) !== 0) {
          writeFileSync(destinationPath, sourceBytes);
        }
      } else {
        copyFileSync(sourcePath, destinationPath, fsConstants.COPYFILE_FICLONE);
      }

      if (deterministicTimes) {
        const time = contentTime(hashBytes(readFileSync(sourcePath)));
        lutimesSync(destinationPath, time, time);
      }
    }

    for (const existing of listSwiftFiles(destinationDirectory)) {
      if (!expectedSet.has(existing)) {
        unlinkSync(path.join(destinationDirectory, existing));
      }
    }

    writeFileSync(stampPath, `${inputHash} ${expectedFiles.length}\n`);
    return expectedFiles.length;
  } finally {
    closeSync(checkoutLock);
  }
}

function isCheckoutUpToDate({
  generatedDirectory,
  inputHash,
  stampPath,
}: {
  generatedDirectory: string;
  inputHash: string;
  stampPath: string;
}): boolean {
  if (!existsSync(stampPath)) {
    return false;
  }

  const [stampedHash, stampedCountRaw] = readFileSync(stampPath, "utf8").trim().split(" ");
  const stampedCount = Number(stampedCountRaw);

  if (stampedHash !== inputHash || !Number.isInteger(stampedCount) || stampedCount <= 0) {
    return false;
  }

  return listSwiftFiles(generatedDirectory).length === stampedCount;
}

function touchIfExists(file: string): void {
  if (existsSync(file)) {
    writeFileSync(file, "");
  }
}

type EnsureApiClientResult = {
  cacheHit: boolean;
  fileCount: number;
  inputHash: string;
  upToDate: boolean;
};

/**
 * Ensures `apps/apple/ZoonkAPI/Generated/*.swift` matches the API contract,
 * `openapi-generator-config.yaml`, and `ZoonkAPIGenerator`, reusing a shared content-hash cache
 * across worktrees so fresh checkouts skip both building and running `swift-openapi-generator`.
 */
export function ensureApiClient({
  cacheBaseDirectory = apiClientCacheDirectory,
  configPath = defaultPaths().configPath,
  contractPath = defaultPaths().contractPath,
  deterministicTimes,
  environment = process.env,
  generate,
  generatedDirectory = defaultPaths().generatedDirectory,
  generatorDirectory = defaultPaths().generatorDirectory,
  stampPath = defaultPaths().stampPath,
  toolBaseDirectory = apiClientToolDirectory,
  xcodeBuild,
}: {
  cacheBaseDirectory?: string;
  configPath?: string;
  contractPath?: string;
  deterministicTimes?: boolean;
  environment?: Record<string, string | undefined>;
  generate?: GenerateCallback;
  generatedDirectory?: string;
  generatorDirectory?: string;
  stampPath?: string;
  toolBaseDirectory?: string;
  xcodeBuild?: string;
} = {}): EnsureApiClientResult {
  const buildVersion = xcodeBuild ?? readXcodeBuildVersion() ?? "unknown";
  const toolHash = computeToolHash({ generatorDirectory, xcodeBuild: buildVersion });
  const documentBytes = readAppleContract(contractPath);
  const configBytes = readFileSync(configPath);
  const inputHash = computeApiClientHash({ configBytes, documentBytes, toolHash });
  const useDeterministicTimes = deterministicTimes ?? Boolean(environment.CI);
  keepContractForTests({ documentBytes, stampPath });

  if (!useDeterministicTimes && isCheckoutUpToDate({ generatedDirectory, inputHash, stampPath })) {
    return {
      cacheHit: true,
      fileCount: listSwiftFiles(generatedDirectory).length,
      inputHash,
      upToDate: true,
    };
  }

  const cacheEntryDirectory = path.join(cacheBaseDirectory, inputHash);
  const cacheGeneratedDirectory = path.join(cacheEntryDirectory, "Generated");
  const readyFile = path.join(cacheEntryDirectory, API_CLIENT_READY_FILE);
  const toolReadyFile = path.join(toolBaseDirectory, toolHash, API_CLIENT_READY_FILE);

  mkdirSync(cacheBaseDirectory, { recursive: true });
  const cacheLock = openExclusiveLock({ lockPath: `${cacheEntryDirectory}.lock` });

  try {
    const cacheHit = existsSync(readyFile) && listSwiftFiles(cacheGeneratedDirectory).length > 0;

    if (!cacheHit) {
      generateIntoCache({
        cacheEntryDirectory,
        cacheGeneratedDirectory,
        configBytes,
        documentBytes,
        environment,
        ...(generate ? { generate } : {}),
        generatorDirectory,
        toolBaseDirectory,
        toolHash,
      });
    }

    writeFileSync(readyFile, "");
    touchIfExists(toolReadyFile);

    const fileCount = syncCheckout({
      cacheGeneratedDirectory,
      destinationDirectory: generatedDirectory,
      deterministicTimes: useDeterministicTimes,
      inputHash,
      stampPath,
    });

    return { cacheHit, fileCount, inputHash, upToDate: false };
  } finally {
    closeSync(cacheLock);
  }
}

/** Every client the project's packages compile. */
export function ensureApiClients() {
  for (const client of CLIENTS) {
    ensureApiClient(defaultPaths(appleDirectory, client));
  }
}

/** `syncCachedApiClient` for every client. */
export function syncCachedApiClients({ appleRoot }: { appleRoot: string }): boolean {
  return CLIENTS.map((client) => syncCachedApiClient({ appleRoot, client })).every(Boolean);
}

/**
 * Populates a checkout's generated API client only when the local cache already holds this exact
 * contract and its lock is free, so worktree setup stays instant and never races a sweep.
 */
export function syncCachedApiClient({
  appleRoot = appleDirectory,
  cacheBaseDirectory = apiClientCacheDirectory,
  client = LEARNERS,
  xcodeBuild,
}: {
  appleRoot?: string;
  cacheBaseDirectory?: string;
  client?: Client;
  xcodeBuild?: string;
} = {}): boolean {
  const buildVersion = xcodeBuild ?? readXcodeBuildVersion();

  if (!buildVersion) {
    return false;
  }

  const paths = defaultPaths(appleRoot, client);

  if (!existsSync(paths.contractPath) || !existsSync(paths.configPath)) {
    return false;
  }

  const toolHash = computeToolHash({
    generatorDirectory: paths.generatorDirectory,
    xcodeBuild: buildVersion,
  });

  const inputHash = computeApiClientHash({
    configBytes: readFileSync(paths.configPath),
    documentBytes: readAppleContract(paths.contractPath),
    toolHash,
  });

  const cacheEntryDirectory = path.join(cacheBaseDirectory, inputHash);
  const cacheGeneratedDirectory = path.join(cacheEntryDirectory, "Generated");
  const readyFile = path.join(cacheEntryDirectory, API_CLIENT_READY_FILE);

  if (!existsSync(readyFile)) {
    return false;
  }

  const cacheLock = tryExclusiveLock(`${cacheEntryDirectory}.lock`);

  if (cacheLock === undefined) {
    return false;
  }

  try {
    if (!existsSync(readyFile) || listSwiftFiles(cacheGeneratedDirectory).length === 0) {
      return false;
    }

    writeFileSync(readyFile, "");

    syncCheckout({
      cacheGeneratedDirectory,
      destinationDirectory: paths.generatedDirectory,
      inputHash,
      stampPath: paths.stampPath,
    });

    return true;
  } finally {
    closeSync(cacheLock);
  }
}

if (import.meta.main) {
  ensureApiClients();
}
