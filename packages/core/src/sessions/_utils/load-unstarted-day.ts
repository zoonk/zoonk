import { loadOftenTestedSkillIds } from "../../exams/map/load-often-tested";
import { readCatchUpItems } from "../../learner/facts/catch-up-items";
import "server-only";
import { readDayMissionProgress } from "../../learner/facts/day-mission-progress";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { loadBlockedTestOutChapters } from "../../learner/test-out/_utils/offer-eligibility";
import { readGoalConnections } from "../../plans/goal-connections";
import { loadStudyWeek } from "../../progress/_utils/load-study-week";
import { getAlternativeStudyBlockPosition } from "../alternative-study-block";
import { withDayState } from "../day-state";
import { type UnstartedDayView } from "../day-view";
import { asDayMission, loadMissionDayViews } from "../missions/mission-day-views";
import { loadBlockSubjects } from "./block-subjects";
import { loadCatchUpView } from "./catch-up";
import { toDayBlockView } from "./day-block-view";
import { toDayViewFields } from "./day-view-fields";
import { getExamPrepAccess } from "./exam-access";
import { withExtraStudyCheck } from "./extra-blocks";
import { type PlannedStudyDay, toUnstartedBlocks } from "./plan-study-day";
import { type SelectedDayPlan, getSelectedCatchUpItems } from "./selected-day-plan";
import { getSessionLessonReservation } from "./session-lesson-reservation";
import { type SessionDayContext } from "./session-placement";
import { getSessionBar } from "./session-view";
import { getBlueprintWritingTasks } from "./writing-block-tasks";

/** Read-only display data; never invents session or block ids. */
export async function loadUnstartedDayView({
  context,
  day,
  selection,
}: {
  context: SessionDayContext;
  day: PlannedStudyDay;
  selection: SelectedDayPlan;
}): Promise<UnstartedDayView> {
  const { blueprint, goal, localDate, now, timeZone, userId } = context;

  const blocks = toUnstartedBlocks(day.blocks).map((block) => ({ ...block, brainPower: 0 }));

  const missionDay = { blocks, goalId: goal.id, localDate, userId };
  const { dayMinutes, examPrep } = day.plan;
  const examAccess = getExamPrepAccess({ examPrep, goal });

  const [week, subjects, oftenTestedSkillIds, blockedTestOutChapters, missionViews] =
    await Promise.all([
      loadStudyWeek({ goal, localDate, planSettings: selection.state.settings }),
      loadBlockSubjects({ blocks, blueprint, goal }),
      loadOftenTestedSkillIds(goal),
      loadBlockedTestOutChapters({
        chapterIds: [...new Set(day.blocks.flatMap((block) => block.payload.chapterId ?? []))],
        goalId: goal.id,
        known: { blueprint, goal, source: readSavedPlan(userId, goal.id) },
        now,
        timeZone,
        userId,
      }),
      loadMissionDayViews({
        picks: day.missions.picks,
        readProgress: readDayMissionProgress,
        session: missionDay,
        through: now,
        timeZone,
      }),
    ]);

  const missions = missionViews.map((mission) => asDayMission(mission));

  const { unwrittenRoom, ...reservation } = getSessionLessonReservation({
    access: examAccess,
    plan: day.plan,
    prerequisites: day.plan.prerequisites,
    session: {
      blocks,
      freshStart: day.input.freshStart,
      goal,
      localDate,
      plannedMinutes: day.plannedMinutes,
      status: "planned",
    },
  });

  const fields = toDayViewFields({
    answers: [],
    current: true,
    dayMinutes,
    examAccess,
    ...reservation,
    missions,
    outlines: unwrittenRoom ? (day.plan.outlines ?? "idle") : null,
    preparing: day.preparing,
    session: {
      blocks,
      freshStart: day.input.freshStart,
      fullMealAt: null,
      goal,
      goalId: goal.id,
      localDate,
      plannedMinutes: day.plannedMinutes,
    },
    sessionBar: getSessionBar(blocks),
    timeZone,
    week,
  });

  const selectedItems = selection.left.length > 0 ? getSelectedCatchUpItems(selection) : undefined;

  const [catchUp, extraTime] = await Promise.all([
    loadCatchUpView({
      blocks,
      dailyMinutes: goal.dailyMinutes,
      examTomorrow: fields.examTomorrow,
      freshStart: day.input.freshStart,
      goalId: goal.id,
      readItems: () => readCatchUpItems(userId, goal.id),
      selectedItems,
    }),
    withExtraStudyCheck({
      day: fields,
      session: { blocks, endedAt: null, goal, goalId: goal.id, localDate },
      timeZone,
      userId,
    }),
  ]);

  const previewCatchUp = catchUp
    ? { later: catchUp.later, lessonsLeft: catchUp.lessonsLeft, positions: catchUp.positions }
    : null;

  const writingTasks = getBlueprintWritingTasks(blueprint);
  const goalConnections = readGoalConnections(selection.state.graph);

  const views = blocks.map((block) =>
    toDayBlockView({
      answeredItemIds: new Set(),
      block,
      blockedTestOutChapters,
      blocks,
      goalConnections,
      goalKind: goal.kind,
      oftenTestedSkillIds,
      preparing: day.preparing.has(block.position),
      ...subjects.get(block.position),
      writingTasks,
    }),
  );

  return withDayState<Omit<UnstartedDayView, "state">>({
    ...fields,
    alternativePosition: getAlternativeStudyBlockPosition(views),
    blocks: views,
    catchUp: previewCatchUp,
    extraTime,
    missions,
    status: "unstarted",
  });
}
