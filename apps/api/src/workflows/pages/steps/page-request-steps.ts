import {
  type CourseContentWrite,
  collectCourseContentTags,
  revalidateCourseContent,
} from "@zoonk/core/cache/revalidate-course-content";
import { getExamCacheTag } from "@zoonk/core/cache/tags";
import { findOrCreateLanguageCourse } from "@zoonk/core/library/curriculum/find-or-create-goal-course";
import { publishInstrumentCourse } from "@zoonk/core/library/instruments/publish-instrument-course";
import { findNamedInstrument } from "@zoonk/core/page-requests/_utils/named-instrument";
import { findNamedLanguage } from "@zoonk/core/page-requests/_utils/named-language";
import {
  type RequestedPage,
  readRequestedPage,
} from "@zoonk/core/page-requests/_utils/page-course";
import { findOrCreateExamPage } from "@zoonk/core/page-requests/exam-page-row";
import {
  type ExamPageToOrder,
  listExamPagesToOrder,
  listExamTopicsToOrder,
} from "@zoonk/core/page-requests/exam-topics-to-order";
import { listExamsWithoutPage } from "@zoonk/core/page-requests/exams-without-page";
import { type PageOpening, readPageOpenings } from "@zoonk/core/page-requests/page-openings";
import {
  type StartedPageRequest,
  beginPageRequest,
  listOwedPageRequests,
  settlePageRequest,
} from "@zoonk/core/page-requests/page-request-runs";
import { publishPage } from "@zoonk/core/page-requests/publish-page";

type PageProvenance = Parameters<typeof findOrCreateLanguageCourse>[0]["provenance"];

/** Staff's words named the course, so no model did. */
function toStaffProvenance(runId: string): PageProvenance {
  return { generatedAt: new Date().toISOString(), model: "staff", promptVersion: "none", runId };
}

export async function beginPageRequestStep(
  input: Parameters<typeof beginPageRequest>[0],
): Promise<StartedPageRequest | null> {
  "use step";
  return beginPageRequest(input);
}

export async function settlePageRequestStep(input: Parameters<typeof settlePageRequest>[0]) {
  "use step";
  await settlePageRequest(input);
}

export async function listOwedPageRequestsStep(): Promise<string[]> {
  "use step";
  return listOwedPageRequests();
}

/** The course of the instrument staff named, which code writes whole; null for anything else. */
export async function findInstrumentPageStep({
  language,
  name,
}: {
  language: string;
  name: string;
}): Promise<string | null> {
  "use step";

  const instrument = findNamedInstrument({ language, name });
  const course = instrument && (await publishInstrumentCourse({ instrument, language }));

  return course ? course.courseId : null;
}

/** The one course of the language staff named; null when they named anything else. */
export async function findLanguagePageStep({
  language,
  name,
  runId,
}: {
  language: string;
  name: string;
  runId: string;
}): Promise<{ courseId: string; targetLanguage: string } | null> {
  "use step";

  const targetLanguage = findNamedLanguage({ language, name });

  if (!targetLanguage) {
    return null;
  }

  const course = await findOrCreateLanguageCourse({
    language,
    provenance: toStaffProvenance(runId),
    targetLanguage,
  });

  return { courseId: course.id, targetLanguage };
}

export async function getStaffProvenanceStep(runId: string): Promise<PageProvenance> {
  "use step";
  return toStaffProvenance(runId);
}

export async function readRequestedPageStep(courseId: string): Promise<RequestedPage | null> {
  "use step";
  return readRequestedPage(courseId);
}

export async function findOrCreateExamPageStep(
  input: Parameters<typeof findOrCreateExamPage>[0],
): Promise<string> {
  "use step";
  return findOrCreateExamPage(input);
}

export async function publishPageStep(courseId: string): Promise<void> {
  "use step";
  await publishPage(courseId);
}

export async function readPageOpeningsStep(courseId: string): Promise<PageOpening[]> {
  "use step";
  return readPageOpenings(courseId);
}

export async function listExamsWithoutPageStep(
  input?: Parameters<typeof listExamsWithoutPage>[0],
): ReturnType<typeof listExamsWithoutPage> {
  "use step";
  return listExamsWithoutPage(input);
}

export async function listExamTopicsToOrderStep(courseId: string): Promise<string[]> {
  "use step";
  return listExamTopicsToOrder(courseId);
}

export async function listExamPagesToOrderStep(): Promise<ExamPageToOrder[]> {
  "use step";
  return listExamPagesToOrder();
}

export async function expireExamPageStep(examId: string): Promise<CourseContentWrite<void>> {
  "use step";

  return collectCourseContentTags(async () => {
    revalidateCourseContent([getExamCacheTag(examId)]);
  });
}
