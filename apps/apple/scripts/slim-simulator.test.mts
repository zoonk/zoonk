import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { encodeDisabledPlist } from "./disabled-plist.mts";
import { SLIM_DISABLED_LABELS } from "./slim-simulator-labels.mts";
import {
  countSlimmedLabels,
  disabledPlistPath,
  isSlimmingEnabled,
  readDisabledPlist,
  restoreSimulator,
  slimSimulator,
} from "./slim-simulator.mts";

function withStore<T>(run: (paths: { backupRoot: string; root: string }) => T): T {
  const base = mkdtempSync(path.join(tmpdir(), "zoonk-slim-sim-"));
  const root = path.join(base, "tmp");
  const backupRoot = path.join(base, "backups");

  try {
    return run({ backupRoot, root });
  } finally {
    rmSync(base, { force: true, recursive: true });
  }
}

describe("simulator daemon slimming", () => {
  it("keeps StoreKit, accessibility, Photos, and assistantd out of the denylist", () => {
    const denylist = new Set(SLIM_DISABLED_LABELS);

    expect(denylist.has("com.apple.storekitd")).toBe(false);
    expect(denylist.has("com.apple.akd")).toBe(false);
    expect(denylist.has("com.apple.apsd")).toBe(false);
    expect(denylist.has("com.apple.swcd")).toBe(false);
    expect(denylist.has("com.apple.amsaccountsd")).toBe(false);
    expect(denylist.has("com.apple.amsengagementd")).toBe(false);
    expect(denylist.has("com.apple.amsondevicestoraged")).toBe(false);
    expect(denylist.has("com.apple.accessibility.axassetsd")).toBe(false);
    expect(denylist.has("com.apple.assetsd")).toBe(false);
    expect(denylist.has("com.apple.assistantd")).toBe(false);
    expect(denylist.has("com.apple.PosterBoard")).toBe(true);
    expect(denylist.has("com.apple.chronod")).toBe(true);
  });

  it("merges denylist entries while preserving unrelated keys and restores prior overrides", () => {
    withStore(({ backupRoot, root }) => {
      const udid = "TEST-UDID-1";
      const plist = disabledPlistPath({ root, udid });
      mkdirSync(path.dirname(plist), { recursive: true });

      writeFileSync(
        plist,
        encodeDisabledPlist({ "com.apple.PosterBoard": false, "com.apple.pairedsyncd": false }),
      );

      const first = slimSimulator({ backupRoot, root, udid });

      expect(first).toStrictEqual({ changed: true });

      const second = slimSimulator({ backupRoot, root, udid });

      expect(second).toStrictEqual({ changed: false });

      const slimmed = readDisabledPlist({ root, udid });

      expect(slimmed?.["com.apple.pairedsyncd"]).toBe(false);
      expect(slimmed?.["com.apple.PosterBoard"]).toBe(true);

      expect(countSlimmedLabels({ root, udid })).toStrictEqual({
        disabled: SLIM_DISABLED_LABELS.length,
        total: SLIM_DISABLED_LABELS.length,
      });

      const restored = restoreSimulator({ backupRoot, root, udid });

      expect(restored).toStrictEqual({ changed: true });

      const afterRestore = readDisabledPlist({ root, udid });

      expect(afterRestore).toStrictEqual({
        "com.apple.PosterBoard": false,
        "com.apple.pairedsyncd": false,
      });
    });
  });

  it("skips unreadable plists without overwriting them", () => {
    withStore(({ backupRoot, root }) => {
      const udid = "TEST-UDID-CORRUPT";
      const plist = disabledPlistPath({ root, udid });
      mkdirSync(path.dirname(plist), { recursive: true });
      writeFileSync(plist, "not a valid plist");

      expect(slimSimulator({ backupRoot, root, udid })).toStrictEqual({
        changed: false,
        skipped: "unreadable",
      });

      expect(restoreSimulator({ backupRoot, root, udid })).toStrictEqual({ changed: false });
    });
  });

  it("leaves existing overrides intact when restoring without a backup and keeps corrupt backups", () => {
    withStore(({ backupRoot, root }) => {
      const udid = "TEST-UDID-NO-BACKUP";
      const plist = disabledPlistPath({ root, udid });
      mkdirSync(path.dirname(plist), { recursive: true });

      writeFileSync(plist, encodeDisabledPlist({ "com.apple.PosterBoard": false }));

      expect(restoreSimulator({ backupRoot, root, udid })).toStrictEqual({ changed: false });
      expect(readDisabledPlist({ root, udid })).toStrictEqual({ "com.apple.PosterBoard": false });

      mkdirSync(backupRoot, { recursive: true });
      writeFileSync(path.join(backupRoot, `${udid}.json`), "{broken");

      expect(restoreSimulator({ backupRoot, root, udid })).toStrictEqual({
        changed: false,
        skipped: "unreadable-backup",
      });
    });
  });

  it("respects ZOONK_SLIM_SIMULATOR=0", () => {
    expect(isSlimmingEnabled({})).toBe(true);
    expect(isSlimmingEnabled({ ZOONK_SLIM_SIMULATOR: "1" })).toBe(true);
    expect(isSlimmingEnabled({ ZOONK_SLIM_SIMULATOR: "0" })).toBe(false);
  });
});
