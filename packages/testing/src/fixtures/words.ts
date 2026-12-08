import { prisma } from "@zoonk/db";

export async function wordFixture(attrs: {
  organizationId: string;
  audioFailures?: number;
  id?: string;
  createdAt?: Date;
  word?: string;
  targetLanguage?: string;
  romanization?: string | null;
  audioUrl?: string | null;
  updatedAt?: Date;
}) {
  return prisma.word.create({
    data: {
      audioFailures: attrs.audioFailures,
      audioUrl: attrs.audioUrl ?? null,
      createdAt: attrs.createdAt,
      id: attrs.id,
      organizationId: attrs.organizationId,
      romanization: attrs.romanization ?? null,
      targetLanguage: attrs.targetLanguage ?? "es",
      updatedAt: attrs.updatedAt,
      word: attrs.word ?? `word-${crypto.randomUUID()}`,
    },
  });
}

export async function wordPronunciationFixture(attrs: {
  wordId: string;
  userLanguage?: string;
  pronunciation?: string;
  tip?: string | null;
}) {
  return prisma.wordPronunciation.create({
    data: {
      pronunciation: attrs.pronunciation ?? "test-pronunciation",
      tip: attrs.tip ?? null,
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
