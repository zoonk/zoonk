import { db, eq, foundRow, tables } from "@zoonk/db";
import { type SeedPersonaName } from "@zoonk/db/seed/learners/seed-personas";
import { seedPersonaCopy } from "@zoonk/e2e/fixtures/seed";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { toCookieHeaders } from "../../../packages/auth/src/_test-utils/cookie-headers";
import { auth } from "../../../packages/auth/src/testing";
import { siteToken } from "./site-account";
import { openCompany } from "./visited-company";

const PERSONA_PASSWORD = "password123";

async function signIn(email: string) {
  const { headers } = await auth.api.signInEmail({
    body: { email, password: PERSONA_PASSWORD },
    returnHeaders: true,
  });

  return toCookieHeaders(headers).get("cookie") ?? "";
}

type Company = Awaited<ReturnType<typeof openCompany>>;

/** A few of each: every one of a year's plan would be the same question asked again. */
const SAMPLE = 3;

function toIds(rows: { id: string }[]) {
  return rows.slice(0, SAMPLE).map(({ id }) => id);
}

/** What a goal's plan teaches: the catalog's, which anyone may open. */
export async function listTaughtIds(goalId: string): Promise<Record<string, string[]>> {
  const item = foundRow(
    await db.query.planItems.findFirst({
      columns: { chapterId: true, lessonId: true, skillId: true },
      where: {
        chapterId: { isNotNull: true },
        lessonId: { isNotNull: true },
        plan: { goalId },
        skillId: { isNotNull: true },
      },
    }),
  );

  return Object.fromEntries(Object.entries(item).map(([name, id]) => [name, id ? [id] : []]));
}

/** What a goal made, by the name each operation's address gives it. */
export async function listGoalIds(goalId: string): Promise<Record<string, string[]>> {
  const { userId, ...goal } = foundRow(
    await db.query.goals.findFirst({
      columns: { userId: true },
      where: { id: goalId },
      with: {
        languageConversations: { columns: { id: true } },
        mockExams: { columns: { id: true } },
        plan: {
          columns: { id: true },
          with: {
            items: { columns: { id: true }, where: { kind: { in: ["boss", "checkpoint"] } } },
          },
        },
        studySessions: {
          columns: { id: true },
          with: { blocks: { columns: { id: true, kind: true } } },
        },
        testOuts: { columns: { id: true } },
        tutorQuestions: { columns: { id: true } },
      },
    }),
  );

  const [attempts, mistakes, reviews, takes, drafts, sources, sayings] = await Promise.all([
    db.query.attempts.findMany({
      columns: { id: true },
      where: { item: { format: "essay" }, studySession: { goalId } },
    }),
    db.query.mistakes.findMany({ columns: { id: true }, where: { userId } }),
    db.query.pronunciationReviews.findMany({ columns: { id: true }, where: { userId } }),
    db.query.spokenTakes.findMany({ columns: { id: true }, where: { userId } }),
    db.query.onboardingDrafts.findMany({ columns: { id: true }, where: { userId } }),
    db.query.sources.findMany({ columns: { id: true }, where: { ownerId: userId } }),
    db.query.learnerSayings.findMany({ columns: { id: true }, where: { userId } }),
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
    db.query.steps.findFirst({ where: { lessonId } }).then(foundRow),
    sourceFixture({
      extractedText: "A letter about a leaking roof",
      kind: "upload",
      ownerId: userId,
      title: "landlord-letter.pdf",
      visibility: "private",
    }),
  ]);

  await Promise.all([
    db
      .insert(tables.profileAnswers)
      .values(
        (["conditions", "learningSupport", "work"] as const).map((question) => ({
          answeredAt,
          outcome: "answered" as const,
          question,
          userId,
          version: 1,
        })),
      ),
    db
      .insert(tables.learnerConditions)
      .values({ condition: "other", note: "Migraines on bright screens", userId }),
    db
      .insert(tables.learnerSayings)
      .values({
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
    db
      .update(tables.userLearningProfiles)
      .set({ homeCountry: "PT", startSourceIds: [letter.id] })
      .where(eq(tables.userLearningProfiles.userId, userId)),
    learningEventFixture({ brainPower: 40, contentIds: { lessonId }, goalId, userId }),
    attemptFixture({ stepId: step.id, userId }),
    db.insert(tables.savedLessons).values({ goalId, lessonId, title: "Saved for later", userId }),
    db.insert(tables.savedMindMaps).values([
      { goalId, kind: "chapter", targetId: company.answer.chapter.id, title: "Saved", userId },
      { goalId, kind: "lesson", targetId: lessonId, title: "Saved", userId },
    ]),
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
    ? foundRow(
        await db
          .update(tables.goals)
          .set({ organizationId })
          .where(eq(tables.goals.id, goalId))
          .returning(),
      )
    : await goalFixture({
        organizationId,
        primaryCourseId: course.id,
        title: "Cedar letters",
        userId,
      });

  await Promise.all([
    db
      .insert(tables.brandPeople)
      .values({ consentedAt: new Date(), currentGoalId: own.id, organizationId, userId }),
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
      token: await siteToken({ cookies, site: company.client }),
    },
    email,
    goalId,
    siteGoalId: own.id,
    subdomain: `${company.organization.slug}.zoonk.app`,
    userId,
  };
}
