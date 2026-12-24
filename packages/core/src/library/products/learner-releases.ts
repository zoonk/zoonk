import "server-only";
import { type Goal, type TransactionClient, and, or, prisma, related } from "@zoonk/db";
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
  db = prisma,
  goal,
  graph,
}: Follower & { chapterId?: string; db?: TransactionClient }) {
  const ids = followedCourseIds({ goal, graph });

  if (ids.length === 0) {
    return [];
  }

  const courses = await db.orm.public.Course.where((row) =>
    and(
      row.id.in(ids),
      row.productId.isNotNull(),
      row.productReleaseId.isNotNull(),
      row.userId.isNull(),
      row.visibility.eq("public"),
    ),
  )
    .orderBy((row) => row.id.asc())
    .select("audience", "id", "isPinned", "productReleaseId")
    .include("product", (product) =>
      product
        .select("id")
        .include("releases", (releases) =>
          releases.select("id", "name", "releasedAt", "releasedMonthOnly"),
        ),
    )
    .all();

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
    keys.length > 0 ? [{ courseId, keys }] : [],
  );

  const placements =
    eligible.length === 0
      ? []
      : await db.orm.public.CourseChapter.where((placement) =>
          and(
            or(
              ...eligible.map(({ courseId, keys }) =>
                and(
                  placement.courseId.eq(courseId),
                  placement.chapter.some((chapter) =>
                    and(chapter.homeCourseId.eq(courseId), chapter.identityKey.in(keys)),
                  ),
                ),
              ),
            ),
            placement.chapter.some((chapter) =>
              and(
                chapter.lessons.some((placed) =>
                  placed.lesson.some({ setAsideAt: null, visibility: "public" }),
                ),
                chapter.outlineStatus.eq("completed"),
                chapter.visibility.eq("public"),
              ),
            ),
            ...(chapterId ? [placement.chapterId.eq(chapterId)] : []),
          ),
        )
          .select("chapterId", "courseId", "position")
          .include("chapter", (chapter) => chapter.select("identityKey", "title"))
          .all();

  return followed.map(({ courseId, release, keys }) => {
    const byKey = new Map(
      placements
        .filter((row) => row.courseId === courseId)
        .map((row) => {
          const { identityKey, title } = related(row.chapter);
          return [identityKey, { ...row, title }];
        }),
    );

    const chapters = keys.flatMap((key) => {
      const row = byKey.get(key);

      return row
        ? [{ chapterId: row.chapterId, courseId, position: row.position + 1, title: row.title }]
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
