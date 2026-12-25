import "server-only";
import { type Goal, type TransactionClient, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { lockUsageForViewer } from "../../../entitlements/_utils/usage-lock";
import { USAGE_WINDOW_MS } from "../../../entitlements/limits";
import { type OweFollowUps, oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { getAnswerTimeZone } from "../../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { readLearnerExamContent } from "../../../library/exams/words/learner-exam";
import { admitWriting, readWritingExtraLimit } from "../../essays/writing-admission";
import { getMockScoring, getPartialCredit, getWrongPenalty } from "../../scoring/mock-scoring";
import { type MockConditions } from "../mock-contract";
import { markPlannedItems } from "../mock-marking";
import { type MockOption } from "../mock-options";
import { type MockCandidate, type MockPlan, countPlannedQuestions } from "../mock-plan";
import { snapshotMockWriting } from "../mock-written-points";
import { type MockEssayCandidate, listMockWrittenRequests } from "../written-parts";
import { bindMockWriting, hasMockWriting } from "../written-test-plan";
import {
  type AnytimeMockSetup,
  findRunningAnytimeMock,
  listMissingRecordings,
} from "./anytime-mock-setup";
import { isPaperComplete } from "./mock-complete";
import { getExamStartTime } from "./mock-conditions";
import { claimMockItems, releaseExpiredMockItems } from "./mock-item-uses";
import { clearStartedPaperRequest, mockPaperKey, oweMockPaper } from "./mock-supply-request";
import { findMockWriting } from "./mock-writing-supply";
import { planFromBank } from "./plan-from-bank";

export { planFromBank } from "./plan-from-bank";

export type CreateAnytimeMockResult =
  | { id: string; status: "running" | "started" }
  | { status: "preparing" }
  | { returnsOn: string; status: "limitReached" }
  | { status: "signUpRequired" };

/** A start passes `writing` from the prompts it read under its lock. */
export function isCompleteMock({
  option,
  setup,
  plan,
  writing = hasMockWriting({ essays: setup.essays, shape: option, structure: setup.structure }),
}: {
  option: MockOption;
  setup: AnytimeMockSetup;
  plan: MockPlan;
  writing?: boolean;
}) {
  return isPaperComplete({
    missingRecordings: listMissingRecordings({ option, setup }).length,
    plan,
    questions: option.questions,
    writing,
  });
}

export async function canReuseMockItems(
  client: TransactionClient,
  userId: string,
  now = new Date(),
) {
  const count = await client.$count(
    tables.mockExams,
    matching.mockExams({
      RAW: (row) => jsonAt(row.conditions, ["purpose"]).eq("practice"),
      startedAt: { gte: new Date(now.getTime() - USAGE_WINDOW_MS), lte: now },
      userId,
    }),
  );

  return count >= 10;
}

function toConditions({
  blockId,
  candidates,
  essays,
  goal,
  option,
  plan,
  setup,
}: {
  blockId?: string;
  candidates: readonly MockCandidate[];
  essays: readonly MockEssayCandidate[];
  goal: Goal;
  option: MockOption;
  plan: MockPlan;
  setup: AnytimeMockSetup;
}): MockConditions {
  const edition = setup.blueprint ? readLearnerExamContent(setup.blueprint).edition : null;
  const asked = countPlannedQuestions(plan);

  return {
    day: plan.day,
    examQuestions: asked < option.questions ? option.questions : null,
    fullLength: option.kind === "full" || option.kind === "objective",
    ...markPlannedItems({ candidates, plan, structure: setup.structure }),
    ...(option.pacing && { pacing: option.pacing }),
    partialCredit: getPartialCredit(setup.structure),
    purpose: blockId ? "planned" : "practice",
    reused: plan.reused,
    scoring: getMockScoring({ blueprint: setup.blueprint, goal, structure: setup.structure }),
    sections: plan.sections,
    shape: { area: option.area, day: option.day, kind: option.kind },
    shufflesOptions: true,
    sortsOptions: true,
    startTime: getExamStartTime({ day: plan.day, edition }),
    timeZone: edition?.timeZone ?? null,
    timedOutSections: [],
    unpicked: option.leftOut.flatMap((part) =>
      part.part === "choice" && part.name ? [part.name] : [],
    ),
    wrongPenalty: getWrongPenalty(setup.structure),
    ...snapshotMockWriting({ day: plan.day, essays, structure: setup.structure }),
  };
}

type AnytimeStart = { goal: Goal; option: MockOption; tx: TransactionClient; userId: string };

async function openSitting({
  blockId,
  candidates,
  essays,
  goal,
  localDate,
  now,
  option,
  owe = oweFollowUps,
  plan,
  reuse,
  setup,
  tx,
  userId,
}: AnytimeStart &
  Omit<Parameters<typeof toConditions>[0], "essays"> & {
    essays: MockEssayCandidate[];
    localDate: Date;
    now: Date;
    owe?: OweFollowUps;
    reuse: boolean;
  }) {
  const shape = { area: option.area, day: option.day, kind: option.kind };

  const sections = bindMockWriting({
    day: option.day,
    essays,
    sections: plan.sections,
    structure: setup.structure,
  });

  if (!sections) {
    throw new Error(`Mock option ${mockPaperKey(shape)} has written prompts its plan can't seat.`);
  }

  const conditions = toConditions({
    blockId,
    candidates,
    essays,
    goal,
    option,
    plan: { ...plan, sections },
    setup,
  });

  const created = foundRow(
    await tx
      .insert(tables.mockExams)
      .values({
        blockId,
        conditions,
        examBlueprintId: setup.blueprint?.id ?? null,
        goalId: goal.id,
        sectionStartedAt: now,
        startedAt: now,
        userId,
      })
      .returning(),
  );

  if (essays.length > 0) {
    const admission = await admitWriting({
      extra: blockId === undefined,
      itemIds: essays.map((essay) => essay.itemId),
      localDate,
      owner: { mock: created },
      tx,
      userId,
    });

    if (admission.status !== "ready") {
      return admission;
    }
  }

  const current = foundRow(
    await tx.query.goals.findFirst({
      columns: { id: true, requestedMock: true },
      where: { id: goal.id },
    }),
  );

  await claimMockItems({ candidates, conditions, mockExamId: created.id, now, tx, userId });
  const outstanding = await clearStartedPaperRequest({ goal: current, paper: shape, tx });

  await owe({
    db: tx,
    followUps: [
      ...(reuse
        ? []
        : [
            {
              input: { examBlueprintId: goal.examBlueprintId, goalId: goal.id, later: true },
              kind: "prepareMockSupply" as const,
            },
          ]),
      // The speaking paper is written while the learner sits the papers before it.
      ...(conditions.sections.some((section) => section.kind === "speaking")
        ? [{ input: { mockId: created.id }, kind: "writeSpeakingPaper" as const }]
        : []),
    ],
    keepExisting: outstanding !== null,
    userId,
  });

  return { id: created.id, status: "started" as const };
}

export async function createAnytimeMock({
  goal,
  option,
  setup,
  userId,
}: {
  goal: Goal;
  option: MockOption;
  setup: AnytimeMockSetup;
  userId: string;
}): Promise<CreateAnytimeMockResult> {
  const asksWriting = listMockWrittenRequests({ shape: option, structure: setup.structure });

  return writeLearnerChange<CreateAnytimeMockResult>({ userId }, async (tx) => {
    const running = await findRunningAnytimeMock({ client: tx, goalId: goal.id, userId });

    if (running) {
      return unchanged({ id: running.id, status: "running" });
    }

    const now = new Date();
    const localDate = getDateInTimeZone({ date: now, timeZone: getAnswerTimeZone({ goal }) });

    if (asksWriting.length > 0) {
      await lockUsageForViewer({ transaction: tx, userId });
      const refusal = await readWritingExtraLimit({ localDate, tx, userId });

      if (refusal) {
        return unchanged(refusal);
      }
    }

    const result = await writeMockSitting({ goal, localDate, now, option, setup, tx, userId });

    if (result.status === "preparing") {
      await oweMockPaper({ goal, paper: option, tx });
    }

    return result.status === "signUpRequired" || result.status === "limitReached"
      ? unchanged(result)
      : result;
  });
}

export async function writeMockSitting({
  blockId,
  goal,
  localDate,
  now,
  option,
  owe,
  setup,
  tx,
  userId,
}: AnytimeStart & {
  blockId?: string;
  localDate: Date;
  now: Date;
  owe?: OweFollowUps;
  setup: AnytimeMockSetup;
}) {
  await releaseExpiredMockItems(tx, userId);
  const reuse = blockId === undefined && (await canReuseMockItems(tx, userId));
  const planned = await planFromBank({ client: tx, goal, option, reuse, setup, userId });

  const writing = await findMockWriting({
    goal,
    goalId: goal.id,
    shape: option,
    structure: setup.structure,
    tx,
    userId,
  });

  const complete = isCompleteMock({
    option,
    plan: planned.plan,
    setup: planned.available,
    writing: writing.status === "ready",
  });

  if (writing.status !== "ready" || !complete) {
    return { status: "preparing" as const };
  }

  return openSitting({
    blockId,
    candidates: planned.candidates,
    essays: writing.essays,
    goal,
    localDate,
    now,
    option,
    owe,
    plan: planned.plan,
    reuse,
    setup: planned.available,
    tx,
    userId,
  });
}
