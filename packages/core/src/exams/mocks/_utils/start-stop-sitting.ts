import "server-only";
import { type Goal, type StudySessionBlock, type TransactionClient, found } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findActiveSubscriptionForUser } from "../../../auth/subscription";
import { lockUsageForViewer } from "../../../entitlements/_utils/usage-lock";
import { type OweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { readBlockPayload } from "../../../sessions/block-payload";
import { listMockWrittenRequests } from "../written-parts";
import { type AnytimeMockSetup, resolveAnytimeOption } from "./anytime-mock-setup";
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

  const existing = await tx.orm.public.MockExam.where({ blockId: block.id })
    .include("answers", (answers) => answers.select("answer"))
    .first();

  if (existing && !hasStoredTimeRunOutAway({ mock: existing, now: now.getTime() })) {
    return existing.status === "active"
      ? { status: "running" as const }
      : { status: "blockFinished" as const };
  }

  if (!(await findActiveSubscriptionForUser({ client: tx, now, userId }))) {
    return { status: "plusRequired" as const };
  }

  const shape = { area: null, day: checkpoint.mockIdentity?.day ?? null, kind: "full" as const };
  const option = setup && resolveAnytimeOption({ choice: { shape }, setup });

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
    await found(tx.orm.public.MockExam.where({ id: existing.id }).updateAll({ blockId: null }));

    await found(
      tx.orm.public.StudySessionBlock.where({ id: block.id }).updateAll({
        payload: {
          ...readBlockPayload(block),
          itemIds: [],
          timing: { activeAt: null, clock: null, elapsedMs: 0 },
        },
        startedAt: null,
      }),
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
