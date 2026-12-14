import "server-only";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { listUnvoicedTexts } from "../../../audio/shared-speech-clips";
import { normalizeSpeechText } from "../../../audio/speech-clip-contract";
import { type LevelTestBank, type LevelTestProgress } from "../level-test-contract";
import { getNextLevelTestStep } from "../level-test-rules";

/**
 * An answer that leads to listening questions whose recording neither exists nor is being made
 * skips them for the learner, who never meets a message that can't play: they count toward no
 * level, no block and no question cap, so the test asks the next playable one in their place. A level check is left as it is, since skipping one would
 * count as missing it.
 */
export async function skipSilentListening({
  bank,
  language,
  progress,
  voicing,
}: {
  bank: LevelTestBank;
  language: string;
  progress: LevelTestProgress;
  voicing: boolean;
}): Promise<LevelTestProgress> {
  const voiced = isTTSSupportedLanguage(language);

  if (voicing && voiced) {
    return progress;
  }

  const passages = bank.questions
    .filter(({ skill }) => skill === "listening")
    .map(({ passage }) => passage);

  const silent = new Set(
    voiced
      ? await listUnvoicedTexts({ language, texts: passages })
      : passages.map((passage) => normalizeSpeechText(passage)),
  );

  const answers = [...progress.answers];

  const read = () =>
    getNextLevelTestStep({ bank, progress: { ...progress, answers }, start: progress.start });

  for (
    let step = read();
    step.kind === "question" &&
    step.question.skill === "listening" &&
    silent.has(normalizeSpeechText(step.question.passage));
    step = read()
  ) {
    answers.push({
      answerIndex: null,
      correct: null,
      durationMs: 0,
      id: step.question.id,
      skipped: true,
      unavailable: true,
    });
  }

  return { ...progress, answers };
}
