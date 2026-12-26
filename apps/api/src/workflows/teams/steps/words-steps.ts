import {
  endWordsWriting,
  readWordsToWrite,
  saveWrittenWords,
  writeWordLines,
} from "@zoonk/core/teams/languages/write-words";

export async function readWordsToWriteStep(input: Parameters<typeof readWordsToWrite>[0]) {
  "use step";
  return readWordsToWrite(input);
}

export async function writeWordLinesStep(input: Parameters<typeof writeWordLines>[0]) {
  "use step";
  return writeWordLines(input);
}

export async function saveWrittenWordsStep(input: Parameters<typeof saveWrittenWords>[0]) {
  "use step";
  return saveWrittenWords(input);
}

export async function endWordsWritingStep(input: Parameters<typeof endWordsWriting>[0]) {
  "use step";
  return endWordsWriting(input);
}
