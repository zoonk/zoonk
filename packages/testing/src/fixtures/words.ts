import { prisma } from "@zoonk/db";

export async function wordFixture(attrs: {
  organizationId: string;
  audioFailures?: number;
  word?: string;
  targetLanguage?: string;
  romanization?: string | null;
  audioUrl?: string | null;
}) {
  return prisma.word.create({
    data: {
      audioFailures: attrs.audioFailures,
      audioUrl: attrs.audioUrl ?? null,
      organizationId: attrs.organizationId,
      romanization: attrs.romanization ?? null,
      targetLanguage: attrs.targetLanguage ?? "es",
      word: attrs.word ?? `word-${crypto.randomUUID()}`,
    },
  });
}

export async function wordPronunciationFixture(attrs: {
  wordId: string;
  userLanguage?: string;
  pronunciation?: string;
}) {
  return prisma.wordPronunciation.create({
    data: {
      pronunciation: attrs.pronunciation ?? "test-pronunciation",
      userLanguage: attrs.userLanguage ?? "en",
      wordId: attrs.wordId,
    },
  });
}

export async function sentenceFixture(attrs: {
  organizationId: string;
  audioUrl?: string | null;
  romanization?: string | null;
  sentence?: string;
  targetLanguage?: string;
}) {
  const sentence = attrs.sentence ?? `sentence-${crypto.randomUUID()} said aloud.`;
  const targetLanguage = attrs.targetLanguage ?? "en";

  const key = { organizationId: attrs.organizationId, sentence, targetLanguage };

  await prisma.sentence.createMany({
    data: [{ ...key, audioUrl: attrs.audioUrl ?? null, romanization: attrs.romanization ?? null }],
    skipDuplicates: true,
  });

  return prisma.sentence.findUniqueOrThrow({ where: { orgSentence: key } });
}
