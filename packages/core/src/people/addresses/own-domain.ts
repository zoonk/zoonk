import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { cacheTag } from "next/cache";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getPersonCacheTag } from "../../cache/tags";
import {
  addDomainOnce,
  describeDomain,
  domainNameSchema,
  takeDomainDown,
} from "../../domains/connect";
import { finishDomain, refreshDomain } from "../../domains/lifecycle";
import { readPageOwner } from "../profile/_utils/page-owner";

/** Someone's own domain for their page, which their subscription includes. */
export async function connectOwnDomain(hostname: string) {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const name = domainNameSchema.safeParse(hostname);

  if (!name.success) {
    return { status: "invalid" } as const;
  }

  const { userId } = owner;
  const status = await addDomainOnce({ hostname: name.data, owner: { userId } });

  if (status === "added") {
    revalidateCourseContent([getPersonCacheTag(userId)]);
  }

  return { status };
}

export async function disconnectOwnDomain(id: string) {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const owned = uuidSchema().safeParse(id);

  const row = owned.success
    ? await takeDomainDown(db, { id: owned.data, owner: { userId: owner.userId } })
    : null;

  if (!row) {
    return { status: "gone" } as const;
  }

  await finishDomain(row);
  return { status: "done" } as const;
}

export async function getOwnDomain() {
  "use cache: private";

  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  cacheTag(getPersonCacheTag(owner.userId));
  return { domain: await describeDomain({ userId: owner.userId }), status: "ready" as const };
}

export async function checkOwnDomain() {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const domain = await db.query.siteDomains.findFirst({ where: { userId: owner.userId } });
  return { status: domain ? await refreshDomain(domain.id) : ("empty" as const) };
}
