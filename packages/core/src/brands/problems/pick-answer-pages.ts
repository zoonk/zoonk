import "server-only";
import { pickCompanyPages } from "@zoonk/ai/tasks/brands/pick-company-pages";
import { and, countRows, or, prisma } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { decodeRouteParam } from "../../navigation/decode-route-param";
import { DOCUMENT_USES } from "../documents/contract";
import { readAsked } from "./_utils/asked";
import { MAX_PICKED_PAGES, listCompanyPageNames } from "./_utils/company-sources";
import { type AnswerCourse } from "./answer-course";
import { type AnswerTarget } from "./brand-request-contract";
import { findAnsweringCompany } from "./company-pages";

/** A site stops being read after ten minutes, plus its turn to start. */
const LONGEST_READING_MS = 12 * MS_PER_MINUTE;
/** A posting says what the job needs near its top. */
const MAX_POSTING_CHARACTERS = 4000;

async function readPosting(target: AnswerTarget): Promise<string | null> {
  const opening =
    target.kind === "opening"
      ? await prisma.orm.public.BrandOpening.where({ id: target.id })
          .select("id")
          .include("source", (source) => source.select("extractedText"))
          .first()
      : null;

  return opening?.source?.extractedText?.slice(0, MAX_POSTING_CHARACTERS) ?? null;
}

function toAddress(url: string | null): string | null {
  return url && URL.canParse(url) ? decodeRouteParam(new URL(url).pathname) : null;
}

/**
 * Internal workflow bridge: picks what an answer is written from, once, before anything of it is
 * written. A help center has more pages than its writers can read, and only their names say which
 * matter. The names it reads are of the pages the course may read, so a team's never reach a
 * customer's answer. A company with few pages needs no picking, and its files are always read.
 */
export async function pickAnswerPages({
  analytics,
  course: { chapterId, courseId },
  target,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  course: AnswerCourse;
  target: AnswerTarget;
  workflowRunId: string;
}): Promise<void> {
  const [asked, reading, picked] = await Promise.all([
    readAsked(target),
    findAnsweringCompany(courseId),
    countRows(prisma.orm.public.ChapterSource.where({ chapterId })),
  ]);

  const pages = asked && reading && picked === 0 ? await listCompanyPageNames(reading) : [];

  if (!asked || pages.length <= MAX_PICKED_PAGES) {
    return;
  }

  const { need } = asked;
  const about = [need.title, need.summary, await readPosting(target)];

  const { data } = await pickCompanyPages({
    analytics: toContentAnalytics({ analytics, scope: asked, workflowRunId }),
    limit: MAX_PICKED_PAGES,
    need: [...new Set(about)].filter(Boolean).join("\n"),
    pages: pages.map(({ title, url }) => ({ address: toAddress(url), title })),
  });

  await prisma.orm.public.ChapterSource.createAndCount(
    data.pages.flatMap((number, position) => {
      const page = pages[number - 1];
      return page ? [{ chapterId, position, sourceId: page.id }] : [];
    }),
    { onConflict: "skip" },
  );
}

/**
 * Internal workflow bridge: documents just added that a course reads, and that are still being read.
 * One added longer ago than any reading takes has stopped, and nothing waits for it.
 */
export async function countUnreadDocuments(courseId: string): Promise<number> {
  const reading = await findAnsweringCompany(courseId);

  return reading
    ? countRows(
        prisma.orm.public.BrandDocument.where({
          archivedAt: null,
          organizationId: reading.organizationId,
          readAt: null,
        }).where((document) =>
          and(
            document.createdAt.gt(new Date(Date.now() - LONGEST_READING_MS)),
            document.state.in(["owed", "reading"]),
            or(
              ...reading.uses.map((use) =>
                and(
                  document.audience.eq(DOCUMENT_USES[use].audience),
                  document.topic.eq(DOCUMENT_USES[use].topic),
                ),
              ),
            ),
          ),
        ),
      )
    : 0;
}
