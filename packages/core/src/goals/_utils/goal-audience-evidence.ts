import { createHash, createHmac } from "node:crypto";
import { type PractitionerAudienceParams } from "@zoonk/ai/tasks/profile/practitioner-audience";
import { getAuthSecret } from "@zoonk/auth/auth-secret";
import { AnyNull, type Goal, type MemoryFact, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import {
  type ProfileQuestionState,
  getStateProfileSteps,
  loadProfileQuestionState,
} from "../../profile/questions/_utils/profile-question-state";
import { readWorkAndStudies } from "../../profile/questions/_utils/work-and-studies";
import { readCourseStart } from "../course-start-details";

const MAX_BACKGROUND_STATEMENTS = 6;
const MAX_BACKGROUND_LENGTH = 500;

export const AUDIENCE_GOALS = {
  OR: [{ primaryCourseId: null }, { primaryCourse: { visibility: "public" as const } }],
  goalSources: { none: { origin: "upload" as const } },
  kind: "learn" as const,
  sourceCourseId: null,
  status: "active" as const,
};

export type AudienceEvidence = Omit<
  PractitionerAudienceParams,
  "analytics" | "model" | "useFallback"
>;

export function supportsGoalAudience(goal: Pick<Goal, "details">): boolean {
  return !(isJsonObject(goal.details) && readCourseStart(goal.details));
}

export function canChooseGoalAudience(goal: Goal): boolean {
  return (
    supportsGoalAudience(goal) &&
    (goal.subjectIsDiscipline !== false ||
      goal.audience === "practitioner" ||
      goal.audienceChoice !== null ||
      goal.audienceJudgedPractitioner === true)
  );
}

export async function findAudienceGoal(tx: TransactionClient, goalId: string) {
  const goal = await tx.goal.findUnique({
    include: { plan: { select: { graph: true, id: true } } },
    where: { id: goalId, ...AUDIENCE_GOALS },
  });

  return goal && supportsGoalAudience(goal) ? goal : null;
}

export type AudienceGoal = NonNullable<Awaited<ReturnType<typeof findAudienceGoal>>>;

export function getAudienceVerdictKey({ goalId, hash }: { goalId: string; hash: string }) {
  const secret = getAuthSecret();

  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is required to identify audience verdicts.");
  }

  const key = createHmac("sha256", secret)
    .update(`goal-audience-verdict:${goalId}:${hash}`)
    .digest("hex");

  return `verdict:${key}` as const;
}

export function hasAudienceQuestions({
  goal,
  state,
}: {
  goal: Parameters<typeof getStateProfileSteps>[0]["goal"];
  state: ProfileQuestionState;
}): boolean {
  return getStateProfileSteps({ goal, state }).some(
    (question) => question === "work" || question === "studies",
  );
}

export async function readAudienceInputs({
  goal,
  tx,
}: {
  goal: AudienceGoal;
  tx: TransactionClient;
}) {
  const state = await loadProfileQuestionState({ client: tx, userId: goal.userId });

  if (state.profile?.memoryEnabled === false) {
    return { evidence: null, hasBackground: false, hash: null, state };
  }

  const facts = await tx.memoryFact.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { statement: true },
    take: MAX_BACKGROUND_STATEMENTS,
    where: {
      AND: [
        { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        {
          OR: [
            { sourceRef: { equals: AnyNull } },
            { NOT: { sourceRef: { equals: "profile", path: ["kind"] } } },
          ],
        },
      ],
      category: "background",
      sensitive: false,
      status: "active",
      userId: goal.userId,
    },
  });

  const workAndStudies = readWorkAndStudies({ locale: goal.language, state });
  const background = facts.map(({ statement }) => statement.slice(0, MAX_BACKGROUND_LENGTH));
  const hasBackground = background.length > 0;

  const words =
    goal.title === goal.prompt
      ? goal.prompt
      : `${goal.title}
${goal.prompt}`;

  const evidence: AudienceEvidence = { ...workAndStudies, background, goal: words };

  if (!evidence.workStatus && !evidence.job && evidence.studies.length === 0 && !hasBackground) {
    return { evidence: null, hasBackground, hash: null, state };
  }

  const hash = createHash("sha256").update(JSON.stringify(evidence)).digest("hex");
  return { evidence, hasBackground, hash, state };
}

export function hasNonSensitiveBackground(
  facts: readonly Pick<MemoryFact, "category" | "sensitive">[],
) {
  return facts.some((fact) => fact.category === "background" && !fact.sensitive);
}
