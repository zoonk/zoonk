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
import path from "node:path";
import { isJsonObject } from "../../../packages/utils/src/json.ts";

const PLIST_FILE_MODE = 0o644;
const STORE_DIR_MODE = 0o700;
const BPLIST_MAGIC = Buffer.from("bplist");

export type PlistEntries = Record<string, boolean>;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function unescapeXml(value: string): string {
  return value
    .replaceAll("&apos;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&amp;", "&");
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

function parseXmlDisabledPlist(xml: string): PlistEntries | undefined {
  const dictMatch = /<dict>(?<body>[\s\S]*?)<\/dict>/u.exec(xml);

  if (!dictMatch?.groups?.body) {
    return /<dict\s*\/>/u.test(xml) ? {} : undefined;
  }

  const entries: PlistEntries = {};
  const pairPattern = /<key>(?<key>[^<]+)<\/key>\s*<(?<value>true|false)\s*\/>/gu;

  for (const match of dictMatch.groups.body.matchAll(pairPattern)) {
    const key = match.groups?.key;
    const value = match.groups?.value;

    if (key && value) {
      entries[unescapeXml(key)] = value === "true";
    }
  }

  return entries;
}

/** Reads a launchd_sim disabled.plist, parsing XML directly and using plutil for binary plists. */
export function readDisabledPlistFile(plistPath: string): PlistEntries | undefined {
  if (!existsSync(plistPath)) {
    return {};
  }

  const raw = readFileSync(plistPath);

  if (!raw.subarray(0, BPLIST_MAGIC.length).equals(BPLIST_MAGIC)) {
    const text = raw.toString("utf8").trimStart();

    if (text.startsWith("<?xml") || text.startsWith("<plist")) {
      return parseXmlDisabledPlist(text);
    }

    return undefined;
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

export function writeDisabledPlistFile({
  entries,
  plistPath,
}: {
  entries: PlistEntries;
  plistPath: string;
}): void {
  mkdirSync(path.dirname(plistPath), { mode: STORE_DIR_MODE, recursive: true });
  const temp = `${plistPath}.${process.pid}.tmp`;

  try {
    writeFileSync(temp, encodeDisabledPlist(entries), "utf8");
    chmodSync(temp, PLIST_FILE_MODE);
    renameSync(temp, plistPath);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
}
