import { randomUUID } from "node:crypto";
import { authorizeSite, redeemSiteCode, siteLoginState } from "@zoonk/auth/site-login";
import { and, found, or, prisma } from "@zoonk/db";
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
    prisma.orm.public.BrandDomain.create({
      challenge: randomUUID(),
      hostname,
      organizationId,
      verifiedAt,
    }),
    prisma.orm.public.Subscription.create({
      periodStart: new Date(),
      plan: "brand",
      referenceId: organizationId,
      status: "active",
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
  const item = await prisma.orm.public.PlanItem.where((row) =>
    and(
      row.chapterId.isNotNull(),
      row.lessonId.isNotNull(),
      row.plan.some({ goalId }),
      row.skillId.isNotNull(),
    ),
  )
    .select("chapterId", "lessonId", "skillId")
    .firstOrThrow();

  return Object.fromEntries(Object.entries(item).map(([name, id]) => [name, id ? [id] : []]));
}

/** What a goal made, by the name each operation's address gives it. */
export async function listGoalIds(goalId: string): Promise<Record<string, string[]>> {
  const { userId, ...goal } = await prisma.orm.public.Goal.where({ id: goalId })
    .select("userId")
    .include("languageConversations", (conversations) => conversations.select("id"))
    .include("mockExams", (mocks) => mocks.select("id"))
    .include("plan", (plan) =>
      plan
        .select("id")
        .include("items", (items) =>
          items.where((item) => item.kind.in(["boss", "checkpoint"])).select("id"),
        ),
    )
    .include("studySessions", (sessions) =>
      sessions.select("id").include("blocks", (blocks) => blocks.select("id", "kind")),
    )
    .include("testOuts", (testOuts) => testOuts.select("id"))
    .include("tutorQuestions", (questions) => questions.select("id"))
    .firstOrThrow();

  const [attempts, mistakes, reviews, takes, drafts, sources, sayings] = await Promise.all([
    prisma.orm.public.Attempt.where((attempt) =>
      and(attempt.item.some({ format: "essay" }), attempt.studySession.some({ goalId })),
    )
      .select("id")
      .all(),
    prisma.orm.public.Mistake.where({ userId }).select("id").all(),
    prisma.orm.public.PronunciationReview.where({ userId }).select("id").all(),
    prisma.orm.public.SpokenTake.where({ userId }).select("id").all(),
    prisma.orm.public.OnboardingDraft.where({ userId }).select("id").all(),
    prisma.orm.public.Source.where({ ownerId: userId }).select("id").all(),
    prisma.orm.public.LearnerSaying.where({ userId }).select("id").all(),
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
    prisma.orm.public.Step.where({ lessonId }).firstOrThrow(),
    sourceFixture({
      extractedText: "A letter about a leaking roof",
      kind: "upload",
      ownerId: userId,
      title: "landlord-letter.pdf",
      visibility: "private",
    }),
  ]);

  await Promise.all([
    prisma.orm.public.ProfileAnswer.createAndCount(
      (["conditions", "learningSupport", "work"] as const).map((question) => ({
        answeredAt,
        outcome: "answered" as const,
        question,
        userId,
        version: 1,
      })),
    ),
    prisma.orm.public.LearnerCondition.create({
      condition: "other",
      note: "Migraines on bright screens",
      userId,
    }),
    prisma.orm.public.LearnerSaying.create({
      source: "onboarding",
      sourceRef: "learningSupport",
      text: "Explain it with cooking",
      userId,
    }),
    memoryFactFixture({
      category: "background",
      profileAnswer: { job: "Night nurse", status: "work" },
      sourceRef: { id: "work", kind: "profile" },
      statement: "Works nights as a nurse",
      userId,
    }),
    learnerSourceFixture({ sourceId: letter.id, userId }),
    found(
      prisma.orm.public.UserLearningProfile.where({ userId }).updateAll({
        homeCountry: "PT",
        startSourceIds: [letter.id],
      }),
    ),
    learningEventFixture({ brainPower: 40, contentIds: { lessonId }, goalId, userId }),
    attemptFixture({ stepId: step.id, userId }),
    prisma.orm.public.SavedLesson.create({ goalId, lessonId, title: "Saved for later", userId }),
  ]);
}

/**
 * Removes everything someone did outside one goal, as if they had only ever studied there. Answers
 * are cached by person, so it runs before the first read.
 */
export async function forgetElsewhere({ goalId, userId }: { goalId: string; userId: string }) {
  await prisma.transaction(async (tx) => {
    const db = tx.orm.public;

    await db.Goal.where({ userId })
      .where((goal) => goal.id.neq(goalId))
      .deleteAndCount();

    await db.Attempt.where({ userId }).deleteAndCount();
    await db.Certificate.where({ userId }).deleteAndCount();
    await db.DailyProgress.where({ userId }).deleteAndCount();
    await db.LanguageSkillLevel.where({ userId }).deleteAndCount();
    await db.LearnerSaying.where({ userId }).deleteAndCount();
    await db.LearnerSkill.where({ userId }).deleteAndCount();
    await db.LearnerSource.where({ userId }).deleteAndCount();
    await db.LearnerWord.where({ userId }).deleteAndCount();

    await db.LearningEvent.where({ userId })
      .where((event) => or(event.goalId.neq(goalId), event.goalId.isNull()))
      .deleteAndCount();

    await db.MemoryFact.where({ userId }).deleteAndCount();
    await db.Milestone.where({ userId }).deleteAndCount();
    await db.Mistake.where({ userId }).deleteAndCount();
    await db.OnboardingDraft.where({ organizationId: null, userId }).deleteAndCount();
    await db.OnboardingMissions.where({ userId }).deleteAndCount();
    await db.PronunciationReview.where({ userId }).deleteAndCount();

    await db.SavedLesson.where({ userId })
      .where((saved) => saved.goalId.neq(goalId))
      .deleteAndCount();

    await db.Source.where({ ownerId: userId }).deleteAndCount();
    await db.SpokenTake.where({ userId }).deleteAndCount();
    await db.Subscription.where({ referenceId: userId }).deleteAndCount();
    await db.UsageRecord.where({ userId }).deleteAndCount();
    await db.UserLearningProfile.where({ userId }).updateAndCount({ homeCountry: null });
    await db.UserProgress.where({ userId }).deleteAndCount();
  });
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
    ? await found(prisma.orm.public.Goal.where({ id: goalId }).updateAll({ organizationId }))
    : await goalFixture({
        organizationId,
        primaryCourseId: course.id,
        title: "Cedar letters",
        userId,
      });

  await Promise.all([
    prisma.orm.public.BrandPerson.create({
      consentedAt: new Date(),
      currentGoalId: own.id,
      organizationId,
      userId,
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
