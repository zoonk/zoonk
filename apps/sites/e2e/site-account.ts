import { randomUUID } from "node:crypto";
import { authorizeSite, redeemSiteCode, siteLoginState } from "@zoonk/auth/site-login";
import { db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { auth } from "../../../packages/auth/src/testing";

const DAYS_LEFT = 20;

export const CURRENT = "Cedar letters";
export const ELSEWHERE = "River numbers";
export const PERSONAL = "Willow maps";

export async function createAccount({ email = `${randomUUID()}@example.test` } = {}) {
  const account = await auth.api.signUpEmail({
    body: { email, name: "Ana", password: randomUUID() },
    returnHeaders: true,
  });

  const cookies = account.headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");

  return { cookies, userId: account.response.user.id };
}

export async function siteAccount() {
  const [{ cookies, userId }, company, other] = await Promise.all([
    createAccount(),
    brandSiteFixture({ name: "Cedar School" }),
    brandSiteFixture({ name: "River School" }),
  ]);

  const organizationId = company.organization.id;
  const hostname = `class-${randomUUID()}.example`;
  const verifiedAt = new Date();

  const [domain, subscription, goal, elsewhere, personal] = await Promise.all([
    db
      .insert(tables.brandDomains)
      .values({ challenge: randomUUID(), hostname, organizationId, verifiedAt })
      .returning()
      .then(foundRow),
    db
      .insert(tables.subscriptions)
      .values({
        periodEnd: new Date(Date.now() + DAYS_LEFT * MS_PER_DAY),
        periodStart: new Date(),
        plan: "brand",
        referenceId: organizationId,
        status: "active",
      })
      .returning()
      .then(foundRow),
    goalFixture({ organizationId, title: CURRENT, userId }),
    goalFixture({ organizationId: other.organization.id, title: ELSEWHERE, userId }),
    goalFixture({ title: PERSONAL, userId }),
  ]);

  const { chapter, course, lessons } = company.answer;

  const [plan] = await Promise.all([
    planFixture({
      generatedAt: new Date(),
      goalId: goal.id,
      items: lessons.map(({ lesson, skillId }) => ({
        chapterId: chapter.id,
        kind: "lesson",
        lessonId: lesson.id,
        skillId,
      })),
    }),
    learningProfileFixture({ activeGoalId: personal.id, userId }),
    db
      .insert(tables.brandPeople)
      .values({ consentedAt: new Date(), currentGoalId: goal.id, organizationId, userId })
      .returning()
      .then(foundRow),
  ]);

  return {
    cookies,
    ids: {
      chapterId: chapter.id,
      courseId: course.id,
      goalId: goal.id,
      lessonId: lessons[0]?.lesson.id,
      planItemId: plan.items[0]?.id,
    },
    otherHost: `${other.organization.slug}.zoonk.app`,
    outside: [elsewhere.id, personal.id],
    planTitle: chapter.title,
    site: {
      domainId: domain.id,
      hostname,
      organizationId,
      subscriptionId: subscription.id,
      verifiedAt,
    },
    subdomain: `${company.organization.slug}.zoonk.app`,
    userId,
  };
}

export type Account = Awaited<ReturnType<typeof siteAccount>>;

export async function siteToken({ cookies, site }: Account) {
  const { challenge, verifier, state } = siteLoginState();

  const code = await authorizeSite({
    challenge,
    headers: new Headers({ cookie: cookies }),
    site,
    state,
  });

  const token = code && (await redeemSiteCode({ code, site, verifier }));

  if (!token) {
    throw new Error("The site could not redeem the learner's code");
  }

  return token;
}
