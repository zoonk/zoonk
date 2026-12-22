import { spawnSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { openExclusiveLock } from "../../../scripts/dev/exclusive-lock.mts";
import { projectContract } from "../../api/contract/project.mts";
import { API_CLIENT_READY_FILE } from "./api-client-tool.mts";
import { ensureApiClient, syncCachedApiClient } from "./api-client.mts";

function createCheckoutFixture(checkout: string) {
  const root = path.join(checkout, "apps", "apple");
  const contractDirectory = path.join(checkout, "apps", "api", "contract");
  const sourcesDirectory = path.join(root, "ZoonkAPI", "Sources", "ZoonkAPI");
  const generatedDirectory = path.join(root, "ZoonkAPI", "Generated");
  const generatorDirectory = path.join(root, "ZoonkAPIGenerator");
  const generatorSources = path.join(generatorDirectory, "Sources", "GenerateSplitSources");

  mkdirSync(contractDirectory, { recursive: true });
  mkdirSync(sourcesDirectory, { recursive: true });
  mkdirSync(generatedDirectory, { recursive: true });
  mkdirSync(generatorSources, { recursive: true });

  const contractPath = path.join(contractDirectory, "openapi.json");
  const configPath = path.join(sourcesDirectory, "openapi-generator-config.yaml");
  const stampPath = path.join(root, "ZoonkAPI", ".generated-hash");

  writeFileSync(contractPath, '{"openapi":"3.0.3","paths":{"/v1/health":{"get":{}}}}\n');
  writeFileSync(configPath, "generate:\n  - types\n  - client\n");
  writeFileSync(path.join(generatorDirectory, "Package.swift"), "// manifest\n");
  writeFileSync(path.join(generatorDirectory, "Package.resolved"), '{"version":3}\n');
  writeFileSync(path.join(generatorSources, "GenerateSplitSources.swift"), "// splitter\n");

  return {
    appleRoot: root,
    configPath,
    contractPath,
    generatedDirectory,
    generatorDirectory,
    stampPath,
  };
}

describe("cached Apple API client generation", () => {
  it("reuses cached generated sources across checkouts and skips work when up to date", () => {
    const base = mkdtempSync(path.join(tmpdir(), "zoonk-api-client-"));

    try {
      const cacheBaseDirectory = path.join(base, "cache");
      const firstCheckout = createCheckoutFixture(path.join(base, "wt-1"));
      const secondCheckout = createCheckoutFixture(path.join(base, "wt-2"));

      let runs = 0;

      const fakeGenerate = ({ outputDirectory }: { outputDirectory: string }) => {
        runs += 1;
        mkdirSync(outputDirectory, { recursive: true });
        writeFileSync(path.join(outputDirectory, "Client.swift"), "// client v1\n");
        writeFileSync(path.join(outputDirectory, "Types.swift"), "// types v1\n");
      };

      const first = ensureApiClient({
        ...firstCheckout,
        cacheBaseDirectory,
        environment: {},
        generate: fakeGenerate,
        xcodeBuild: "27B52",
      });

      expect(first.cacheHit).toBe(false);
      expect(first.upToDate).toBe(false);
      expect(first.fileCount).toBe(2);
      expect(runs).toBe(1);

      expect(
        existsSync(path.join(cacheBaseDirectory, first.inputHash, API_CLIENT_READY_FILE)),
      ).toBe(true);

      const repeat = ensureApiClient({
        ...firstCheckout,
        cacheBaseDirectory,
        environment: {},
        generate: fakeGenerate,
        xcodeBuild: "27B52",
      });

      expect(repeat.upToDate).toBe(true);
      expect(runs).toBe(1);

      const second = ensureApiClient({
        ...secondCheckout,
        cacheBaseDirectory,
        environment: {},
        generate: fakeGenerate,
        xcodeBuild: "27B52",
      });

      expect(second.cacheHit).toBe(true);
      expect(second.upToDate).toBe(false);
      expect(second.inputHash).toBe(first.inputHash);
      expect(runs).toBe(1);

      expect(
        readFileSync(path.join(secondCheckout.generatedDirectory, "Client.swift"), "utf8"),
      ).toBe("// client v1\n");
    } finally {
      rmSync(base, { force: true, recursive: true });
    }
  });

  it("preserves mtime on unchanged shards and removes stale files when the contract changes", () => {
    const base = mkdtempSync(path.join(tmpdir(), "zoonk-api-client-inc-"));

    try {
      const cacheBaseDirectory = path.join(base, "cache");
      const checkout = createCheckoutFixture(path.join(base, "wt"));
      const oldTime = new Date("2026-01-01T00:00:00Z");

      ensureApiClient({
        ...checkout,
        cacheBaseDirectory,
        environment: {},
        generate: ({ outputDirectory }) => {
          mkdirSync(outputDirectory, { recursive: true });
          writeFileSync(path.join(outputDirectory, "Client.swift"), "// unchanged\n");
          writeFileSync(path.join(outputDirectory, "Types.swift"), "// v1\n");
          writeFileSync(path.join(outputDirectory, "Obsolete.swift"), "// old\n");
        },
        xcodeBuild: "27B52",
      });

      const unchangedPath = path.join(checkout.generatedDirectory, "Client.swift");
      utimesSync(unchangedPath, oldTime, oldTime);

      writeFileSync(checkout.contractPath, '{"openapi":"3.0.3","paths":{"/v1/new":{"get":{}}}}\n');

      ensureApiClient({
        ...checkout,
        cacheBaseDirectory,
        environment: {},
        generate: ({ outputDirectory }) => {
          mkdirSync(outputDirectory, { recursive: true });
          writeFileSync(path.join(outputDirectory, "Client.swift"), "// unchanged\n");
          writeFileSync(path.join(outputDirectory, "Types.swift"), "// v2\n");
        },
        xcodeBuild: "27B52",
      });

      expect(statSync(unchangedPath).mtimeMs).toBe(oldTime.getTime());

      expect(readFileSync(path.join(checkout.generatedDirectory, "Types.swift"), "utf8")).toBe(
        "// v2\n",
      );

      expect(existsSync(path.join(checkout.generatedDirectory, "Obsolete.swift"))).toBe(false);
    } finally {
      rmSync(base, { force: true, recursive: true });
    }
  });

  it("generates from the exact hashed snapshot even if the contract changes mid-run", () => {
    const base = mkdtempSync(path.join(tmpdir(), "zoonk-api-client-snap-"));

    try {
      const cacheBaseDirectory = path.join(base, "cache");
      const checkout = createCheckoutFixture(path.join(base, "wt"));
      const contractC = '{"openapi":"3.0.3","paths":{"/v1/c":{"get":{}}}}\n';
      const contractD = '{"openapi":"3.0.3","paths":{"/v1/d":{"get":{}}}}\n';
      writeFileSync(checkout.contractPath, contractC);

      const first = ensureApiClient({
        ...checkout,
        cacheBaseDirectory,
        environment: {},
        generate: ({ documentPath: snapshotPath, outputDirectory }) => {
          writeFileSync(checkout.contractPath, contractD);
          mkdirSync(outputDirectory, { recursive: true });
          writeFileSync(path.join(outputDirectory, "Client.swift"), readFileSync(snapshotPath));
        },
        xcodeBuild: "27B52",
      });

      expect(readFileSync(path.join(checkout.generatedDirectory, "Client.swift"), "utf8")).toBe(
        projectContract(contractC, "apple"),
      );

      writeFileSync(checkout.contractPath, contractC);

      const second = ensureApiClient({
        ...checkout,
        cacheBaseDirectory,
        environment: {},
        generate: () => {
          throw new Error("should hit cached snapshot for contract C");
        },
        xcodeBuild: "27B52",
      });

      expect(second.cacheHit).toBe(true);
      expect(second.inputHash).toBe(first.inputHash);

      expect(readFileSync(path.join(checkout.generatedDirectory, "Client.swift"), "utf8")).toBe(
        projectContract(contractC, "apple"),
      );
    } finally {
      rmSync(base, { force: true, recursive: true });
    }
  });

  it("populates a worktree from an existing cache entry without running generation", () => {
    const base = mkdtempSync(path.join(tmpdir(), "zoonk-api-client-sync-"));

    try {
      const cacheBaseDirectory = path.join(base, "cache");
      const firstCheckout = createCheckoutFixture(path.join(base, "wt-1"));
      const { appleRoot } = createCheckoutFixture(path.join(base, "wt-2"));

      expect(syncCachedApiClient({ appleRoot, cacheBaseDirectory, xcodeBuild: "27B52" })).toBe(
        false,
      );

      ensureApiClient({
        ...firstCheckout,
        cacheBaseDirectory,
        environment: {},
        generate: ({ outputDirectory }) => {
          mkdirSync(outputDirectory, { recursive: true });
          writeFileSync(path.join(outputDirectory, "Client.swift"), "// cached\n");
        },
        xcodeBuild: "27B52",
      });

      expect(syncCachedApiClient({ appleRoot, cacheBaseDirectory, xcodeBuild: "27B52" })).toBe(
        true,
      );

      expect(
        readFileSync(path.join(appleRoot, "ZoonkAPI", "Generated", "Client.swift"), "utf8"),
      ).toBe("// cached\n");
    } finally {
      rmSync(base, { force: true, recursive: true });
    }
  });

  // `openExclusiveLock` uses macOS `O_EXLOCK`, which Linux ignores.
  it.runIf(process.platform === "darwin")(
    "skips syncing when another process holds the cache entry lock",
    () => {
      const base = mkdtempSync(path.join(tmpdir(), "zoonk-api-client-lock-"));

      try {
        const cacheBaseDirectory = path.join(base, "cache");
        const firstCheckout = createCheckoutFixture(path.join(base, "wt-1"));
        const { appleRoot } = createCheckoutFixture(path.join(base, "wt-2"));

        const built = ensureApiClient({
          ...firstCheckout,
          cacheBaseDirectory,
          environment: {},
          generate: ({ outputDirectory }) => {
            mkdirSync(outputDirectory, { recursive: true });
            writeFileSync(path.join(outputDirectory, "Client.swift"), "// cached\n");
          },
          xcodeBuild: "27B52",
        });

        const lock = openExclusiveLock({
          lockPath: `${path.join(cacheBaseDirectory, built.inputHash)}.lock`,
        });

        try {
          expect(syncCachedApiClient({ appleRoot, cacheBaseDirectory, xcodeBuild: "27B52" })).toBe(
            false,
          );
        } finally {
          closeSync(lock);
        }
      } finally {
        rmSync(base, { force: true, recursive: true });
      }
    },
  );

  it("keeps build as the default Makefile target", () => {
    const result = spawnSync("make", ["-C", path.resolve(import.meta.dirname, ".."), "-n"], {
      encoding: "utf8",
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("node scripts/api-client.mts");
    expect(result.stdout).toContain("generic/platform=iOS");
  });
});
