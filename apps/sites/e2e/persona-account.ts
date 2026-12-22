import { randomUUID } from "node:crypto";
import { authorizeSite, redeemSiteCode, siteLoginState } from "@zoonk/auth/site-login";
import { prisma } from "@zoonk/db";
import { type SeedPersonaName } from "@zoonk/db/prisma/seed/learners/seed-personas";
import { seedPersonaCopy } from "@zoonk/e2e/fixtures/seed";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { auth } from "../../../packages/auth/src/testing";

const PERSONA_PASSWORD = "password123";

async function signIn(email: string) {
  const { headers } = await auth.api.signInEmail({
    body: { email, password: PERSONA_PASSWORD },
    returnHeaders: true,
  });

  return headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");
}

export async function openCompany() {
  const company = await brandSiteFixture({ name: "Cedar School" });
  const organizationId = company.organization.id;
  const hostname = `class-${randomUUID()}.example`;
  const verifiedAt = new Date();

  const [domain, subscription] = await Promise.all([
    prisma.brandDomain.create({
      data: { challenge: randomUUID(), hostname, organizationId, verifiedAt },
    }),
    prisma.subscription.create({
      data: {
        periodStart: new Date(),
        plan: "brand",
        referenceId: organizationId,
        status: "active",
      },
    }),
  ]);

  return {
    ...company,
    client: {
      domainId: domain.id,
      hostname,
      organizationId,
      subscriptionId: subscription.id,
      verifiedAt,
    },
  };
}

type Company = Awaited<ReturnType<typeof openCompany>>;

async function customCookie({ client, cookies }: { client: Company["client"]; cookies: string }) {
  const { challenge, state, verifier } = siteLoginState();
  const headers = new Headers({ cookie: cookies });
  const code = await authorizeSite({ challenge, headers, site: client, state });
  const token = code && (await redeemSiteCode({ code, site: client, verifier }));

  if (!token) {
    throw new Error("The site could not redeem the learner's code");
  }

  return token;
}

/** A few of each: every one of a year's plan would be the same question asked again. */
const SAMPLE = 3;

function toIds(rows: { id: string }[]) {
  return rows.slice(0, SAMPLE).map(({ id }) => id);
}

/** What a goal's plan teaches: the catalog's, which anyone may open. */
export async function listTaughtIds(goalId: string): Promise<Record<string, string[]>> {
  const item = await prisma.planItem.findFirstOrThrow({
    select: { chapterId: true, lessonId: true, skillId: true },
    where: {
      chapterId: { not: null },
      lessonId: { not: null },
      plan: { goalId },
      skillId: { not: null },
    },
  });

  return Object.fromEntries(Object.entries(item).map(([name, id]) => [name, id ? [id] : []]));
}

/** What a goal made, by the name each operation's address gives it. */
export async function listGoalIds(goalId: string): Promise<Record<string, string[]>> {
  const { userId, ...goal } = await prisma.goal.findUniqueOrThrow({
    select: {
      languageConversations: { select: { id: true } },
      mistakePatterns: { select: { id: true } },
      mockExams: { select: { id: true } },
      plan: {
        select: {
          id: true,
          items: { select: { id: true }, where: { kind: { in: ["boss", "checkpoint"] } } },
        },
      },
      studySessions: { select: { blocks: { select: { id: true, kind: true } }, id: true } },
      testOuts: { select: { id: true } },
      tutorQuestions: { select: { id: true } },
      userId: true,
    },
    where: { id: goalId },
  });

  const [attempts, mistakes, reviews, takes, drafts, sources, sayings] = await Promise.all([
    prisma.attempt.findMany({
      select: { id: true },
      where: { item: { format: "essay" }, studySession: { goalId } },
    }),
    prisma.mistake.findMany({ select: { id: true }, where: { userId } }),
    prisma.pronunciationReview.findMany({ select: { id: true }, where: { userId } }),
    prisma.spokenTake.findMany({ select: { id: true }, where: { userId } }),
    prisma.onboardingDraft.findMany({ select: { id: true }, where: { userId } }),
    prisma.source.findMany({ select: { id: true }, where: { ownerId: userId } }),
    prisma.learnerSaying.findMany({ select: { id: true }, where: { userId } }),
  ]);

  // One block of each kind, since each operation opens one kind, with the sessions that hold them.
  const blocks = goal.studySessions.flatMap(({ blocks: held, id: sessionId }) =>
    held.map((block) => ({ ...block, sessionId })),
  );

  const opened = [...Map.groupBy(blocks, (block) => block.kind).values()].flatMap(
    ([first]) => first ?? [],
  );

  return {
    attemptId: toIds(attempts),
    blockId: [...opened.map((block) => block.id), ...toIds(goal.mockExams)],
    conversationId: toIds(goal.languageConversations),
    goalId: [goalId],
    mistakeId: toIds(mistakes),
    patternId: toIds(goal.mistakePatterns),
    planId: goal.plan ? [goal.plan.id] : [],
    planItemId: toIds(goal.plan?.items ?? []),
    questionId: toIds(goal.tutorQuestions),
    reviewId: toIds(reviews),
    sayingId: toIds(sayings),
    sessionId: [...new Set(opened.map((block) => block.sessionId))],
    sourceId: toIds(sources),
    takeId: toIds(takes),
    testOutId: toIds(goal.testOuts),
    understandingId: toIds(drafts),
  };
}

/**
 * What someone tells zoonk.com about themselves and does there with the company's own first lesson,
 * which no persona has. It runs before the first read, like `forgetElsewhere`.
 */
