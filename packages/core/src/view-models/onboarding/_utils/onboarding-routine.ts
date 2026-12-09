import { type GoalKind } from "@zoonk/db";
import { type readCourseStart } from "../../../goals/course-start-details";
import { getDaySplit } from "../../../goals/daily-budget";
import { type readProfileQuestionState } from "../../../learner/facts/profile-questions";
import { DAILY_TIME_CHOICES } from "../../../plans/daily-minutes";
import { isClassTest, isCourseDateSkipped } from "../onboarding-steps";
import { type findExamNotice } from "./onboarding-exam-notice";
import { getGoalSize, getTimeQuestionDefaults } from "./recommended-minutes";

/** The notice's day stands in for an undated goal's, except where the learner said there's none or books their own day. */
function getPlannedDate({
  bookedExam,
  details,
  goalDate,
  noticeDate,
}: {
  bookedExam: boolean;
  details: Record<string, unknown>;
  goalDate: string | null;
  noticeDate: string | null;
}): string | null {
  return isCourseDateSkipped({ details, targetDate: goalDate }) || bookedExam
    ? goalDate
    : (goalDate ?? noticeDate);
}

export function toOnboardingRoutine({
  bookedExam,
  courseStart,
  details,
  goal,
  goalDate,
  goalIds,
  notice,
  ordered,
  profileState,
  today,
}: {
  bookedExam: boolean;
  courseStart: ReturnType<typeof readCourseStart>;
  details: Record<string, unknown>;
  goal: { examBlueprintId: string | null; id: string; kind: GoalKind };
  goalDate: string | null;
  goalIds: string[];
  notice: Awaited<ReturnType<typeof findExamNotice>>;
  ordered: boolean;
  profileState: Awaited<ReturnType<typeof readProfileQuestionState>>;
  today: string;
}) {
  const targetDate = ordered
    ? null
    : getPlannedDate({ bookedExam, details, goalDate, noticeDate: notice.examDate });

  // The time a day the course's page had picked stays the learner's until they change it.
  const { recommendedMinutes, startsOnRecommended } = ordered
    ? { recommendedMinutes: 0, startsOnRecommended: false }
    : getTimeQuestionDefaults({
        courseMinutes: courseStart?.dailyMinutes,
        learningNeeds: profileState.profile?.learningNeeds ?? [],
        size: getGoalSize({
          hasNotice: goal.examBlueprintId !== null && !notice.fromMaterial,
          isClassTest: isClassTest(details) || notice.fromMaterial,
          kind: goal.kind,
          purpose: details.purpose,
          targetDate,
          targetPosition: details.targetPosition,
          today,
        }),
        targetDate,
        today,
      });

  return {
    recommendedMinutes,
    startsOnRecommended,
    timeChoices: [...new Set([...DAILY_TIME_CHOICES, recommendedMinutes])]
      .toSorted((a, b) => a - b)
      .map((minutes) => ({
        minutes,
        split: getDaySplit({
          budget: minutes,
          count: goalIds.length,
          place: Math.max(0, goalIds.indexOf(goal.id)),
        }),
      })),
  };
}
