import "server-only";
import { type ExamBlueprint, type TransactionClient, param, preparedRead, prisma } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { logWarning } from "@zoonk/utils/logger";
import { z } from "zod";
import {
  examEditionSchema,
  examStructureSchema,
  topicFrequencySchema,
} from "../blueprint-contract";
import { EMPTY_BLUEPRINT_CONTENT } from "../empty-blueprint-content";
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

type TextColumns = Pick<
  ExamBlueprint,
  "edition" | "name" | "role" | "structure" | "topicFrequency"
>;

/** A blueprint row whose text is in the learner's language. `officialName` is only for matching. */
export type LearnerBlueprint<Row> = Row & {
  officialName: string | null;
  officialRole: string | null;
};

export type LearnerExamBlueprint = LearnerBlueprint<ExamBlueprint>;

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

/**
 * Rewrites the text columns a row carries, and only those. `words` is null for an exam whose
 * documents are in the learner's language, which is read as it is.
 */
function localizeBlueprint<Row extends Partial<TextColumns> & { id?: string }>({
  blueprint,
  language,
  wording = "read",
  words,
}: {
  blueprint: Row;
  language: string;
  /** `store` throws on a text with no wording, for a path that saves what it reads. */
  wording?: Wording;
  words: ExamWords | null;
}): LearnerBlueprint<Row> {
  const officialName = blueprint.name ?? null;
  const officialRole = blueprint.role ?? null;

  if (!words) {
    return { ...blueprint, officialName, officialRole };
  }

  const parsed = parseColumns(blueprint);

  const text = toExamText(blueprint);

  const exam = localize({
    exam: { ...text, structure: preserveWrittenTaskKeys(text.structure) },
    examBlueprintId: blueprint.id ?? null,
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

const readExamWords = preparedRead(
  { examBlueprintId: param.uuid, language: param.language },
  (values) =>
    prisma.orm.public.ExamBlueprintWords.where({
      examBlueprintId: values.examBlueprintId,
      language: values.language,
    })
      .select("words")
      .prepared.first(),
);

/**
 * The words to read an exam with in `language`; null when its documents are in that language and
 * name every part.
 */
async function loadLearnerWords(
  {
    blueprint,
    language,
  }: { blueprint: Partial<TextColumns> & Pick<ExamBlueprint, "id" | "language">; language: string },
  db: TransactionClient = prisma,
): Promise<ExamWords | null> {
  const languages = { blueprintLanguage: blueprint.language, language };

  if (!needsExamWords(languages) && !hasUnnamedWrittenPart(blueprint.structure)) {
    return null;
  }

  const row = await readExamWords(
    { examBlueprintId: blueprint.id, language: getBaseLanguage(language) },
    db,
  );

  const stored = toExamWords(row?.words);

  return needsExamWords(languages)
    ? stored
    : fillOfficialWords({ ...languages, list: listExamWords(toExamText(blueprint)), stored });
}

/** A row already read, with its text in `language`. */
export async function toLearnerBlueprint<
  Row extends Partial<TextColumns> & Pick<ExamBlueprint, "id" | "language">,
>(
  { blueprint, language, wording }: { blueprint: Row; language: string; wording?: Wording },
  db: TransactionClient = prisma,
): Promise<LearnerBlueprint<Row>> {
  const words = await loadLearnerWords({ blueprint, language }, db);
  return localizeBlueprint({ blueprint, language, wording, words });
}

const readExamRow = preparedRead({ examBlueprintId: param.uuid }, (values) =>
  prisma.orm.public.ExamBlueprint.where({ id: values.examBlueprintId }).prepared.first(),
);

/** The exam's row with its text in `language`; null when there is no such exam. */
export async function loadLearnerBlueprint(
  {
    examBlueprintId,
    language,
    wording,
  }: { examBlueprintId: string; language: string; wording?: Wording },
  db: TransactionClient = prisma,
): Promise<LearnerBlueprint<ExamBlueprint> | null> {
  const blueprint = await readExamRow({ examBlueprintId }, db);
  return blueprint && toLearnerBlueprint({ blueprint, language, wording }, db);
}

export async function toLearnerExamGoal<
  T extends { examBlueprint: ExamBlueprint | null; language: string },
>(goal: T, db: TransactionClient = prisma, wording?: Wording) {
  const { examBlueprint: blueprint, ...facts } = goal;

  const examBlueprint =
    blueprint && (await toLearnerBlueprint({ blueprint, language: goal.language, wording }, db));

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
