import "server-only";
import { found, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { markLearnerChanged } from "../../learner/_utils/mark-learner-changed";
import { readBlockPayload } from "../../sessions/block-payload";
import { getLearnerSession } from "../../users/get-session";
import { getWritingAttemptId } from "./_utils/writing-attempt-id";
import { type WritingDraft } from "./writing-contract";

export async function saveWritingDraft({
  blockId,
  input,
}: {
  blockId: string;
  input: WritingDraft;
}) {
  const actor = await getLearnerSession();

  if (!actor) {
    return { status: "unauthorized" as const };
  }

  if (!isUuid(blockId)) {
    return { status: "notFound" as const };
  }

  const userId = actor.user.id;

  const organizationId = actor.site?.organizationId;

  return prisma.transaction(async (tx) => {
    await markLearnerChanged(tx, { userId });
    await lockUsageForViewer({ transaction: tx, userId });

    const block = await tx.orm.public.StudySessionBlock.where({ id: blockId, kind: "produce" })
      .where((row) => row.session.some({ userId }))
      .with(
        (query) =>
          organizationId &&
          query.where((row) => row.session.some((day) => day.goal.some({ organizationId }))),
      )
      .first();

    if (!block || block.status === "skipped") {
      return { status: "notFound" as const };
    }

    const payload = readBlockPayload(block);
    const { writing } = payload;
    const [itemId] = payload.itemIds;

    if (!writing?.admissionId || !itemId || writing.admissionId !== input.admissionId) {
      return { status: "notFound" as const };
    }

    const submitted = await tx.orm.public.Attempt.where({
      id: getWritingAttemptId({ admissionId: input.admissionId, itemId }),
      userId,
    })
      .select("id")
      .first();

    if (submitted) {
      return { status: "alreadySubmitted" as const };
    }

    const current = {
      admissionId: writing.admissionId,
      revision: writing.draft?.revision ?? 0,
      text: writing.draft?.text ?? "",
    };

    if (current.revision !== input.revision) {
      return { draft: current, status: "conflict" as const };
    }

    const draft = { revision: current.revision + 1, text: input.text };

    await found(
      tx.orm.public.StudySessionBlock.where({ id: blockId }).updateAll({
        payload: { ...payload, writing: { ...writing, draft } },
      }),
    );

    return { draft: { ...draft, admissionId: input.admissionId }, status: "ready" as const };
  });
}
