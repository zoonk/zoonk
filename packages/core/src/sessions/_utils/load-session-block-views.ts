import "server-only";
import { loadOftenTestedSkillIds } from "../../exams/map/load-often-tested";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type SavedPlan, readSavedPlan } from "../../learner/facts/saved-plan";
import { loadBlockedTestOutChapters } from "../../learner/test-out/_utils/offer-eligibility";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { loadPendingBlockMistakes } from "../../mistakes/_utils/practice-block";
import { getReplayMinutes } from "../../mistakes/mistake-practice-eligibility";
import { loadGoalConnections } from "../../plans/load-goal-connections";
import { getUnservedMistakeIds, readBlockPayload } from "../block-payload";
import { isStudyBlockSkipDayOpen } from "./block-skip";
import { loadBlockSubjects } from "./block-subjects";
import { isCurrentSession } from "./current-session";
import { loadExtraWritingAvailability } from "./extra-writing-availability";
import { type LessonStatesReader, readLessonScreens } from "./lesson-screens";
import { loadPreparingMockPositions } from "./preparing-mock-blocks";
import { type SessionAnswer, loadSessionAnswers } from "./session-answers";
import { toStudyBlockViews } from "./session-view";
import { type StudySessionRow } from "./study-session-access";
import { withUnitCallScenario } from "./unit-call-block-view";
import { loadSessionWritingTasks } from "./writing-block-tasks";

export async function loadSessionBlockViews({
  answers: knownAnswers,
  blueprint: knownBlueprint,
  plan,
  preparing: knownPreparing,
  readLessonStates,
  session: saved,
  timeZone,
  userId,
}: {
  answers?: readonly SessionAnswer[];
  blueprint?: LearnerExamBlueprint | null;
  preparing?: ReadonlySet<number>;
  plan?: SavedPlan | null;
  readLessonStates?: LessonStatesReader;
  session: StudySessionRow;
  timeZone: string;
  userId: string;
}) {
  const [now, { blueprint, removed, writingTasks }] = await Promise.all([
    getRequestInstant(),
    loadSessionWritingTasks({ blueprint: knownBlueprint, session: saved }),
  ]);

  const session = { ...saved, blocks: saved.blocks.filter(({ id }) => !removed.has(id)) };

  const [
    answers,
    subjects,
    blockedChapters,
    oftenTestedSkillIds,
    goalConnections,
    withWritingAvailability,
    preparing,
    pendingMistakes,
    shownBlocks,
  ] = await Promise.all([
    knownAnswers ?? loadSessionAnswers({ blocks: session.blocks, sessionId: session.id, userId }),
    loadBlockSubjects({ blocks: session.blocks, blueprint, goal: session.goal }),
    session.goalId
      ? loadBlockedTestOutChapters({
          chapterIds: [
            ...new Set(session.blocks.flatMap((block) => readBlockPayload(block).chapterId ?? [])),
          ],
          goalId: session.goalId,
          known: {
            blueprint,
            goal: session.goal,
            source: plan === undefined ? readSavedPlan(userId, session.goalId) : plan,
          },
          now,
          timeZone,
          userId,
        })
      : new Set<string>(),
    loadOftenTestedSkillIds(session.goal),
    loadGoalConnections(session.goal),
    loadExtraWritingAvailability({
      blocks: session.blocks,
      now,
      timeZone: getAnswerTimeZone({ goal: session.goal, timeZone }),
      userId,
    }),
    knownPreparing ?? loadPreparingMockPositions({ ...session, blueprint }),
    loadPendingBlockMistakes({
      mistakeIds: [
        ...new Set(
          session.blocks.flatMap((block) =>
            block.status === "active" || block.status === "pending"
              ? getUnservedMistakeIds(readBlockPayload(block))
              : [],
          ),
        ),
      ],
      now,
      timeZone: getAnswerTimeZone({ goal: session.goal, timeZone }),
      userId,
    }),
    Promise.all(session.blocks.map((block) => withUnitCallScenario(block, session.goal))),
  ]);

  const current = isCurrentSession({ now, session, timeZone });

  const pendingMistakeMinutes = new Map(
    [...pendingMistakes.replays].flatMap(([id, replay]) =>
      replay ? [[id, getReplayMinutes(replay)] as const] : [],
    ),
  );

  const { blocks } = await readLessonScreens(
    {
      blocks: toStudyBlockViews({
        answers,
        blockedTestOutChapters: blockedChapters,
        blocks: shownBlocks,
        dayOpen: isStudyBlockSkipDayOpen({ now, session, timeZone }),
        goalConnections,
        goalKind: session.goal?.kind ?? null,
        oftenTestedSkillIds,
        pendingMistakeMinutes,
        preparing,
        subjects,
        writingTasks,
      }),
      current,
      status: session.status,
    },
    readLessonStates,
  );

  return {
    answers,
    blocks: blocks.map((block) => withWritingAvailability(block)),
    current,
    displayBlocks: session.blocks,
    preparing,
  };
}
