import { COURSE_TRIES } from "./course-tries";
import { LESSON_TRIES } from "./lesson-tries";
import { PEOPLE_TRIES } from "./people-tries";
import { PRACTICE_TRIES } from "./practice-tries";
import { TALK_TRIES } from "./talk-tries";
import { type Try } from "./try";

/** For what the plain company of the permission test only refuses, or answers without doing anything. */
export const TRIES: Partial<Record<string, Try>> = {
  ...COURSE_TRIES,
  ...LESSON_TRIES,
  ...PEOPLE_TRIES,
  ...PRACTICE_TRIES,
  ...TALK_TRIES,
};
