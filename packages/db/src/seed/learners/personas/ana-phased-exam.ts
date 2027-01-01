import { addIsoDays } from "@zoonk/utils/calendar-day";
import { isJsonObject } from "@zoonk/utils/json";
import { type TransactionClient, eq, foundRow, tables } from "../../../index";
import { SEED_LANGUAGES, type SeedLanguage, localizeText, t } from "../../_utils/localize";

const OBJECTIVE_MINUTES = 330;
const ESSAY_MINUTES = 300;
const PAPER_MINUTES = 150;

/** A Sunday a week for five weeks, so the days stay one sitting. */
const DAY_OFFSETS = [0, 7, 14, 21, 28] as const;

const PAPERS = [
  {
    day: 2,
    minutes: ESSAY_MINUTES,
    name: t("English written paper", "Prova escrita de Língua Inglesa"),
  },
  {
    day: 3,
    minutes: PAPER_MINUTES,
    name: t("International Politics written paper", "Prova escrita de Política Internacional"),
  },
  {
    day: 3,
    minutes: PAPER_MINUTES,
    name: t("Geography written paper", "Prova escrita de Geografia"),
  },
  {
    day: 4,
    minutes: PAPER_MINUTES,
    name: t("Economics written paper", "Prova escrita de Economia"),
  },
  { day: 4, minutes: PAPER_MINUTES, name: t("Law written paper", "Prova escrita de Direito") },
  {
    day: 5,
    minutes: PAPER_MINUTES,
    name: t("Portuguese written paper", "Prova escrita de Língua Portuguesa"),
  },
  {
    day: 5,
    minutes: PAPER_MINUTES,
    name: t("Brazilian History written paper", "Prova escrita de História do Brasil"),
  },
];

function buildPhasedExam({ firstDay, language }: { firstDay: string; language: SeedLanguage }) {
  const dates = DAY_OFFSETS.map((offset, index) => ({
    date: addIsoDays({ day: firstDay, days: offset }),
    label: localizeText(t(`Day ${index + 1}`, `${index + 1}º dia de provas`), language),
  }));

  const sections = [
    {
      day: 1,
      kind: "objective" as const,
      minutes: OBJECTIVE_MINUTES,
      name: localizeText(t("Multiple-choice test", "Prova objetiva"), language),
      questions: 73,
    },
    ...PAPERS.map((paper, index) => ({
      day: paper.day,
      kind: "written" as const,
      minutes: paper.minutes,
      name: localizeText(paper.name, language),
      questions: null,
      tasks: [
        {
          count: 1,
          description: localizeText(t("An essay", "Uma dissertação"), language),
          handwritten: true,
          key: `phased-paper-${index + 1}`,
          lines: 60,
          points: 100,
        },
      ],
    })),
  ];

  return { dates, sections };
}

function isSeedLanguage(language: string): language is SeedLanguage {
  return SEED_LANGUAGES.some((seeded) => seeded === language);
}

/**
 * Ana's exam as a phased notice reads (`pnpm dev:persona ana --state phased-exam`): a private copy
 * of her blueprint whose exam runs an objective day, then a written day a week for four weeks, some
 * with two papers, so the exam page numbers five days.
 */
export async function writeAnaPhasedExam(
  db: TransactionClient,
  { goalId, userId }: { goalId: string; userId: string },
): Promise<void> {
  const goal = foundRow(
    await db.query.goals.findFirst({
      columns: {},
      where: { id: goalId },
      with: { examBlueprint: { with: { exam: true } } },
    }),
  );

  const source = goal.examBlueprint;
  const edition = isJsonObject(source?.edition) ? source.edition : null;
  const structure = isJsonObject(source?.structure) ? source.structure : null;
  const mock = structure && isJsonObject(structure.mock) ? structure.mock : null;
  const dates = Array.isArray(edition?.dates) ? edition.dates.filter(isJsonObject) : [];
  const first = dates.find((date) => date.kind === "exam");

  if (
    !source ||
    !edition ||
    !structure ||
    !mock ||
    typeof first?.date !== "string" ||
    !isSeedLanguage(source.language)
  ) {
    throw new Error("--state phased-exam needs a persona with an exam notice. Try Ana.");
  }

  const phased = buildPhasedExam({ firstDay: first.date, language: source.language });
  const examDates = phased.dates.map((day) => ({ ...first, date: day.date, label: day.label }));
  const { exam, id: _id, ...fields } = source;

  const { id: examId } = foundRow(
    await db
      .insert(tables.exams)
      .values({
        country: exam.country,
        identityKey: `private:${userId}:${exam.identityKey}-phased-${goalId}`,
        language: exam.language,
        name: exam.name,
        ownerId: userId,
        visibility: "private",
      })
      .returning({ id: tables.exams.id }),
  );

  const copy = foundRow(
    await db
      .insert(tables.examBlueprints)
      .values({
        ...fields,
        edition: {
          ...edition,
          dates: [...dates.filter((date) => date.kind !== "exam"), ...examDates],
        },
        examDate: new Date(`${phased.dates.at(-1)?.date}T00:00:00.000Z`),
        examId,
        ownerId: userId,
        structure: { ...structure, mock: { ...mock, sections: phased.sections } },
        topicFrequency: source.topicFrequency ?? undefined,
        visibility: "private",
      })
      .returning(),
  );

  await db
    .update(tables.goals)
    .set({ examBlueprintId: copy.id })
    .where(eq(tables.goals.id, goalId))
    .returning({ id: tables.goals.id })
    .then(foundRow);
}
