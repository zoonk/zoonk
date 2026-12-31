import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { moveActiveGoalAway } from "../../goals/_utils/goal-status";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { setActiveGoal } from "../../goals/_utils/set-active-goal";
import { getActiveGoalId } from "../../goals/get-active-goal-id";
import { listCurrentUserGoalPaths } from "../../goals/list-current-user-goals";
import { getOwnedGoal } from "../../learner/get-owned-goal";
import { updateLearningProfile } from "../../profile/update-learning-profile";
import {
  getLearnerSession,
  getMemberSession,
  getSession,
  needsSiteConsent,
} from "../../users/get-session";
import { listSharedCompanies, stopSharingWithCompany } from "../following/company-sharing";
import { getMyCompanies } from "./companies";
import { continueToSite, getSiteConsent } from "./consent";
import { getRequestSite, getSite } from "./get-site";
import { PREVIEW_COOKIE, PREVIEW_HEADER, siteHeaders } from "./request";
import { findBrandSubscription } from "./subscription";

vi.unmock("../../users/get-session");

const account = vi.hoisted(() => vi.fn());
vi.mock("@zoonk/auth/session-reader", () => ({ sessionReader: { api: { getSession: account } } }));

function visit(host: string, forwarded?: string) {
  vi.mocked(headers).mockResolvedValue(
    new Headers({ host, ...(forwarded ? siteHeaders(forwarded) : {}) }),
  );
}

