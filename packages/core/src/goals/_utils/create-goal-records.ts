import { type Goal, type ResearchUploadReason, type TransactionClient, tables } from "@zoonk/db";
import "server-only";
import { type EntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { claimBundleInWrite, openUsageLedgerInWrite } from "../../entitlements/bundle-claims";
import { type UsageDecision } from "../../entitlements/contract";
import { saveDraftReadingScript } from "../../language/reading-script/set-reading-script";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { findCountryExamId } from "../../library/exams/exam-country";
import { type InstrumentId } from "../../library/instruments/play-contract";
import { deferFinishedMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { fromIsoDate } from "../../plans/path/plan-date";
import { type CourseStart } from "../course-start-details";
import { type GoalReading, resolveNewGoalReading } from "../goal-breadth";
import { type GoalCreateInput, type GoalDraft, withoutCoreDetails } from "../goal-contract";
import { getNewTargetLanguage, resolveNewGoalExamName } from "../goal-exam-name";
import { resolveNewGoalLanguageFocus } from "../goal-language-focus";
import { oweGoalPreparation } from "../goal-preparation";
import { NO_PLACEMENT } from "../instrument-level";
import { findAutomatedTestPlanId } from "./automated-test-plan";
import { type CardPlace, findCardGoal } from "./card-goal";
import { getCountryDetails, resolveNewGoalCountry } from "./goal-content-country";
import { defaultDisplayName } from "./goal-display-name";
import { saveMetadataInTransaction } from "./goal-metadata";
import { findActiveGoalId } from "./goal-view";
import { linkMaterial } from "./link-material";
import { newPathSettings } from "./new-plan-settings";
import { findPayingCompany } from "./paying-company";
import { resolveReadyOpening } from "./ready-opening";
import { setActiveGoal } from "./set-active-goal";
import { startStudyGoal } from "./start-study-goal";
import { findStartedGoal, settleOpenedCard } from "./started-goal";

export type CourseGoalOrigin = {
  audience?: Goal["audience"];
  country: string | null;
  details: CourseStart;
  courseId: string;
  instrument?: InstrumentId;
  sourceCourseId?: string;
};

/** The exam's page the goal starts from. */
export type ExamPageOrigin = { courseId: string; examId: string };

/** What the goal started from: a card, what someone asked a company, or the goal it replaces. */
function toOriginColumns({
  card,
  companyRequest,
  replacesGoal,
}: {
  card?: CardPlace;
  companyRequest?: CompanyRequest;
  replacesGoal?: Pick<Goal, "onboardingDraftId">;
}) {
  return {
    brandOpeningId: companyRequest?.openingId ?? null,
    brandProblemId: companyRequest?.problemId ?? null,
    onboardingDraftId:
      card?.draftId ?? companyRequest?.draftId ?? replacesGoal?.onboardingDraftId ?? null,
    onboardingPlace: card?.place ?? null,
  };
}

/** A goal started from what a person asked on a company's page, or from one of its jobs. */
type CompanyRequest = { draftId?: string; openingId?: string; problemId?: string | null };

type GoalRecord = {
  card?: CardPlace;
  companyRequest?: CompanyRequest;
  courseStart?: CourseGoalOrigin;
  draft: GoalDraft;
  examName?: string;
  examPage?: ExamPageOrigin;
  id: string;
  input: Pick<GoalCreateInput, "timeZone">;
  keptReading?: GoalReading;
  /** The company the goal starts with, from the site the request reached; null for the learner's own. */
  organizationId?: string | null;
  /** The shared plan the goal copies. */
  sourcePlanId?: string;
  testedLanguage: string | null;
  userId: string;
};

type NewGoalRecord = GoalRecord & {
  input: Partial<GoalCreateInput>;
  select: boolean;
  /** Material a request sent for its main goal, read only when the goal's card kept none. */
  sentSourceIds?: readonly string[];
  viewer: EntitlementViewer;
};

type GoalInsert = GoalRecord & {
  hasMaterial?: boolean;
  /** The learner reaches this goal's plan without a reveal, so none is owed. */
  planShown?: boolean;
  /** A goal that replaces another keeps its card's answers, though not its place on the card. */
  replacesGoal?: Pick<Goal, "audience" | "audienceChoice" | "id" | "onboardingDraftId">;
  researchUploadReason?: ResearchUploadReason | null;
};

/** Runs in the caller's learner write, so a goal can be created atomically with other writes. */
export async function insertGoalWithPlan(tx: TransactionClient, goal: GoalInsert): Promise<void> {
  await insertGoalRecords(tx, goal);
  await oweGoalPreparation(tx, { goalId: goal.id, userId: goal.userId });
}

function toCourseStartDetails(courseStart: CourseGoalOrigin | undefined) {
  return (
    courseStart && { courseStart: courseStart.details, ...(courseStart.instrument && NO_PLACEMENT) }
  );
}

/** Owes no preparation, for a seeded goal, which is written as already prepared. */
export async function insertGoalRecords(
  tx: TransactionClient,
  {
    card,
    companyRequest,
    courseStart,
    draft,
    examName,
    examPage,
    hasMaterial = false,
    id,
    input,
    keptReading,
    organizationId,
    planShown = false,
    replacesGoal,
    researchUploadReason = null,
    sourcePlanId,
    testedLanguage,
    userId,
  }: GoalInsert,
): Promise<void> {
  const { examSubjects, ...details } = draft.details ?? {};
  const { audience, audienceChoice, id: replacesGoalId } = replacesGoal ?? {};
  const reading = { card, draft, tx, userId };
  const exam = await resolveNewGoalExamName({ ...reading, examName });

  const country = await resolveNewGoalCountry({
    ...reading,
    courseCountry: courseStart?.country,
    organizationId,
  });

  const { breadth, subjectIsDiscipline } = await resolveNewGoalReading({
    ...reading,
    courseStart,
    keptReading,
  });

  const examBlueprintId = await findCountryExamId(tx, {
    contentCountry: country.contentCountry,
    examBlueprintId: draft.examBlueprintId,
    kind: draft.kind,
  });

  const start = {
    audience: (courseStart ? courseStart.audience : audience) ?? null,
    contentCountry: country.contentCountry,
    details: {
      ...withoutCoreDetails(details),
      ...(draft.kind === "language" && { levelTest: { sortsOptions: true } }),
      ...getCountryDetails(country, details),
      ...(breadth && { breadth }),
      ...exam,
      ...(await resolveNewGoalLanguageFocus(reading)),
      ...toCourseStartDetails(courseStart),
    },
    kind: draft.kind,
    language: draft.language,
    primaryCourseId: draft.primaryCourseId ?? null,
    targetLanguage: getNewTargetLanguage({ draft, exam, examBlueprintId, testedLanguage }),
    title: draft.title,
    userId,
  };

  const opening = planShown
    ? null
    : await resolveReadyOpening(tx, { ...start, hasMaterial, organizationId, productId: null });

  await tx.insert(tables.goals).values({
    ...start,
    ...opening,
    audienceChoice,
    displayName: draft.displayName ?? defaultDisplayName({ ...draft, details: start.details }),
    examBlueprintId,
    // A notice's own exam, once the goal has one.
    examId: examPage?.examId,
    id,
    organizationId,
    ...toOriginColumns({ card, companyRequest, replacesGoal }),
    planRevealedAt: planShown ? new Date() : null,
    prompt: draft.prompt,
    replacesGoalId,
    researchUploadReason,
    sourceCourseId: courseStart?.sourceCourseId,
    sourcePlanId,
    subjectIsDiscipline,
    targetDate: draft.kind === "exam" && draft.targetDate ? fromIsoDate(draft.targetDate) : null,
    targetRegion: draft.targetRegion ?? null,
    timezone: input.timeZone ?? null,
  });

  await saveDraftReadingScript(tx, { draft, userId });

  await tx
    .insert(tables.plans)
    .values({ goalId: id, settings: newPathSettings({ examSubjects, kind: draft.kind }) });
}

async function pauseGoal(
  tx: TransactionClient,
  {
    goalId,
    organizationId,
    userId,
  }: { goalId: string; organizationId: string | null; userId: string },
): Promise<boolean> {
  const goal = await tx.query.goals.findFirst({
    where: {
      id: goalId,
      kind: { ne: "explain" },
      ...(organizationId && { organizationId }),
      status: "active",
      userId,
    },
  });

  if (goal) {
    await saveMetadataInTransaction(tx, { goal, input: { status: "paused" }, userId });
  }

  return Boolean(goal);
}

type CreateGoalResult =
  | UsageDecision
  | { goalId: string; status: "existing" }
  | { status: "invalidReference" };

async function openGoalLedger({
  claims,
  record,
  transaction,
}: Pick<Parameters<typeof openUsageLedgerInWrite>[0], "claims" | "transaction"> & {
  record: NewGoalRecord;
}) {
  const organizationId = await findPayingCompany(transaction, record);
  const viewer = { ...record.viewer, organizationId };
  return openUsageLedgerInWrite({ claims, now: new Date(), transaction, viewer });
}

/**
 * Claims the goal in its own write, under the learner lock, so the claim's active-goal count is
 * the one the insert sees and a refused start saves nothing, charges nothing and leaves the goal it
 * would have paused active. The same lock makes the card lookup and the insert one step, so a card confirmed
 * twice, at once or after a lost response, gets the goal the first confirm made; a shared plan
 * started twice opens the copy the learner is already studying.
 */
export async function createGoal(record: NewGoalRecord): Promise<CreateGoalResult> {
  const { draft, id, input, organizationId = null, sentSourceIds = [], userId } = record;
  const isExplanation = draft.kind === "explain";

  const pauseGoalId = record.select && !isExplanation ? input.pauseGoalId : undefined;

  return writeLearnerChange<CreateGoalResult>(
    { ...(pauseGoalId && { goalIds: [pauseGoalId], planInputs: true }), userId },
    async (transaction) => {
      const started = await findStartedGoal(transaction, record);

      if (started) {
        const result = { goalId: started.goalId, status: "existing" } as const;

        const opened =
          started.opens &&
          (await setActiveGoal(transaction, {
            activeGoalId: started.goalId,
            organizationId,
            userId,
          }));

        const settled = record.card && (await settleOpenedCard(transaction, record.card, userId));
        return opened || settled ? result : unchanged(result);
      }

      const found = await findCardGoal(transaction, {
        card: record.card,
        draft,
        organizationId,
        userId,
      });

      if (found.status !== "new") {
        return unchanged(found);
      }

      if (
        pauseGoalId &&
        !(await pauseGoal(transaction, { goalId: pauseGoalId, organizationId, userId })) &&
        organizationId
      ) {
        return unchanged({ status: "invalidReference" });
      }

      const claims = [
        { generated: isExplanation, kind: isExplanation ? "explanation" : "goal", targetId: id },
      ] as const;

      const ledger = await openGoalLedger({ claims, record, transaction });
      const sourceIds = found.sourceIds ?? sentSourceIds;

      const sourcePlanId =
        record.sourcePlanId ??
        (await findAutomatedTestPlanId(transaction, {
          draft: found.draft,
          hasMaterial: sourceIds.length > 0,
          startsCourse: record.courseStart !== undefined,
        }));

      await insertGoalRecords(transaction, {
        ...record,
        card: found.card,
        draft: found.draft,
        hasMaterial: sourceIds.length > 0,
        planShown: record.sourcePlanId !== undefined,
        researchUploadReason: sourceIds.length > 0 ? null : found.researchUploadReason,
        sourcePlanId,
      });

      await linkMaterial(transaction, { goalId: id, organizationId, sourceIds, userId });

      const keepMissions = await deferFinishedMissions(() =>
        startStudyGoal(transaction, { goalId: id, input, kind: draft.kind, userId }),
      );

      // Last, since it locks the company's bill, or the day its guests share, until this commits.
      const { decision } = await claimBundleInWrite({ claims, ledger, transaction });

      if (decision.status !== "allowed") {
        return unchanged(decision);
      }

      keepMissions();
      // A refused goal starts no run, which a rollback couldn't call back.
      await oweGoalPreparation(transaction, { goalId: id, userId });

      if (record.select) {
        const activeGoalId = isExplanation
          ? ((await findActiveGoalId(userId, undefined, transaction, organizationId)) ?? id)
          : id;

        await setActiveGoal(transaction, { activeGoalId, organizationId, userId });
      }

      return decision;
    },
  );
}
