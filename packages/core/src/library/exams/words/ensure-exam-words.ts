import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  type TranslateExamWordsParams,
  translateExamWords,
} from "@zoonk/ai/tasks/research/translate-exam-words";
import { prisma } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { formatExamName } from "../../../exams/exam-name";
import { readTestedLanguage } from "../blueprint-language";
import { type ExamText, type ExamWord, type ExamWordKind } from "./exam-text";
import { listExamWords, missingExamWords, needsExamWords } from "./exam-words";
import { addExamWords, loadExamWords } from "./exam-words-store";
import { toExamText } from "./learner-exam";

/** One call writes this many texts at most, so a long syllabus takes several short ones. */
const BATCH_SIZE = 120;

/** Names other texts are built from, so they're worded first and the rest agree with them. */
const NAME_KINDS: ReadonlySet<ExamWordKind> = new Set([
  "examName",
  "role",
  "subject",
  "shortName",
  "group",
  "choiceGroup",
  "section",
  "session",
  "part",
  "scale",
]);

export type ExamWordsPlan = {
  /** Batches to translate one after another, before `rest`. */
  names: ExamWord[][];
  /** False for an exam whose documents are in `language`: it's read as it is. */
  needed: boolean;
  /** Batches that only need the names' wording, so they can be translated at once. */
  rest: ExamWord[][];
};

type ExamLanguage = { examBlueprintId: string; incoming?: ExamText; language: string };

const NOTHING_TO_WRITE: ExamWordsPlan = { names: [], needed: false, rest: [] };

async function loadMissing({ examBlueprintId, incoming, language }: ExamLanguage) {
  const blueprint = await prisma.examBlueprint.findUnique({ where: { id: examBlueprintId } });

  if (!blueprint || !needsExamWords({ blueprintLanguage: blueprint.language, language })) {
    return null;
  }

  const [notices, cutoffs, words] = await Promise.all([
    prisma.sourceChangeNotice.findMany({ select: { message: true }, where: { examBlueprintId } }),
    prisma.targetCutoff.findMany({
      select: { edition: true, quota: true, sourceTitle: true },
      where: { examBlueprintId, status: "found" },
    }),
    loadExamWords({ examBlueprintId, language }),
  ]);

  const text = incoming ?? toExamText(blueprint);

  const exam: ExamText = {
    ...text,
    captions: [
      ...(text.captions ?? []),
      ...notices.map(({ message }) => ({ kind: "changeNotice" as const, text: message })),
      ...cutoffs.flatMap(({ edition, quota, sourceTitle }) =>
        [edition, quota, sourceTitle].flatMap((caption) =>
          caption ? [{ kind: "cutoffCaption" as const, text: caption }] : [],
        ),
      ),
    ],
  };

  const list = listExamWords(exam);

  return { blueprint, exam, list, missing: missingExamWords({ list, words }), words };
}

/** What the exam still has no wording for in `language`, split into calls. Makes no model call. */
export async function planExamWords(key: ExamLanguage): Promise<ExamWordsPlan> {
  const loaded = await loadMissing(key);

  if (!loaded) {
    return NOTHING_TO_WRITE;
  }

  const names = loaded.missing.filter((word) => NAME_KINDS.has(word.kind));
  const rest = loaded.missing.filter((word) => !NAME_KINDS.has(word.kind));

  return { names: chunk(names, BATCH_SIZE), needed: true, rest: chunk(rest, BATCH_SIZE) };
}

/** The languages the exam already has words in, which a new reading of it must keep whole. */
export async function listExamWordLanguages(examBlueprintId: string): Promise<string[]> {
  const rows = await prisma.examBlueprintWords.findMany({
    select: { language: true },
    where: { examBlueprintId },
  });

  return rows.map((row) => row.language);
}

/**
 * Writes one batch's missing words with one model call, or none when another run already wrote
 * them. Throws when the wording can't be kept (a line left out, two names made one), so the
 * workflow step calling it runs again.
 */
export async function translateExamWordBatch({
  analytics,
  examBlueprintId,
  incoming,
  language,
  lines,
  serviceTier,
}: ExamLanguage & {
  analytics?: TranslateExamWordsParams["analytics"];
  lines: readonly ExamWord[];
  serviceTier?: ServiceTier;
}): Promise<void> {
  const loaded = await loadMissing({ examBlueprintId, incoming, language });

  if (!loaded) {
    return;
  }

  const { blueprint, exam, list, missing, words } = loaded;
  const wanted = new Set(lines.map((line) => line.text));
  const batch = missing.filter((word) => wanted.has(word.text));

  if (batch.length === 0) {
    return;
  }

  const known = list.flatMap(({ kind, text }) => {
    const translation = words[text];
    return NAME_KINDS.has(kind) && translation ? [{ text, translation }] : [];
  });

  const { data } = await translateExamWords({
    // A notice read from a learner's own files is theirs, so its text never trains a model.
    analytics: blueprint.ownerId ? { ...analytics, contentScope: "personal" } : analytics,
    exam: formatExamName(blueprint),
    known,
    language,
    lines: batch,
    serviceTier,
    testedLanguage: readTestedLanguage(exam.structure),
  });

  await addExamWords({ exam, examBlueprintId, language, words: data.words });
}
