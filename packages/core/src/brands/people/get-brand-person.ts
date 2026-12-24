import "server-only";
import { and, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { countFinishedLessons } from "./_utils/finished-lessons";
import { namedPeople, sharedRequests, toSharedAccount } from "./_utils/named-people";
import { type PersonLearning, listLearning } from "./_utils/person-learning";

export type { PersonLearning } from "./_utils/person-learning";

export type BrandPersonDetail = {
  email: string;
  /** They only follow the company, so it sees nothing they learn. */
  followsOnly: boolean;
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

/**
 * One person who accepted what the company sees; a follower's name and email are all of it. Anyone else, another company's people included, is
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
      ? await prisma.orm.public.BrandPerson.where(
          namedPeople({ organizationId: reader.organizationId, view: "everyone" }),
        )
          .where({ userId: personId })
          .include("user", (user) => user.select("email", "image", "name", "username"))
          .first()
      : null;

  const since = row && (row.consentedAt ?? row.followAgreedAt);

  if (!row || !since) {
    return { status: "notFound" };
  }

  const { organizationId: company, userId } = row;

  const [asked, learning, lessons] = await Promise.all([
    prisma.orm.public.OnboardingDraft.where(sharedRequests(company))
      .where((draft) => and(draft.prompt.neq(""), draft.userId.eq(userId)))
      .orderBy((onboardingDraft) => onboardingDraft.createdAt.desc())
      .select("prompt")
      .first(),
    listLearning({ organizationId: company, userId }),
    countFinishedLessons({ organizationId: company, userIds: [userId] }),
  ]);

  return {
    person: {
      ...toSharedAccount(row),
      followsOnly: row.consentedAt === null,
      id: userId,
      joinedAt: since.toISOString(),
      learning,
      lessons: lessons.get(userId) ?? 0,
      wants: asked?.prompt ?? null,
    },
    status: "ready",
  };
}
