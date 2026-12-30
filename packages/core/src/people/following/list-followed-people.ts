import "server-only";
import { db } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import { cacheTag } from "next/cache";
import { getFollowedPeopleCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { readListedPeople } from "../public/_utils/listed-people";
import { findHiddenIds } from "../safety/hidden-people";
import { type FollowedPerson, type PersonNews } from "./contract";

export type FollowedPeople =
  | { people: FollowedPerson[]; status: "ready" }
  | { status: "unauthorized" };

const MAX_FOLLOWED = 200;

type DatedNews = PersonNews & { userId: string };

const NOT_A_TEST = { courseLevel: null, level: null, targetLanguage: null };

/** What each of them added that others see: something made, a job they have now, a test they show. */
async function findNews(userIds: string[]): Promise<DatedNews[]> {
  const shown = { isShown: true, userId: { in: userIds } };

  const [projects, roles, skills] = await Promise.all([
    db.query.projects.findMany({
      columns: { createdAt: true, id: true, title: true, userId: true },
      where: shown,
    }),
    db.query.profileRoles.findMany({
      columns: { createdAt: true, id: true, title: true, userId: true },
      where: { ...shown, isCurrent: true, kind: "work" },
    }),
    db.query.profileSkills.findMany({
      columns: { id: true, userId: true },
      where: { ...shown, certificate: { testedAt: { isNotNull: true } }, showsTest: true },
      with: {
        certificate: {
          columns: {
            courseLevel: true,
            level: true,
            targetLanguage: true,
            testedAt: true,
            title: true,
          },
        },
      },
    }),
  ]);

  return [
    ...projects.map(({ createdAt, ...project }) => ({
      ...project,
      ...NOT_A_TEST,
      addedAt: createdAt.toISOString(),
      kind: "project" as const,
    })),
    ...roles.map(({ createdAt, ...role }) => ({
      ...role,
      ...NOT_A_TEST,
      addedAt: createdAt.toISOString(),
      kind: "role" as const,
    })),
    ...skills.flatMap(({ certificate, id, userId }) =>
      certificate?.testedAt
        ? [
            {
              addedAt: certificate.testedAt.toISOString(),
              courseLevel: certificate.courseLevel,
              id,
              kind: "test" as const,
              level: isCefrLevel(certificate.level) ? certificate.level : null,
              targetLanguage: certificate.targetLanguage,
              title: certificate.title,
              userId,
            },
          ]
        : [],
    ),
  ];
}

function toNewest(news: readonly DatedNews[]): Map<string, PersonNews> {
  const oldestFirst = news.toSorted((one, other) => one.addedAt.localeCompare(other.addedAt));
  return new Map(oldestFirst.map(({ userId, ...item }) => [userId, item]));
}

/** The people someone follows whose page is public now, the newest news first. */
export async function listFollowedPeople(): Promise<FollowedPeople> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const readerId = session.user.id;
  cacheTag(getFollowedPeopleCacheTag(readerId));

  const [follows, hidden] = await Promise.all([
    db.query.follows.findMany({
      columns: { followedAt: true, personId: true, seenAt: true },
      where: { personId: { isNotNull: true }, userId: readerId },
    }),
    findHiddenIds(readerId),
  ]);

  const ties = new Map(follows.map((follow) => [follow.personId, follow]));

  const ids = follows.flatMap(({ personId }) =>
    personId && !hidden.has(personId) ? personId : [],
  );

  if (ids.length === 0) {
    return { people: [], status: "ready" };
  }

  const people = await readListedPeople({ limit: MAX_FOLLOWED, where: { id: { in: ids } } });
  const listed = people.map(({ userId }) => userId);
  const newest = toNewest(listed.length > 0 ? await findNews(listed) : []);

  const followed = people.map(({ summary, userId }) => {
    const tie = ties.get(userId);
    const news = newest.get(userId) ?? null;
    const since = Math.max(tie?.followedAt.getTime() ?? 0, tie?.seenAt?.getTime() ?? 0);

    return { ...summary, isNew: news !== null && Date.parse(news.addedAt) > since, news };
  });

  return {
    people: followed.toSorted((one, other) =>
      (other.news?.addedAt ?? "").localeCompare(one.news?.addedAt ?? ""),
    ),
    status: "ready",
  };
}
