import "server-only";
import { SPEAKING_EXAM_LANGUAGES } from "@zoonk/ai/tasks/language/exam-speaking-exams";
import { type Goal, db } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../../../entitlements/_utils/entitlement-viewer";
import { evaluateUsage } from "../../../entitlements/_utils/evaluate-usage";
import { readOwnExamPrep } from "../../../entitlements/_utils/own-exam-prep";
import { countUsage } from "../../../entitlements/_utils/usage-counts";
import { type AllowanceLimit } from "../../../entitlements/contract";
import { getEstimatedCostMicros } from "../../../entitlements/limits";
import { getSpeakingLevel } from "../../conversations/_utils/conversation-goal";
import { areLiveCallsAvailable } from "../../conversations/_utils/live-call-providers";
import { type SpeakingPaperView } from "../speaking-contract";
import { type SpeakingFormat } from "../speaking-format";
import { getSpeakingFormat } from "../speaking-formats";
import { getSpeakingExamGoal } from "../speaking-goal";
import { toSpeakingPaperView } from "../speaking-views";
import { loadLastTries } from "./speaking-last-tries";

export type ExamSpeakingSetup = { format: SpeakingFormat; goal: Goal };

const EXAM_LANGUAGES = Object.values(SPEAKING_EXAM_LANGUAGES);

function hasExamLanguage(goal: Pick<Goal, "targetLanguage">): goal is { targetLanguage: string } {
  return Boolean(goal.targetLanguage && EXAM_LANGUAGES.includes(goal.targetLanguage));
}

export function findGoalSpeakingFormat({
  fallbackLevel,
  goal,
}: {
  fallbackLevel: CefrLevel;
  goal: Goal & { examBlueprint?: { name: string } | null };
}): SpeakingFormat | null {
  const found = getSpeakingExamGoal({
    fallbackLevel,
    goal: { ...goal, blueprintName: goal.examBlueprint?.name },
  });

  return found ? getSpeakingFormat(found) : null;
}

export async function readGoalSpeakingFormat(
  goal: Goal & { examBlueprint?: { name: string } | null },
): Promise<SpeakingFormat | null> {
  if (!hasExamLanguage(goal)) {
    return null;
  }

  const fallbackLevel = await getSpeakingLevel({
    goal,
    targetLanguage: goal.targetLanguage,
    userId: goal.userId,
  });

  return findGoalSpeakingFormat({ fallbackLevel, goal });
}

export async function loadSpeakingPaper({
  access,
  goal,
}: {
  access: SpeakingPaperView["access"];
  goal: Goal & { examBlueprint?: { name: string } | null };
}): Promise<SpeakingPaperView | null> {
  const format = await readGoalSpeakingFormat(goal);

  if (!format) {
    return null;
  }

  const lastTries = await loadLastTries({ format, goal });

  return toSpeakingPaperView({
    access: areLiveCallsAvailable() ? access : "callsPaused",
    format,
    lastTries,
  });
}

export async function loadSpeakingPaperEntry({
  goal,
}: {
  goal: Goal & { examBlueprint?: { name: string } | null };
}): Promise<{ access: SpeakingPaperView["access"]; title: string } | null> {
  const [format, open] = await Promise.all([readGoalSpeakingFormat(goal), hasSpeakingAccess()]);
  return format ? { access: open ? "open" : "plusRequired", title: format.title } : null;
}

export async function findExamSpeakingSetup({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<ExamSpeakingSetup | null> {
  const goal = await db.query.goals.findFirst({
    where: { id: goalId, kind: { in: ["exam", "language"] }, userId },
    with: { exam: { columns: { name: true } } },
  });

  const format = goal ? await readGoalSpeakingFormat({ ...goal, examBlueprint: goal.exam }) : null;

  return goal && format ? { format, goal } : null;
}

export async function hasSpeakingAccess(): Promise<boolean> {
  const examPrep = await readOwnExamPrep();
  return examPrep?.includesMockExams ?? false;
}

export async function findCallStartLimit(
  fresh?: EntitlementViewer,
): Promise<AllowanceLimit | null> {
  const viewer = fresh ?? (await getEntitlementViewer());

  if (!viewer) {
    return null;
  }

  const now = new Date();

  const decision = evaluateUsage({
    costMicros: getEstimatedCostMicros({ generated: false, kind: "conversation" }),
    counts: await countUsage({ client: db, kind: "conversation", now, userId: viewer.userId }),
    generated: false,
    kind: "conversation",
    now,
    tier: viewer.tier,
  });

  return decision.status === "limitReached" ? decision.limit : null;
}
