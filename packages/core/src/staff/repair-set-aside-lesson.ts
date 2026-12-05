import "server-only";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getLibraryLessonCacheTag } from "../cache/tags";
import { markPlanSourcesChanged } from "../learner/_utils/mark-learner-changed";
import { type HeldBackDraft, parseHeldBackDrafts } from "../library/generation/held-back-drafts";
import { resolvePlanInputDependents } from "../plans/_utils/plan-input-dependencies";
import { getStaffActor } from "./get-staff-actor";

export type SetAsideLessonRepairResult =
  | { status: "forbidden" | "missingScope" | "notFound" | "unauthorized" }
  | { heldBackDrafts: HeldBackDraft[]; setAsideAt: Date; status: "applied" | "preview" };

const SET_ASIDE_SHARED = { ownerId: null, setAsideAt: { not: null } } as const;

/**
 * Gives a shared lesson its drafts set aside another chance, for a release repair by a staff login
 * once a fix for what held them back ships. The lesson leaves the set-aside state with no held-back
 * drafts, and plans that moved on without it may plan it again; the caller must start its writing
 * run. A preview writes nothing; applying needs the repair scope.
 */
export async function repairSetAsideLesson({
  apply,
  lessonId,
}: {
  apply: boolean;
  lessonId: string;
}): Promise<SetAsideLessonRepairResult> {
  const actor = await getStaffActor(apply ? STAFF_REPAIR_SCOPE : undefined);
  const identified = "userId" in actor ? actor : null;

  const audit = (status: string) =>
    logInfo(
      JSON.stringify({
        actorUserId: identified?.userId ?? null,
        clientId: identified?.clientId ?? null,
        event: "staff.set-aside-lesson-repair",
        lessonId,
        status,
      }),
    );

  if (actor.status !== "ready") {
    audit(actor.status);
    return { status: actor.status };
  }

  const lesson = await prisma.lesson.findFirst({
    select: { heldBackDrafts: true, setAsideAt: true },
    where: { id: lessonId, ...SET_ASIDE_SHARED },
  });

  if (!lesson?.setAsideAt) {
    return { status: "notFound" };
  }

  const found = {
    heldBackDrafts: parseHeldBackDrafts(lesson.heldBackDrafts),
    setAsideAt: lesson.setAsideAt,
  };

  if (!apply) {
    audit("preview");
    return { ...found, status: "preview" };
  }

  const released = await prisma.$transaction(async (tx) => {
    const current = await tx.lesson.findFirst({
      include: { skills: { select: { skillId: true } } },
      omit: { spec: true, summary: true },
      where: { id: lessonId, ...SET_ASIDE_SHARED },
    });

    if (!current) {
      return false;
    }

    const planIds = await resolvePlanInputDependents(tx, {
      lessonIds: [lessonId],
      skillIds: current.skills.map(({ skillId }) => skillId),
    });

    await markPlanSourcesChanged(tx, { planIds });

    const { count } = await tx.lesson.updateMany({
      data: { contentRunId: null, contentStatus: "pending", heldBackDrafts: [], setAsideAt: null },
      where: { id: lessonId, ...SET_ASIDE_SHARED },
    });

    return count > 0;
  });

  if (!released) {
    return { status: "notFound" };
  }

  audit("applied");
  revalidateCacheTags([getLibraryLessonCacheTag(lessonId)]);

  return { ...found, status: "applied" };
}
