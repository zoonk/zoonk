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
import { getSession } from "../../users/get-session";

const unauthorized = { status: "unauthorized" } as const;

/** Someone's own domain for their page, which their subscription includes. */
export async function connectOwnDomain(hostname: string) {
  const session = await getSession();

  if (!session) {
    return unauthorized;
  }

  const name = domainNameSchema.safeParse(hostname);

  if (!name.success) {
    return { status: "invalid" } as const;
  }

  const userId = session.user.id;
  const added = await addDomainOnce({ hostname: name.data, owner: { userId } });

  if (added) {
    revalidateCourseContent([getPersonCacheTag(userId)]);
  }

  return { status: added ? "done" : "gone" } as const;
}

export async function disconnectOwnDomain(id: string) {
  const session = await getSession();

  if (!session) {
    return unauthorized;
  }

  const owned = uuidSchema().safeParse(id);

  const row = owned.success
    ? await takeDomainDown(db, { id: owned.data, owner: { userId: session.user.id } })
    : null;

  if (!row) {
    return { status: "gone" } as const;
  }

  await finishDomain(row);
  return { status: "done" } as const;
}

export async function getOwnDomain() {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return unauthorized;
  }

  cacheTag(getPersonCacheTag(session.user.id));
  return describeDomain({ userId: session.user.id });
}

export async function checkOwnDomain() {
  const session = await getSession();

  if (!session) {
    return unauthorized;
  }

  const domain = await db.query.siteDomains.findFirst({ where: { userId: session.user.id } });
  return { status: domain ? await refreshDomain(domain.id) : ("empty" as const) };
}
