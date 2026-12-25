import { listSeedPersonas } from "./learners/seed-personas";
import { COURSE_FOLLOWER_EMAIL } from "./library/write-course-followers";
import { SEED_USER_EMAILS } from "./users";

export function listSeedEmails(): string[] {
  const personas = listSeedPersonas({ now: new Date() });

  return [
    ...Object.values(SEED_USER_EMAILS),
    COURSE_FOLLOWER_EMAIL,
    ...personas.map(({ email }) => email),
  ];
}