export async function addStudyElsewhere({
  company,
  goalId,
  userId,
}: {
  company: Company;
  goalId: string;
  userId: string;
}) {
  const [first] = company.answer.lessons;

  if (!first) {
    throw new Error("The company has no lesson");
  }

  const lessonId = first.lesson.id;
  const answeredAt = new Date();

  const [step, letter] = await Promise.all([
    prisma.step.findFirstOrThrow({ where: { lessonId } }),
    sourceFixture({
      extractedText: "A letter about a leaking roof",
      kind: "upload",
      ownerId: userId,
      title: "landlord-letter.pdf",
      visibility: "private",
    }),
  ]);

  await Promise.all([
    prisma.profileAnswer.createMany({
      data: (["conditions", "learningSupport", "work"] as const).map((question) => ({
        answeredAt,
        outcome: "answered" as const,
        question,
        userId,
        version: 1,
      })),
    }),
    prisma.learnerCondition.create({
      data: { condition: "other", note: "Migraines on bright screens", userId },
    }),
    prisma.learnerSaying.create({
      data: {
        source: "onboarding",
        sourceRef: "learningSupport",
        text: "Explain it with cooking",
        userId,
      },
    }),
    memoryFactFixture({
      category: "background",
      profileAnswer: { job: "Night nurse", status: "work" },
      sourceRef: { id: "work", kind: "profile" },
      statement: "Works nights as a nurse",
      userId,
    }),
    learnerSourceFixture({ sourceId: letter.id, userId }),
    prisma.userLearningProfile.update({
      data: { homeCountry: "PT", startSourceIds: [letter.id] },
      where: { userId },
    }),
    learningEventFixture({ brainPower: 40, contentIds: { lessonId }, goalId, userId }),
    attemptFixture({ stepId: step.id, userId }),
    prisma.savedLesson.create({ data: { goalId, lessonId, title: "Saved for later", userId } }),
  ]);
}

/**
 * Removes everything someone did outside one goal, as if they had only ever studied there. Answers
 * are cached by person, so it runs before the first read.
 */
export async function forgetElsewhere({ goalId, userId }: { goalId: string; userId: string }) {
  const mine = { where: { userId } };
  const elsewhere = { OR: [{ goalId: { not: goalId } }, { goalId: null }], userId };

  await prisma.$transaction([
    prisma.goal.deleteMany({ where: { id: { not: goalId }, userId } }),
    prisma.attempt.deleteMany(mine),
    prisma.certificate.deleteMany(mine),
    prisma.dailyProgress.deleteMany(mine),
    prisma.languageSkillLevel.deleteMany(mine),
    prisma.learnerSaying.deleteMany(mine),
    prisma.learnerSkill.deleteMany(mine),
    prisma.learnerSource.deleteMany(mine),
    prisma.learnerWord.deleteMany(mine),
    prisma.learningEvent.deleteMany({ where: elsewhere }),
    prisma.memoryFact.deleteMany(mine),
    prisma.milestone.deleteMany(mine),
    prisma.mistake.deleteMany(mine),
    prisma.onboardingDraft.deleteMany({ where: { organizationId: null, userId } }),
    prisma.onboardingMissions.deleteMany(mine),
    prisma.pronunciationReview.deleteMany(mine),
    prisma.savedLesson.deleteMany({ where: { goalId: { not: goalId }, userId } }),
    prisma.source.deleteMany({ where: { ownerId: userId } }),
    prisma.spokenTake.deleteMany(mine),
    prisma.subscription.deleteMany({ where: { referenceId: userId } }),
    prisma.usageRecord.deleteMany(mine),
    prisma.userLearningProfile.updateMany({ ...mine, data: { homeCountry: null } }),
    prisma.userProgress.deleteMany(mine),
  ]);
}

/** A persona who studies a goal of their own on Zoonk and also learns with a company. */
export async function personaAccount({
  at,
  onSite = false,
  persona,
  state,
}: {
  /** The company they learn with; one of their own unless given. */
  at?: Company;
  /** The persona's own goal is the company's, so everything it made is there to open. */
  onSite?: boolean;
  persona: SeedPersonaName;
  state?: string;
}) {
  const copyKey = uniqueTag();
  const email = `sites-${persona.toLowerCase()}-${copyKey}@zoonk.test`;

  const [company, { goalId, userId }] = await Promise.all([
    at ?? openCompany(),
    seedPersonaCopy({ copyKey, email, persona, state }),
  ]);

  const { chapter, course, lessons } = company.answer;
  const organizationId = company.organization.id;

  const own = onSite
    ? await prisma.goal.update({ data: { organizationId }, where: { id: goalId } })
    : await goalFixture({
        organizationId,
        primaryCourseId: course.id,
        title: "Cedar letters",
        userId,
      });

  await Promise.all([
    prisma.brandPerson.create({
      data: { consentedAt: new Date(), currentGoalId: own.id, organizationId, userId },
    }),
    ...(onSite
      ? []
      : [
          planFixture({
            generatedAt: new Date(),
            goalId: own.id,
            items: lessons.map(({ lesson, skillId }) => ({
              chapterId: chapter.id,
              kind: "lesson",
              lessonId: lesson.id,
              skillId,
            })),
          }),
        ]),
  ]);

  const cookies = await signIn(email);

  return {
    cookies,
    custom: {
      host: company.client.hostname,
      token: await customCookie({ client: company.client, cookies }),
    },
    email,
    goalId,
    siteGoalId: own.id,
    subdomain: `${company.organization.slug}.zoonk.app`,
    userId,
  };
}
