import "server-only";
import { type ExamBlueprint, type TransactionClient, db } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { logWarning } from "@zoonk/utils/logger";
import { z } from "zod";
import {
  examEditionSchema,
  examStructureSchema,
  topicFrequencySchema,
} from "../blueprint-contract";
import { EMPTY_BLUEPRINT_CONTENT } from "../empty-blueprint-content";
import { type ExamReading, type StoredReading, WITH_EXAM, toExamReading } from "../exam-reading";
import { withoutImplausibleWrittenCounts } from "../written-grading";
import { preserveWrittenTaskKeys, sharesObjectiveClock } from "../written-tasks";
import { type ExamText, type ExamWord } from "./exam-text";
import {
  type ExamWords,
  MissingExamWordsError,
  fillOfficialWords,
  listExamWords,
  localizeExamText,
  needsExamWords,
  toExamWords,
} from "./exam-words";

type TextColumns = Pick<ExamReading, "edition" | "name" | "role" | "structure" | "topicFrequency">;

/** A blueprint row whose text is in the learner's language. `officialName` is only for matching. */
export type LearnerBlueprint<Row> = Row & {
  officialName: string | null;
  officialRole: string | null;
};

export type LearnerExamBlueprint = LearnerBlueprint<ExamReading>;

export type Wording = "read" | "store";

function parseColumns(row: Partial<TextColumns>) {
  return {
    edition: examEditionSchema.safeParse(row.edition),
    structure: examStructureSchema.safeParse(row.structure),
    topicFrequency: topicFrequencySchema.safeParse(row.topicFrequency),
  };
}

/** A column that was not read, or does not parse, counts as empty. */
export function toExamText(row: Partial<TextColumns>): ExamText {
  const { edition, structure, topicFrequency } = parseColumns(row);

  return {
    edition: edition.data ?? EMPTY_BLUEPRINT_CONTENT.edition,
    name: row.name ?? "",
    role: row.role ?? null,
    structure: withoutImplausibleWrittenCounts(structure.data ?? EMPTY_BLUEPRINT_CONTENT.structure),
    topicFrequency: topicFrequency.data ?? [],
  };
}

/** A notice read from a learner's own files is private, so the log names the exam by id only. */
function localize({
  exam,
  examBlueprintId,
  language,
  wording,
  words,
}: {
  exam: ExamText;
  examBlueprintId: string | null;
  language: string;
  wording: Wording;
  words: ExamWords;
}): ExamText {
  const { exam: localized, missing } = localizeExamText({ exam, words });

  if (missing.length === 0) {
    return localized;
  }

  if (wording === "store") {
    throw new MissingExamWordsError({ language, missing });
  }

  logWarning("[exam words] An exam is shown with text nobody wrote in the learner's language:", {
    examBlueprintId,
    language,
    missing: missing.length,
  });

  return localized;
}

const sectionNamesSchema = z.object({
  mock: z.object({
    sections: z.array(
      examStructureSchema.shape.mock
        .unwrap()
        .shape.sections.element.pick({ day: true, kind: true, name: true }),
    ),
  }),
});

function hasUnnamedWrittenPart(structure: unknown): boolean {
  const sections = sectionNamesSchema.safeParse(structure).data?.mock.sections ?? [];

  return sections.some(
    (section) => section.kind === "written" && sharesObjectiveClock({ section, sections }),
  );
}

/**
 * The words to read an exam with in `language`; null when its documents are in that language and
 * name every part.
 */
async function loadLearnerWords(
  {
    blueprint,
    language,
  }: { blueprint: Partial<TextColumns> & Pick<ExamBlueprint, "id" | "language">; language: string },
  client: TransactionClient = db,
): Promise<ExamWords | null> {
  const languages = { blueprintLanguage: blueprint.language, language };

  if (!needsExamWords(languages) && !hasUnnamedWrittenPart(blueprint.structure)) {
    return null;
  }

  const row = await client.query.examBlueprintWords.findFirst({
    columns: { words: true },
    where: { examBlueprintId: blueprint.id, language: getBaseLanguage(language) },
  });

  const stored = toExamWords(row?.words);

  return needsExamWords(languages)
    ? stored
    : fillOfficialWords({ ...languages, list: listExamWords(toExamText(blueprint)), stored });
}

