import { deleteUserDependenciesBeforeAuthDelete } from "@zoonk/auth/account-deletion";
import { SEEDED_MOCK_RUN_ID } from "@zoonk/core/seed/persona-run-id";
import { prisma } from "@zoonk/db";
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
  return prisma.user.findMany({
    include: { _count: { select: { goals: true, ownedCourses: true, ownedLessons: true } } },
    orderBy: { createdAt: "asc" },
    where: {
      NOT: { email: { startsWith: ONBOARDED_PREFIX } },
      email: { notIn: [...listSeedEmails(), OWNER_EMAIL] },
    },
  });
}

export function countOnboardedLearners() {
  return prisma.user.count({ where: { email: { startsWith: ONBOARDED_PREFIX } } });
}

/** Core's `deleteCurrentUser` can't be called here: it needs the learner's own fresh session. */
export async function removeTestLearner(learner: { email: string; id: string; name: string }) {
  await deleteUserDependenciesBeforeAuthDelete(learner);
  await prisma.user.delete({ where: { id: learner.id } });
}

export async function countSharedLibrary() {
  const where = { visibility: "public" } as const;

  const [courses, lessons, skills] = await Promise.all([
    prisma.course.count({ where }),
    prisma.lesson.count({ where }),
    prisma.skill.count({ where }),
  ]);

  return { courses, lessons, skills };
}

/**
 * A question or written prompt a kept learner's sitting still holds stays, or that sitting couldn't
 * load it: a question by its use, a prompt by the admission that showed it.
 */
async function findCopyMockItems() {
  const admissions = await prisma.writingAdmission.findMany({ select: { itemIds: true } });

  return {
    id: { notIn: admissions.flatMap(({ itemIds }) => itemIds) },
    mockUses: { none: {} },
    runId: SEEDED_MOCK_RUN_ID,
  };
}

/** A persona copy's goal gets its own seeded deck, which no goal holds once the copy is gone. */
const COPY_WARM_UPS = { goals: { none: {} }, identityKey: { contains: ":copy:" } };

/** On the local database, every one of these rows is a test's. */
export async function countTestLeftovers() {
  const mockItems = await findCopyMockItems();

  const [guestSpendDays, accountDeletions, mockQuestions, warmUps] = await Promise.all([
    prisma.guestSpendDay.count(),
    prisma.accountDeletion.count(),
    prisma.item.count({ where: mockItems }),
    prisma.warmUp.count({ where: COPY_WARM_UPS }),
  ]);

  return { accountDeletions, guestSpendDays, mockQuestions, warmUps };
}

export async function clearTestLeftovers() {
  const mockItems = await findCopyMockItems();

  const [guestSpendDays, accountDeletions, mockQuestions, warmUps] = await Promise.all([
    prisma.guestSpendDay.deleteMany(),
    prisma.accountDeletion.deleteMany(),
    prisma.item.deleteMany({ where: mockItems }),
    prisma.warmUp.deleteMany({ where: COPY_WARM_UPS }),
  ]);

  return {
    accountDeletions: accountDeletions.count,
    guestSpendDays: guestSpendDays.count,
    mockQuestions: mockQuestions.count,
    warmUps: warmUps.count,
  };
}
