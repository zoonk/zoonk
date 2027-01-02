import "server-only";
import { pickCompanyPages } from "@zoonk/ai/tasks/brands/pick-company-pages";
import { db, eq, matching, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { decodeRouteParam } from "../../navigation/decode-route-param";
import { DOCUMENT_USES } from "../documents/contract";
import { MAX_PICKED_PAGES, listCompanyPageNames } from "./_utils/company-sources";
import { readBrief } from "./_utils/course-brief";
import { findCourseReading } from "./company-pages";
import { type CourseTarget } from "./course-target";
import { type WrittenCourse } from "./written-course";

/** A site stops being read after ten minutes, plus its turn to start. */
const LONGEST_READING_MS = 12 * MS_PER_MINUTE;
/** A posting says what the job needs near its top. */
const MAX_POSTING_CHARACTERS = 4000;

async function readPosting(target: CourseTarget): Promise<string | null> {
  const opening =
    target.kind === "opening"
      ? await db.query.brandOpenings.findFirst({
          columns: {},
          where: { id: target.id },
          with: { source: { columns: { extractedText: true } } },
        })
      : null;

  return opening?.source?.extractedText?.slice(0, MAX_POSTING_CHARACTERS) ?? null;
}

function toAddress(url: string | null): string | null {
  return url && URL.canParse(url) ? decodeRouteParam(new URL(url).pathname) : null;
}

/**
 * Internal workflow bridge: picks what a course is written from, once, before anything of it is
 * written. A help center has more pages than its writers can read, and only their names say which
 * matter. The names it reads are of the pages the course may read, so a team's never reach a
 * job's. A company with few pages needs no picking, and its files are always read. A course of Teams
 * reads what somebody picked, and nothing picks for it here.
 */
export async function pickPages({
  analytics,
  course: { chapterId, courseId },
  target,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  course: WrittenCourse;
  target: CourseTarget;
  workflowRunId: string;
}): Promise<void> {
  const [brief, reading, picked] = await Promise.all([
    readBrief(target),
    findCourseReading(courseId),
    db.$count(tables.chapterSources, eq(tables.chapterSources.chapterId, chapterId)),
  ]);

  const isPicked = picked > 0 || reading?.pickedOnly;
  const pages = brief && reading && !isPicked ? await listCompanyPageNames(reading) : [];

  if (!brief || pages.length <= MAX_PICKED_PAGES) {
    return;
  }

  const { need } = brief;
  const about = [need.title, need.summary, await readPosting(target)];

  const { data } = await pickCompanyPages({
    analytics: toContentAnalytics({
      analytics,
      scope: { ownerId: null, teamId: brief.teamId },
      workflowRunId,
    }),
    limit: MAX_PICKED_PAGES,
    need: [...new Set(about)].filter(Boolean).join("\n"),
    pages: pages.map(({ title, url }) => ({ address: toAddress(url), title })),
  });

  const rows = data.pages.flatMap((number, position) => {
    const page = pages[number - 1];
    return page ? [{ chapterId, position, sourceId: page.id }] : [];
  });

  if (rows.length > 0) {
    await db.insert(tables.chapterSources).values(rows).onConflictDoNothing();
  }
}

/**
 * Internal workflow bridge: documents just added that a course reads, and that are still being read.
 * One added longer ago than any reading takes has stopped, and nothing waits for it.
 */
export async function countUnreadDocuments(courseId: string): Promise<number> {
  const reading = await findCourseReading(courseId);

  return reading
    ? db.$count(
        tables.brandDocuments,
        matching.brandDocuments({
          OR: reading.uses.map((use) => DOCUMENT_USES[use]),
          archivedAt: { isNull: true },
          createdAt: { gt: new Date(Date.now() - LONGEST_READING_MS) },
          organizationId: reading.organizationId,
          readAt: { isNull: true },
          state: { in: ["owed", "reading"] },
        }),
      )
    : 0;
}
