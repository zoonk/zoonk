import "server-only";
import {
  type Goal,
  type StudySessionBlock,
  type TransactionClient,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findActiveSubscriptionForUser } from "../../../auth/subscription";
import { lockUsageForViewer } from "../../../entitlements/_utils/usage-lock";
import { type OweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { readBlockPayload } from "../../../sessions/block-payload";
import { findMockOption } from "../mock-options";
import { listMockWrittenRequests } from "../written-parts";
import { type AnytimeMockSetup } from "./anytime-mock-setup";
import { writeMockSitting } from "./create-anytime-mock";
import { hasStoredTimeRunOutAway } from "./owned-mock";

export async function startStopSitting({
  block,
  goal,
  now,
  owe,
  setup,
  timeZone,
  tx,
  userId,
}: {
  block: StudySessionBlock;
  goal: Goal | null;
  now: Date;
  owe?: OweFollowUps;
  setup?: AnytimeMockSetup;
  timeZone: string;
  tx: TransactionClient;
  userId: string;
}) {
  const { checkpoint } = readBlockPayload(block);

  if (!goal || !checkpoint?.mock) {
    return null;
  }

  const existing = await tx.query.mockExams.findFirst({
    where: { blockId: block.id },
    with: { answers: { columns: { answer: true } } },
  });

  if (existing && !hasStoredTimeRunOutAway({ mock: existing, now: now.getTime() })) {
    return existing.status === "active"
      ? { status: "running" as const }
      : { status: "blockFinished" as const };
  }

  if (!(await findActiveSubscriptionForUser({ client: tx, now, userId }))) {
    return { status: "plusRequired" as const };
  }

  const shape = { area: null, day: checkpoint.mockIdentity?.day ?? null, kind: "full" as const };
  const option = setup && findMockOption({ options: setup.options, shape });

  if (!setup || !option) {
    return { status: "notFound" as const };
  }

  if (option.availability) {
    return option.availability;
  }

  if (listMockWrittenRequests({ shape: option, structure: setup.structure }).length > 0) {
    await lockUsageForViewer({ transaction: tx, userId });
  }

  if (existing) {
    foundRow(
      await tx
        .update(tables.mockExams)
        .set({ blockId: null })
        .where(eq(tables.mockExams.id, existing.id))
        .returning({ id: tables.mockExams.id }),
    );

    foundRow(
      await tx
        .update(tables.studySessionBlocks)
        .set({
          payload: {
            ...readBlockPayload(block),
            itemIds: [],
            timing: { activeAt: null, clock: null, elapsedMs: 0 },
          },
          startedAt: null,
        })
        .where(eq(tables.studySessionBlocks.id, block.id))
        .returning({ id: tables.studySessionBlocks.id }),
    );
  }

  const result = await writeMockSitting({
    blockId: block.id,
    goal,
    localDate: getDateInTimeZone({ date: now, timeZone }),
    now,
    option,
    owe,
    setup,
    tx,
    userId,
  });

  if (result.status === "preparing") {
    return { ...result, paper: shape };
  }

  return result.status === "limitReached" ? { status: "signUpRequired" as const } : result;
}
