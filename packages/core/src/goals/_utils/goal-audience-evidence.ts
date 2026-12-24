import { createHash } from "node:crypto";
import { type PractitionerAudienceParams } from "@zoonk/ai/tasks/profile/practitioner-audience";
import {
  type Filter,
  type Goal,
  type MemoryFact,
  type TransactionClient,
  and,
  jsonAt,
  not,
  or,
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

export const AUDIENCE_GOALS: Filter<"Goal"> = (goal) =>
  and(
    or(goal.primaryCourseId.isNull(), goal.primaryCourse.some({ visibility: "public" })),
    goal.goalSources.none({ origin: "upload" }),
    goal.kind.eq("learn"),
    goal.sourceCourseId.isNull(),
    goal.status.eq("active"),
    goal.subjectIsDiscipline.eq(true),
  );

export type AudienceEvidence = Omit<
  PractitionerAudienceParams,
  "analytics" | "model" | "useFallback"
>;

export function supportsGoalAudience(goal: Pick<Goal, "details">): boolean {
  return !(isJsonObject(goal.details) && readCourseStart(goal.details));
}

export async function findAudienceGoal(tx: TransactionClient, goalId: string) {
  const goal = await tx.orm.public.Goal.where({ id: goalId })
    .where(AUDIENCE_GOALS)
    .include("plan", (plan) => plan.select("graph", "id"))
    .first();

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

  const facts = await tx.orm.public.MemoryFact.where((row, tools) =>
    and(
      or(row.expiresAt.isNull(), row.expiresAt.gt(new Date())),
      or(
        jsonAt(tools, row.sourceRef).isNull(),
        not(jsonAt(tools, row.sourceRef, ["kind"]).eq("profile")),
      ),
      row.category.eq("background"),
      row.sensitive.eq(false),
      row.status.eq("active"),
      row.userId.eq(goal.userId),
    ),
  )
    .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
    .limit(MAX_BACKGROUND_STATEMENTS)
    .select("statement")
    .all();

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
