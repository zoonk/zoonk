import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type Goal, type Plan, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type UsageDecision } from "../../../entitlements/contract";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { hasCountryReading } from "../../../goals/_utils/goal-content-country";
import { saveMetadataInTransaction } from "../../../goals/_utils/goal-metadata";
import { refreshReadyOpening } from "../../../goals/_utils/ready-opening";
import { oweGoalCurriculumRebuild } from "../../../goals/goal-rebuild-follow-up";
import { getPlacementPreparation } from "../../../learner/placement/_utils/placement-preparation";
import { oweExamIdentityResearch } from "../../../library/exams/owe-exam-research";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { type OnboardingAnswerInput } from "../onboarding-contract";
import { getAnsweredQuestions } from "../onboarding-steps";

const START_QUESTIONS: ReadonlySet<string> = new Set(["contentCountry", "level"]);
const EXAM_QUESTIONS: ReadonlySet<string> = new Set(["contentCountry", "target"]);

function withoutAnswered(details: unknown) {
  return isJsonObject(details)
    ? Object.fromEntries(
        Object.entries(details).filter(
          ([key]) => key !== "answered" && key !== "placementRequested",
        ),
      )
    : {};
}

type AnswerGoal = {
  current: Goal & { plan: Plan | null };
  data: Partial<typeof tables.goals.$inferInsert>;
  input: OnboardingAnswerInput;
  tx: TransactionClient;
};

/** The waiting build reads the first answer; a later one may change what a run read, so it rebuilds. */
function savesAsGoalEdit(current: AnswerGoal["current"]): boolean {
  return (
    current.planRevealedAt !== null ||
    !hasCountryReading(current) ||
    getAnsweredQuestions(isJsonObject(current.details) ? current.details : {}).includes(
      "contentCountry",
    ) ||
    parsePlanGraph(current.plan?.graph).skills.length > 0
  );
}

function needsCurriculumRebuild({
  current,
  data,
  input,
}: Pick<AnswerGoal, "current" | "data" | "input">): boolean {
  if (input.question === "contentCountry") {
    return current.curriculumQuestions.includes("contentCountry");
  }

  return (
    current.curriculumQuestions.includes(input.question) &&
    Object.entries(data).some(([key, value]) =>
      key === "details"
        ? !isDeepStrictEqual(withoutAnswered(value), withoutAnswered(current.details))
        : !isDeepStrictEqual(value, Reflect.get(current, key)),
    )
  );
}

async function saveGoalAnswer({ current, data, input, tx }: AnswerGoal): Promise<boolean> {
  if (input.question === "contentCountry" && savesAsGoalEdit(current)) {
    const saved = await saveMetadataInTransaction(tx, {
      goal: current,
      input: { contentCountry: input.country },
      userId: current.userId,
    });

    return saved.changed;
  }

  if (
    !Object.entries(data).some(
      ([key, value]) => !isDeepStrictEqual(value, Reflect.get(current, key)),
    )
  ) {
    return false;
  }

  foundRow(
    await tx
      .update(tables.goals)
      .set(data)
      .where(eq(tables.goals.id, current.id))
      .returning({ id: tables.goals.id }),
  );

  if (current.planRevealedAt) {
    return true;
  }

  const placement =
    input.question === "level"
      ? await getPlacementPreparation({ goal: current, plan: current.plan, tx })
      : [];

  await oweFollowUps({ db: tx, followUps: placement, userId: current.userId });

  if (needsCurriculumRebuild({ current, data, input })) {
    await oweGoalCurriculumRebuild({ db: tx, goal: current });
  }

  return true;
}

type SavedGoalAnswer = {
  changed: boolean;
  /** Why the answer's research can't start: the caller rolls the answer back. */
  refused: Exclude<UsageDecision, { status: "allowed" }> | null;
};

export async function saveAnswerGoal(answer: AnswerGoal): Promise<SavedGoalAnswer> {
  const changed = await saveGoalAnswer(answer);

  if (changed && EXAM_QUESTIONS.has(answer.input.question)) {
    const decision = await oweExamIdentityResearch(answer.tx, answer.current);

    if (decision.status !== "allowed") {
      return { changed, refused: decision };
    }
  }

  if (changed && START_QUESTIONS.has(answer.input.question)) {
    await refreshReadyOpening(answer.tx, answer.current.id);
  }

  return { changed, refused: null };
}
