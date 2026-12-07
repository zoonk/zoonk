import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type ExamStructure } from "../blueprint-contract";
import { type ExamText, type ExamWord } from "./exam-text";
import { listExamWords, missingExamWords, toExamWords } from "./exam-words";
import { toExamText } from "./learner-exam";

export async function readPublishedExamText(db: TransactionClient, examBlueprintId: string) {
  const blueprint = await db.examBlueprint.findUniqueOrThrow({ where: { id: examBlueprintId } });
  return toExamText(blueprint);
}

export async function dateSourceWords(db: TransactionClient, exam: ExamText): Promise<ExamWord[]> {
  const ids = exam.edition.dates
    .map((day) => day.citation.sourceId)
    .filter((id) => uuidSchema().safeParse(id).success);

  const sources =
    ids.length > 0
      ? await db.source.findMany({
          select: { title: true },
          where: { id: { in: ids }, visibility: "public" },
        })
      : [];

  return sources.flatMap(({ title }) => (title ? [{ kind: "cutoffCaption", text: title }] : []));
}

type Pending = { examBlueprintId: string; incoming: ExamText; languages: string[] };

class PendingExamWordsError extends Error {
  readonly pending: Pending;
  override name = "PendingExamWordsError";
  constructor(pending: Pending) {
    super("Exam words are due before publishing");
    this.pending = pending;
  }
}

/** Called in the writer's transaction, after locking the blueprint against new registrations. */
export async function requireExamWording(
  tx: TransactionClient,
  examBlueprintId: string,
  update: {
    deferred?: readonly string[];
    publishedAt?: Date;
    incoming?: ExamText;
    structure?: Partial<ExamStructure>;
    captions?: readonly ExamWord[];
  },
) {
  const registered = await tx.examBlueprintWords.findMany({
    select: { language: true, words: true },
    where: { examBlueprintId, registered: true },
  });

  if (registered.length === 0) {
    return;
  }

  const current = update.incoming ?? (await readPublishedExamText(tx, examBlueprintId));

  const incoming: ExamText = {
    ...current,
    captions: [
      ...(current.captions ?? []),
      ...(update.captions ?? []),
      ...(await dateSourceWords(tx, current)),
    ],
    structure: { ...current.structure, ...update.structure },
  };

  const list = listExamWords(incoming);

  const languages = registered
    .filter((row) => missingExamWords({ list, words: toExamWords(row.words) }).length > 0)
    .map((row) => row.language);

  const outstanding = languages.filter((language) => !update.deferred?.includes(language));

  if (outstanding.length > 0) {
    throw new PendingExamWordsError({ examBlueprintId, incoming, languages: outstanding });
  }

  if (update.publishedAt) {
    await tx.examBlueprintWords.updateMany({
      data: { wordedAt: update.publishedAt },
      where: {
        examBlueprintId,
        language: { notIn: languages },
        registered: true,
        wordedAt: { lt: update.publishedAt },
        wordingDue: false,
      },
    });
  }

  if (languages.length > 0) {
    await tx.examBlueprintWords.updateMany({
      data: { wordingDue: true },
      where: { examBlueprintId, language: { in: languages } },
    });
  }
}

export async function checkedExamPublication<T>(
  write: () => Promise<T>,
): Promise<{ published: T } | { pending: Pending }> {
  try {
    return { published: await write() };
  } catch (error) {
    if (error instanceof PendingExamWordsError) {
      return { pending: error.pending };
    }

    throw error;
  }
}
