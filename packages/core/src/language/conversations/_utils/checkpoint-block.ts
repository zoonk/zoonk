import "server-only";
import { type Goal, type StudySessionBlock, prisma } from "@zoonk/db";
import {
  type BlockCheckpoint,
  isCallCheckpoint,
  readBlockPayload,
} from "../../../sessions/block-payload";
import { loadDoneUnitIds } from "../../units/can-do-events";
import { type LanguageUnit, findCurrentUnit, loadLanguageUnits } from "../../units/language-units";
import { getCheckpointMinutes } from "../conversation-rules";
import { getSpeakingLevel } from "./conversation-goal";
import { findUnitScenario, getScenarioRegion } from "./unit-scenario";

async function findLearnerUnit({ goal, units }: { goal: Goal; units: LanguageUnit[] }) {
  const doneIds = await loadDoneUnitIds({ units, userId: goal.userId });
  return findCurrentUnit({ doneIds, units });
}

export async function findCheckpointUnit({
  chapterId,
  goal,
  planItemId,
}: {
  chapterId?: string;
  goal: Goal;
  planItemId: string | null;
}): Promise<LanguageUnit | null> {
  const units = await loadLanguageUnits({ frozenChapterId: chapterId, id: goal.id });

  if (chapterId) {
    return units.find((unit) => unit.chapterId === chapterId) ?? null;
  }

  const item = planItemId ? await prisma.planItem.findUnique({ where: { id: planItemId } }) : null;

  if (item?.kind !== "boss") {
    return findLearnerUnit({ goal, units });
  }

  const phaseItems = await prisma.planItem.findMany({
    select: { chapterId: true, lessonId: true },
    where: { phase: item.phase, planId: item.planId },
  });

  const lessonIds = new Set(phaseItems.flatMap((row) => row.lessonId ?? []));
  const chapterIds = new Set(phaseItems.flatMap((row) => row.chapterId ?? []));

  const planned = units.filter(
    (unit) =>
      chapterIds.has(unit.chapterId) ||
      unit.lessons.some((lesson) => lessonIds.has(lesson.lessonId)),
  );

  return planned.at(-1) ?? findLearnerUnit({ goal, units });
}

export async function findLanguageCheckpointBlock({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}): Promise<
  | { block: StudySessionBlock; goal: Goal; status: "ready"; unit: LanguageUnit }
  | { status: "notFound" | "notLanguage" }
> {
  const block = await prisma.studySessionBlock.findFirst({
    include: { session: { include: { goal: true } } },
    where: { id: blockId, kind: "checkpoint", session: { userId } },
  });

  if (!block) {
    return { status: "notFound" };
  }

  const goal = block.session.goal;
  const payload = readBlockPayload(block);

  if (goal?.kind !== "language" || !isCallCheckpoint({ ...payload, goalKind: goal.kind })) {
    return { status: "notLanguage" };
  }

  const unit = await findCheckpointUnit({
    chapterId: payload.checkpoint?.unitCall?.chapterId ?? payload.checkpoint?.chapterId,
    goal,
    planItemId: payload.planItemId,
  });

  return unit ? { block, goal, status: "ready", unit } : { status: "notLanguage" };
}

export function toCheckpointScenarioUnit({
  goal,
  targetLanguage,
  unit,
}: {
  goal: Goal;
  targetLanguage: string;
  unit: LanguageUnit;
}) {
  return { ...unit, id: unit.chapterId, language: goal.language, targetLanguage };
}

export function checkpointTopics(unit: LanguageUnit) {
  return unit.objectives.length > 0 ? unit.objectives : unit.lessons.map((lesson) => lesson.title);
}

export async function resolveCheckpointCallScenario({
  checkpoint,
  goal,
  targetLanguage,
  unit,
  userId,
}: {
  checkpoint: BlockCheckpoint | null;
  goal: Goal;
  targetLanguage: string;
  unit: LanguageUnit;
  userId: string;
}) {
  const level = checkpoint?.callLevel ?? (await getSpeakingLevel({ goal, targetLanguage, userId }));
  const targetRegion = checkpoint?.callRegion ?? getScenarioRegion(goal);
  const scenario = await findUnitScenario({ chapterId: unit.chapterId, level, targetRegion });

  return {
    level,
    minutes: checkpoint?.unitCall?.minutes ?? getCheckpointMinutes(level),
    scenario,
    targetRegion,
  };
}
