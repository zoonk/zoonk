// Imported transitively by scripts/worktree/sweep.mts, so nothing here may come from node_modules.

import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { listSimulators } from "./simulators.mts";
import { SLIM_DISABLED_LABELS } from "./slim-simulator-labels.mts";

const DEFAULT_STORE_ROOT = "/private/var/tmp";
const DEFAULT_BACKUP_ROOT = path.join(homedir(), ".cache", "zoonk", "simulators", "slim-backups");
const PLIST_FILE_MODE = 0o644;
const STORE_DIR_MODE = 0o700;

type PlistEntries = Record<string, boolean>;
type BackupSnapshot = Record<string, boolean | null>;

export type SlimResult = { changed: boolean; skipped?: "unreadable" | "unreadable-backup" };

export function isSlimmingEnabled(
  environment: Record<string, string | undefined> = process.env,
): boolean {
  return environment.ZOONK_SLIM_SIMULATOR !== "0";
}

function storeDirectory({ root, udid }: { root: string; udid: string }): string {
  return path.join(root, `com.apple.CoreSimulator.SimDevice.${udid}`);
}

export function disabledPlistPath({
  root = DEFAULT_STORE_ROOT,
  udid,
}: {
  root?: string;
  udid: string;
}): string {
  return path.join(storeDirectory({ root, udid }), "disabled.plist");
}

function backupPath({ backupRoot, udid }: { backupRoot: string; udid: string }): string {
  return path.join(backupRoot, `${udid}.json`);
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function encodeDisabledPlist(entries: PlistEntries): string {
  const rows = Object.keys(entries)
    .toSorted()
    .map((label) => `\t<key>${escapeXml(label)}</key>\n\t<${entries[label] ? "true" : "false"}/>`)
    .join("\n");

  const body = rows ? `${rows}\n` : "";

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
    `<plist version="1.0">\n<dict>\n${body}</dict>\n</plist>\n`
  );
}

function parseBooleanRecord(value: unknown): PlistEntries | undefined {
  if (!isJsonObject(value)) {
    return undefined;
  }

  const entries: PlistEntries = {};

  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "boolean") {
      entries[key] = entry;
    }
  }

  return entries;
}

/** Reads launchd_sim's disabled.plist via plutil so both binary and XML plists are handled cleanly. */
export function readDisabledPlist({
  root = DEFAULT_STORE_ROOT,
  udid,
}: {
  root?: string;
  udid: string;
}): PlistEntries | undefined {
  const plistPath = disabledPlistPath({ root, udid });

  if (!existsSync(plistPath)) {
    return {};
  }

  const result = spawnSync("plutil", ["-convert", "json", "-o", "-", plistPath], {
    encoding: "utf8",
  });

  if (result.status !== 0) {
    return undefined;
  }

  try {
    return parseBooleanRecord(JSON.parse(result.stdout));
  } catch {
    return undefined;
  }
}

function writeDisabledPlist({
  entries,
  root,
  udid,
}: {
  entries: PlistEntries;
  root: string;
  udid: string;
}): void {
  const directory = storeDirectory({ root, udid });
  mkdirSync(directory, { mode: STORE_DIR_MODE, recursive: true });
  const target = disabledPlistPath({ root, udid });
  const temp = `${target}.${process.pid}.tmp`;

  try {
    writeFileSync(temp, encodeDisabledPlist(entries), "utf8");
    chmodSync(temp, PLIST_FILE_MODE);
    renameSync(temp, target);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
}

function saveBackupOnce({
  backupRoot,
  entries,
  labels,
  udid,
}: {
  backupRoot: string;
  entries: PlistEntries;
  labels: readonly string[];
  udid: string;
}): void {
  const file = backupPath({ backupRoot, udid });

  if (existsSync(file)) {
    return;
  }

  const snapshot: BackupSnapshot = {};

  for (const label of labels) {
    snapshot[label] = label in entries ? (entries[label] ?? null) : null;
  }

  mkdirSync(backupRoot, { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;

  try {
    writeFileSync(temp, `${JSON.stringify(snapshot)}\n`, "utf8");
    renameSync(temp, file);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
}

function readBackup({
  backupRoot,
  udid,
}: {
  backupRoot: string;
  udid: string;
}): { kind: "missing" } | { kind: "ok"; snapshot: BackupSnapshot } | { kind: "unreadable" } {
  const file = backupPath({ backupRoot, udid });

  if (!existsSync(file)) {
    return { kind: "missing" };
  }

  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));

    if (!isJsonObject(parsed)) {
      return { kind: "unreadable" };
    }

    const snapshot: BackupSnapshot = {};

    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "boolean" || value === null) {
        snapshot[key] = value;
      }
    }

    return { kind: "ok", snapshot };
  } catch {
    return { kind: "unreadable" };
  }
}

