import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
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
  db = prisma,
  goal,
  graph,
}: Follower & { db?: TransactionClient }) {
  const ids = followedCourseIds({ goal, graph });

  if (ids.length === 0) {
    return [];
  }

  const courses = await db.course.findMany({
    orderBy: { id: "asc" },
    select: {
      audience: true,
      courseChapters: {
        orderBy: [{ level: "asc" }, { position: "asc" }],
        select: {
          chapter: {
            select: {
              homeCourseId: true,
              id: true,
              identityKey: true,
              lessons: {
                select: { lessonId: true },
                take: 1,
                where: { lesson: { setAsideAt: null, visibility: "public" } },
              },
              outlineStatus: true,
              title: true,
            },
          },
        },
        where: { chapter: { visibility: "public" } },
      },
      id: true,
      isPinned: true,
      product: {
        select: {
          releases: { select: { id: true, name: true, releasedAt: true, releasedMonthOnly: true } },
        },
      },
      productReleaseId: true,
    },
    where: {
      id: { in: ids },
      productId: { not: null },
      productReleaseId: { not: null },
      userId: null,
      visibility: "public",
    },
  });

  return courses.flatMap((course) => {
    const releases = course.product?.releases ?? [];
    const taught = releases.find((release) => release.id === course.productReleaseId);

    if (!taught) {
      return [];
    }

    const release = { isPinned: course.isPinned, name: taught.name };

    const available = new Map(
      releases
        .filter((candidate) => !course.isPinned && !isNewer(candidate, taught))
        .map((candidate) => [
          whatsNewKey({ audience: course.audience, releaseId: candidate.id }),
          candidate,
        ]),
    );

    const chapters = course.courseChapters
      .flatMap(({ chapter }, index) => {
        const version = available.get(chapter.identityKey);

        if (
          !version ||
          chapter.homeCourseId !== course.id ||
          chapter.outlineStatus !== "completed" ||
          chapter.lessons.length === 0
        ) {
          return [];
        }

        return [
          {
            chapterId: chapter.id,
            courseId: course.id,
            position: index + 1,
            title: chapter.title,
            version,
          },
        ];
      })
      .toSorted((a, b) => (isNewer(a.version, b.version) ? -1 : 1));

    return [{ chapters, courseId: course.id, release }];
  });
}

export async function findReleaseChapter({
  chapterId,
  ...follower
}: Follower & { chapterId: string; db?: TransactionClient }) {
  const courses = await loadLearnerReleases(follower);

  return courses
    .flatMap((course) => course.chapters)
    .find((chapter) => chapter.chapterId === chapterId);
}
