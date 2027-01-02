import "server-only";
import { db, desc } from "@zoonk/db";
import { getSpeakingMockExam } from "../../exams/language-exam";
import {
  type LanguageViewGoalResult,
  resolveLanguageViewGoal,
} from "../../view-models/language/_utils/language-view-goal";
import { findGoalSpeakingFormat } from "../exam-speaking/_utils/exam-speaking-setup";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { loadDoneUnitIds } from "../units/can-do-events";
import { type LanguageUnit, findCurrentUnit, loadLanguageUnits } from "../units/language-units";
import { readCallAvailability } from "./_utils/call-availability";
import { getSpeakingLevel } from "./_utils/conversation-goal";
import { getScenarioRegion } from "./_utils/unit-scenario";
import { type UnitCall, type UnitCalls } from "./call-page-contract";
import { conversationScenarioSchema } from "./conversation-contract";
import { countCalls } from "./count-calls";

async function studiedUnits({ goalId, userId }: { goalId: string; userId: string }) {
  const units = await loadLanguageUnits({ id: goalId });
  const doneIds = await loadDoneUnitIds({ units, userId });
  const current = findCurrentUnit({ doneIds, units });

  const earlier = units
    .filter(
      (unit) =>
        unit !== current &&
        (doneIds.has(unit.chapterId) || unit.lessons.some((lesson) => lesson.done)),
    )
    .toReversed();

  return { current, earlier };
}

type UnitCallsResult =
  | Exclude<LanguageViewGoalResult, { status: "ready" }>
  | { status: "ready"; calls: UnitCalls };

export async function listUnitCalls({
  goalId,
}: { goalId?: string } = {}): Promise<UnitCallsResult> {
  "use cache: private";
  const loaded = await resolveLanguageViewGoal(goalId);

  if (loaded.status !== "ready") {
    return loaded;
  }

  const { goal, userId } = loaded.context;
  const { targetLanguage } = goal;

  const [{ current, earlier }, level, { call }, personal, finished] = await Promise.all([
    studiedUnits({ goalId: goal.id, userId }),
    getSpeakingLevel({ goal, targetLanguage, userId }),
    readCallAvailability(goal.id),
    db.query.learnerCallScenarios.findFirst({
      columns: { scenarioId: true, situation: true },
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { goalId: goal.id, userId },
    }),
    countCalls({ goalId: goal.id, userId }),
  ]);

  const chapterIds = [...(current ? [current] : []), ...earlier].map((unit) => unit.chapterId);

  const saved =
    chapterIds.length > 0
      ? await db.query.conversationScenarios.findMany({
          columns: { chapterId: true, content: true },
          where: {
            chapterId: { in: [...chapterIds] },
            level,
            targetRegion: getScenarioRegion(goal),
          },
        })
      : [];

  const scenarios = new Map(
    saved.map((row) => [row.chapterId, conversationScenarioSchema.safeParse(row.content).data]),
  );

  function toUnit(unit: LanguageUnit): UnitCall {
    const scenario = scenarios.get(unit.chapterId);

    return {
      chapterId: unit.chapterId,
      character: scenario?.character.name ?? null,
      role: scenario?.character.role ?? null,
      situation: scenario?.situation ?? null,
      title: scenario?.title ?? unit.title,
    };
  }

  const calls = await inLearnerScript(
    {
      call: { ...call, character: null },
      current: current ? toUnit(current) : null,
      earlier: earlier.map((unit) => toUnit(unit)),
      goalId: goal.id,
      hasPaper: Boolean(findGoalSpeakingFormat({ fallbackLevel: level, goal })),
      mock: getSpeakingMockExam(goal),
    },
    { language: targetLanguage, userId },
  );

  return {
    calls: {
      ...calls,
      finished,
      personal: personal ? { scenarioId: personal.scenarioId, title: personal.situation } : null,
    },
    status: "ready",
  };
}
