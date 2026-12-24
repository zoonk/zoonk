import "server-only";
import { type TransactionClient, and, related } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type ExamText, type ExamWord } from "./exam-text";
import { fillOfficialWords, listExamWords, missingExamWords, toExamWords } from "./exam-words";
import { toExamText } from "./learner-exam";

export async function readPublishedExamText(db: TransactionClient, examBlueprintId: string) {
  const blueprint = await db.orm.public.ExamBlueprint.where({ id: examBlueprintId }).firstOrThrow();
  return toExamText(blueprint);
}

export async function dateSourceWords(db: TransactionClient, exam: ExamText): Promise<ExamWord[]> {
  const ids = exam.edition.dates
    .map((day) => day.citation.sourceId)
    .filter((id) => uuidSchema().safeParse(id).success);

  const sources =
    ids.length > 0
      ? await db.orm.public.Source.where((row) => and(row.id.in(ids), row.visibility.eq("public")))
          .select("title")
          .all()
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
  const registered = await tx.orm.public.ExamBlueprintWords.where({
    examBlueprintId,
    registered: true,
  })
    .select("language", "words")
    .include("examBlueprint", (examBlueprint) => examBlueprint.select("language"))
    .all();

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
        blueprintLanguage: related(examBlueprint).language,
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
    await tx.orm.public.ExamBlueprintWords.where((row) =>
      and(
        row.examBlueprintId.eq(examBlueprintId),
        row.language.notIn(languages),
        row.registered.eq(true),
        row.wordedAt.isNotNull(),
        row.wordingDue.eq(true),
      ),
    ).updateAndCount({ wordingDue: false });
  }

  if (languages.length > 0) {
    await tx.orm.public.ExamBlueprintWords.where((row) =>
      and(row.examBlueprintId.eq(examBlueprintId), row.language.in(languages)),
    ).updateAndCount({ wordingDue: true });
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
