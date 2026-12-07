import "server-only";
import { prisma, sql } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { logContentFix } from "./_utils/content-fix-view";
import { type Refused, decideAs } from "./_utils/decision";
import { getStaffSessionUser } from "./_utils/staff-session";
import { readContentFixMedia } from "./media-schema";
import { iconRunId } from "./prepare-content-fix-media";

type Retried = {
  /** How many media this request asked for again; a repeat, or media still being made, finds none. */
  retried: number;
  status: "retried";
};

/**
 * Sets the failed media back to waiting and owes their making again, in the transaction that
 * locks the fix. Media still being made holds the retry, so the run making it never misses one.
 */
async function retryFailed({
  fixId,
  userId,
}: {
  fixId: string;
  userId: string;
}): Promise<Refused | Retried> {
  return prisma.$transaction(async (tx) => {
    const [fix] = await tx.$queryRaw<{ media: unknown }[]>(sql`
      SELECT media FROM content_fixes WHERE id = ${fixId}::uuid AND status = 'proposed' FOR UPDATE`);

    if (!fix) {
      return { status: "notFound" } as const;
    }

    const media = readContentFixMedia(fix.media);
    const failed = media.filter(({ result }) => result === "failed");

    if (failed.length === 0 || media.some(({ result }) => result === null)) {
      return { retried: 0, status: "retried" } as const;
    }

    await tx.contentFix.update({
      data: {
        media: media.map((entry) =>
          entry.result === "failed" ? { ...entry, result: null } : entry,
        ),
        mediaOwedAt: new Date(),
      },
      where: { id: fixId },
    });

    // An icon this fix failed to draw is skipped by name everywhere, so its claim draws again.
    await tx.lessonIcon.updateMany({
      data: { status: "running" },
      where: {
        runId: {
          in: failed.flatMap(({ need }) =>
            need.kind === "ideaIcon" ? [iconRunId({ fixId, key: need.key })] : [],
          ),
        },
        status: "failed",
      },
    });

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { fixId }, kind: "prepareContentFixMedia" }],
      userId,
    });

    return { retried: failed.length, status: "retried" } as const;
  });
}

/**
 * Makes a waiting fix's failed media again, such as a clip no voice could read before the voices
 * changed. It needs a staff session but no passkey, since it changes no content.
 */
export async function retryContentFixMedia(fixId: string): Promise<Refused | Retried> {
  const started = performance.now();
  const staff = await getStaffSessionUser();

  const result = await decideAs({
    decider: staff,
    id: fixId,
    run: (userId) => retryFailed({ fixId, userId }),
  });

  logContentFix({
    action: "retryMedia",
    actorUserId: staff.status === "ready" ? staff.userId : null,
    fixId,
    outcome: result.status === "retried" && result.retried === 0 ? "unchanged" : result.status,
    started,
  });

  return result;
}
