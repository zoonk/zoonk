import { type ExamBlueprint, db } from "@zoonk/db";
import { type EditionExamDay, getExamEditionDays } from "../../../exams/_utils/exam-edition-days";
import { countSittingDays } from "../../../exams/_utils/exam-sitting-days";
import { examEditionSchema } from "../../../library/exams/blueprint-contract";
import "server-only";
import {
  loadLearnerExamCaptionReader,
  toLearnerBlueprint,
} from "../../../library/exams/words/learner-exam";
import { type OnboardingExamDate } from "../onboarding-contract";
import { type ExamLookup, type StoredExam } from "./exam-facts";

type CaptionReader = Awaited<ReturnType<typeof loadLearnerExamCaptionReader>>;

async function withSources(
  days: EditionExamDay[],
  say: CaptionReader,
): Promise<OnboardingExamDate[]> {
  const sources = await db.query.sources.findMany({
    columns: { id: true, title: true, url: true },
    where: { id: { in: days.map((day) => day.citation.sourceId) }, visibility: "public" },
  });

  return days.map((day) => {
    const source = sources.find((item) => item.id === day.citation.sourceId);

    return {
      date: day.date,
      estimated: false,
      label: day.label,
      registrationClosed: day.registrationClosed,
      sitting: day.sitting,
      source: source?.url
        ? {
            title: source.title && say({ kind: "cutoffCaption", text: source.title }),
            url: source.url,
          }
        : null,
    };
  });
}

/** Reuses official dates only for the matching edition; otherwise estimates timing within the learner's requested month. */
async function findEditionDates({
  edition,
  say,
  examMonth,
  examYear,
  sittingDays,
  today,
}: {
  edition: unknown;
  say: CaptionReader;
  examMonth: number | null;
  examYear: number | null;
  sittingDays: number;
  today: string;
}): Promise<OnboardingExamDate[]> {
  const { days, estimated } = getExamEditionDays({
    edition: examEditionSchema.safeParse(edition).data ?? null,
    examMonth,
    examYear,
    from: today,
    sittingDays,
  });

  const ahead = days.filter((day) => day.date >= today);

  return estimated
    ? ahead.map((day) => ({
        date: day.date,
        estimated: true,
        label: day.label,
        registrationClosed: false,
        sitting: day.sitting,
        source: null,
      }))
    : withSources(ahead, say);
}

/** A year whose exam is already over can't be the one the learner sits, so the next sitting stands in. */
async function findStoredDates(edition: {
  edition: unknown;
  say: CaptionReader;
  examMonth: number | null;
  examYear: number | null;
  sittingDays: number;
  today: string;
}): Promise<Pick<StoredExam, "dates" | "pastYear">> {
  const dates = await findEditionDates(edition);

  if (dates.length > 0 || edition.examYear === null) {
    return { dates, pastYear: false };
  }

  const next = await findEditionDates({ ...edition, examMonth: null, examYear: null });
  return { dates: next, pastYear: next.length > 0 };
}

export async function readStoredExam({
  blueprint,
  lookup: { exam, language, today },
}: {
  blueprint: Pick<ExamBlueprint, "edition" | "id" | "language" | "structure">;
  lookup: ExamLookup;
}): Promise<StoredExam> {
  const [localized, say] = await Promise.all([
    toLearnerBlueprint({ blueprint, language }),
    loadLearnerExamCaptionReader({ blueprint, language }),
  ]);

  const found = await findStoredDates({
    edition: localized.edition,
    examMonth: exam.examMonth ?? null,
    examYear: exam.examYear ?? null,
    say,
    sittingDays: countSittingDays(blueprint.structure),
    today,
  });

  return { blueprintId: blueprint.id, ...found };
}

/** The stored exam again once it has words in the learner's language, so its dates read in it. */
export async function readWordedExam({
  blueprintId,
  lookup,
}: {
  blueprintId: string;
  lookup: ExamLookup;
}): Promise<StoredExam | null> {
  const official = await db.query.examBlueprints.findFirst({
    columns: { edition: true, id: true, language: true, structure: true },
    where: { id: blueprintId },
  });

  if (!official) {
    return null;
  }

  return readStoredExam({ blueprint: official, lookup });
}
