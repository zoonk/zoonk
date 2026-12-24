import { type TransactionClient, related, sql } from "@zoonk/db";
import { z } from "zod";
import { READING_COLUMNS, wordReading } from "../../library/language/_utils/word-reading";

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
  if (model === "Word") {
    const word = await db.orm.public.Word.where({ id })
      .select("organizationId", "targetLanguage", "word", ...READING_COLUMNS)
      .include("organization", (organization) => organization.select("slug"))
      .include("pronunciations", (rows) => rows.select("pronunciation", "userLanguage"))
      .first();

    return (
      word && {
        ...word,
        organization: related(word.organization),
        reading: wordReading(word),
        text: word.word,
      }
    );
  }

  const sentence = await db.orm.public.Sentence.where({ id })
    .select("organizationId", "romanization", "sentence", "targetLanguage")
    .include("organization", (organization) => organization.select("slug"))
    .first();

  return (
    sentence && {
      ...sentence,
      organization: related(sentence.organization),
      text: sentence.sentence,
    }
  );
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

const CLIP_COLUMNS = [
  "audioGeneratedAt",
  "audioModel",
  "audioPromptVersion",
  "audioRunId",
  "audioUrl",
] as const;

export async function loadClip(
  db: TransactionClient,
  { id, model }: { id: string; model: VocabularyModel },
): Promise<Clip | null> {
  const row =
    model === "Word"
      ? await db.orm.public.Word.where({ id })
          .select(...CLIP_COLUMNS)
          .first()
      : await db.orm.public.Sentence.where({ id })
          .select(...CLIP_COLUMNS)
          .first();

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
