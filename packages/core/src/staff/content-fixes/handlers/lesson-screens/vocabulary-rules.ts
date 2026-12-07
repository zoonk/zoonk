import { segmentWords } from "@zoonk/utils/string";
import {
  computedRomanizationRule,
  computesRomanization,
  romanizationProblem,
  scriptProblem,
  toStoredRomanization,
} from "../../../../library/language/_utils/romanization";
import { type ScreenList } from "./schema";

export type Declaration = {
  entry: { romanization?: string | null; sentence?: string; word?: string };
  language: string | null;
  row?: { romanization: string | null };
  model: "Word" | "Sentence";
  path: string;
  problems: string[];
};

/** Serbian romanization is its text converted, so a new row takes it and a different one sent is refused. */
function computedRomanization({
  entry,
  language,
  path,
  problems,
  text,
}: {
  entry: { romanization?: string | null };
  language: string;
  path: string;
  problems: string[];
  text: string;
}): string | null {
  const converted = toStoredRomanization({ language, romanization: null, text });

  if (entry.romanization !== undefined && entry.romanization !== converted) {
    problems.push(`${path}.romanization: ${computedRomanizationRule(converted)}`);
  }

  return converted;
}

function entryScriptGroups(list: ScreenList) {
  const words = (list.words ?? []).map((entry, index) => {
    const choices = [...("word" in entry ? [entry.word] : []), ...(entry.distractors ?? [])];
    return { path: `words[${String(index)}]`, texts: choices, tiles: choices };
  });

  const sentences = (list.sentences ?? []).map((entry, index) => {
    const sentence = "sentence" in entry ? [entry.sentence] : [];
    const distractors = entry.distractors ?? [];

    return {
      path: `sentences[${String(index)}]`,
      texts: [...sentence, ...distractors, ...(entry.otherSentenceOrders ?? [])],
      tiles: [...sentence.flatMap((text) => segmentWords(text)), ...distractors],
    };
  });

  return [...words, ...sentences];
}

/** A lesson in a language stored in one script never gets a word, choice or order in the other. */
export function pushScriptProblems({
  language,
  list,
  problems,
}: {
  language: string | null;
  list: ScreenList;
  problems: string[];
}) {
  if (!language) {
    return;
  }

  for (const { path, texts, tiles } of entryScriptGroups(list)) {
    const problem = scriptProblem({ language, texts, tiles });

    if (problem) {
      problems.push(`${path}: ${problem}`);
    }
  }
}

export function declarationRomanization({
  entry,
  language,
  row,
  model,
  path,
  problems,
}: Declaration) {
  const text = (model === "Word" ? entry.word : entry.sentence) ?? "";

  if (!row && language && computesRomanization(language)) {
    return computedRomanization({ entry, language, path, problems, text });
  }

  if (row && entry.romanization !== undefined && entry.romanization !== row.romanization) {
    problems.push(
      `${path}.romanization: this text already exists. Use ${model} set to change its shared romanization.`,
    );
  }

  const romanization = row
    ? null
    : romanizationProblem({ current: null, sent: entry.romanization, text });

  if (romanization) {
    problems.push(`${path}.romanization: ${romanization}`);
  }

  return row ? row.romanization : (entry.romanization ?? null);
}
