import { createHash } from "node:crypto";

export const COURSE_LIST_CACHE_TAG = "catalog-courses";
export const BRAND_LIST_CACHE_TAG = "brands";
/** What was written for official items: their lessons and their class plans. */
export const SCHOOL_LIBRARY_CACHE_TAG = "school-library";

export function getCourseCacheTag(courseId: string): string {
  return `course:${courseId}`;
}

/** Hash route values to stay within Next.js's 256-character cache-tag limit. */
export function getCourseRouteCacheTag(input: { brandSlug: string; courseSlug: string }): string {
  const hash = createHash("sha256")
    .update(JSON.stringify([input.brandSlug, input.courseSlug]))
    .digest("hex");

  return `course-route:${hash}`;
}

export function getCourseCurriculumCacheTag(courseId: string): string {
  return `course-curriculum:${courseId}`;
}

export function getLibraryChapterCacheTag(chapterId: string): string {
  return `library-chapter:${chapterId}`;
}

export function getLibraryLessonCacheTag(lessonId: string): string {
  return `library-lesson:${lessonId}`;
}

export function getMediaAssetCacheTag(assetId: string): string {
  return `media-asset:${assetId}`;
}

export function getUserProgressCacheTag(userId: string): string {
  return `user-progress:${userId}`;
}

export function getUserSessionCacheTag(userId: string): string {
  return `user-session:${userId}`;
}

export function getPasskeysCacheTag(userId: string): string {
  return `passkeys:${userId}`;
}

export function getUserSubscriptionCacheTag(userId: string): string {
  return `user-subscription:${userId}`;
}

export function getLearnerModelCacheTag(userId: string): string {
  return `learner-model:${userId}`;
}

/** Which readings of its notices the exam has; what each says has its own tag. */
export function getExamCacheTag(examId: string): string {
  return `exam:${examId}`;
}

export function getExamBlueprintCacheTag(blueprintId: string): string {
  return `exam-blueprint:${blueprintId}`;
}

export function getLearningProfileCacheTag(userId: string): string {
  return `learning-profile:${userId}`;
}

export function getStudyReminderCacheTag(userId: string): string {
  return `study-reminder:${userId}`;
}

export function getNewsletterCacheTag(userId: string): string {
  return `newsletter:${userId}`;
}

export function getAllowanceCacheTag(userId: string): string {
  return `allowance:${userId}`;
}

export function getMemoryCacheTag(userId: string): string {
  return `memory:${userId}`;
}

export function getBuddyConversationsCacheTag(userId: string, goalId: string): string {
  return `buddy-conversations:${userId}:${goalId}`;
}

export function getGoalsCacheTag(userId: string): string {
  return `goals:${userId}`;
}

export function getOnboardingDraftsCacheTag(userId: string): string {
  return `onboarding-drafts:${userId}`;
}

export function getInstrumentWaitlistCacheTag(userId: string): string {
  return `instrument-waitlist:${userId}`;
}

export function getCertificatesCacheTag(userId: string): string {
  return `certificates:${userId}`;
}

export function getSavedMindMapsCacheTag(userId: string): string {
  return `saved-mind-maps:${userId}`;
}

export function getSavedLessonsCacheTag(userId: string): string {
  return `saved-lessons:${userId}`;
}

export function getFollowedBrandsCacheTag(userId: string): string {
  return `followed-brands:${userId}`;
}

export function getSourceCacheTag(sourceId: string): string {
  return `source:${sourceId}`;
}

export function siteTag(organizationId: string): string {
  return `site:${organizationId}`;
}

export function isSiteTag(tag: string): boolean {
  return tag.startsWith("site:");
}

/** What only a company's team sees, in its dashboard. */
export function brandTeamTag(organizationId: string): string {
  return `brand-team:${organizationId}`;
}

/** What's read by a company's address, so a name nobody had yet is found once a page moves there. */
export function siteHostTag(hostname: string): string {
  return `site-host:${createHash("sha256").update(hostname).digest("hex")}`;
}

export function companyNameTag(slug: string): string {
  return siteHostTag(`${slug}.zoonk.app`);
}

/** What others see of someone, wherever they appear. */
export function getPersonCacheTag(userId: string): string {
  return `person:${userId}`;
}

/** Every public page there is, such as Main's sitemap lists. Whatever changes one takes it. */
export const PEOPLE_LIST_CACHE_TAG = "people";

/** The people a company's pages list, at the company, on a job or on a product. Someone new has no tag of their own there yet. */
export function getCompanyPeopleTag(organizationId: string): string {
  return `people-at:${organizationId}`;
}

/** What's read by a username, so one nobody published yet is found once somebody does. */
export function getPersonNameCacheTag(username: string): string {
  return `person-name:${username}`;
}

/** What's read by a person's own domain, so one nobody had yet opens their page once it's live. */
export function getPersonHostCacheTag(hostname: string): string {
  return `person-host:${createHash("sha256").update(hostname).digest("hex")}`;
}

export function getFollowedPeopleCacheTag(userId: string): string {
  return `followed-people:${userId}`;
}
