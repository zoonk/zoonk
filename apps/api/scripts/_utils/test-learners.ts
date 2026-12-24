import { deleteUserDependenciesBeforeAuthDelete } from "@zoonk/auth/account-deletion";
import { findUnheldMockItems } from "@zoonk/core/seed/unheld-mock-items";
import { all, countRows, found, likePattern, not, prisma } from "@zoonk/db";
import { getDatabaseUrl, isLocalDevelopmentDatabase } from "@zoonk/db/local-database";
import { listSeedEmails } from "@zoonk/db/prisma/seed/emails";
import { getEnvironment } from "@zoonk/utils/environment";

/** The owner's account shouldn't exist locally; if it does, it isn't a test learner. */
const OWNER_EMAIL = "will3@zoonk.test";

/** Kept, so one paid onboarding serves every later `pnpm dev:persona --from` pass. */
export const ONBOARDED_PREFIX = "onboarded-";

/**
 * Only a local development database, so a typo in `DATABASE_URL` never reaches real learners. The
 * reason never repeats the URL, which holds the password.
 */
export function getTestLearnerRefusal(): string | null {
  const environment = getEnvironment();

  if (environment !== "development") {
    return `this is the ${environment} environment, not development.`;
  }

  if (!isLocalDevelopmentDatabase(getDatabaseUrl())) {
    return "DATABASE_URL must point to a local development database for Zoonk.";
  }

  return null;
}

export function findTestLearners() {
  return prisma.orm.public.User.where((user) =>
    not(user.email.like(likePattern.startsWith(ONBOARDED_PREFIX))),
  )
    .where((user) => user.email.notIn([...listSeedEmails(), OWNER_EMAIL]))
    .include("goals", (goals) => goals.count())
    .include("ownedCourses", (courses) => courses.count())
    .include("ownedLessons", (lessons) => lessons.count())
    .orderBy((user) => user.createdAt.asc())
    .all();
}

export function countOnboardedLearners() {
  return countRows(
    prisma.orm.public.User.where((row) => row.email.like(likePattern.startsWith(ONBOARDED_PREFIX))),
  );
}

/** Core's `deleteCurrentUser` can't be called here: it needs the learner's own fresh session. */
export async function removeTestLearner(learner: {
  email: string;
  emailVerified: boolean;
  id: string;
  name: string;
}) {
  await deleteUserDependenciesBeforeAuthDelete(learner);
  await found(prisma.orm.public.User.where({ id: learner.id }).deleteAll());
}

export async function countSharedLibrary() {
  const where = { visibility: "public" } as const;

  const [courses, lessons, skills] = await Promise.all([
    countRows(prisma.orm.public.Course.where(where)),
    countRows(prisma.orm.public.Lesson.where(where)),
    countRows(prisma.orm.public.Skill.where(where)),
  ]);

  return { courses, lessons, skills };
}

/** On the local database, every one of these rows is a test's. */
export async function countTestLeftovers() {
  const mockItems = await findUnheldMockItems();

  const [guestSpendDays, accountDeletions, mockQuestions] = await Promise.all([
    countRows(prisma.orm.public.GuestSpendDay),
    countRows(prisma.orm.public.AccountDeletion),
    countRows(prisma.orm.public.Item.where(mockItems)),
  ]);

  return { accountDeletions, guestSpendDays, mockQuestions };
}

export async function clearTestLeftovers() {
  const mockItems = await findUnheldMockItems();

  const [guestSpendDays, accountDeletions, mockQuestions] = await Promise.all([
    prisma.orm.public.GuestSpendDay.where(all()).deleteAndCount(),
    prisma.orm.public.AccountDeletion.where(all()).deleteAndCount(),
    prisma.orm.public.Item.where(mockItems).deleteAndCount(),
  ]);

  return { accountDeletions, guestSpendDays, mockQuestions };
}
