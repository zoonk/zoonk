import { getActiveSubscriptionFilter } from "@zoonk/auth/active-subscription";
import { type Goal, db, jsonAt, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearnerModelCacheTag } from "../../cache/tags";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import {
  type PlacementQuickFormat,
  getPlacementQuickFormat,
} from "../../learner/placement/placement-quick-format";
import "server-only";
import { type WritingSupplyInput } from "../../library/items/writing-prompt-pool";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { findPlus } from "../../plus/find-plus";
import { type Cover, listCoveredAccounts } from "../../teams/cover/find-covers";
import { toListeningExam } from "../listening/listening-exam";
import { type PartsToPrepare } from "../listening/prepare-listening-part";
import { listAheadOptions } from "./_utils/ahead-options";
import { listMissingRecordings, loadAnytimeMockSetup } from "./_utils/anytime-mock-setup";
import { canReuseMockItems, isCompleteMock } from "./_utils/create-anytime-mock";
import {
  mockPaperKey,
  readMockSupplyRequest,
  storedMockRequest,
} from "./_utils/mock-supply-request";
import { loadMockWriteSkills, planMockWrites } from "./_utils/mock-writes";
import { loadMockBank, planFromMockBank } from "./_utils/plan-from-bank";
import { type MockFormatShortfall } from "./mock-shortfall";
import { listMissingMockWriting } from "./written-test-plan";

export type MockQuestionWrites = {
  recordings?: PartsToPrepare;
  allowStimulusSets?: boolean;
  alternative?: true;
  later: boolean;
  key: string;
  quickFormat: PlacementQuickFormat;
  writes: MockFormatShortfall[];
  /** The written questions the learner has no unseen prompt for. */
  writing: WritingSupplyInput[];
};

function isCovered(covers: readonly Cover[], targetLanguage: string | null): boolean {
  return covers.some(
    ({ languages }) =>
      languages === null || (targetLanguage !== null && languages.includes(targetLanguage)),
  );
}

export async function listDueMockGoals() {
  const now = new Date();

  const [subscribed, covered] = await Promise.all([
    db
      .selectDistinct({ referenceId: tables.subscriptions.referenceId })
      .from(tables.subscriptions)
      .where(matching.subscriptions(getActiveSubscriptionFilter(now))),
    listCoveredAccounts(db, now),
  ]);

  const paid = new Set(subscribed.map(({ referenceId }) => referenceId));

  const goals = await db.query.goals.findMany({
    columns: { examBlueprintId: true, id: true, targetLanguage: true, userId: true },
    where: {
      kind: "exam",
      plan: true,
      status: "active",
      userId: { in: [...paid, ...covered.keys()] },
    },
  });

  const due = goals.filter(
    ({ targetLanguage, userId }) =>
      paid.has(userId) || isCovered(covered.get(userId) ?? [], targetLanguage),
  );

  const exams = new Map(due.map((goal) => [goal.examBlueprintId ?? goal.id, goal]));

  return [...exams.values()].map((goal) => ({
    examBlueprintId: goal.examBlueprintId,
    goalId: goal.id,
    later: true,
  }));
}

export async function listExamSupplyGoals({
  goalId,
  examBlueprintId,
}: {
  goalId: string;
  examBlueprintId: string | null;
}) {
  if (!examBlueprintId) {
    return [goalId];
  }

  const peers = await db.query.goals.findMany({
    columns: { id: true },
    where: { examBlueprintId, id: { ne: goalId }, kind: "exam", plan: true, status: "active" },
  });

  return [goalId, ...peers.map((peer) => peer.id)];
}

export async function checkMockSupply(goalId: string, { priority }: { priority?: string } = {}) {
  const goal = await db.query.goals.findFirst({
    columns: { requestedMock: true, userId: true },
    where: { id: goalId },
  });

  const result = await listMockPrepWrites({ goalId, priority });

  if (goal) {
    const saved = readMockSupplyRequest(goal.requestedMock);

    const papers = priority
      ? saved.papers.filter((key) => key !== priority || result.urgentShort)
      : result.papers.map(({ key }) => key);

    if (JSON.stringify(saved.papers) !== JSON.stringify(papers)) {
      await writeLearnerChange({ userId: goal.userId }, (tx) =>
        tx
          .update(tables.goals)
          .set({ requestedMock: storedMockRequest({ ...saved, papers }) })
          .where(
            matching.goals({
              id: goalId,
              ...(goal.requestedMock
                ? { RAW: (row) => jsonAt(row.requestedMock).eq(goal.requestedMock) }
                : { requestedMock: { isNull: true } }),
            }),
          ),
      );
    }

    revalidateCacheTags([getLearnerModelCacheTag(goal.userId)]);
  }

  if (result.urgentShort) {
    const { captureMessage } = await import("@sentry/nextjs");
    captureMessage("Mock exam questions are still short after preparation", { level: "warning" });
  }

  return result.papers.length === 0;
}

