import { deleteUserDependenciesBeforeAuthDelete } from "@zoonk/auth/account-deletion";
import { findUnheldMockItems } from "@zoonk/core/seed/unheld-mock-items";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { getDatabaseUrl, isLocalDevelopmentDatabase } from "@zoonk/db/local-database";
import { listSeedEmails } from "@zoonk/db/seed/emails";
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

export async function findTestLearners() {
  const learners = await db.query.users.findMany({
    orderBy: { createdAt: "asc" },
    where: {
      NOT: { email: { like: `${ONBOARDED_PREFIX}%` } },
      email: { notIn: [...listSeedEmails(), OWNER_EMAIL] },
    },
    with: {
      goals: { columns: { id: true } },
      ownedCourses: { columns: { id: true } },
      ownedLessons: { columns: { id: true } },
    },
  });

  return learners.map(({ goals, ownedCourses, ownedLessons, ...learner }) => ({
    ...learner,
    _count: {
      goals: goals.length,
      ownedCourses: ownedCourses.length,
      ownedLessons: ownedLessons.length,
    },
  }));
}

export function countOnboardedLearners() {
  return db.$count(tables.users, matching.users({ email: { like: `${ONBOARDED_PREFIX}%` } }));
}

/** Core's `deleteCurrentUser` can't be called here: it needs the learner's own fresh session. */
export async function removeTestLearner(learner: {
  email: string;
  emailVerified: boolean;
  id: string;
  name: string;
}) {
  await deleteUserDependenciesBeforeAuthDelete(learner);

  await db
    .delete(tables.users)
    .where(eq(tables.users.id, learner.id))
    .returning({ id: tables.users.id })
    .then(foundRow);
}

export async function countSharedLibrary() {
  const where = { visibility: "public" } satisfies Filter<"courses">;

  const [courses, lessons, skills] = await Promise.all([
    db.$count(tables.courses, matching.courses(where)),
    db.$count(tables.lessons, matching.lessons(where)),
    db.$count(tables.skills, matching.skills(where)),
  ]);

  return { courses, lessons, skills };
}

/** On the local database, every one of these rows is a test's. */
export async function countTestLeftovers() {
  const mockItems = await findUnheldMockItems();

  const [guestSpendDays, accountDeletions, mockQuestions] = await Promise.all([
    db.$count(tables.guestSpendDays),
    db.$count(tables.accountDeletions),
    db.$count(tables.items, matching.items(mockItems)),
  ]);

  return { accountDeletions, guestSpendDays, mockQuestions };
}

export async function clearTestLeftovers() {
  const mockItems = await findUnheldMockItems();

  const [guestSpendDays, accountDeletions, mockQuestions] = await Promise.all([
    db.delete(tables.guestSpendDays),
    db.delete(tables.accountDeletions),
    db.delete(tables.items).where(matching.items(mockItems)),
  ]);

  return {
    accountDeletions: accountDeletions.rowCount ?? 0,
    guestSpendDays: guestSpendDays.rowCount ?? 0,
    mockQuestions: mockQuestions.rowCount ?? 0,
  };
}
