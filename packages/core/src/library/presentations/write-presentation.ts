import "server-only";
import {
  generateLessonForm,
  generateWorldTake,
} from "@zoonk/ai/tasks/variants/lesson-presentations";
import { DbNull, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../../entitlements/claim-usage";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type FigureTry } from "../../lesson-questions/figures/draw-tutor-figure";
import { type FormContent } from "./contract";
import { type PresentationTarget, readPresentationSource } from "./lesson-presentation";
import { proveForm, proveWorldTake, worldCase } from "./proof";

type Attempt = PresentationTarget & { runId: string };

type CheckOwner = (runId: string) => Promise<"alive" | "ended" | "unknown">;

async function resumePending({ key, stepId, runId }: Attempt, checkOwner?: CheckOwner) {
  const pending = await prisma.stepPresentation.findUnique({
    select: { completedAt: true, id: true, runId: true },
    where: { stepId_key: { key, stepId } },
  });

  if (!pending || pending.completedAt) {
    return null;
  }

  if (pending.runId === runId) {
    return pending.id;
  }

  if ((await checkOwner?.(pending.runId)) !== "ended") {
    return null;
  }

  const { count } = await prisma.stepPresentation.updateMany({
    data: { runId },
    where: { completedAt: null, id: pending.id, runId: pending.runId },
  });

  return count ? pending.id : null;
}

export async function claimPresentation(target: Attempt, checkOwner?: CheckOwner) {
  const { stepId, key, runId, userId } = target;

  const [source, viewer] = await Promise.all([
    readPresentationSource(target),
    getEntitlementViewerFor(userId),
  ]);

  if (!source || !viewer) {
    return null;
  }

  const claim = await writeLearnerChange({ userId }, async (tx) => {
    await tx.stepPresentation.deleteMany({
      where: {
        completedAt: { not: null },
        content: { equals: DbNull },
        key,
        runId: { not: runId },
        stepId,
      },
    });

    const [created] = await tx.stepPresentation.createManyAndReturn({
      data: [{ key, runId, stepId }],
      skipDuplicates: true,
    });

    if (!created) {
      return unchanged(false);
    }

    if (source.included) {
      return created.id;
    }

    const { decision } = await claimUsageInWrite({
      kind: "assist",
      targetId: created.id,
      transaction: tx,
      viewer,
    });

    return decision.status === "allowed" ? created.id : unchanged(null);
  });

  const id = claim === false ? await resumePending(target, checkOwner) : claim;

  if (!id) {
    return null;
  }

  revalidateCacheTags([getAllowanceCacheTag(userId)]);
  return { id, runId, source };
}

type Reservation = NonNullable<Awaited<ReturnType<typeof claimPresentation>>>;

export async function drawPresentation({
  target,
  source,
}: {
  target: Attempt;
  source: Exclude<Reservation["source"], { screen: unknown }>;
}) {
  const { text, personal } = source;

  const analytics = {
    contentScope: personal ? ("personal" as const) : ("shared" as const),
    distinctId: target.userId,
    goalId: target.goalId,
    traceId: target.runId,
  };

  if (source.world) {
    const input = worldCase(text);

    const { data } = await generateWorldTake({
      analytics,
      scales: input.scales,
      text: input.text,
      world: source.world,
    });

    const line = proveWorldTake({ ...data, text });
    return line ? { line } : null;
  }

  if (!source.form) {
    return null;
  }

  const { data } = await generateLessonForm({
    analytics,
    brief: source.brief,
    form: source.form,
    text,
  });

  return proveForm({ ...data, form: source.form, text });
}

export async function finishPresentation({
  id,
  userId: requester,
  runId,
  content,
}: {
  id: string;
  userId: string;
  runId: string;
  content:
    | (FormContent & { provenance?: Extract<FigureTry, { status: "valid" }>["provenance"] })
    | { line: string }
    | null;
}) {
  const now = new Date();

  const payer = content
    ? null
    : await prisma.usageRecord.findFirst({
        select: { userId: true },
        where: { kind: "assist", targetId: id },
      });

  const userId = payer?.userId ?? requester;

  await writeLearnerChange({ userId }, async (tx) => {
    const { count } = await tx.stepPresentation.updateMany({
      data: { completedAt: now, ...(content && { content }) },
      where: { completedAt: null, id, runId },
    });

    if (!count) {
      return unchanged(false);
    }

    if (payer) {
      await tx.usageRecord.updateMany({
        data: { releasedAt: now },
        where: { kind: "assist", targetId: id, userId },
      });
    }

    return true;
  });

  revalidateCacheTags([getAllowanceCacheTag(userId)]);
}
