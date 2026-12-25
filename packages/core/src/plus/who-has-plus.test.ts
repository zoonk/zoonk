import { type Goal, type User, db, eq, foundRow, tables } from "@zoonk/db";
import { certificateFixture } from "@zoonk/testing/fixtures/certificates";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAiPrice } from "../_test-utils/company-learner";
import { mockAccountSession } from "../_test-utils/mock-session";
import { getActiveSubscription } from "../auth/subscription";
import { issueCertificates } from "../certificates/_utils/issue-certificates";
import { issueCoveredCertificates } from "../certificates/issue-covered-certificates";
import { hasUnitCalls } from "../checkpoints/_utils/call-access";
import {
  getEntitlementViewer,
  getEntitlementViewerFor,
} from "../entitlements/_utils/entitlement-viewer";
import { getAllowance } from "../entitlements/get-allowance";
import { scheduledMockSetup } from "../exams/mocks/_test-utils/scheduled-mock";
import { getAnytimeMockAccess } from "../exams/mocks/_utils/anytime-mock-access";
import { listDueMockGoals } from "../exams/mocks/prepare-mock-questions";
import { startAnytimeMock } from "../exams/mocks/start-anytime-mock";
import { anotherLiveConversation } from "../language/conversations/_test-utils/live-call-fixture";
import { getLanguageConversation } from "../language/conversations/get-language-conversation";
import { getLearnerSummary } from "../learner/summary/get-learner-summary";
import { refreshLiveCallViewer } from "../live-calls/_utils/live-call-viewer";
import { getLearnerTier } from "../lookahead/learner-lookahead";
import { loadPreparationFacts } from "../preparation/_utils/preparation-facts";
import { checkMockTurns } from "../stops/_utils/dated-mocks";
import { loadPathFacts } from "../stops/_utils/path-facts";
import { addOwner, coveredLearner } from "../teams/_test-utils/covered-learner";
import { endStay } from "../teams/people/stays";
import { findPlus } from "./find-plus";
import { getCoveringCompany } from "./get-covering-company";

const TODAY = new Date("2026-07-06T00:00:00Z");

type Learner = { exam: Goal; spanish: Goal; user: User };
type Asked = Learner & { goal: Goal };

/** Every place that opens or locks something by Plus, for a goal of any kind. */
const PLACES: Record<string, (asked: Asked) => Promise<boolean>> = {
  "a call about to connect": async ({ goal, user }) => {
    const viewer = await db.transaction((transaction) =>
      refreshLiveCallViewer({
        isGuest: false,
        subject: { goalId: goal.id },
        transaction,
        userId: user.id,
      }),
    );

    return viewer?.tier === "plus";
  },
  "an action": async ({ goal }) => {
    const viewer = await getEntitlementViewer({ goalId: goal.id });
    return viewer?.tier === "plus";
  },
  "the allowance the apps read": async ({ goal }) => {
    const allowance = await getAllowance(goal.id);
    return allowance?.tier === "plus";
  },
  "the plan written ahead": async ({ goal, user }) =>
    (await getLearnerTier({ goalId: goal.id, userId: user.id })) === "plus",
  "the summary the apps read": async ({ goal, user }) => {
    await db
      .insert(tables.userLearningProfiles)
      .values({ activeGoalId: goal.id, userId: user.id })
      .onConflictDoUpdate({
        set: { activeGoalId: goal.id },
        target: tables.userLearningProfiles.userId,
      });

    const summary = await getLearnerSummary();
    return summary?.tier === "plus";
  },
  "work started for them": async ({ goal, user }) => {
    const viewer = await getEntitlementViewerFor(user.id, undefined, { goalId: goal.id });
    return viewer?.tier === "plus";
  },
};

/** The ones that only an exam has. */
const EXAM_PLACES: Record<string, (learner: Learner) => Promise<boolean>> = {
  "a mock put on a day": async ({ exam }) =>
    (await checkMockTurns({
      goal: exam,
      today: TODAY,
      turns: [{ day: null, from: "2026-07-20" }],
    })) !== "plusRequired",
  "a mock's button": async ({ exam }) => (await getAnytimeMockAccess(exam)) === "open",
  "mock questions written ahead": async ({ exam }) => {
    const due = await listDueMockGoals();
    return due.some(({ goalId }) => goalId === exam.id);
  },
  "starting a mock": async ({ exam }) => {
    const { status } = await startAnytimeMock({
      goalId: exam.id,
      input: { shape: { area: null, day: null, kind: "full" } },
    });

    return status !== "plusRequired";
  },
  "today's mock": async ({ exam }) => {
    const facts = await loadPathFacts({ goal: exam, now: new Date() });
    return facts?.subscribed ?? false;
  },
  "what readiness counts": async ({ exam, user }) => {
    const { testKind } = await loadPreparationFacts({ goalId: exam.id, userId: user.id });
    return testKind === "mockExams";
  },
};

