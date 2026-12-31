import { ORIGIN_PARAM } from "../lessons/lesson-origin";

const EXAM_ORIGIN = "exam";

export const MOCK_ENTRY_HREFS = {
  choose: "/mock/new",
  mock: (id: string) => `/mock/${id}`,
} as const;

/** From the exam's page, which the mocks then lead back to. */
export const EXAM_MOCK_HREFS = {
  ...MOCK_ENTRY_HREFS,
  choose: `${MOCK_ENTRY_HREFS.choose}?${ORIGIN_PARAM}=${EXAM_ORIGIN}`,
} as const;

export function isFromExam(query: Pick<URLSearchParams, "get">): boolean {
  return query.get(ORIGIN_PARAM) === EXAM_ORIGIN;
}
