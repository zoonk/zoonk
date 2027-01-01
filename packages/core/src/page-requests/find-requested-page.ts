import "server-only";
import { db } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { normalizeString } from "@zoonk/utils/string";
import { readNoticeUrl } from "../library/exams/exam-identity";
import { listExamReadings } from "../library/exams/find-exam-job";
import { findCourseByTitle } from "../library/identity/kinds/course-identity";
import { findNamedInstrument } from "./_utils/named-instrument";
import { findNamedLanguage } from "./_utils/named-language";
import { type RequestedPage, readRequestedPage } from "./_utils/page-course";
import { type PageRequestInput } from "./page-request-contract";

async function findExamPageId({ country, language, name }: PageRequestInput) {
  const page = await db.query.courses.findFirst({
    columns: { id: true },
    where: {
      exam: { country: { in: [ANY_COUNTRY, ...(country ? [country] : [])] } },
      format: "exam",
      language,
      normalizedTitle: normalizeString(name),
    },
  });

  return page?.id;
}

function findInstrumentCourse({ instrument, language }: { instrument: string; language: string }) {
  return db.query.courses.findFirst({ columns: { id: true }, where: { instrument, language } });
}

async function findCourseId({ country, language, name }: PageRequestInput) {
  const instrument = findNamedInstrument({ language, name });

  if (instrument) {
    return findInstrumentCourse({ instrument, language }).then((course) => course?.id);
  }

  const targetLanguage = findNamedLanguage({ language, name });

  const course = targetLanguage
    ? await db.query.courses.findFirst({
        columns: { id: true },
        where: {
          format: "language",
          language,
          listedAsId: { isNull: true },
          targetLanguage,
          visibility: "public",
        },
      })
    : await findCourseByTitle({
        audience: null,
        country,
        format: "core",
        language,
        ownerId: null,
        targetLanguage: null,
        title: name,
      });

  return course?.id;
}

async function findEarlierRequest({ country, kind, language, name }: PageRequestInput) {
  const request = await db.query.pageRequests.findFirst({
    columns: { courseId: true },
    where: {
      country: country ?? { isNull: true },
      kind,
      language,
      normalizedName: normalizeString(name),
    },
  });

  return request?.courseId;
}

/**
 * Internal: staff bring a notice none of the exam's was read from, such as a new edition's, so the
 * page they'd get back is out of date.
 */
export async function bringsNewNotice({
  input: { noticeUrl },
  page,
}: {
  input: PageRequestInput;
  page: RequestedPage;
}): Promise<boolean> {
  if (!noticeUrl) {
    return false;
  }

  const [course, read] = await Promise.all([
    db.query.courses.findFirst({ columns: { examId: true }, where: { id: page.id } }),
    db.query.pageRequests.findFirst({
      columns: { id: true },
      where: { courseId: page.id, noticeUrl, state: "ready" },
    }),
  ]);

  if (read || !course?.examId) {
    return false;
  }

  const readings = await listExamReadings({ examId: course.examId, languages: [page.language] });

  return readings.every((reading) => readNoticeUrl(reading) !== noticeUrl);
}

/** Internal: a page by the same name, found without a model, so asking for it again costs nothing. */
export async function findRequestedPage(input: PageRequestInput): Promise<RequestedPage | null> {
  const courseId =
    (await findEarlierRequest(input)) ??
    (input.kind === "exam" ? await findExamPageId(input) : await findCourseId(input));

  return courseId ? readRequestedPage(courseId) : null;
}
