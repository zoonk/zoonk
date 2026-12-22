import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { countFinishedLessons } from "./_utils/finished-lessons";
import { namedPeople } from "./_utils/named-people";

export type PersonLearning = { done: number; id: string; title: string; total: number };

export type BrandPersonDetail = {
  email: string;
  id: string;
  image: string | null;
  joinedAt: string;
  learning: PersonLearning[];
  lessons: number;
  name: string;
  username: string | null;
  /** The last thing they asked the company for, in their words. */
  wants: string | null;
};

/** How far they are in each thing they learn with the company, never what they know. */
async function listLearning({
  organizationId,
  userId,
}: {
  organizationId: string;
  userId: string;
}): Promise<PersonLearning[]> {
  const goals = await prisma.goal.findMany({
    include: {
      plan: {
        include: {
          items: {
            select: { status: true },
            where: { kind: "lesson", status: { not: "skipped" } },
          },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    where: { organizationId, userId },
  });

  return goals.map(({ displayName, id, plan }) => {
    const items = plan?.items ?? [];

    return {
      done: items.filter((item) => item.status !== "todo").length,
      id,
      title: displayName,
      total: items.length,
    };
  });
}

/**
 * One person who accepted what the company sees. Anyone else, another company's people included, is
 * answered like someone who doesn't exist.
 */
export async function getBrandPerson({
  organizationId,
  personId,
}: {
  organizationId?: string;
  personId: string;
}): Promise<BrandRefusal | { person: BrandPersonDetail; status: "ready" }> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const row =
    reader.subscribed && isUuid(personId)
      ? await prisma.brandPerson.findFirst({
          include: { user: { select: { email: true, image: true, name: true, username: true } } },
          where: {
            ...namedPeople({ organizationId: reader.organizationId, view: "everyone" }),
            userId: personId,
          },
        })
      : null;

  if (!row?.consentedAt) {
    return { status: "notFound" };
  }

  const own = { organizationId: reader.organizationId, userId: row.userId };

  const [asked, learning, lessons] = await Promise.all([
    prisma.onboardingDraft.findFirst({
      orderBy: { createdAt: "desc" },
      select: { prompt: true },
      where: { ...own, prompt: { not: "" } },
    }),
    listLearning(own),
    countFinishedLessons({ organizationId: own.organizationId, userIds: [own.userId] }),
  ]);

  return {
    person: {
      ...row.user,
      id: row.userId,
      joinedAt: row.consentedAt.toISOString(),
      learning,
      lessons: lessons.get(row.userId) ?? 0,
      wants: asked?.prompt ?? null,
    },
    status: "ready",
  };
}