async function planAnytimeSupply({
  goal,
  only,
  priority,
  reuse,
  setup,
}: {
  goal: Goal;
  only?: string;
  priority?: string;
  reuse: boolean;
  setup: Awaited<ReturnType<typeof loadAnytimeMockSetup>>;
}) {
  const { papers, planned, shape } = readMockSupplyRequest(goal.requestedMock);
  const selectedKey = shape && mockPaperKey(shape);

  // Another Start can change the selection while this paper is writing. Its stream and recount
  // still belong to the original request, unless the learner has already started that sitting.
  if (priority && priority !== selectedKey && !papers.includes(priority)) {
    return [];
  }

  const askedKey = priority ?? selectedKey;

  const allowed =
    reuse || priority
      ? setup.options.filter((option) => mockPaperKey(option) === askedKey)
      : listAheadOptions({ askedKey, options: setup.options });

  // A written test that waits on an exam choice has no question to write yet.
  const options = allowed.filter(
    (option) => !option.availability && (!only || mockPaperKey(option) === only),
  );

  if (options.length === 0) {
    return [];
  }

  // Only practice sittings admit repeats after ten starts. A planned stop needs unseen items.
  const bank = await loadMockBank({
    goal,
    reuse: reuse && planned !== askedKey,
    setup,
    userId: goal.userId,
  });

  return options.map((option) => {
    const draft = planFromMockBank({ bank, option });
    const key = mockPaperKey(option);
    const urgent = key === askedKey;

    return {
      alternative: !urgent,
      key,
      planned: {
        ...draft,
        complete: isCompleteMock({ option, plan: draft.plan, setup: draft.available }),
        option,
      },
      urgent,
    };
  });
}

export async function listMockPrepWrites({
  goalId,
  priority,
  only,
}: {
  goalId: string;
  priority?: string;
  only?: string;
}): Promise<{ papers: MockQuestionWrites[]; urgentShort: boolean }> {
  const goal = await db.query.goals.findFirst({
    where: { id: goalId },
    with: { plan: { columns: { graph: true } } },
  });

  if (
    goal?.kind !== "exam" ||
    goal.status !== "active" ||
    !(await findPlus({ now: new Date(), subject: { goalId }, userId: goal.userId }))
  ) {
    return { papers: [], urgentShort: false };
  }

  const [setup, reuse] = await Promise.all([
    loadAnytimeMockSetup({ goal, wording: "store" }),
    canReuseMockItems(db, goal.userId),
  ]);

  const anytime = await planAnytimeSupply({ goal, only, priority, reuse, setup });

  const missing = anytime.filter(({ planned }) => !planned.complete);

  const exam = toListeningExam({ ...goal, examBlueprint: setup.blueprint });
  const quickFormat = getPlacementQuickFormat(setup.structure);

  const skills =
    missing.length > 0
      ? await loadMockWriteSkills({ goalId, graph: parsePlanGraph(goal.plan?.graph) })
      : [];

  const toWritingSupply = (
    requests: ReturnType<typeof listMissingMockWriting>,
    later: boolean,
  ): WritingSupplyInput[] =>
    requests.map((request) => ({
      ...request,
      goalId,
      userId: goal.userId,
      ...(later && { wait: "later" as const }),
    }));

  const papers = missing.map((target) => {
    const { option } = target.planned;
    const available = target.planned.available;
    const sections = listMissingRecordings({ option, setup: available });
    const parts = available.missingParts.filter((part) => sections.includes(part.sectionName));
    const writes = planMockWrites({ option, planned: target.planned, setup: available, skills });

    const { alternative } = target;
    const later = alternative || priority !== target.key;

    return {
      ...(alternative && { alternative: true as const }),
      key: target.key,
      later,
      quickFormat,
      writes,
      writing: toWritingSupply(
        listMissingMockWriting({
          essays: setup.essays,
          shape: option,
          structure: available.structure,
        }),
        later,
      ),
      ...(writes.length > 0 && !reuse ? { allowStimulusSets: true } : {}),
      ...(exam && parts.length > 0 && { recordings: { exam, parts } }),
    };
  });

  return { papers, urgentShort: missing.some(({ urgent }) => urgent) };
}

export { pickMockSetTargets } from "./mock-set-targets";
export { type MockWritingSkill, loadMockWritingSkills } from "./mock-writing-skills";
