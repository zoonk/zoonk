#!/usr/bin/env node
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

  if (problem.kind === "branch") {
    const { copy, locale, expected } = problem;
    const actual = copy.native.message.translations[locale] ?? "";
    return `"${copy.native.message.english}" · ${locale}\n  ${addressOf(copy.native)} reads ${JSON.stringify(actual)}, but the web plural it stands for (${addressOf(copy.web)}) reads ${JSON.stringify(expected)} at ${copy.count}.\n      copy the web's: pnpm i18n:align --from "${addressOf(copy.web)}" --locale ${locale}\n      or, if the app's reads better, change that branch in the web catalog first, then run the same command.`;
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

const [catalogs, englishProblems, polishProblems] = await Promise.all([
  readCatalogs(),
  checkStaticCopy("en"),
  checkStaticCopy("pl"),
]);

const { problems, notices } = checkCatalogs(catalogs);

if (polishProblems.length > 0) {
  process.stderr.write(
    `Use nonbreaking spaces after Polish one-letter words in:\n${polishProblems.join("\n")}\n`,
  );

  process.exitCode = 1;
}

if (notices.length > 0) {
  process.stdout.write(`${notices.map((notice) => describeNotice(notice)).join("\n")}\n\n`);
}

if (englishProblems.length > 0) {
  process.stderr.write(
    `Use ’ in English contractions and possessives in:\n${englishProblems.join("\n")}\n`,
  );

  process.exitCode = 1;
}

if (problems.length > 0) {
  const noun = problems.length === 1 ? "problem" : "problems";

  const help = problems.some(
    (problem) => problem.kind !== "gendered-ready" && problem.kind !== "apostrophe",
  )
    ? `\n\n${SENSE_HELP}`
    : "";

  process.stderr.write(
    `✗ ${problems.length} translation ${noun}.\n\n${problems.map((problem) => describe(problem)).join("\n\n")}${help}\n`,
  );

  process.exitCode = 1;
} else if (englishProblems.length === 0 && polishProblems.length === 0) {
  process.stdout.write("✓ Every string reads the same in every catalog\n");
}
