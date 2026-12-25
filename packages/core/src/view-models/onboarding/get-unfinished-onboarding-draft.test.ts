import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { cacheTag, revalidateTag } from "next/cache";
import { describe, expect, it, vi } from "vitest";
import { mockGuestSession, mockSession, mockSiteSession } from "../../_test-utils/mock-session";
import { getGoalsCacheTag } from "../../cache/tags";
import { getUnfinishedOnboardingDraft } from "./get-unfinished-onboarding-draft";
import { startGoalUnderstanding } from "./start-goal-understanding";

async function signedInGuest() {
  const user = await userFixture();
  mockGuestSession(user.id);
  return user;
}

const past = () => new Date(Date.now() - 60_000);

/** `next dev` keeps a private read's answer until a write expires one of the tags it carries. */
function readLikeNextDev() {
  let kept: { answer: Awaited<ReturnType<typeof getUnfinishedOnboardingDraft>>; tags: string[] };
  let expired = new Set<string>();

  vi.mocked(revalidateTag).mockImplementation((tag) => {
    expired.add(tag);
  });

  return async () => {
    if (kept && !kept.tags.some((tag) => expired.has(tag))) {
      return kept.answer;
    }

    vi.mocked(cacheTag).mockClear();
    expired = new Set();
    const answer = await getUnfinishedOnboardingDraft();
    kept = { answer, tags: vi.mocked(cacheTag).mock.calls.flat() };
    return answer;
  };
}

describe(getUnfinishedOnboardingDraft, () => {
  it("has nothing without a session", async () => {
    mockSession(null);

    await expect(getUnfinishedOnboardingDraft()).resolves.toBeNull();
  });

  it("offers back a goal card typed after every goal", async () => {
    const user = await signedInGuest();
    const goal = await goalFixture({ userId: user.id });
    await db.update(tables.goals).set({ createdAt: past() }).where(eq(tables.goals.id, goal.id));

    const draft = await onboardingDraftFixture({ prompt: "learn Spanish", userId: user.id });

    await expect(getUnfinishedOnboardingDraft()).resolves.toStrictEqual({
      draftId: draft.id,
      prompt: "learn Spanish",
    });
  });

  it("offers back what someone asked a company and never started, on that company's site alone", async () => {
    const [user, brand] = await Promise.all([userFixture(), brandFixture()]);

    const asked = await onboardingDraftFixture({
      organizationId: brand.id,
      prompt: "get paid sooner",
      status: "understood",
      understanding: {
        fileLine: null,
        isPersonal: false,
        need: { summary: "Invoices are paid late.", title: "Get paid sooner" },
        products: [{ line: "Reminds customers", productId: randomUUID() }],
        status: "helps",
      },
      userId: user.id,
    });

    mockSiteSession({ organizationId: brand.id, userId: user.id });

    await expect(getUnfinishedOnboardingDraft()).resolves.toMatchObject({ draftId: asked.id });

    mockGuestSession(user.id);

    await expect(getUnfinishedOnboardingDraft()).resolves.toBeNull();
  });

  it("leaves a card set aside for a newer goal, even an archived one or once signing up moves them", async () => {
    const user = await signedInGuest();
    const draft = await onboardingDraftFixture({ createdAt: past(), userId: user.id });

    await goalFixture({ status: "archived", userId: user.id });

    await expect(getUnfinishedOnboardingDraft()).resolves.toBeNull();

    const account = await signedInGuest();
    const toAccount = { userId: account.id };
    await db.update(tables.goals).set(toAccount).where(eq(tables.goals.userId, user.id));

    await db
      .update(tables.onboardingDrafts)
      .set(toAccount)
      .where(eq(tables.onboardingDrafts.userId, user.id));

    await expect(
      db.$count(tables.onboardingDrafts, eq(tables.onboardingDrafts.id, draft.id)),
    ).resolves.toBe(1);

    await expect(getUnfinishedOnboardingDraft()).resolves.toBeNull();
  });

  it("expires with the learner's goals, since confirming the card supersedes it", async () => {
    const user = await signedInGuest();
    vi.mocked(cacheTag).mockClear();

    await getUnfinishedOnboardingDraft();

    expect(vi.mocked(cacheTag).mock.calls.flat()).toContain(getGoalsCacheTag(user.id));
  });

  it("offers the card the learner just typed, even after an earlier read", async () => {
    const user = await signedInGuest();
    const older = await onboardingDraftFixture({ prompt: "learn Spanish", userId: user.id });

    await db
      .update(tables.onboardingDrafts)
      .set({ createdAt: past() })
      .where(eq(tables.onboardingDrafts.id, older.id));

    const read = readLikeNextDev();

    await expect(read()).resolves.toMatchObject({ draftId: older.id });

    const started = await startGoalUnderstanding({ goal: "learn Korean", language: "en" });

    expect(started.status).toBe("understanding");

    await expect(read()).resolves.toMatchObject({ prompt: "learn Korean" });
  });
});
