import { type ContentStage } from "./stage";

/**
 * A tweet: what a lesson screen or a practice question aims to ask the learner to read at once, at
 * every level. It's a target the prompts ask for, never a cut-off: a clear screen that runs over is
 * kept as written.
 */
export const SCREEN_CHARACTERS = 250;

/**
 * A word, a phrase or one short sentence: about two lines on a phone, so the learner compares
 * answers at a glance instead of reading them.
 */
export const OPTION_CHARACTERS = 60;
export const PRACTICE_PROMPT_CHARACTERS = 32;

/**
 * Twitter's weighted length: Latin, Greek, Cyrillic, Arabic, Hebrew, Indic scripts and general
 * punctuation count once, and every other character (Chinese, Japanese, Korean, emoji) twice, since
 * one of them carries about as much as two letters.
 */
const DOUBLE_WEIGHT = /[^\s -ჿ -‍‐-‟′-‷]/gu;
const CHARACTER = /[\s\S]/gu;

function countMatches(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}

function countScreenCharacters(text: string): number {
  return countMatches(text, CHARACTER) + countMatches(text, DOUBLE_WEIGHT);
}

/**
 * The target in the characters a writer in `language` counts: half for a language whose script
 * weighs two, read from the language's own name so it follows the same count.
 */
function getCharacterTarget({ characters, language }: { characters: number; language: string }) {
  const name = new Intl.DisplayNames([language], { type: "language" }).of(language) ?? language;
  const count = countMatches(name, CHARACTER);
  const weight = countScreenCharacters(name) / count;

  return Math.floor(characters / weight);
}

/** A child reads a screen as long as a teen's to the end only when it's shorter. */
const STAGE_CHARACTERS: Readonly<Record<ContentStage, { option: number; screen: number }>> = {
  children: { option: 35, screen: 130 },
  firstReaders: { option: 20, screen: 100 },
  youngTeens: { option: 45, screen: 190 },
};

export function getScreenCharacterTarget({
  language,
  stage,
}: {
  language: string;
  stage?: ContentStage | null;
}): number {
  const characters = stage ? STAGE_CHARACTERS[stage].screen : SCREEN_CHARACTERS;
  return getCharacterTarget({ characters, language });
}

export function getOptionCharacterTarget({
  language,
  stage,
}: {
  language: string;
  stage?: ContentStage | null;
}): number {
  const characters = stage ? STAGE_CHARACTERS[stage].option : OPTION_CHARACTERS;
  return getCharacterTarget({ characters, language });
}

/** Fills a prompt's `{{SCREEN_CHARACTERS}}` and `{{OPTION_CHARACTERS}}`. */
export function fillCharacterTargets({
  language,
  stage,
  template,
}: {
  language: string;
  stage?: ContentStage | null;
  template: string;
}): string {
  return template
    .replaceAll("{{SCREEN_CHARACTERS}}", String(getScreenCharacterTarget({ language, stage })))
    .replaceAll("{{OPTION_CHARACTERS}}", String(getOptionCharacterTarget({ language, stage })));
}
