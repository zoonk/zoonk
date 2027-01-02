import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { REAL_VOICE_CASES, REAL_VOICE_DIR } from "@/tasks/assess-pronunciation/real-voice-cases";
import { STUDENT_TRANSCRIBER } from "@zoonk/ai/_utils/ai-exit";
// oxlint-disable-next-line eslint/no-restricted-imports -- Public recordings, sent the way a student's voice is: only to a provider that keeps nothing.
import { runWithAiOpen } from "@zoonk/ai/ai-lock";
import { localBranch, refuseLocalSpend } from "@zoonk/ai/local-spend/local-budget";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { followReading, listTextWords } from "@zoonk/core/schools/reading/follow-reading";
import { chunk } from "@zoonk/utils/chunk";

/** Only what our texts are in. Everyone in these is an adult: no recording here says how a child is heard. */
const LANGUAGES = new Set(["en", "pt"]);
const AT_ONCE = 8;
/** A sentence of a few seconds, rounded up. */
const USD_A_RECORDING = 0.0002;

const { values } = parseArgs({
  options: {
    "dry-run": { default: false, type: "boolean" },
    /** What was heard, kept so scoring it again costs nothing. */
    heard: { default: "eval-results/reading-aloud/heard.json", type: "string" },
  },
});

const cases = REAL_VOICE_CASES.filter(({ language }) => LANGUAGES.has(language));

const heard: Record<string, string> = existsSync(values.heard)
  ? (JSON.parse(await readFile(values.heard, "utf8")) as Record<string, string>)
  : {};

const missing = cases.filter(({ id }) => heard[id] === undefined);

function print(line: string) {
  process.stdout.write(`${line}\n`);
}

print(`${cases.length} recordings, ${missing.length} not heard yet.`);

async function hear({ file, language }: (typeof cases)[number]): Promise<string> {
  const audio = new Uint8Array(await readFile(path.join(REAL_VOICE_DIR, file)));

  const { data } = await runWithAiOpen(
    // The local budget counts it.
    { allows: "student", onCost: () => null, schoolId: "reading-aloud-bench" },
    () => transcribeSpeech({ audio, language, model: STUDENT_TRANSCRIBER }),
  );

  return data.text;
}

if (!values["dry-run"]) {
  const refusal = refuseLocalSpend({
    branch: localBranch(),
    needUsd: missing.length * USD_A_RECORDING,
  });

  if (refusal) {
    throw new Error(refusal);
  }

  await mkdir(path.dirname(values.heard), { recursive: true });

  for (const group of chunk(missing, AT_ONCE)) {
    // oxlint-disable-next-line no-await-in-loop -- A few at once, each saved before the next.
    const said = await Promise.all(group.map(async (one) => [one.id, await hear(one)] as const));
    Object.assign(heard, Object.fromEntries(said));
    // oxlint-disable-next-line no-await-in-loop -- The same.
    await writeFile(values.heard, `${JSON.stringify(heard, null, 2)}\n`);
  }
}

function bare(word: string): string {
  return word.toLowerCase().replaceAll(/[^\p{L}\p{N}']/gu, "");
}

/** Every word is one a listener understood, or one an expert or the source says wasn't read as written. */
function scoreCase({
  flaggedWords,
  id,
  language,
  targetText,
  unscoredWords,
}: (typeof cases)[number]) {
  const words = listTextWords(targetText);

  const { at, missed } = followReading({
    at: 0,
    heard: heard[id] ?? "",
    language,
    missed: [],
    words,
  });

  const hard = new Set([
    ...missed,
    ...words.map((_, index) => index).filter((index) => index >= at),
  ]);

  const wrong = new Set(flaggedWords.map((word) => bare(word)));
  const unscored = new Set(unscoredWords.map((word) => bare(word)));

  const counted = words
    .map(({ text }, index) => ({ isHard: hard.has(index), word: bare(text) }))
    .filter(({ word }) => !unscored.has(word));

  return {
    caught: counted.filter(({ isHard, word }) => isHard && wrong.has(word)).length,
    needless: counted.filter(({ isHard, word }) => isHard && !wrong.has(word)).length,
    right: counted.filter(({ word }) => !wrong.has(word)).length,
    wrong: counted.filter(({ word }) => wrong.has(word)).length,
  };
}

for (const language of LANGUAGES) {
  const scored = cases
    .filter((one) => one.language === language && heard[one.id] !== undefined)
    .map((one) => scoreCase(one));

  const sum = (key: "caught" | "needless" | "right" | "wrong") =>
    scored.reduce((total, one) => total + one[key], 0);

  print(
    `${language}: ${scored.length} recordings. Called hard though read right: ${sum("needless")} of ${sum("right")} words. Misread words noticed: ${sum("caught")} of ${sum("wrong")}.`,
  );
}
