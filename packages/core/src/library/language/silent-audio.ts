import "server-only";
import { type WordReading } from "@zoonk/ai/tasks/audio/language-audio-prompt";
import { type Filter, and, prisma, related } from "@zoonk/db";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { type ClipCandidate } from "../../audio/voice-clip";
import { deleteStoredFile } from "../../files/delete-stored-file";
import { toAudioData } from "./_utils/audio-data";
import { READING_COLUMNS, wordReading } from "./_utils/word-reading";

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

/** The columns a word and a sentence share, so one filter serves both. */
type SilentColumns = Pick<
  Parameters<Filter<"Word">>[0],
  "audioFailures" | "audioUrl" | "targetLanguage"
>;

/**
 * Words and sentences without a recording in a language a voice can speak, including those every
 * voice failed, which staff still see. Learners meet a word as a lesson word, a word-bank tile or
 * an answer choice, and tiles find their row by text, so every row counts, linked to a lesson or
 * not.
 */
export async function getSilentAudioWhere() {
  const [words, sentences] = await Promise.all([
    prisma.orm.public.Word.where({ audioUrl: null })
      .distinct("targetLanguage")
      .select("targetLanguage")
      .all(),
    prisma.orm.public.Sentence.where({ audioUrl: null })
      .distinct("targetLanguage")
      .select("targetLanguage")
      .all(),
  ]);

  const languages = [...new Set([...words, ...sentences].map((row) => row.targetLanguage))].filter(
    (language) => isTTSSupportedLanguage(language),
  );

  return (row: SilentColumns) => and(row.audioUrl.isNull(), row.targetLanguage.in(languages));
}

type SelectedRow = {
  audioFailures: number;
  id: string;
  organization: { slug: string } | null;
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
    orgSlug: related(row.organization).slug,
    reading: wordReading(row),
    readingKey: row.readingKey,
    text: row.word,
  };
}

function toSentenceRow(row: SelectedRow & { sentence: string }): SilentRow {
  return {
    audioFailures: row.audioFailures,
    id: row.id,
    kind: "sentence",
    language: row.targetLanguage,
    orgSlug: related(row.organization).slug,
    text: row.sentence,
  };
}

const isVoiceable = (row: SilentColumns) =>
  and(row.audioFailures.lt(AUDIO_FAILURES), row.audioUrl.isNull());

const silentWords = prisma.orm.public.Word.where(isVoiceable)
  .select("audioFailures", "id", "targetLanguage", "word", ...READING_COLUMNS)
  .include("organization", (organization) => organization.select("slug"))
  .include("pronunciations", (guides) => guides.select("pronunciation", "userLanguage"));

const silentSentences = prisma.orm.public.Sentence.where(isVoiceable)
  .select("audioFailures", "id", "sentence", "targetLanguage")
  .include("organization", (organization) => organization.select("slug"));

/**
 * Internal bridge for the daily sweep: the rows untouched longest first, leaving out those every
 * voice already failed, so they never hold voiceable rows out of the batch.
 */
export async function listSilentAudio(): Promise<SilentAudio[]> {
  const isSilent = await getSilentAudioWhere();

  const [words, sentences] = await Promise.all([
    prisma.orm.public.Word.where(isSilent)
      .where(isVoiceable)
      .orderBy((word) => word.updatedAt.asc())
      .limit(SILENT_AUDIO_PER_SWEEP)
      .select("id")
      .all(),
    prisma.orm.public.Sentence.where(isSilent)
      .where(isVoiceable)
      .orderBy((sentence) => sentence.updatedAt.asc())
      .limit(SILENT_AUDIO_PER_SWEEP)
      .select("id")
      .all(),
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
    silentWords.where((word) => word.id.in([...wordIds])).all(),
    silentSentences.where((sentence) => sentence.id.in([...sentenceIds])).all(),
  ]);

  return [...words.map((row) => toWordRow(row)), ...sentences.map((row) => toSentenceRow(row))];
}

async function findSilentRow({ id, kind }: SilentAudio): Promise<SilentRow | null> {
  if (kind === "word") {
    const word = await silentWords.where({ id }).first();
    return word && toWordRow(word);
  }

  const sentence = await silentSentences.where({ id }).first();
  return sentence && toSentenceRow(sentence);
}

/** Internal workflow bridge: null when the row has a clip, every voice failed it, or none speaks it. */
export async function findSilentAudio(audio: SilentAudio): Promise<SilentRow | null> {
  const row = await findSilentRow(audio);
  return row && isTTSSupportedLanguage(row.language) ? row : null;
}

function findSavedUrl({ id, kind }: SilentAudio): Promise<string | null | undefined> {
  return kind === "word"
    ? prisma.orm.public.Word.where({ id })
        .select("audioUrl")
        .first()
        .then((row) => row?.audioUrl)
    : prisma.orm.public.Sentence.where({ id })
        .select("audioUrl")
        .first()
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

  const count = await (row.kind === "word"
    ? prisma.orm.public.Word.where({
        audioUrl: null,
        id: row.id,
        readingKey: row.readingKey ?? "",
        word: row.text,
      }).updateAndCount(data)
    : prisma.orm.public.Sentence.where({
        audioUrl: null,
        id: row.id,
        sentence: row.text,
      }).updateAndCount(data));

  if (count === 0 && (await findSavedUrl(row)) !== candidate.url) {
    await deleteStoredFile({ url: candidate.url });
  }
}

/**
 * Internal workflow bridge: every voice's clip was unusable. Counted from the failures the row had
 * when read, so a retry of this write counts the run once.
 */
export async function recordUnvoiceableAudio(row: SilentRow): Promise<void> {
  const where = { audioFailures: row.audioFailures, audioUrl: null, id: row.id };
  const data = { audioFailures: row.audioFailures + 1 };

  await (row.kind === "word"
    ? prisma.orm.public.Word.where(where)
        .where({ readingKey: row.readingKey ?? "", word: row.text })
        .updateAndCount(data)
    : prisma.orm.public.Sentence.where(where).where({ sentence: row.text }).updateAndCount(data));
}
