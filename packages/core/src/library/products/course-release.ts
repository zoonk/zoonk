import "server-only";
import { type Filter, db, jsonAt } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { logWarning } from "@zoonk/utils/logger";
import { findFullCompanies } from "../../brands/billing/full-bills";
import { findReleaseDecisions } from "../../brands/changes/release-decisions";
import { refreshWebSource } from "../sources/web-sources";
import { type DatedRelease, isNewer, isReleased, pickCurrentRelease } from "./current-release";

/**
 * The release a course teaching `fromId` moves to next: the oldest one out after it, so each
 * release's notes are compared in turn, or null when the course already teaches the current one.
 */
function pickNextRelease<TRelease extends DatedRelease>({
  fromId,
  now,
  releases,
}: {
  fromId: string | null;
  now: Date;
  releases: readonly TRelease[];
}): TRelease | null {
  const current = pickCurrentRelease({ now, releases });
  const from = releases.find((release) => release.id === fromId);

  if (!current || current.id === fromId) {
    return null;
  }

  if (!from?.releasedAt) {
    return current;
  }

  if (isNewer(from, current)) {
    return null;
  }

  return releases
    .filter((release) => isReleased({ now, release }) && isNewer(release, from))
    .reduce((oldest, release) => (isNewer(oldest, release) ? release : oldest), current);
}

/** Active goals whose plan studies the course: as their own course, or a graph skill mapped to it. */
export function courseFollowersFilter(courseId: string) {
  return {
    OR: [
      { primaryCourseId: courseId },
      {
        plan: { RAW: (row) => jsonAt(row.graph, ["skills"]).contains([{ courseIds: [courseId] }]) },
      },
    ],
    status: "active",
  } satisfies Filter<"goals">;
}

async function hasFollower(courseId: string): Promise<boolean> {
  const goal = await db.query.goals.findFirst({
    columns: { id: true },
    where: courseFollowersFilter(courseId),
  });

  return goal !== undefined;
}

function loadMainCourses(where: { id?: string | { in: string[] }; productId?: string }) {
  return db.query.courses.findMany({
    columns: { id: true, isPinned: true, organizationId: true, productReleaseId: true },
    where: {
      archivedAt: { isNull: true },
      isPinned: false,
      product: { archivedAt: { isNull: true } },
      userId: { isNull: true },
      visibility: "public",
      ...where,
    },
    with: {
      product: {
        columns: { docsSourceId: true, releasesSourceId: true },
        with: {
          releases: {
            columns: { id: true, releasedAt: true, releasedMonthOnly: true, sourceId: true },
          },
        },
      },
    },
  });
}

type MainCourse = Awaited<ReturnType<typeof loadMainCourses>>[number];

function findNextRelease({ course, now }: { course: MainCourse; now: Date }) {
  return course.product
    ? pickNextRelease({ fromId: course.productReleaseId, now, releases: course.product.releases })
    : null;
}

/**
 * Internal workflow bridge for the release check, the daily sweep and a new goal's courses: the
 * main courses, of one product or among `courseIds`, that don't teach their product's current
 * release yet and that a learner follows. One whose company's limit is full waits for room.
 */
export async function listCoursesBehind({
  courseIds,
  now = new Date(),
  productId,
}: { courseIds?: string[]; now?: Date; productId?: string } = {}): Promise<string[]> {
  const courses = await loadMainCourses({
    ...(courseIds ? { id: { in: courseIds } } : {}),
    ...(productId ? { productId } : {}),
  });

  const outdated = courses.filter((course) => findNextRelease({ course, now }));
  const full = await findFullCompanies(outdated.flatMap((course) => course.organizationId ?? []));
  const behind = outdated.filter((course) => !full.has(course.organizationId ?? ""));

  const followed = await Promise.all(
    behind.map(async (course) => ((await hasFollower(course.id)) ? [course.id] : [])),
  );

  return followed.flat();
}

/**
 * A flagged lesson's rewrite starts right away and takes minutes, so a flag open for days marks a
 * rewrite that failed; the next release doesn't wait on it.
 */
const REWRITE_DAYS = 2;

async function hasOpenFlags({ courseId, now }: { courseId: string; now: Date }): Promise<boolean> {
  const flag = await db.query.contentReviewFlags.findFirst({
    columns: { id: true },
    where: {
      createdAt: { gt: new Date(now.getTime() - REWRITE_DAYS * MS_PER_DAY) },
      lesson: { homeChapter: { homeCourseId: courseId } },
      status: "open",
    },
  });

  return flag !== undefined;
}

export type CourseReleaseState =
  | { status: "awaitingApproval" | "current" | "notMain" | "unfollowed" | "rewriting" }
  /** The company approved it, in this batch, and its run hasn't moved the course yet. */
  | { batchId: string; status: "approved" }
  | {
      /** The subscribed company that decides before anything in its course is written again. */
      asks: string | null;
      fromReleaseId: string | null;
      pageSourceIds: string[];
      status: "behind";
      toReleaseId: string;
    };

/**
 * Internal workflow bridge. A main course moves one release at a time, and only once the lessons
 * its last move flagged are rewritten, so a rewrite for one release never resolves the next one's flag.
 */
export async function loadCourseRelease({
  courseId,
  now = new Date(),
}: {
  courseId: string;
  now?: Date;
}): Promise<CourseReleaseState> {
  const [course] = await loadMainCourses({ id: courseId });

  if (!course?.product) {
    return { status: "notMain" };
  }

  const { organizationId, product } = course;
  const decisions = await findReleaseDecisions({ courseId, organizationId });

  const releases = product.releases.filter((release) => !decisions?.declined.has(release.id));
  const next = findNextRelease({ course: { ...course, product: { ...product, releases } }, now });

  if (!next) {
    return { status: "current" };
  }

  if (!(await hasFollower(course.id))) {
    return { status: "unfollowed" };
  }

  if (await hasOpenFlags({ courseId: course.id, now })) {
    return { status: "rewriting" };
  }

  const batchId = decisions?.approved.get(next.id);

  if (batchId) {
    return { batchId, status: "approved" };
  }

  if (decisions?.waiting.has(next.id)) {
    return { status: "awaitingApproval" };
  }

  const pageId = next.sourceId ?? product.releasesSourceId;
  const docsId = product.docsSourceId;

  return {
    asks: decisions ? organizationId : null,
    fromReleaseId: course.productReleaseId,
    pageSourceIds: [...new Set([pageId, docsId].filter((id) => id !== null))],
    status: "behind",
    toReleaseId: next.id,
  };
}

/** The stored text stays good when a page doesn't answer, so a failed fetch doesn't stop the update. */
export async function refreshReleasePages(sourceIds: readonly string[]): Promise<void> {
  await Promise.all(
    sourceIds.map((sourceId) =>
      refreshWebSource(sourceId).catch((error: unknown) => {
        logWarning("A release page didn't refresh; its stored text is kept", error);
      }),
    ),
  );
}
