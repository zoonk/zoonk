import { appendFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { STORES, type Store, appRelease } from "./app-release.mts";
import { requiredEnv } from "./config.mts";

const ROOT = resolve(import.meta.dirname, "../..");

const STORE = {
  android: { folder: "apps/android/store-listing", limit: 500, name: "Google Play" },
  ios: { folder: "apps/apple/store-listing", limit: 4000, name: "App Store" },
};

const languages = z.record(z.string(), z.string());

/**
 * What's new, per store and then per store language: `{ "ios": { "en-US": "…" }, "android": { "en-US": "…" } }`. The
 * release goes only to the stores named here.
 */
const notesSchema = z
  .strictObject({ android: languages.optional(), ios: languages.optional() })
  .refine((notes) => notes.android ?? notes.ios, "Write the notes of at least one store.");

export type Notes = z.infer<typeof notesSchema>;

export function storeLanguages(store: Store): string[] {
  return readdirSync(join(ROOT, STORE[store].folder), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

function storeProblems(store: Store, notes: Record<string, string>): string[] {
  const { limit, name } = STORE[store];
  const expected = storeLanguages(store);

  return [
    ...expected.filter((key) => !notes[key]?.trim()).map((key) => `${name} has no ${key} note.`),
    ...Object.keys(notes)
      .filter((key) => !expected.includes(key))
      .map((key) => `${name} has no listing in ${key}.`),
    ...Object.entries(notes)
      .filter(([, text]) => text.length > limit)
      .map(([key, text]) => `${name}'s ${key} note has ${text.length} of ${limit} characters.`),
  ];
}

export function notesProblems(notes: Notes): string[] {
  return STORES.flatMap((store) => {
    const texts = notes[store];
    return texts ? storeProblems(store, texts) : [];
  });
}

function quoted(text: string): string {
  return text
    .trim()
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
}

/** What the owner reads before approving: the exact builds, and every word that goes live. */
export function summary(tag: string, notes: Notes): string {
  const { build, version } = appRelease(tag);

  const stores = STORES.map((store) => {
    const texts = Object.entries(notes[store] ?? {}).map(
      ([key, text]) => `**${key}**\n\n${quoted(text)}`,
    );

    if (texts.length === 0) {
      return `**${STORE[store].name}: nothing is sent.**`;
    }

    return `<details><summary>${STORE[store].name}: ${version} (${build})</summary>\n\n${texts.join("\n\n")}\n\n</details>`;
  });

  return [
    `## Zoonk ${version}`,
    "Approving sends these tested builds to review. Each goes live for everyone as soon as its store approves it.",
    quoted((notes.ios ?? notes.android)?.["en-US"] ?? ""),
    ...stores,
    "",
  ].join("\n\n");
}

if (import.meta.main) {
  const notes = notesSchema.parse(JSON.parse(requiredEnv("NOTES")));
  const problems = notesProblems(notes);

  if (problems.length > 0) {
    throw new Error(`The notes can't go to the stores:\n${problems.join("\n")}`);
  }

  appendFileSync(
    requiredEnv("GITHUB_STEP_SUMMARY"),
    summary(requiredEnv("GITHUB_REF_NAME"), notes),
  );
}
