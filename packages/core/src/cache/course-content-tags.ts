import { z } from "zod";
import {
  BRAND_LIST_CACHE_TAG,
  COURSE_LIST_CACHE_TAG,
  PEOPLE_LIST_CACHE_TAG,
  SCHOOL_LIBRARY_CACHE_TAG,
} from "./tags";

const MAX_CACHE_TAG_LENGTH = 256;

export const COURSE_CACHE_SECRET_HEADER = "x-app-cache-secret";

/** Tags of the public reads shared by Main and Sites. */
export function isCourseContentTag(tag: string): boolean {
  return (
    tag === COURSE_LIST_CACHE_TAG ||
    tag === BRAND_LIST_CACHE_TAG ||
    tag === SCHOOL_LIBRARY_CACHE_TAG ||
    /^(?:course|course-curriculum|site|exam|exam-blueprint|library-chapter|library-lesson):[a-zA-Z0-9-]+$/u.test(
      tag,
    ) ||
    /^(?:site-host|course-route):[a-f0-9]{64}$/u.test(tag)
  );
}

/** Tags of what others see of a person, which Main and the app of people's own addresses share. */
function isPersonTag(tag: string): boolean {
  return (
    tag === PEOPLE_LIST_CACHE_TAG ||
    /^(?:person|people-at):[a-f0-9-]{36}$/u.test(tag) ||
    /^person-name:[a-z0-9_]+$/u.test(tag) ||
    /^person-host:[a-f0-9]{64}$/u.test(tag)
  );
}

/** Tags of a company that trains its people, such as its plan, which the API saves and the Teams app shows. */
function isTeamsTag(tag: string): boolean {
  return /^teams:[a-f0-9-]+$/u.test(tag);
}

/** What one app may tell another to read again. */
function isSharedTag(tag: string): boolean {
  return isCourseContentTag(tag) || isPersonTag(tag) || isTeamsTag(tag);
}

/** What `revalidateCourseContent` sends to the others: people's tags have a way of their own. */
export function isSentWithCourses(tag: string): boolean {
  return isCourseContentTag(tag) || isTeamsTag(tag);
}

export const courseContentTagsSchema = z.object({
  /** Deleted files, whose resized copies the app drops. */
  pictures: z.array(z.url()).default([]),
  tags: z.array(z.string().max(MAX_CACHE_TAG_LENGTH).refine(isSharedTag)).min(1),
});
