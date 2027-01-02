import "server-only";
import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import { type Filter, asc, db, isNull, matching, tables } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { type ClipCandidate } from "../../audio/voice-clip";
import { deleteStoredFile } from "../../files/delete-stored-file";
import { toAudioData } from "./_utils/audio-data";
import { readingSelect, wordReading } from "./_utils/word-reading";

type SilentAudioKind = "sentence" | "word";

export type SilentAudio = { id: string; kind: SilentAudioKind };

/** What voicing a silent row needs, and the failures it had when read, so a retry counts once. */
export type SilentRow = SilentAudio & {
  reading?: WordReading;
  readingKey?: string;
  audioFailures: number;
  language: string;
  orgSlug: string;
  text: string;
};

/**
 * A row every voice failed this many times stays silent: another run would pay for the same kind
 * of unusable clips. A rejection is one sample of a model's output, so one failure isn't enough.
 */
const AUDIO_FAILURES = 3;

const SILENT_AUDIO_PER_SWEEP = 500;

/**
 * Words and sentences without a recording in a language a voice can speak, including those every
 * voice failed, which staff still see. Learners meet a word as a lesson word, a word-bank tile or
 * an answer choice, and tiles find their row by text, so every row counts, linked to a lesson or
 * not.
 */
export async function getSilentAudioWhere() {
  const [words, sentences] = await Promise.all([
    db
      .selectDistinct({ targetLanguage: tables.words.targetLanguage })
      .from(tables.words)
      .where(isNull(tables.words.audioUrl)),
    db
      .selectDistinct({ targetLanguage: tables.sentences.targetLanguage })
      .from(tables.sentences)
      .where(isNull(tables.sentences.audioUrl)),
  ]);

  const languages = [...new Set([...words, ...sentences].map((row) => row.targetLanguage))].filter(
    (language) => isTTSSupportedLanguage(language),
  );

  return {
    audioUrl: { isNull: true },
    targetLanguage: { in: languages },
  } satisfies Filter<"words">;
}

const select = {
  columns: { audioFailures: true, id: true, targetLanguage: true },
  with: { organization: { columns: { slug: true } } },
} as const;

type SelectedRow = {
  audioFailures: number;
  id: string;
  organization: { slug: string };
  targetLanguage: string;
};

function toWordRow(
  row: SelectedRow & { word: string } & Parameters<typeof wordReading>[0],
): SilentRow {
  return {
    audioFailures: row.audioFailures,
    id: row.id,
    kind: "word",
    language: row.targetLanguage,
    orgSlug: row.organization.slug,
    reading: wordReading(row),
    readingKey: row.readingKey,
    text: row.word,
  };
}

const sentenceSelect = {
  columns: { ...select.columns, readingKey: true, romanization: true, sentence: true },
  with: select.with,
} as const;

function toSentenceRow(
  row: SelectedRow & { readingKey: string; romanization: string | null; sentence: string },
): SilentRow {
  return {
    audioFailures: row.audioFailures,
    id: row.id,
    kind: "sentence",
    language: row.targetLanguage,
    orgSlug: row.organization.slug,
    reading: wordReading(row),
    readingKey: row.readingKey,
    text: row.sentence,
  };
}

const voiceable = {
  audioFailures: { lt: AUDIO_FAILURES },
  audioUrl: { isNull: true },
} satisfies Filter<"words">;

/**
 * Internal bridge for the daily sweep: the rows untouched longest first, leaving out those every
 * voice already failed, so they never hold voiceable rows out of the batch.
 */
export async function listSilentAudio(): Promise<SilentAudio[]> {
  const where = { ...(await getSilentAudioWhere()), ...voiceable } satisfies Filter<"words">;

  const query = { columns: { id: true }, limit: SILENT_AUDIO_PER_SWEEP, where } as const;

  const [words, sentences] = await Promise.all([
    db.query.words.findMany({ ...query, orderBy: (row) => [asc(row.updatedAt), asc(row.id)] }),
    db.query.sentences.findMany({ ...query, orderBy: (row) => [asc(row.updatedAt), asc(row.id)] }),
  ]);

  return [
    ...words.map((word) => ({ id: word.id, kind: "word" as const })),
    ...sentences.map((sentence) => ({ id: sentence.id, kind: "sentence" as const })),
  ];
}

