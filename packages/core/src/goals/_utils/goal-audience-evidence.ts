import { createHash } from "node:crypto";
import { type PractitionerAudienceParams } from "@zoonk/ai/tasks/profile/practitioner-audience";
import {
  type Filter,
  type Goal,
  type MemoryFact,
  type TransactionClient,
  desc,
  jsonAt,
} from "@zoonk/db";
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
  NOT: { goalSources: { origin: "upload" } },
  OR: [{ primaryCourseId: { isNull: true } }, { primaryCourse: { visibility: "public" } }],
  kind: "learn",
  sourceCourseId: { isNull: true },
  status: "active",
  subjectIsDiscipline: true,
} satisfies Filter<"goals">;

export type AudienceEvidence = Omit<
  PractitionerAudienceParams,
  "analytics" | "model" | "useFallback"
>;

export function supportsGoalAudience(goal: Pick<Goal, "details">): boolean {
  return !(isJsonObject(goal.details) && readCourseStart(goal.details));
}

export async function findAudienceGoal(tx: TransactionClient, goalId: string) {
  const goal = await tx.query.goals.findFirst({
    where: { id: goalId, ...AUDIENCE_GOALS },
    with: { plan: { columns: { graph: true, id: true } } },
  });

  return goal && supportsGoalAudience(goal) ? goal : null;
}

export type AudienceGoal = NonNullable<Awaited<ReturnType<typeof findAudienceGoal>>>;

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

  // A plan with a company never reads what the person told Zoonk about their work or studies.
  if (goal.organizationId || state.profile?.memoryEnabled === false) {
    return { evidence: null, hasBackground: false, hash: null, state };
  }

  const facts = await tx.query.memoryFacts.findMany({
    columns: { statement: true },
    limit: MAX_BACKGROUND_STATEMENTS,
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: {
      AND: [
        { OR: [{ expiresAt: { isNull: true } }, { expiresAt: { gt: new Date() } }] },
        {
          OR: [
            { RAW: (row) => jsonAt(row.sourceRef).isNull() },
            { NOT: { RAW: (row) => jsonAt(row.sourceRef, ["kind"]).eq("profile") } },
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