/** A row already read, with its text in `language`. */
export async function toLearnerBlueprint<
  Row extends Partial<TextColumns> & Pick<ExamBlueprint, "id" | "language">,
>(
  {
    blueprint,
    language,
    wording = "read",
  }: {
    blueprint: Row;
    language: string;
    /** `store` throws on a text with no wording, for a path that saves what it reads. */
    wording?: Wording;
  },
  client: TransactionClient = db,
): Promise<LearnerBlueprint<Row>> {
  const words = await loadLearnerWords({ blueprint, language }, client);
  const officialName = blueprint.name ?? null;
  const officialRole = blueprint.role ?? null;

  if (!words) {
    return { ...blueprint, officialName, officialRole };
  }

  const parsed = parseColumns(blueprint);

  const text = toExamText(blueprint);

  const exam = localize({
    exam: { ...text, structure: preserveWrittenTaskKeys(text.structure) },
    examBlueprintId: blueprint.id,
    language,
    wording,
    words,
  });

  return {
    ...blueprint,
    ...(parsed.edition.success && { edition: exam.edition }),
    ...(typeof blueprint.name === "string" && { name: exam.name }),
    ...(typeof blueprint.role === "string" && { role: exam.role }),
    ...(parsed.structure.success && { structure: exam.structure }),
    ...(parsed.topicFrequency.success && { topicFrequency: exam.topicFrequency }),
    officialName,
    officialRole,
  };
}

/** The exam's row with its text in `language`; null when there is no such exam. */
export async function loadLearnerBlueprint(
  {
    examBlueprintId,
    language,
    wording,
  }: { examBlueprintId: string | null; language: string; wording?: Wording },
  client: TransactionClient = db,
): Promise<LearnerExamBlueprint | null> {
  if (!examBlueprintId) {
    return null;
  }

  const row = await client.query.examBlueprints.findFirst({
    where: { id: examBlueprintId },
    with: WITH_EXAM,
  });

  return row
    ? toLearnerBlueprint({ blueprint: toExamReading(row), language, wording }, client)
    : null;
}

/** A goal loaded with its notice and that notice's exam (`WITH_EXAM`). */
export async function toLearnerExamGoal<
  T extends { examBlueprint: StoredReading | null; language: string },
>(goal: T, client: TransactionClient = db, wording?: Wording) {
  const { examBlueprint: stored, ...facts } = goal;

  const examBlueprint =
    stored &&
    (await toLearnerBlueprint(
      { blueprint: toExamReading(stored), language: goal.language, wording },
      client,
    ));

  return { ...facts, examBlueprint };
}

export function readLearnerExamStructure(
  blueprint: LearnerBlueprint<Pick<ExamBlueprint, "structure">> | null | undefined,
) {
  const structure = examStructureSchema.safeParse(blueprint?.structure).data;
  return structure ? withoutImplausibleWrittenCounts(structure) : null;
}

export function readLearnerExamContent(
  blueprint: LearnerBlueprint<Partial<TextColumns>>,
): ExamText {
  return toExamText(blueprint);
}

export async function loadLearnerExamCaptionReader({
  blueprint,
  language,
  wording = "read",
}: {
  blueprint: Pick<ExamBlueprint, "id" | "language">;
  language: string;
  wording?: Wording;
}) {
  const words = needsExamWords({ blueprintLanguage: blueprint.language, language })
    ? await loadLearnerWords({ blueprint, language })
    : null;

  return function sayCaption(word: ExamWord): string | null {
    if (!words) {
      return word.text;
    }

    if (Object.hasOwn(words, word.text)) {
      return words[word.text] ?? null;
    }

    if (wording === "store") {
      throw new MissingExamWordsError({ language, missing: [word] });
    }

    logWarning("[exam words] An exam caption has no wording in the learner's language:", {
      examBlueprintId: blueprint.id,
      language,
    });

    return null;
  };
}
