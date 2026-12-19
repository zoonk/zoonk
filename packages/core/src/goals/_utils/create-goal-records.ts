import { type Goal, type OnboardingDraft, type TransactionClient } from "@zoonk/db";
import "server-only";
import { type EntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { claimBundleInWrite, openUsageLedgerInWrite } from "../../entitlements/bundle-claims";
import { type UsageDecision } from "../../entitlements/contract";
import { saveDraftReadingScript } from "../../language/reading-script/set-reading-script";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { findCountryExamId } from "../../library/exams/exam-country";
import { linkGoalSources } from "../../library/sources/link-goal-sources";
import { findOwnSources } from "../../library/sources/own-sources";
import { fromIsoDate } from "../../plans/path/plan-date";
import { type CourseStart } from "../course-start-details";
import { type GoalReading, resolveNewGoalReading } from "../goal-breadth";
import { composeGoalWords, readClarifications } from "../goal-clarifications";
import { type GoalCreateInput, type GoalDraft, withoutCoreDetails } from "../goal-contract";
import { getNewTargetLanguage, resolveNewGoalExamName } from "../goal-exam-name";
import { resolveNewGoalLanguageFocus } from "../goal-language-focus";
import { oweGoalPreparation } from "../goal-preparation";
import { getCourseGoalIds } from "./find-course-goal";
import { getCountryDetails, resolveNewGoalCountry } from "./goal-content-country";
import { defaultDisplayName } from "./goal-display-name";
import { saveMetadataInTransaction } from "./goal-metadata";
import { findActiveGoalId } from "./goal-view";
import { newPathSettings } from "./new-plan-settings";
import { resolveReadyOpening } from "./ready-opening";
import { startStudyGoal } from "./start-study-goal";

export type CourseGoalOrigin = {
  audience?: Goal["audience"];
  country: string | null;
  details: CourseStart;
  courseId: string;
  sourceCourseId?: string;
};

export type CardPlace = { draftId: string; place: number };

export function getCardPlace(
  goal: Pick<Goal, "onboardingDraftId" | "onboardingPlace">,
): CardPlace | undefined {
  const { onboardingDraftId: draftId, onboardingPlace: place } = goal;
  return draftId === null || place === null ? undefined : { draftId, place };
}

type GoalRecord = {
  card?: CardPlace;
  courseStart?: CourseGoalOrigin;
  draft: GoalDraft;
  examName?: string;
  id: string;
  input: Pick<GoalCreateInput, "timeZone">;
  keptReading?: GoalReading;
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
};

/** Runs in the caller's learner write, so a goal can be created atomically with other writes. */
export async function insertGoalWithPlan(tx: TransactionClient, goal: GoalInsert): Promise<void> {
  await insertGoalRecords(tx, goal);
  await oweGoalPreparation(tx, { goalId: goal.id, userId: goal.userId });
}

/** Owes no preparation, for a seeded goal, which is written as already prepared. */
export async function insertGoalRecords(
  tx: TransactionClient,
  {
    card,
    courseStart,
    draft,
    examName,
    hasMaterial = false,
    id,
    input,
    keptReading,
    planShown = false,
    replacesGoal,
    sourcePlanId,
    testedLanguage,
    userId,
  }: GoalInsert,
): Promise<void> {
  const { examSubjects, ...details } = draft.details ?? {};
  const { audience, audienceChoice, id: replacesGoalId, onboardingDraftId } = replacesGoal ?? {};
  const reading = { card, draft, tx, userId };
  const exam = await resolveNewGoalExamName({ ...reading, examName });
  const country = await resolveNewGoalCountry({ ...reading, courseCountry: courseStart?.country });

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
      ...(courseStart && { courseStart: courseStart.details }),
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
    : await resolveReadyOpening(tx, { ...start, hasMaterial, productId: null });

  await tx.goal.create({
    data: {
      ...start,
      ...opening,
      audienceChoice,
      displayName: draft.displayName ?? defaultDisplayName({ ...draft, details: start.details }),
      examBlueprintId,
      id,
      onboardingDraftId: card?.draftId ?? onboardingDraftId ?? null,
      onboardingPlace: card?.place ?? null,
      planRevealedAt: planShown ? new Date() : null,
      prompt: draft.prompt,
      replacesGoalId,
      sourceCourseId: courseStart?.sourceCourseId,
      sourcePlanId,

      subjectIsDiscipline,
      targetDate: draft.kind === "exam" && draft.targetDate ? fromIsoDate(draft.targetDate) : null,
      targetRegion: draft.targetRegion ?? null,
      timezone: input.timeZone ?? null,
    },
  });

  await saveDraftReadingScript(tx, { draft, userId });

  await tx.plan.create({
    data: { goalId: id, settings: newPathSettings({ examSubjects, kind: draft.kind }) },
  });
}

async function pauseGoal(
  tx: TransactionClient,
  { goalId, userId }: { goalId: string; userId: string },
): Promise<void> {
  const goal = await tx.goal.findFirst({
    where: { id: goalId, kind: { not: "explain" }, status: "active", userId },
  });

  if (goal) {
    await saveMetadataInTransaction(tx, { goal, input: { status: "paused" }, userId });
  }
}

type CardMaterial = Pick<OnboardingDraft, "materialIntent" | "sourceIds">;

type CardGoal = { card?: CardPlace; goalId?: string; material?: CardMaterial; words?: string };

/**
 * An archived goal frees its place, so the card can start it again. Null when the card names no
 * draft the learner owns: another learner's, or one an answer replaced.
 */
async function findCardGoal(
  tx: TransactionClient,
  { card, userId }: { card?: CardPlace; userId: string },
): Promise<CardGoal | null> {
  if (!card) {
    return {};
  }

  const draft = await tx.onboardingDraft.findFirst({
    select: {
      goals: {
        orderBy: { createdAt: "desc" },
        select: { id: true },
        take: 1,
        where: { onboardingPlace: card.place, status: { not: "archived" } },
      },
      clarifications: true,
      materialIntent: true,
      prompt: true,
      sourceIds: true,
    },
    where: { id: card.draftId, userId },
  });

  if (!draft) {
    return null;
  }

  const { clarifications, goals, prompt, ...material } = draft;
  const isMain = card.place === 0 && material.sourceIds.length > 0;
  const words = composeGoalWords({ clarifications: readClarifications(clarifications), prompt });

  return { card, goalId: goals[0]?.id, material: isMain ? material : undefined, words };
}

/** An explanation answers the words its card read, answers included, never words a client sends. */
function withCardWords({ draft, words }: { draft: GoalDraft; words?: string }): GoalDraft {
  return draft.kind === "explain" && words
    ? { ...draft, details: { ...draft.details, question: words } }
    : draft;
}

/** The draft's choice wins over the details a client sends, so a card confirmed as is keeps it. */
function withCardMaterialIntent({
  draft,
  material,
}: {
  draft: GoalDraft;
  material: CardMaterial;
}): GoalDraft {
  const { materialIntent: _sent, ...details } = draft.details ?? {};

  if (material.materialIntent === null) {
    return { ...draft, details };
  }

  const withIntent = { ...details, materialIntent: material.materialIntent };
  return { ...draft, details: withIntent };
}

/** What resolves is linked: material that no longer names one of the learner's uploads is left out. */
async function linkMaterial(
  tx: TransactionClient,
  { goalId, sourceIds, userId }: { goalId: string; sourceIds: readonly string[]; userId: string },
): Promise<void> {
  const uploads = await findOwnSources({ db: tx, origin: "upload", sourceIds, userId });

  await linkGoalSources(tx, { goalId, origin: "upload", sourceIds: uploads.resolved, userId });
}

/**
 * Claims the goal in its own write, under the learner lock, so the claim's active-goal count is
 * the one the insert sees and a refused start charges nothing and leaves the goal it would have
 * paused active. The same lock makes the card lookup and the insert one step, so a card confirmed
 * twice, at once or after a lost response, gets the goal the first confirm made; a shared plan
 * started twice opens the copy the learner is already studying.
 */
type CreateGoalResult =
  | UsageDecision
  | { goalId: string; status: "existing" }
  | { status: "invalidReference" };

export async function createGoal(record: NewGoalRecord): Promise<CreateGoalResult> {
  const { draft, id, input, sentSourceIds = [], userId, viewer } = record;
  const isExplanation = draft.kind === "explain";

  const pauseGoalId = record.select && !isExplanation ? input.pauseGoalId : undefined;

  return writeLearnerChange<CreateGoalResult>(
    { ...(pauseGoalId && { goalIds: [pauseGoalId], planInputs: true }), userId },
    async (transaction) => {
      if (record.sourcePlanId) {
        const copy = await transaction.goal.findFirst({
          select: { id: true },
          where: { sourcePlanId: record.sourcePlanId, status: "active", userId },
        });

        if (copy) {
          const result = { goalId: copy.id, status: "existing" } as const;
          const opened = await setActiveGoal(transaction, { activeGoalId: copy.id, userId });
          return opened ? result : unchanged(result);
        }
      }

      if (record.courseStart) {
        const goals = await getCourseGoalIds(transaction, userId);
        const existing = goals.get(record.courseStart.courseId);

        if (existing) {
          return unchanged({ goalId: existing, status: "existing" });
        }
      }

      const found = await findCardGoal(transaction, { card: record.card, userId });

      if (!found) {
        return unchanged({ status: "invalidReference" });
      }

      const { card, goalId, material, words } = found;

      if (goalId) {
        return unchanged({ goalId, status: "existing" });
      }

      if (pauseGoalId) {
        await pauseGoal(transaction, { goalId: pauseGoalId, userId });
      }

      const claims = [
        { generated: isExplanation, kind: isExplanation ? "explanation" : "goal", targetId: id },
      ] as const;

      const ledger = await openUsageLedgerInWrite({ claims, now: new Date(), transaction, viewer });
      const { decision } = await claimBundleInWrite({ claims, ledger, transaction });

      if (decision.status !== "allowed") {
        return unchanged(decision);
      }

      const sourceIds = material?.sourceIds ?? sentSourceIds;

      await insertGoalWithPlan(transaction, {
        ...record,
        card,
        draft:
          material && !isExplanation
            ? withCardMaterialIntent({ draft, material })
            : withCardWords({ draft, words }),
        hasMaterial: sourceIds.length > 0,
        planShown: record.sourcePlanId !== undefined,
      });

      await linkMaterial(transaction, { goalId: id, sourceIds, userId });

      await startStudyGoal(transaction, { goalId: id, input, kind: draft.kind, userId });

      if (record.select) {
        const activeGoalId = isExplanation
          ? ((await findActiveGoalId(userId, undefined, transaction)) ?? id)
          : id;

        await setActiveGoal(transaction, { activeGoalId, userId });
      }

      return decision;
    },
  );
}

export async function setActiveGoal(
  tx: TransactionClient,
  { activeGoalId, userId }: { activeGoalId: string; userId: string },
): Promise<boolean> {
  const current = await tx.userLearningProfile.findUnique({ where: { userId } });

  if (current?.activeGoalId === activeGoalId) {
    return false;
  }

  await tx.userLearningProfile.upsert({
    create: { activeGoalId, userId },
    update: { activeGoalId },
    where: { userId },
  });

  return true;
}