/** The ones that only a language has. */
const LANGUAGE_PLACES: Record<string, (learner: Learner) => Promise<boolean>> = {
  "a long call": async ({ spanish, user }) => {
    const call = await anotherLiveConversation({ minutes: 10, userId: user.id });

    await db
      .update(tables.languageConversations)
      .set({ goalId: spanish.id, targetLanguage: "es" })
      .where(eq(tables.languageConversations.id, call.id));

    const result = await getLanguageConversation(call.id);
    return result.status === "ready" && !result.conversation.locked;
  },
  "the call that ends a unit": ({ spanish }) => hasUnitCalls({ goal: spanish }),
};

/** Somebody who bought nothing, with a goal of each kind. */
async function makeLearner(): Promise<Learner> {
  const { goal: exam, user } = await scheduledMockSetup();
  const spanish = await goalFixture({ kind: "language", targetLanguage: "es", userId: user.id });
  await planFixture({ goalId: spanish.id });
  await db.delete(tables.subscriptions).where(eq(tables.subscriptions.referenceId, user.id));

  mockAccountSession({ user });
  return { exam, spanish, user };
}

function subscribe(userId: string) {
  return db
    .insert(tables.subscriptions)
    .values({ plan: "plus", provider: "zoonk", referenceId: userId, status: "active" })
    .returning()
    .then(foundRow);
}

async function readPlaces(learner: Learner) {
  const places = [
    ...Object.entries(PLACES).flatMap(([name, isOpen]) => [
      [`${name}, for an exam`, () => isOpen({ ...learner, goal: learner.exam })] as const,
      [`${name}, for Spanish`, () => isOpen({ ...learner, goal: learner.spanish })] as const,
    ]),
    ...Object.entries(EXAM_PLACES).map(([name, isOpen]) => [name, () => isOpen(learner)] as const),
    ...Object.entries(LANGUAGE_PLACES).map(
      ([name, isOpen]) => [name, () => isOpen(learner)] as const,
    ),
  ];

  const read: [string, boolean][] = [];

  for (const [name, isOpen] of places) {
    // oxlint-disable-next-line no-await-in-loop -- Two of them change the goal they're on or start a mock.
    read.push([name, await isOpen()]);
  }

  return Object.fromEntries(read);
}

const EVERY_PLACE = [
  ...Object.keys(PLACES).flatMap((name) => [`${name}, for an exam`, `${name}, for Spanish`]),
  ...Object.keys(EXAM_PLACES),
  ...Object.keys(LANGUAGE_PLACES),
];

const everywhere = (isOpen: (name: string) => boolean) =>
  Object.fromEntries(EVERY_PLACE.map((name) => [name, isOpen(name)]));

const isAboutSpanish = (name: string) => name.endsWith("for Spanish") || name in LANGUAGE_PLACES;

function plusOf({ user }: Learner) {
  return findPlus({ now: new Date(), userId: user.id });
}

async function earnTwo({ user }: Learner) {
  await certificateFixture({ issuedAt: null, title: "Excel", userId: user.id });

  await certificateFixture({
    issuedAt: null,
    kind: "languageLevel",
    targetLanguage: "es",
    title: "Spanish",
    userId: user.id,
  });
}

async function listShown({ user }: Learner) {
  const rows = await db.query.certificates.findMany({
    orderBy: { title: "asc" },
    where: { issuedAt: { isNotNull: true }, userId: user.id },
  });

  return rows.map(({ title }) => title);
}

