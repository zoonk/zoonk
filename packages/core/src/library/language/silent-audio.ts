import "server-only";
import { prisma } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { generateLanguageAudio } from "../../audio/generate-language-audio";
import { toAudioData } from "./_utils/audio-data";

type SilentAudioKind = "sentence" | "word";

export type SilentAudio = { id: string; kind: SilentAudioKind };

const SILENT_AUDIO_PER_SWEEP = 500;

/**
 * Words and sentences without a recording in a language a voice can speak. Learners meet a word as
 * a lesson word, a word-bank tile or an answer choice, and tiles find their row by text, so every
 * row counts, linked to a lesson or not.
 */
export async function getSilentAudioWhere() {
  const [words, sentences] = await Promise.all([
    prisma.word.groupBy({ by: ["targetLanguage"], where: { audioUrl: null } }),
    prisma.sentence.groupBy({ by: ["targetLanguage"], where: { audioUrl: null } }),
  ]);

  const languages = [...new Set([...words, ...sentences].map((row) => row.targetLanguage))].filter(
    (language) => isTTSSupportedLanguage(language),
  );

  return { audioUrl: null, targetLanguage: { in: languages } };
}

/**
 * Internal bridge for the daily sweep: the rows untouched longest first. A failed voice touches its
 * row, so a row that keeps failing goes to the back and never holds newer ones out of the batch.
 */
export async function listSilentAudio(): Promise<SilentAudio[]> {
  const where = await getSilentAudioWhere();

  const [words, sentences] = await Promise.all([
    prisma.word.findMany({
      orderBy: { updatedAt: "asc" },
      select: { id: true },
      take: SILENT_AUDIO_PER_SWEEP,
      where,
    }),
    prisma.sentence.findMany({
      orderBy: { updatedAt: "asc" },
      select: { id: true },
      take: SILENT_AUDIO_PER_SWEEP,
      where,
    }),
  ]);

  return [
    ...words.map((word) => ({ id: word.id, kind: "word" as const })),
    ...sentences.map((sentence) => ({ id: sentence.id, kind: "sentence" as const })),
  ];
}

type SilentRow = { orgSlug: string; targetLanguage: string; text: string };

async function findSilentRow({ id, kind }: SilentAudio): Promise<SilentRow | null> {
  const select = { organization: { select: { slug: true } }, targetLanguage: true } as const;

  if (kind === "word") {
    const word = await prisma.word.findFirst({
      select: { ...select, word: true },
      where: { audioUrl: null, id },
    });

    return word
      ? { orgSlug: word.organization.slug, targetLanguage: word.targetLanguage, text: word.word }
      : null;
  }

  const sentence = await prisma.sentence.findFirst({
    select: { ...select, sentence: true },
    where: { audioUrl: null, id },
  });

  return sentence
    ? {
        orgSlug: sentence.organization.slug,
        targetLanguage: sentence.targetLanguage,
        text: sentence.sentence,
      }
    : null;
}

/**
 * Internal, for workflow steps. A failed voice throws, so the step retries. The clip is saved only
 * while the row still has no audio and the same text.
 */
export async function voiceSilentAudio(target: SilentAudio): Promise<void> {
  const row = await findSilentRow(target);

  if (!row || !isTTSSupportedLanguage(row.targetLanguage)) {
    return;
  }

  const { data, error } = await generateLanguageAudio({
    language: row.targetLanguage,
    orgSlug: row.orgSlug,
    text: row.text,
  });

  if (error) {
    await (target.kind === "word"
      ? prisma.word.updateMany({ data: { updatedAt: new Date() }, where: { id: target.id } })
      : prisma.sentence.updateMany({ data: { updatedAt: new Date() }, where: { id: target.id } }));

    throw error;
  }

  if (target.kind === "word") {
    await prisma.word.updateMany({
      data: toAudioData(data),
      where: { audioUrl: null, id: target.id, word: row.text },
    });

    return;
  }

  await prisma.sentence.updateMany({
    data: toAudioData(data),
    where: { audioUrl: null, id: target.id, sentence: row.text },
  });
}