describe("Company boundaries", () => {
  it("admits a guest only to the unclaimed company whose link they hold", async () => {
    const [first, second] = await Promise.all([
      brandSiteFixture({ site: { claimedAt: null, state: "reading" } }),
      brandSiteFixture({ site: { claimedAt: null } }),
    ]);

    const host = `${first.organization.slug}.zoonk.app`;
    const { previewKey } = first.site;

    account.mockResolvedValue({
      session: { id: randomUUID() },
      user: { ...first.owner, isAnonymous: true },
    });

    visit(host);

    await expect(getRequestSite()).resolves.toBeNull();
    await expect(getLearnerSession()).resolves.toBeNull();

    vi.mocked(headers).mockResolvedValue(
      new Headers({ cookie: `${PREVIEW_COOKIE}=${previewKey}`, host }),
    );

    await expect(getRequestSite()).resolves.toMatchObject({ claimed: false, state: "reading" });
    await expect(getLearnerSession()).resolves.toMatchObject({ site: { hostname: host } });

    vi.mocked(headers).mockResolvedValue(
      new Headers({ host: "api.zoonk.com", ...siteHeaders(host), [PREVIEW_HEADER]: previewKey }),
    );

    await expect(getLearnerSession()).resolves.toMatchObject({ site: { hostname: host } });

    vi.mocked(headers).mockResolvedValue(
      new Headers({
        cookie: `${PREVIEW_COOKIE}=${previewKey}`,
        host: `${second.organization.slug}.zoonk.app`,
      }),
    );

    await expect(getRequestSite()).resolves.toBeNull();
    await expect(getLearnerSession()).resolves.toBeNull();
  });

  it("offers only the member's live companies and drops an address when membership ends", async () => {
    const [first, second] = await Promise.all([brandSiteFixture(), brandSiteFixture()]);
    const userId = first.owner.id;
    account.mockResolvedValue({ session: { id: randomUUID() }, user: first.owner });
    visit("www.zoonk.com");

    const member = foundRow(
      await db
        .insert(tables.members)
        .values({ organizationId: second.organization.id, role: "member", userId })
        .returning(),
    );

    const choices = await getMyCompanies();

    expect(choices?.companies.map((company) => company.hostname).toSorted()).toStrictEqual(
      [first, second].map(({ organization }) => `${organization.slug}.zoonk.app`).toSorted(),
    );

    await db.delete(tables.members).where(eq(tables.members.id, member.id));

    await expect(getMyCompanies()).resolves.toMatchObject({
      companies: [{ id: first.organization.id }],
    });
  });

  it("keeps selected goals apart through switching and finishing, including through the API", async () => {
    const [{ organization, owner }, other] = await Promise.all([
      brandSiteFixture(),
      brandSiteFixture(),
    ]);

    const userId = owner.id;
    const organizationId = organization.id;
    const hostname = `${organization.slug}.zoonk.app`;
    account.mockResolvedValue({ session: { id: randomUUID() }, user: owner });

    const [main, another, first, second] = await Promise.all([
      goalFixture({ userId }),
      goalFixture({ organizationId: other.organization.id, userId }),
      goalFixture({ organizationId, userId }),
      goalFixture({ organizationId, userId }),
    ]);

    await learningProfileFixture({ activeGoalId: main.id, userId });
    await setActiveGoal(db, { activeGoalId: first.id, organizationId, userId });
    visit(hostname);

    await expect(getSession()).resolves.toBeNull();
    await expect(getMemberSession()).resolves.toMatchObject({ site: { organizationId } });
    await expect(getActiveGoalId()).resolves.toBe(first.id);
    await expect(getOwnedGoal(another.id)).resolves.toStrictEqual({ status: "notFound" });
    await expect(getOwnedGoal(main.id)).resolves.toStrictEqual({ status: "notFound" });

    const paths = await listCurrentUserGoalPaths();

    expect(paths?.goals.map((goal) => goal.id).toSorted()).toStrictEqual(
      [first.id, second.id].toSorted(),
    );

    visit("api.zoonk.com", hostname);

    await expect(updateLearningProfile({ activeGoalId: another.id })).resolves.toStrictEqual({
      status: "goalNotFound",
    });

    await expect(updateLearningProfile({ activeGoalId: second.id })).resolves.toMatchObject({
      profile: { activeGoalId: second.id },
      status: "updated",
    });

    await expect(getActiveGoalId()).resolves.toBe(second.id);

    await db.transaction(async (tx) => {
      await tx
        .update(tables.goals)
        .set({ status: "archived" })
        .where(eq(tables.goals.id, second.id));

      await moveActiveGoalAway({ goalId: second.id, status: "archived", tx, userId });
    });

    await expect(findActiveGoalId(userId, undefined, db, organizationId)).resolves.toBe(first.id);

    visit(`${other.organization.slug}.zoonk.app`);

    await expect(getActiveGoalId()).resolves.toBe(another.id);
    await expect(getMemberSession()).resolves.toBeNull();

    visit("www.zoonk.com");

    await expect(getActiveGoalId()).resolves.toBe(main.id);
  });

  it("saves sounds and usage data from a company's site and answers nothing about life elsewhere", async () => {
    const { organization, owner } = await brandSiteFixture();
    const userId = owner.id;
    account.mockResolvedValue({ session: { id: randomUUID() }, user: owner });

    await Promise.all([
      goalFixture({ contentCountry: "JP", userId }),
      learningProfileFixture({ homeCountry: "BR", userId }),
    ]);

    visit(`${organization.slug}.zoonk.app`);

    const saved = await updateLearningProfile({ shareUsageData: false, soundsEnabled: false });

    expect(saved).toMatchObject({
      profile: { homeCountry: null, shareUsageData: false, soundsEnabled: false },
      status: "updated",
    });

    expect(JSON.stringify(saved)).not.toMatch(/"(?:BR|JP)"/u);

    await expect(updateLearningProfile({ homeCountry: "DE" })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    await expect(
      db.query.userLearningProfiles.findFirst({ where: { userId } }).then(foundRow),
    ).resolves.toMatchObject({ homeCountry: "BR", shareUsageData: false, soundsEnabled: false });
  });

  it("checks consent for this person and company before granting learner access", async () => {
    const { organization, owner } = await brandSiteFixture();
    const hostname = `${organization.slug}.zoonk.app`;
    const organizationId = organization.id;
    const userId = owner.id;

    await subscriptionFixture({ plan: "brand", referenceId: organizationId });

    account.mockResolvedValue({ session: { id: randomUUID() }, user: owner });
    visit(hostname);

    await expect(getLearnerSession()).resolves.toBeNull();
    await expect(needsSiteConsent()).resolves.toBe(true);
    await expect(getMemberSession()).resolves.toMatchObject({ site: { organizationId } });

    visit("www.zoonk.com");

    // Zoonk.com is on another account of theirs, which must not be the one that agrees.
    await expect(getSiteConsent(hostname, randomUUID())).resolves.toMatchObject({
      status: "otherAccount",
    });

    await expect(
      continueToSite({ confirmation: { organizationId, userId: randomUUID() }, hostname }),
    ).resolves.toBeNull();

    await expect(getSiteConsent(hostname)).resolves.toMatchObject({ consented: false });

    await expect(
      continueToSite({ confirmation: { organizationId, userId }, hostname }),
    ).resolves.toMatchObject({ code: null });

    await expect(getSiteConsent(hostname)).resolves.toMatchObject({ consented: true });

    visit(hostname);

    await expect(getLearnerSession()).resolves.toMatchObject({ site: { organizationId } });
    await expect(needsSiteConsent()).resolves.toBe(false);

    // A company's site can neither read who else they share with nor take it back.
    await expect(listSharedCompanies()).resolves.toStrictEqual({ status: "unauthorized" });

    await expect(stopSharingWithCompany({ brandId: organizationId })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    visit("www.zoonk.com");

    await expect(stopSharingWithCompany({ brandId: organizationId })).resolves.toStrictEqual({
      status: "ready",
    });

    await expect(getSiteConsent(hostname)).resolves.toMatchObject({ consented: false });

    visit(hostname);

    await expect(getLearnerSession()).resolves.toBeNull();

    visit("www.zoonk.com");
    await continueToSite({ confirmation: { organizationId, userId }, hostname });
    visit(hostname);

    account.mockResolvedValue({ session: { id: randomUUID() }, user: { ...owner, banned: true } });

    await expect(getLearnerSession()).resolves.toBeNull();
    await expect(getMemberSession()).resolves.toBeNull();

    account.mockResolvedValue({ session: { id: randomUUID() }, user: owner });

    await db.delete(tables.members).where(matching.members({ organizationId, userId }));

    await expect(getMemberSession()).resolves.toBeNull();
  });

  it("keeps the same subscription for seven days after a missed renewal", async () => {
    const organizationId = randomUUID();
    const periodStart = new Date();

    const subscription = await subscriptionFixture({
      periodStart,
      plan: "brand",
      referenceId: organizationId,
      status: "past_due",
    });

    const cutoff = periodStart.getTime() + MS_PER_WEEK;

    await expect(
      findBrandSubscription({ now: new Date(cutoff - 1), organizationId }),
    ).resolves.toMatchObject({ id: subscription.id });

    await expect(
      findBrandSubscription({ now: new Date(cutoff), organizationId }),
    ).resolves.toBeNull();
  });

  it("requires a verified address and an active subscription, and refuses a removed site", async () => {
    const [{ organization }, user] = await Promise.all([brandSiteFixture(), userFixture()]);
    const hostname = `learn.${randomUUID()}.example`;
    const organizationId = organization.id;
    account.mockResolvedValue({ session: { id: randomUUID() }, user });

    await db
      .insert(tables.siteDomains)
      .values({ challenge: randomUUID(), hostname, organizationId });

    await expect(getSite(hostname)).resolves.toBeNull();

    await db
      .update(tables.siteDomains)
      .set({ verifiedAt: new Date() })
      .where(eq(tables.siteDomains.organizationId, organizationId));

    await expect(getSite(hostname)).resolves.toBeNull();

    const subscription = await subscriptionFixture({ plan: "brand", referenceId: organizationId });

    visit(hostname);

    await expect(getSite(`${hostname.toUpperCase()}.`)).resolves.toMatchObject({
      custom: true,
      organizationId,
    });

    await expect(getMemberSession()).resolves.toBeNull();
    await expect(getLearnerSession()).resolves.toBeNull();

    await db
      .update(tables.subscriptions)
      .set({ status: "canceled" })
      .where(eq(tables.subscriptions.id, subscription.id));

    await expect(getSite(hostname)).resolves.toBeNull();

    await db
      .update(tables.brandSites)
      .set({ removedAt: new Date() })
      .where(eq(tables.brandSites.organizationId, organizationId));

    visit(`${organization.slug}.zoonk.app`);

    await expect(getLearnerSession()).resolves.toBeNull();
  });
});
