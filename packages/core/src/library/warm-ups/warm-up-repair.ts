import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getGoalContentCountry } from "../../goals/_utils/goal-content-country";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { getFollowUpQuestions, isClassTest } from "../../view-models/onboarding/onboarding-steps";
import { type CurriculumScope, toPrivateScope } from "../curriculum/curriculum-scope";
import { toSharedGoalName } from "../curriculum/shared-graph-prompt";
import { toGoalCandidateExams } from "../exams/candidate-exams";
import { MissingExamWordsError } from "../exams/words/exam-words";
import { loadLearnerBlueprint } from "../exams/words/learner-exam";
import { canShowFirstLessonWarmUp, staleWarmUpBefore } from "./claim-warm-up";
import { getWarmUpKey } from "./warm-up-key";

async function loadRepairGoal({ db, goalId }: { db: TransactionClient; goalId: string }) {
  return db.goal.findUnique({
    include: {
      examBlueprint: { select: { country: true, ownerId: true, visibility: true } },
      goalSources: { select: { sourceId: true }, take: 1, where: { origin: "upload" } },
      plan: { select: { graph: true } },
      primaryCourse: { select: { country: true, title: true, visibility: true } },
      warmUp: { select: { claimedAt: true, status: true } },
    },
    where: { id: goalId },
  });
}

type RepairGoal = NonNullable<Awaited<ReturnType<typeof loadRepairGoal>>>;

/** Use the saved curriculum. A preview cannot pay to classify the learner's words again. */
async function repairScope({
  db,
  goal,
}: {
  db: TransactionClient;
  goal: RepairGoal;
}): Promise<CurriculumScope> {
  const details = isJsonObject(goal.details) ? goal.details : {};
  const { examBlueprint, primaryCourse } = goal;

  const country =
    goal.kind === "exam"
      ? (examBlueprint?.country ?? goal.contentCountry)
      : getGoalContentCountry({ existingCountry: primaryCourse?.country, goal });

  const personal = toPrivateScope({ ...goal, contentCountry: country });

  if (
    primaryCourse?.visibility === "private" ||
    (examBlueprint && (examBlueprint.ownerId || examBlueprint.visibility !== "public")) ||
    goal.goalSources.length > 0 ||
    goal.curriculumQuestions.includes("followUps") ||
    getFollowUpQuestions(details).length > 0 ||
    (goal.kind === "exam" && isClassTest(details))
  ) {
    return personal;
  }

  const blueprint = goal.examBlueprintId
    ? await loadLearnerBlueprint(
        { examBlueprintId: goal.examBlueprintId, language: goal.language, wording: "store" },
        db,
      )
    : null;

  const exams = toGoalCandidateExams({ blueprint, kind: goal.kind });

  const generalGoal =
    toSharedGoalName({ exams, goal: { ...goal, details: {} }, language: goal.language }) ??
    primaryCourse?.title;

  return generalGoal ? { ...personal, generalGoal, ownerId: null } : personal;
}

type Repair =
  | { status: "notFound" | "unchanged" }
  | { scope: CurriculumScope; status: "needed"; userId: string };

export async function getWarmUpRepair(
  goalId: string,
  db: TransactionClient = prisma,
): Promise<Repair> {
  const goal = await loadRepairGoal({ db, goalId });

  if (!goal) {
    return { status: "notFound" };
  }

  if (
    (goal.warmUp &&
      (goal.warmUp.status !== "writing" || goal.warmUp.claimedAt >= staleWarmUpBefore())) ||
    parsePlanGraph(goal.plan?.graph).skills.length === 0 ||
    !(await canShowFirstLessonWarmUp(goalId, db))
  ) {
    return { status: "unchanged" };
  }

  const scope = await repairScope({ db, goal }).catch((error: unknown) => {
    if (error instanceof MissingExamWordsError) {
      return null;
    }

    throw error;
  });

  const identityKey = scope && getWarmUpKey({ ...scope, goalId: goal.id, kind: goal.kind });

  if (!scope || !identityKey) {
    return { status: "unchanged" };
  }

  const deck = await db.warmUp.findUnique({
    select: { status: true },
    where: { languageIdentity: { identityKey, language: goal.language } },
  });

  return deck?.status === "failed"
    ? { status: "unchanged" }
    : { scope, status: "needed", userId: goal.userId };
}
