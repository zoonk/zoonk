import "server-only";
import { type Goal, type TransactionClient, db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type PlanGraph } from "../../plans/path/plan-state";
import { isNewer } from "./current-release";
import { whatsNewKey } from "./whats-new-key";

type Follower = { goal: Pick<Goal, "primaryCourseId">; graph: PlanGraph };

export function followedCourseIds({ goal, graph }: Follower) {
  const ids = [
    goal.primaryCourseId,
    graph.courseOutline?.courseId,
    ...graph.skills.flatMap((skill) => skill.courseIds ?? []),
  ].filter((id) => isUuid(id));

  return [...new Set(ids)];
}

export async function loadLearnerReleases({
  chapterId,
  db: client = db,
  goal,
  graph,
}: Follower & { chapterId?: string; db?: TransactionClient }) {
  const ids = followedCourseIds({ goal, graph });

  if (ids.length === 0) {
    return [];
  }

  const courses = await client.query.courses.findMany({
    columns: { audience: true, id: true, isPinned: true, productReleaseId: true },
    orderBy: { id: "asc" },
    where: {
      id: { in: [...ids] },
      productId: { isNotNull: true },
      productReleaseId: { isNotNull: true },
      userId: { isNull: true },
      visibility: "public",
    },
    with: {
      product: {
        columns: {},
        with: {
          releases: {
            columns: { id: true, name: true, releasedAt: true, releasedMonthOnly: true },
          },
        },
      },
    },
  });

  const followed = courses.flatMap((course) => {
    const releases = course.product?.releases ?? [];
    const taught = releases.find((release) => release.id === course.productReleaseId);

    if (!taught) {
      return [];
    }

    const release = { isPinned: course.isPinned, name: taught.name };

    const keys = course.isPinned
      ? []
      : releases
          .filter((candidate) => !isNewer(candidate, taught))
          .toSorted((a, b) => (isNewer(a, b) ? -1 : 1))
          .map(({ id }) => whatsNewKey({ audience: course.audience, releaseId: id }));

    return [{ courseId: course.id, keys, release }];
  });

  const eligible = followed.flatMap(({ courseId, keys }) =>
    keys.length > 0
      ? [{ chapter: { homeCourseId: courseId, identityKey: { in: keys } }, courseId }]
      : [],
  );

  const placements =
    eligible.length === 0
      ? []
      : await client.query.courseChapters.findMany({
          columns: { chapterId: true, courseId: true, position: true },
          where: {
            OR: eligible,
            chapter: {
              lessons: { lesson: { setAsideAt: { isNull: true }, visibility: "public" } },
              outlineStatus: "completed",
              visibility: "public",
            },
            ...(chapterId !== undefined && { chapterId }),
          },
          with: { chapter: { columns: { identityKey: true, title: true } } },
        });

  return followed.map(({ courseId, release, keys }) => {
    const byKey = new Map(
      placements
        .filter((row) => row.courseId === courseId)
        .map((row) => [row.chapter.identityKey, row]),
    );

    const chapters = keys.flatMap((key) => {
      const row = byKey.get(key);

      return row
        ? [
            {
              chapterId: row.chapterId,
              courseId,
              position: row.position + 1,
              title: row.chapter.title,
            },
          ]
        : [];
    });

    return { chapters, courseId, release };
  });
}

export async function findReleaseChapter({
  chapterId,
  ...follower
}: Follower & { chapterId: string; db?: TransactionClient }) {
  const courses = await loadLearnerReleases({ ...follower, chapterId });

  return courses.flatMap((course) => course.chapters).at(0);
}
