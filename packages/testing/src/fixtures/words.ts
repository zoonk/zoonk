import { db, foundRow, tables } from "@zoonk/db";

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
  return db
    .insert(tables.words)
    .values({
      audioFailures: attrs.audioFailures,
      audioUrl: attrs.audioUrl ?? null,
      createdAt: attrs.createdAt,
      id: attrs.id,
      organizationId: attrs.organizationId,
      romanization: attrs.romanization ?? null,
      targetLanguage: attrs.targetLanguage ?? "es",
      updatedAt: attrs.updatedAt,
      word: attrs.word ?? `word-${crypto.randomUUID()}`,
    })
    .returning()
    .then(foundRow);
}

export async function wordPronunciationFixture(attrs: {
  wordId: string;
  userLanguage?: string;
  pronunciation?: string;
  tip?: string | null;
}) {
  return db
    .insert(tables.wordPronunciations)
    .values({
      pronunciation: attrs.pronunciation ?? "test-pronunciation",
      tip: attrs.tip ?? null,
      userLanguage: attrs.userLanguage ?? "en",
      wordId: attrs.wordId,
    })
    .returning()
    .then(foundRow);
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

  await db
    .insert(tables.sentences)
    .values([
      { ...key, audioUrl: attrs.audioUrl ?? null, romanization: attrs.romanization ?? null },
    ])
    .onConflictDoNothing();

  return db.query.sentences.findFirst({ where: { ...key } }).then(foundRow);
}
