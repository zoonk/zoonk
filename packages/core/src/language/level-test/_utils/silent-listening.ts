import "server-only";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { listUnvoicedTexts } from "../../../audio/shared-speech-clips";
import { normalizeSpeechText } from "../../../audio/speech-clip-contract";
import { type LevelTestBank } from "../level-test-contract";

/**
 * A listening item stays in the test only while its recording exists or the bank's run is making it:
 * a message that won't play can't be answered, so the test asks another question in its place.
 */
export async function withoutSilentListening({
  bank,
  language,
  voicing,
}: {
  bank: LevelTestBank;
  language: string;
  voicing: boolean;
}): Promise<LevelTestBank> {
  const voiced = isTTSSupportedLanguage(language);

  if (voicing && voiced) {
    return bank;
  }

  const passages = [...bank.questions, ...(bank.confirmations ?? [])]
    .filter(({ skill }) => skill === "listening")
    .map(({ passage }) => passage);

  const silent = new Set(
    voiced
      ? await listUnvoicedTexts({ language, texts: passages })
      : passages.map((passage) => normalizeSpeechText(passage)),
  );

  if (silent.size === 0) {
    return bank;
  }

  const playable = ({ passage, skill }: { passage: string; skill: string }) =>
    skill !== "listening" || !silent.has(normalizeSpeechText(passage));

  return {
    ...bank,
    confirmations: bank.confirmations?.filter(playable),
    questions: bank.questions.filter(playable),
  };
}