describe("who has Plus, in every place that asks", () => {
  beforeEach(() => setAiPrice());

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("nobody without one", async () => {
    await expect(readPlaces(await makeLearner())).resolves.toStrictEqual(everywhere(() => false));
  });

  it("whoever pays for it", async () => {
    const learner = await makeLearner();
    await subscribe(learner.user.id);

    await expect(readPlaces(learner)).resolves.toStrictEqual(everywhere(() => true));
  });

  it("whoever works at a company that lets them learn anything, who still bought nothing", async () => {
    const learner = await makeLearner();
    const { organizationId } = await coveredLearner({ user: learner.user });

    await expect(readPlaces(learner)).resolves.toStrictEqual(everywhere(() => true));

    await expect(findPlus({ now: new Date(), userId: learner.user.id })).resolves.toStrictEqual({
      kind: "company",
      organizationId,
    });

    await expect(getActiveSubscription()).resolves.toBeNull();
  });

  it("whoever two companies cover, on the bill of the first one they joined", async () => {
    const learner = await makeLearner();
    await coveredLearner({ daysThere: 5, user: learner.user });
    const first = await coveredLearner({ daysThere: 90, user: learner.user });

    await expect(readPlaces(learner)).resolves.toStrictEqual(everywhere(() => true));

    await expect(findPlus({ now: new Date(), userId: learner.user.id })).resolves.toMatchObject({
      organizationId: first.organizationId,
    });
  });

  it("not whoever's company stopped paying, from the day after its last one", async () => {
    const learner = await makeLearner();
    const { subscription } = await coveredLearner({ user: learner.user });

    const endOn = (endedAt: Date) =>
      db
        .update(tables.subscriptions)
        .set({ endedAt, status: "canceled" })
        .where(eq(tables.subscriptions.id, subscription.id));

    await endOn(new Date());

    await expect(readPlaces(learner)).resolves.toStrictEqual(everywhere(() => true));

    await endOn(new Date(Date.now() - 2 * MS_PER_DAY));

    await expect(readPlaces(learner)).resolves.toStrictEqual(everywhere(() => false));
  });

  it("not whoever left a minute ago", async () => {
    const learner = await makeLearner();
    const { db: client, organizationId, personId } = await coveredLearner({ user: learner.user });
    await coveredLearner({ ownCourses: "nobody", user: learner.user });

    await addOwner({ db: client });

    await db.transaction((tx) => endStay(tx, { now: new Date(), organizationId, personId }));

    await expect(readPlaces(learner)).resolves.toStrictEqual(everywhere(() => false));
  });

  it("whoever was only given Spanish, for Spanish and nothing else", async () => {
    const learner = await makeLearner();
    await coveredLearner({ language: "es", ownCourses: "nobody", user: learner.user });

    await expect(readPlaces(learner)).resolves.toStrictEqual(everywhere(isAboutSpanish));
  });

  // The name tells somebody who pays, and there's nothing to buy, change or cancel where it shows.
  it("names the company only to whoever it covers for anything, with no Plus of their own", async () => {
    const [covered, spanish, own] = await Promise.all([
      makeLearner(),
      makeLearner(),
      makeLearner(),
    ]);

    const [{ organizationId }] = await Promise.all([
      coveredLearner({ user: covered.user }),
      coveredLearner({ language: "es", ownCourses: "nobody", user: spanish.user }),
      coveredLearner({ user: own.user }),
      db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: own.user.id, status: "active" })
        .returning()
        .then(foundRow),
    ]);

    const { name } = foundRow(
      await db.query.organizations.findFirst({ where: { id: organizationId } }),
    );

    mockAccountSession({ user: covered.user });

    await expect(getCoveringCompany()).resolves.toBe(name);

    mockAccountSession({ user: spanish.user });

    await expect(getCoveringCompany()).resolves.toBeNull();

    mockAccountSession({ user: own.user });

    await expect(getCoveringCompany()).resolves.toBeNull();
  });

  it("only the teams a company picked", async () => {
    const [inside, outside] = await Promise.all([makeLearner(), makeLearner()]);
    const company = await coveredLearner({ ownCourses: "someGroups", user: inside.user });
    await coveredLearner({ company, ownCourses: "someGroups", user: outside.user });

    const group = foundRow(
      await company.db
        .insert(tables.teamsGroups)
        .values({ hasOwnCourses: true, name: "Support" })
        .returning(),
    );

    await company.db
      .insert(tables.teamsGroupPeople)
      .values({ groupId: group.id, joinedOn: TODAY, personId: company.personId });

    await expect(plusOf(inside)).resolves.toMatchObject({ kind: "company" });
    await expect(plusOf(outside)).resolves.toBeNull();
  });

  it("makes what they earn theirs to show, for good, and only what their company covers", async () => {
    const [anything, spanish] = await Promise.all([makeLearner(), makeLearner()]);

    const [company] = await Promise.all([
      coveredLearner({ user: anything.user }),
      coveredLearner({ language: "es", ownCourses: "nobody", user: spanish.user }),
    ]);

    await Promise.all([earnTwo(anything), earnTwo(spanish)]);

    await db.transaction((tx) =>
      issueCertificates(tx, { now: new Date(), userId: anything.user.id }),
    );

    await issueCoveredCertificates(spanish.user.id);

    await expect(listShown(anything)).resolves.toStrictEqual(["Excel", "Spanish"]);
    await expect(listShown(spanish)).resolves.toStrictEqual(["Spanish"]);

    await db
      .update(tables.subscriptions)
      .set({ endedAt: new Date(), status: "canceled" })
      .where(eq(tables.subscriptions.id, company.subscription.id));

    await issueCoveredCertificates(anything.user.id);

    await expect(listShown(anything)).resolves.toStrictEqual(["Excel", "Spanish"]);
  });
});