/**
 * Merges the curated slim daemon denylist into a shut-down simulator's launchd_sim disabled.plist.
 * Preserves every unrelated entry and records prior values so `restoreSimulator` reverses it cleanly.
 */
export function slimSimulator({
  backupRoot = DEFAULT_BACKUP_ROOT,
  labels = SLIM_DISABLED_LABELS,
  root = DEFAULT_STORE_ROOT,
  udid,
}: {
  backupRoot?: string;
  labels?: readonly string[];
  root?: string;
  udid: string;
}): SlimResult {
  const entries = readDisabledPlist({ root, udid });

  if (entries === undefined) {
    return { changed: false, skipped: "unreadable" };
  }

  const missing = labels.some((label) => entries[label] !== true);

  if (!missing) {
    return { changed: false };
  }

  saveBackupOnce({ backupRoot, entries, labels, udid });
  const merged: PlistEntries = { ...entries };

  for (const label of labels) {
    merged[label] = true;
  }

  writeDisabledPlist({ entries: merged, root, udid });
  return { changed: true };
}

/** Restores every managed daemon key to its pre-slim state on a shut-down simulator. */
export function restoreSimulator({
  backupRoot = DEFAULT_BACKUP_ROOT,
  labels = SLIM_DISABLED_LABELS,
  root = DEFAULT_STORE_ROOT,
  udid,
}: {
  backupRoot?: string;
  labels?: readonly string[];
  root?: string;
  udid: string;
}): SlimResult {
  const backup = readBackup({ backupRoot, udid });

  if (backup.kind === "missing") {
    return { changed: false };
  }

  if (backup.kind === "unreadable") {
    return { changed: false, skipped: "unreadable-backup" };
  }

  const entries = readDisabledPlist({ root, udid });

  if (entries === undefined) {
    return { changed: false, skipped: "unreadable" };
  }

  const restored = new Map(Object.entries(entries));
  let changed = false;

  for (const label of labels) {
    const prior = backup.snapshot[label];

    if (prior === null || prior === undefined) {
      if (restored.delete(label)) {
        changed = true;
      }
    } else if (restored.get(label) !== prior) {
      restored.set(label, prior);
      changed = true;
    }
  }

  if (changed) {
    writeDisabledPlist({ entries: Object.fromEntries(restored), root, udid });
  }

  rmSync(backupPath({ backupRoot, udid }), { force: true });
  return { changed };
}

export function countSlimmedLabels({
  labels = SLIM_DISABLED_LABELS,
  root = DEFAULT_STORE_ROOT,
  udid,
}: {
  labels?: readonly string[];
  root?: string;
  udid: string;
}): { disabled: number; total: number } | undefined {
  const entries = readDisabledPlist({ root, udid });

  if (entries === undefined) {
    return undefined;
  }

  const disabled = labels.filter((label) => entries[label] === true).length;
  return { disabled, total: labels.length };
}

function listIosSimulators(): { name: string; state: string; udid: string }[] {
  return Object.entries(listSimulators().devices)
    .filter(([runtime]) => runtime.includes(".SimRuntime.iOS-"))
    .flatMap(([, devices]) => devices.filter((device) => device.isAvailable));
}

function runCli() {
  const [command, target] = process.argv.slice(2);

  if (command !== "apply" && command !== "restore" && command !== "status") {
    throw new Error("Usage: slim-simulator.mts <apply|restore|status> [udid]");
  }

  const devices = listIosSimulators().filter((device) => !target || device.udid === target);

  if (target && devices.length === 0) {
    throw new Error(`No available iOS simulator matches ${target}.`);
  }

  for (const device of devices) {
    if (command === "status") {
      const counts = countSlimmedLabels({ udid: device.udid });
      const summary = counts ? `${counts.disabled}/${counts.total} slim` : "unreadable";
      process.stdout.write(`${device.name} (${device.udid}) [${device.state}]: ${summary}\n`);
    } else if (device.state === "Shutdown") {
      const result =
        command === "apply"
          ? slimSimulator({ udid: device.udid })
          : restoreSimulator({ udid: device.udid });

      const outcome = result.skipped ?? (result.changed ? "updated" : "already matched");
      process.stdout.write(`${device.name} (${device.udid}): ${outcome}\n`);
    } else {
      process.stdout.write(`Skipped ${device.name} (${device.udid}): ${device.state}.\n`);
    }
  }
}

if (import.meta.main) {
  runCli();
}
