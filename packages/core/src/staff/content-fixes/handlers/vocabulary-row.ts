import { type TransactionClient, sql } from "@zoonk/db";
import { z } from "zod";
import { readingSelect, wordReading } from "../../../library/language/_utils/word-reading";

export type VocabularyModel = "Sentence" | "Word";

export const TEXT_FIELD = { Sentence: "sentence", Word: "word" } as const;
export const UNIT_KIND = { Sentence: "sentence", Word: "word" } as const;
export const TABLE = { Sentence: sql`sentences`, Word: sql`words` } as const;

export type VocabularyRow = {
  reading?: ReturnType<typeof wordReading>;
  readingKey?: string;
  organization: { slug: string };
  organizationId: string;
  romanization: string | null;
  targetLanguage: string;
  text: string;
};

export async function loadRow(
  db: TransactionClient,
  { id, model }: { id: string; model: VocabularyModel },
): Promise<VocabularyRow | null> {
  const select = {
    organization: { select: { slug: true } },
    organizationId: true,
    romanization: true,
    targetLanguage: true,
  } as const;

  if (model === "Word") {
    const word = await db.word.findUnique({
      select: { ...select, ...readingSelect, word: true },
      where: { id },
    });

    return word && { ...word, reading: wordReading(word), text: word.word };
  }

  const sentence = await db.sentence.findUnique({
    select: { ...select, sentence: true },
    where: { id },
  });

  return sentence && { ...sentence, text: sentence.sentence };
}

export const romanizationSchema = z.string().trim().min(1).nullable().optional();

export const clipSchema = z.object({
  audioGeneratedAt: z.iso.datetime().nullable(),
  audioModel: z.string().nullable(),
  audioPromptVersion: z.string().nullable(),
  audioRunId: z.string().nullable(),
  audioUrl: z.string().nullable(),
});

export type Clip = z.infer<typeof clipSchema>;

const CLIP_COLUMNS = {
  audioGeneratedAt: true,
  audioModel: true,
  audioPromptVersion: true,
  audioRunId: true,
  audioUrl: true,
} as const;

export async function loadClip(
  db: TransactionClient,
  { id, model }: { id: string; model: VocabularyModel },
): Promise<Clip | null> {
  const row =
    model === "Word"
      ? await db.word.findUnique({ select: CLIP_COLUMNS, where: { id } })
      : await db.sentence.findUnique({ select: CLIP_COLUMNS, where: { id } });

  return row && { ...row, audioGeneratedAt: row.audioGeneratedAt?.toISOString() ?? null };
}

/**
 * The clip new text replaces, and the one it takes instead of a new recording: a revert's, or the
 * clip it has when the fix keeps it. A row without a clip has nothing to keep.
 */
export async function resolveClip(
  db: TransactionClient,
  {
    changesText,
    id,
    keepClip,
    model,
    restoredClip,
  }: {
    changesText: boolean;
    id: string;
    keepClip?: true;
    model: VocabularyModel;
    restoredClip?: Clip;
  },
): Promise<{ after?: Clip; before: Clip | null } | { problem: string }> {
  if (!changesText) {
    return keepClip
      ? { problem: `keepClip goes with new ${TEXT_FIELD[model]} text.` }
      : { before: null };
  }

  const before = await loadClip(db, { id, model });

  if (!keepClip) {
    return { after: restoredClip, before };
  }

  return before?.audioUrl
    ? { after: before, before }
    : { problem: `${model} ${id} has no clip to keep.` };
}

export function toClipData({ audioGeneratedAt, ...clip }: Clip) {
  return { ...clip, audioGeneratedAt: audioGeneratedAt ? new Date(audioGeneratedAt) : null };
}
