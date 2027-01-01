import "server-only";
import { randomUUID } from "node:crypto";
import { storeSingleUseValue } from "@zoonk/auth/passkeys/single-use-values";
import { db, matching, tables } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { z } from "zod";
import { type BrandActor, type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { defineApprovedAction } from "../approvals/define-brand-action";
import { followsOf } from "../following/_utils/follows-of";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { findBrandSubscription } from "../sites/subscription";
import { countFinishedLessons } from "./_utils/finished-lessons";
import {
  PLAN_NAME_SELECT,
  type PlanName,
  namedPeople,
  sharedGoals,
  toPlanName,
  toSharedAccount,
} from "./_utils/named-people";

const BATCH = 500;

const gone = { problem: "gone", status: "refused" } as const;

function fileIdentifier({ organizationId, userId }: Pick<BrandActor, "organizationId" | "userId">) {
  return `brand-people-file:${organizationId}:${userId}`;
}

async function countPeople(organizationId: string): Promise<number> {
  const subscription = await findBrandSubscription({ organizationId });

  return subscription
    ? db.$count(
        tables.brandPeople,
        matching.brandPeople(namedPeople({ organizationId, view: "everyone" })),
      )
    : 0;
}

/**
 * Lets the admin who approved it download everyone the company can name, for an hour. The file is
 * written when it's downloaded, so nobody who left since is in it.
 */
export const exportPeople = defineApprovedAction({
  input: z.strictObject({}),
  passkey: "always",
  async read({ organizationId }) {
    const people = await countPeople(organizationId);
    return people > 0 ? { details: { people }, status: "ready" } : gone;
  },
  returnPath: DASHBOARD_PATHS.people,
  role: "admin",
  async run(actor) {
    if ((await countPeople(actor.organizationId)) === 0) {
      return gone;
    }

    const file = randomUUID();

    await storeSingleUseValue({
      identifier: fileIdentifier(actor),
      ttlMs: MS_PER_HOUR,
      value: file,
    });

    const path = `${DASHBOARD_PATHS.people}?${new URLSearchParams({ file })}`;
    return { returnTo: siteUrl({ path, slug: actor.slug }), status: "done" };
  },
});

export type ExportedPerson = {
  email: string;
  follows: boolean;
  joinedAt: Date;
  learning: PlanName | null;
  lessons: number;
  name: string;
  username: string | null;
};

async function* readPeople(organizationId: string): AsyncGenerator<ExportedPerson> {
  const read = async (after?: string) =>
    db.query.brandPeople.findMany({
      limit: BATCH,
      orderBy: { userId: "asc" },
      where: {
        ...namedPeople({ organizationId, view: "everyone" }),
        ...(after && { userId: { gt: after } }),
      },
      with: {
        user: {
          columns: { email: true, name: true, username: true },
          with: {
            follows: { columns: { id: true }, limit: 1, where: followsOf(organizationId) },
            goals: {
              ...PLAN_NAME_SELECT,
              limit: 1,
              orderBy: { updatedAt: "desc" },
              where: sharedGoals(organizationId),
            },
          },
        },
      },
    });

  let rows = await read();

  while (rows.length > 0) {
    // oxlint-disable-next-line no-await-in-loop -- Each batch starts where the last one ended, so a long list never sits whole in memory.
    const lessons = await countFinishedLessons({
      organizationId,
      userIds: rows.map((row) => row.userId),
    });

    for (const row of rows) {
      const { consentedAt, createdAt, followAgreedAt, user, userId } = row;
      const { email, name, username } = toSharedAccount({ consentedAt, user });
      const [goal] = user.goals;

      yield {
        email,
        follows: user.follows.length > 0,
        joinedAt: consentedAt ?? followAgreedAt ?? createdAt,
        learning: goal ? toPlanName(goal) : null,
        lessons: lessons.get(userId) ?? 0,
        name,
        username,
      };
    }

    // oxlint-disable-next-line no-await-in-loop -- As above.
    rows = await read(rows.at(-1)?.userId);
  }
}

/** The people of an approved export, for the admin who approved it. */
export async function openPeopleFile({
  file,
  organizationId,
}: {
  file: string;
  organizationId?: string;
}): Promise<
  BrandRefusal | { people: AsyncGenerator<ExportedPerson>; slug: string; status: "ready" }
> {
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  const [approved, subscription] = await Promise.all([
    db.query.verifications.findFirst({
      where: { expiresAt: { gt: new Date() }, identifier: fileIdentifier(actor), value: file },
    }),
    findBrandSubscription({ organizationId: actor.organizationId }),
  ]);

  return approved && subscription
    ? { people: readPeople(actor.organizationId), slug: actor.slug, status: "ready" }
    : { status: "notFound" };
}
