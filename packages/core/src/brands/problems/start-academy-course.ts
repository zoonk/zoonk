import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage } from "../../entitlements/contract";
import { getCourseGoalIds } from "../../goals/_utils/find-course-goal";
import { getLearnerSession } from "../../users/get-session";
import { LISTED_COURSE } from "../academy/listed-course";
import {
  type StartedCompanyPlan,
  findMissingConsent,
  startCompanyGoal,
} from "./_utils/company-start";
import { findOpenBrandSite } from "./_utils/open-brand-site";
import { ensureAnswerCourse } from "./answer-course";

export type StartAcademyCourseResult =
  | RefusedUsage
  | StartedCompanyPlan
  | { brandSlug: string; status: "consentNeeded" }
  | { status: "notFound" | "unauthorized" };

/** The course asked for, in the person's language when the page is in it too, or else as they read it. */
async function findCourse({
  courseId,
  language,
  languages,
  organizationId,
}: {
  courseId: string;
  language: string;
  languages: readonly string[];
  organizationId: string;
}) {
  const asked = await db.query.academyCourses.findFirst({
    where: { course: { organizationId }, courseId },
  });

  if (!asked) {
    return null;
  }

  const originalId = asked.originalId ?? asked.courseId;

  const editions = await db.query.academyCourses.findMany({
    where: {
      OR: [{ courseId }, { courseId: originalId, language }, { language, originalId }],
      course: { organizationId },
    },
    with: { course: { columns: { title: true } } },
  });

  const theirs = languages.includes(language)
    ? editions.find((edition) => edition.language === language)
    : null;

  return theirs ?? editions.find((edition) => edition.courseId === courseId) ?? null;
}

/** One the company took off its page starts nothing new, and opens for whoever has a plan on it. */
async function canOpen({
  courseId,
  organizationId,
  userId,
}: {
  courseId: string;
  organizationId: string;
  userId: string;
}): Promise<boolean> {
  const [listed, goals] = await Promise.all([
    db.$count(tables.academyCourses, matching.academyCourses({ ...LISTED_COURSE, courseId })),
    getCourseGoalIds(db, { organizationId, userId }),
  ]);

  return listed > 0 || goals.has(courseId);
}

/**
 * Starts a course on a company's page: the lessons it promises there, in that order. Everyone who
 * starts it gets the same ones, which may still be being named.
 */
export async function startAcademyCourse({
  agreed = false,
  brandSlug,
  courseId,
  language,
  timeZone,
}: {
  /** They accept what the company sees. */
  agreed?: boolean;
  brandSlug: string;
  courseId: string;
  language: string;
  timeZone?: string;
}): Promise<StartAcademyCourseResult> {
  const [session, viewer] = await Promise.all([getLearnerSession(), getEntitlementViewer()]);

  if (!session || !viewer) {
    return { status: "unauthorized" };
  }

  const site = await findOpenBrandSite({ brandSlug, session });

  if (!site) {
    return { status: "notFound" };
  }

  const { languages, organizationId } = site;

  const found = await findCourse({ courseId, language, languages, organizationId });

  if (
    !found ||
    !(await canOpen({ courseId: found.courseId, organizationId, userId: session.user.id }))
  ) {
    return { status: "notFound" };
  }

  const missingConsent = await findMissingConsent({ agreed, organizationId, session });

  if (missingConsent) {
    return { brandSlug: missingConsent, status: "consentNeeded" };
  }

  const course = await ensureAnswerCourse({ id: found.courseId, kind: "academy" });

  if (!course) {
    return { status: "notFound" };
  }

  const { title } = found.course;

  return startCompanyGoal({
    course,
    draft: { language: found.language, prompt: title, title },
    organizationId,
    session,
    timeZone: timeZone ?? "UTC",
    viewer,
  });
}
