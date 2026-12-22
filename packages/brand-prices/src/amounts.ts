/** What a company pays for its page, in US cents. */
export const BRAND_PRICES = {
  finishedLesson: 10,
  month: 4900,
  /** An estimate of the AI one new lesson uses, for people deciding. A bill holds the real amount. */
  newLessonAi: 50,
} as const;

/** What a month would cost, in US cents. */
export function estimateBrandMonth({
  finishedLessons,
  newLessons,
}: {
  finishedLessons: number;
  newLessons: number;
}) {
  const ai = newLessons * BRAND_PRICES.newLessonAi;
  const lessons = finishedLessons * BRAND_PRICES.finishedLesson;

  return { ai, lessons, page: BRAND_PRICES.month, total: BRAND_PRICES.month + lessons + ai };
}
