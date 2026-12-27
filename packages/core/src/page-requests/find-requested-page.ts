import "server-only";
import { db } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { normalizeString } from "@zoonk/utils/string";
import { findCourseByTitle } from "../library/identity/kinds/course-identity";
import { findNamedLanguage } from "./_utils/named-language";
import { type RequestedPage, readRequestedPage } from "./_utils/page-course";
import { type PageRequestInput } from "./page-request-contract";

async function findExamPageId({ country, language, name }: PageRequestInput) {
  const page = await db.query.courses.findFirst({
    columns: { id: true },
    where: {
      examBlueprint: { country: { in: [ANY_COUNTRY, ...(country ? [country] : [])] } },
      format: "exam",
      language,
      normalizedTitle: normalizeString(name),
    },
  });

  return page?.id;
}

async function findCourseId({ country, language, name }: PageRequestInput) {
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

/** Internal: a page by the same name, found without a model, so asking for it again costs nothing. */
export async function findRequestedPage(input: PageRequestInput): Promise<RequestedPage | null> {
  const courseId =
    (await findEarlierRequest(input)) ??
    (input.kind === "exam" ? await findExamPageId(input) : await findCourseId(input));

  return courseId ? readRequestedPage(courseId) : null;
}
