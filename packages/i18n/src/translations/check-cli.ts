#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { untranslatedResources } from "../native/android-catalogs.ts";
import { readNativeEnglish } from "../native/english.ts";
import { generateTranslations } from "../native/generate.ts";
import { nativeCatalogFiles } from "../native/native-catalog.ts";
import { readCatalogs } from "./catalogs.ts";
import { type Notice, type Problem, checkCatalogs } from "./check.ts";
import { addressOf } from "./groups.ts";
import { checkStaticCopy } from "./static-copy.ts";

const SENSE_HELP =
  'If these places need different words, start each one\'s translator comment with the same [sense] tag on every platform, such as "[mission] …" in the web description, the Swift comment and the Android XML comment.';

function describeWordings(problem: Extract<Problem, { kind: "wordings" }>) {
  const { group, locale, wordings } = problem;
  const sense = group.sense ? ` [${group.sense}]` : "";

  const lines = wordings.map(({ text, occurrences }, index) => {
    const [first] = occurrences;
    const command = first ? `pnpm i18n:align --from "${addressOf(first)}" --locale ${locale}` : "";
    const label = index === 0 ? "keep this one (recommended)" : "or keep this one";

    return [
      `  ${JSON.stringify(text)}`,
      `      in ${occurrences.map((occurrence) => addressOf(occurrence)).join(", ")}`,
      `      ${label}: ${command}`,
    ].join("\n");
  });

  return [`"${group.english}"${sense} · ${locale}`, ...lines].join("\n");
}

function describe(problem: Problem) {
  if (problem.kind === "apostrophe") {
    return `${problem.address}: use ’ in English contractions and possessives in "${problem.english}".`;
  }

  if (problem.kind === "gendered-ready") {
    return `${problem.address} · ${problem.locale} · ${JSON.stringify(problem.text)} assumes the learner's gender. Use a neutral invitation, then retranslate this string.`;
  }

  if (problem.kind === "wordings") {
    return describeWordings(problem);
  }

  if (problem.kind === "spacing") {
    return `${problem.address} · ${problem.locale} needs a nonbreaking space. Run pnpm --filter @zoonk/i18n i18n:spacing`;
  }

  if (problem.kind === "unmarked") {
    const copies = problem.unmarked.map((occurrence) => `  ${addressOf(occurrence)}`);
    return `"${problem.english}" has senses ${problem.senses.map((sense) => `[${sense}]`).join(", ")}, but these copies name none. Start each one's translator comment with one of them:\n${copies.join("\n")}`;
  }

  return `${problem.address} serves two senses (${problem.senses.map((sense) => `[${sense || "none"}]`).join(", ")}), but it can show only one wording. Give one of its call sites its own web id or Apple key.`;
}

function describeNotice(notice: Notice) {
  return `"${notice.english}" has senses ${notice.senses.map((sense) => `[${sense}]`).join(", ")} that read the same in every language. Keep them only if the places mean different things.`;
}

/** The native catalog holds what the apps' English and the web's catalogs say it does. */
async function staleNativeFiles() {
  const catalogs = await readCatalogs();
  const files = await nativeCatalogFiles({ before: catalogs, now: catalogs });

  const checked = await Promise.all(
    files.map(async ({ content, path }) => {
      const current = await readFile(path, "utf8").catch(() => "");
      return current === content ? [] : [path];
    }),
  );

  return checked.flat();
}

/** What an app would show in English in another language. */
async function untranslated() {
  const generated = await Promise.all([
    generateTranslations("apple"),
    generateTranslations("android"),
  ]);

  return generated.flatMap(({ missing }) => missing);
}

function fail(message: string) {
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}

const [stale, missing] = await Promise.all([staleNativeFiles(), untranslated()]);
const resources = untranslatedResources();

if (stale.length > 0) {
  fail(`The native catalog is out of date. Run pnpm i18n:extract:\n${stale.join("\n")}`);
}

if (missing.length > 0) {
  fail(`These show in English. Run pnpm --filter @zoonk/i18n i18n:\n${missing.join("\n")}`);
}

if (resources.length > 0) {
  fail(
    `These Android files hold copy the build doesn't translate. Move it to core/resources/src/main/res/values/strings*.xml:\n${resources.join("\n")}`,
  );
}

const [catalogs, englishProblems, frenchProblems, polishProblems] = await Promise.all([
  Promise.all([readCatalogs(), readNativeEnglish()]).then((read) => read.flat()),
  checkStaticCopy("en"),
  checkStaticCopy("fr"),
  checkStaticCopy("pl"),
]);

const { problems, notices } = checkCatalogs(catalogs);

if (frenchProblems.length > 0) {
  fail(
    `Use nonbreaking spaces before French ":", ";", "?", "!", "»" and "%" and after "«" in:\n${frenchProblems.join("\n")}`,
  );
}

if (polishProblems.length > 0) {
  fail(`Use nonbreaking spaces after Polish one-letter words in:\n${polishProblems.join("\n")}`);
}

if (notices.length > 0) {
  process.stdout.write(`${notices.map((notice) => describeNotice(notice)).join("\n")}\n\n`);
}

if (englishProblems.length > 0) {
  fail(`Use ’ in English contractions and possessives in:\n${englishProblems.join("\n")}`);
}

if (problems.length > 0) {
  const noun = problems.length === 1 ? "problem" : "problems";

  const help = problems.some(
    (problem) => problem.kind !== "gendered-ready" && problem.kind !== "apostrophe",
  )
    ? `\n\n${SENSE_HELP}`
    : "";

  fail(
    `✗ ${problems.length} translation ${noun}.\n\n${problems.map((problem) => describe(problem)).join("\n\n")}${help}`,
  );
} else if (englishProblems.length + frenchProblems.length + polishProblems.length === 0) {
  process.stdout.write("✓ Every string reads the same in every catalog\n");
}
