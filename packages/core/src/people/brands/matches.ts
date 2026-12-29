import "server-only";
import { type TransactionClient, db, eq, matching, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { sitePageTags } from "../../brands/sites/get-site";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { startFollowUps } from "../../follow-ups/follow-up-starter";
import { recordFollowUps } from "../../follow-ups/owe-follow-ups";

const DAILY_LOOKUPS = 20;

export type Lookup = { key: string; runId: string };

async function attach(
  tx: TransactionClient,
  { key, organizationId, userId }: { key: string; organizationId: string | null; userId?: string },
) {
  const rows = await tx
    .update(tables.profileRoles)
    .set({ lookupKey: null, organizationId })
    .where(
      matching.profileRoles({
        lookupKey: key,
        organizationId: { isNull: true },
        ...(userId && { userId }),
      }),
    )
    .returning({ userId: tables.profileRoles.userId });

  const people = [...new Set(rows.map((row) => row.userId))].toSorted();

  await Promise.all(
    people.map((id) =>
      recordFollowUps({ db: tx, followUps: [{ input: {}, kind: "expirePersonPage" }], userId: id }),
    ),
  );

  return people;
}

/** The learner lock protects the day's last slot. The unique key admits only one search across accounts. */
export async function takeLookup({ key, runId, userId }: Lookup & { userId: string }) {
  const result = await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    const waiting = await tx.query.profileRoles.findFirst({
      columns: { id: true },
      where: { lookupKey: key, userId },
    });

    if (!waiting) {
      return false;
    }

    const day = new Date().toISOString().slice(0, 10);

    const profile = await tx.query.profiles.findFirst({
      columns: { brandLookupDay: true, brandLookups: true },
      where: { userId },
    });

    const spent = profile?.brandLookupDay === day ? profile.brandLookups : 0;

    const claim = { key, runId, startedAt: new Date() };

    const [added] =
      spent >= DAILY_LOOKUPS
        ? []
        : await tx
            .insert(tables.brandLookups)
            .values(claim)
            .onConflictDoUpdate({
              set: claim,
              setWhere: matching.brandLookups({
                finishedAt: { isNull: true },
                runId: { ne: runId },
                startedAt: { lt: new Date(Date.now() - MS_PER_HOUR) },
              }),
              target: tables.brandLookups.key,
            })
            .returning({ key: tables.brandLookups.key });

    if (added) {
      const counted = { brandLookupDay: day, brandLookups: spent + 1 };

      await tx
        .insert(tables.profiles)
        .values({ ...counted, userId })
        .onConflictDoUpdate({ set: counted, target: tables.profiles.userId });

      return true;
    }

    const [previous] = await tx
      .select()
      .from(tables.brandLookups)
      .where(eq(tables.brandLookups.key, key))
      .for("update");

    if (previous && !previous.finishedAt) {
      return previous.runId === runId;
    }

    await attach(tx, { key, organizationId: previous?.organizationId ?? null, userId });
    return "attached" as const;
  });

  if (result === "attached") {
    await startFollowUps(userId);
    return false;
  }

  return result;
}

/** An outage clears the wait, but only a completed search can answer for the next person. */
export async function finishLookup({
  failed = false,
  key,
  runId,
  organizationId,
}: Lookup & { failed?: boolean; organizationId: string | null }) {
  const people = await db.transaction(async (tx) => {
    const owned = matching.brandLookups({ finishedAt: { isNull: true }, key, runId });

    const write = failed
      ? tx.delete(tables.brandLookups)
      : tx.update(tables.brandLookups).set({ finishedAt: new Date(), organizationId });

    const [row] = await write.where(owned).returning();

    if (!row) {
      return [];
    }

    return attach(tx, { key, organizationId });
  });

  if (organizationId) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  await Promise.all(people.map((userId) => startFollowUps(userId)));
}
