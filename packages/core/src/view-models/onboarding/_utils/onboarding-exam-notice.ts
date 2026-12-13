import { type Goal } from "@zoonk/db";
import "server-only";
import { getNoSitting } from "../../../exams/_utils/notice-day";
import { getExamCalendarDay, getPlanExamDays } from "../../../exams/_utils/plan-exam-days";
import {
  type UnpickedChoices,
  findUnpickedChoices,
  listExamChoiceViews,
} from "../../../exams/choices/exam-choice-views";
import { toChosenStructure } from "../../../exams/choices/exam-choices";
import { loadExamPicks } from "../../../exams/choices/load-exam-choices";
import { findNamedChoices } from "../../../exams/choices/named-exam-choices";
import { isWrittenSubject } from "../../../exams/mocks/written-subject";
import { readLearnerExamBlueprint } from "../../../library/exams/read-exam-blueprint";
import {
  readLearnerExamContent,
  readLearnerExamStructure,
} from "../../../library/exams/words/learner-exam";
import { toIsoDate } from "../../../plans/path/plan-date";
import { type NoSitting } from "../../../plans/plan-view-contract";
import { type OnboardingView } from "../onboarding-contract";

/** Before a POST saves it, an option the learner's stated position or answers name already counts as picked, so only a choice nothing names is asked. */
export async function findExamNotice({
  details,
  goal,
  goalDate,
  today,
}: {
  details: Record<string, unknown>;
  goal: Pick<Goal, "details" | "examBlueprintId" | "id" | "language">;
  goalDate: string | null;
  today: string;
}): Promise<
  UnpickedChoices & {
    choices: OnboardingView["examChoices"];
    examDate: string | null;
    examDays: OnboardingView["examDays"];
    /** The exam's organizer was looked up and states no days, so only the learner knows theirs. */
    daysUnknown: boolean;
    fromMaterial: boolean;
    noSitting: NoSitting | null;
    subjects: OnboardingView["examSubjects"];
  }
> {
  if (!goal.examBlueprintId) {
    return {
      choices: [],
      daysUnknown: false,
      examDate: null,
      examDays: null,
      fromMaterial: false,
      hasUnpickedChoice: false,
      hasUnpickedRequiredChoice: false,
      noSitting: null,
      subjects: [],
    };
  }

  const [blueprint, saved] = await Promise.all([
    readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language }),
    loadExamPicks(goal.id),
  ]);

  const stored = readLearnerExamStructure(blueprint);

  const picks = stored
    ? {
        ...saved,
        examChoices: [
          ...saved.examChoices,
          ...findNamedChoices({ goal, picks: saved, structure: stored }),
        ],
      }
    : saved;

  const structure = stored && toChosenStructure({ picks, structure: stored });

  // Written papers are not subjects the learner can declare already known.
  const subjects = structure
    ? structure.subjects.filter((subject) => !isWrittenSubject({ structure, subject }))
    : [];

  const views = stored ? listExamChoiceViews({ picks, structure: stored }) : [];
  const isShared = Boolean(blueprint) && !blueprint?.ownerId;
  const examDays = isShared && blueprint ? getNextSittingDays({ blueprint, today }) : null;
  const edition = blueprint ? readLearnerExamContent(blueprint).edition : null;

  return {
    choices: views,
    daysUnknown: isShared && examDays === null && Boolean(edition?.expectedFrom?.checkedAt),
    examDate: blueprint?.examDate ? toIsoDate(blueprint.examDate) : null,
    examDays,
    fromMaterial: Boolean(blueprint?.ownerId),
    ...findUnpickedChoices(views),
    noSitting: getNoSitting({ blueprint, details, goalDate, today }),
    subjects: subjects.map((subject) => ({
      name: subject.name,
      shortName: subject.shortName ?? null,
    })),
  };
}

/** After both the exam's day and the learner's, so the sitting offered can still be planned for. */
function getNextSittingDays({
  blueprint,
  today,
}: {
  blueprint: { edition: unknown; structure: unknown };
  today: string;
}): OnboardingView["examDays"] {
  const examDay = getExamCalendarDay({ edition: blueprint.edition, now: new Date() }).today;
  const from = examDay > today ? examDay : today;
  const found = getPlanExamDays({ blueprint, details: {}, goalDate: null, today: from });

  return found.days.length > 0
    ? {
        choices: found.choices,
        days: found.days.map((day) => day.date),
        estimated: found.estimated,
      }
    : null;
}
