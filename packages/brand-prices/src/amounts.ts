/** What a company pays for its page, in US cents. */
export const BRAND_PRICES = {
  /** An estimate of the AI that drafts a lesson from a help page. */
  draftFromPageAi: 10,
  /** The same from a recording. */
  draftFromRecordingAi: 20,
  /** The same for a lesson in another language. */
  draftInLanguageAi: 1,
  finishedLesson: 10,
  month: 4900,
  /** An estimate of the AI one new lesson uses, for people deciding. A bill holds the real amount. */
  newLessonAi: 60,
  /** The same for a page's own few words in one more language. */
  newPageLanguageAi: 1,
  /** The same for one new picture, checked and sometimes drawn twice. */
  newPictureAi: 2,
  /** The same for one recording or icon. */
  newRecordingAi: 1,
} as const;

/** What a decision about money shows, so a passkey signs the prices it named. */
export type BrandAmounts = { finishedLesson: number; month: number; newLessonAi: number };

export function getBrandAmounts(): BrandAmounts {
  const { finishedLesson, month, newLessonAi } = BRAND_PRICES;
  return { finishedLesson, month, newLessonAi };
}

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
