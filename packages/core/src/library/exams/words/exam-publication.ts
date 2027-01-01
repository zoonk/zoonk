import "server-only";
import { type TransactionClient, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { WITH_EXAM, toExamReading } from "../exam-reading";
import { type ExamText, type ExamWord } from "./exam-text";
import { fillOfficialWords, listExamWords, missingExamWords, toExamWords } from "./exam-words";
import { toExamText } from "./learner-exam";

export async function readPublishedExamText(db: TransactionClient, examBlueprintId: string) {
  const blueprint = foundRow(
    await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId }, with: WITH_EXAM }),
  );

  return toExamText(toExamReading(blueprint));
}

export async function dateSourceWords(db: TransactionClient, exam: ExamText): Promise<ExamWord[]> {
  const ids = exam.edition.dates
    .map((day) => day.citation.sourceId)
    .filter((id) => uuidSchema().safeParse(id).success);

  const sources =
    ids.length > 0
      ? await db.query.sources.findMany({
          columns: { title: true },
          where: { id: { in: [...ids] }, visibility: "public" },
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
  update: { deferred?: readonly string[]; published?: boolean; captions?: readonly ExamWord[] },
) {
  const registered = await tx.query.examBlueprintWords.findMany({
    columns: { language: true, words: true },
    where: { examBlueprintId, registered: true },
    with: { examBlueprint: { columns: { language: true } } },
  });

  if (registered.length === 0) {
    return;
  }

  const current = await readPublishedExamText(tx, examBlueprintId);

  const incoming: ExamText = {
    ...current,
    captions: [
      ...(current.captions ?? []),
      ...(update.captions ?? []),
      ...(await dateSourceWords(tx, current)),
    ],
  };

  const list = listExamWords(incoming);

  const languages = registered
    .filter(({ examBlueprint, language, words }) => {
      const stored = toExamWords(words);

      const known = fillOfficialWords({
        blueprintLanguage: examBlueprint.language,
        language,
        list,
        stored,
      });

      // A written part reads by its paper's name until the sweep names it, so it holds up nothing.
      return missingExamWords({ list, words: known }).some(({ kind }) => kind !== "writtenPart");
    })
    .map((row) => row.language);

  const outstanding = languages.filter((language) => !update.deferred?.includes(language));

  if (outstanding.length > 0) {
    throw new PendingExamWordsError({ examBlueprintId, incoming, languages: outstanding });
  }

  if (update.published) {
    await tx
      .update(tables.examBlueprintWords)
      .set({ wordingDue: false })
      .where(
        matching.examBlueprintWords({
          examBlueprintId,
          language: { notIn: [...languages] },
          registered: true,
          wordedAt: { isNotNull: true },
          wordingDue: true,
        }),
      );
  }

  if (languages.length > 0) {
    await tx
      .update(tables.examBlueprintWords)
      .set({ wordingDue: true })
      .where(matching.examBlueprintWords({ examBlueprintId, language: { in: [...languages] } }));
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