/** Internal bridge for a lesson's write: its words and sentences still to voice. */
export async function listLessonSilentAudio({
  sentenceIds,
  targetLanguage,
  wordIds,
}: {
  sentenceIds: readonly string[];
  targetLanguage: string;
  wordIds: readonly string[];
}): Promise<SilentRow[]> {
  if (!isTTSSupportedLanguage(targetLanguage)) {
    return [];
  }

  const [words, sentences] = await Promise.all([
    db.query.words.findMany({
      columns: { ...select.columns, ...readingSelect.columns, word: true },
      where: { ...voiceable, id: { in: [...wordIds] } },
      with: select.with,
    }),
    db.query.sentences.findMany({
      ...sentenceSelect,
      where: { ...voiceable, id: { in: [...sentenceIds] } },
    }),
  ]);

  return [...words.map((row) => toWordRow(row)), ...sentences.map((row) => toSentenceRow(row))];
}

/** Internal workflow bridge: null when the row has a clip, every voice failed it, or none speaks it. */
export async function findSilentAudio({ id, kind }: SilentAudio): Promise<SilentRow | null> {
  const where = { ...voiceable, id } satisfies Filter<"words">;

  const row =
    kind === "word"
      ? await db.query.words
          .findFirst({
            columns: { ...select.columns, ...readingSelect.columns, word: true },
            where,
            with: select.with,
          })
          .then((word) => (word ? toWordRow(word) : null))
      : await db.query.sentences
          .findFirst({ ...sentenceSelect, where })
          .then((sentence) => (sentence ? toSentenceRow(sentence) : null));

  return row && isTTSSupportedLanguage(row.language) ? row : null;
}

function findSavedUrl({ id, kind }: SilentAudio): Promise<string | null | undefined> {
  return kind === "word"
    ? db.query.words
        .findFirst({ columns: { audioUrl: true }, where: { id } })
        .then((row) => row?.audioUrl)
    : db.query.sentences
        .findFirst({ columns: { audioUrl: true }, where: { id } })
        .then((row) => row?.audioUrl);
}

/**
 * Internal workflow bridge: saves the clip while the row is still silent with the same text. A clip
 * that lost to another, or to a text change, is deleted; a replay of a save that already went
 * through finds its own clip and keeps it.
 */
export async function saveSilentAudio({
  candidate,
  row,
}: {
  candidate: ClipCandidate;
  row: SilentRow;
}): Promise<void> {
  const data = toAudioData(candidate);

  const { rowCount } =
    row.kind === "word"
      ? await db
          .update(tables.words)
          .set(data)
          .where(
            matching.words({
              audioUrl: { isNull: true },
              id: row.id,
              readingKey: row.readingKey ?? "",
              word: row.text,
            }),
          )
      : await db
          .update(tables.sentences)
          .set(data)
          .where(
            matching.sentences({ audioUrl: { isNull: true }, id: row.id, sentence: row.text }),
          );

  if (!rowCount && (await findSavedUrl(row)) !== candidate.url) {
    await deleteStoredFile({ url: candidate.url });
  }
}

/**
 * Internal workflow bridge: every voice's clip was unusable. Counted from the failures the row had
 * when read, so a retry of this write counts the run once.
 */
export async function recordUnvoiceableAudio(row: SilentRow): Promise<void> {
  const where = {
    audioFailures: row.audioFailures,
    audioUrl: { isNull: true },
    id: row.id,
  } satisfies Filter<"words">;

  const data = { audioFailures: row.audioFailures + 1 };

  await (row.kind === "word"
    ? db
        .update(tables.words)
        .set(data)
        .where(matching.words({ ...where, readingKey: row.readingKey ?? "", word: row.text }))
    : db
        .update(tables.sentences)
        .set(data)
        .where(matching.sentences({ ...where, sentence: row.text })));
}
