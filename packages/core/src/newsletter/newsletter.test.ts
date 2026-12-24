import { countRows, found, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { mockAccountSession, mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { getNewsletter } from "./get-newsletter";
import { setNewsletter } from "./set-newsletter";
import { subscribeEmailToNewsletter } from "./subscribe-email-to-newsletter";

async function findRow(email: string) {
  return prisma.orm.public.NewsletterSubscriber.where({ email: email.toLowerCase() }).first();
}

describe("newsletter", () => {
  beforeEach(() => {
    mockSession(null);
  });

  it("keeps the first typed signup for an address, so a repeat can't change its language", async () => {
    const email = `reader-${crypto.randomUUID()}@example.com`;

    await Promise.all([
      subscribeEmailToNewsletter({ email, locale: "pt", source: "blog" }),
      subscribeEmailToNewsletter({ email, locale: "en", source: "site" }),
    ]);

    await subscribeEmailToNewsletter({ email, locale: "de", source: "site" });

    await expect(countRows(prisma.orm.public.NewsletterSubscriber.where({ email }))).resolves.toBe(
      1,
    );

    const row = await findRow(email);

    expect(row?.locale).toMatch(/^(?:pt|en)$/u);
  });

  it("shows an address typed on the blog as on, and a typed signup never undoes the account turning it off", async () => {
    const user = await userFixture();
    mockAccountSession({ user });

    await subscribeEmailToNewsletter({
      email: user.email.toLowerCase(),
      locale: "pt",
      source: "blog",
    });

    await expect(getNewsletter()).resolves.toStrictEqual({
      newsletter: { subscribed: true },
      status: "ready",
    });

    await setNewsletter({ locale: "pt", subscribed: false });

    await subscribeEmailToNewsletter({
      email: user.email.toLowerCase(),
      locale: "pt",
      source: "blog",
    });

    await expect(getNewsletter()).resolves.toMatchObject({ newsletter: { subscribed: false } });
    await expect(findRow(user.email)).resolves.toMatchObject({ userId: user.id });

    await setNewsletter({ locale: "es", subscribed: true });

    await expect(findRow(user.email)).resolves.toMatchObject({
      locale: "es",
      source: "app",
      unsubscribedAt: null,
      userId: user.id,
    });
  });

  it("keeps an account's off even when its address was never on, so a typed signup can't turn it on", async () => {
    const user = await userFixture();
    mockAccountSession({ user });

    await setNewsletter({ locale: "ko", subscribed: false });

    await subscribeEmailToNewsletter({
      email: user.email.toLowerCase(),
      locale: "ko",
      source: "blog",
    });

    await expect(getNewsletter()).resolves.toMatchObject({ newsletter: { subscribed: false } });
  });

  it("keeps when an address first subscribed when the account turns on an address that's already on", async () => {
    const user = await userFixture();
    mockAccountSession({ user });
    const email = user.email.toLowerCase();

    await subscribeEmailToNewsletter({ email, locale: "pt", source: "blog" });
    const before = await findRow(email);

    await setNewsletter({ locale: "it", subscribed: true });

    await expect(findRow(email)).resolves.toMatchObject({
      locale: "it",
      source: "blog",
      subscribedAt: before?.subscribedAt,
      userId: user.id,
    });
  });

  it("is deleted with the account that turned it on", async () => {
    const user = await userFixture();
    mockAccountSession({ user });

    await setNewsletter({ locale: "fr", subscribed: true });
    await found(prisma.orm.public.User.where({ id: user.id }).deleteAll());

    await expect(findRow(user.email)).resolves.toBeNull();
  });

  it("needs an account with a verified address", async () => {
    const [guest, unverified] = await Promise.all([userFixture(), userFixture()]);

    mockGuestSession(guest.id);

    await expect(setNewsletter({ locale: "en", subscribed: true })).resolves.toStrictEqual({
      status: "accountRequired",
    });

    mockAccountSession({ emailVerified: false, user: unverified });

    await expect(setNewsletter({ locale: "en", subscribed: true })).resolves.toStrictEqual({
      status: "accountRequired",
    });

    await expect(findRow(unverified.email)).resolves.toBeNull();
  });
});
