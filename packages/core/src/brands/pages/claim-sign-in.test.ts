import { randomUUID } from "node:crypto";
import { type User, db, eq, foundRow, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "../../../../auth/src/testing";
import { PREVIEW_COOKIE } from "../sites/request";
import { beginBrandClaim, finishBrandClaim, finishProvenClaim } from "./claim";
import {
  enterClaimCode,
  getClaimCodeEmail,
  getProvenEmail,
  resendClaimCode,
} from "./claim-sign-in";
import { requestBrandPage } from "./request-page";

vi.mock("@zoonk/auth", () => import("../../../../auth/src/testing"));
vi.unmock("../../users/get-session");

const LONG_AGO = new Date(0);

/** An unclaimed page as its link leaves it: this browser holds its key. */
async function setup() {
  const name = `elm${randomUUID().replaceAll("-", "")}`;
  const domain = `${name}.com`;
  const page = await requestBrandPage({ locale: "en", website: domain });

  if (page.status !== "accepted" || !page.job || !page.previewKey) {
    throw new Error("Missing page");
  }

  const { organizationId } = page.job;

  await db
    .update(tables.brandSites)
    .set({ state: "ready" })
    .where(eq(tables.brandSites.organizationId, organizationId));

  const { previewKey, slug } = page;

  /** The next requests come from the company's site, as whoever `token` signs in. */
  const onSite = (token?: string, key: string = previewKey) =>
    visit({ cookie: `${PREVIEW_COOKIE}=${key}`, host: `${slug}.zoonk.app`, token });

  const press = (email: string) => beginBrandClaim({ email, method: "email", organizationId });

  /** A visitor asks for a code and goes on to zoonk.com to enter it. */
  const ask = async (email = `claire@${domain}`) => {
    onSite();
    const begun = await press(email);

    if (begun.status !== "signIn") {
      throw new Error(begun.status);
    }

    const code = lastCode();
    onZoonk();
    return { code, email, id: begun.id };
  };

  const finish = () => finishProvenClaim({ organizationId });
  return { ask, domain, finish, name, onSite, organizationId, press };
}

function visit({ cookie, host, token }: { cookie?: string; host: string; token?: string }) {
  vi.mocked(headers).mockResolvedValue(
    new Headers({
      host,
      ...(cookie && { cookie }),
      ...(token && { authorization: `Bearer ${token}` }),
    }),
  );
}

function onZoonk(token?: string) {
  visit({ host: "api.zoonk.com", token });
}

function lastEmail() {
  return vi.mocked(sendEmail).mock.calls.at(-1)?.[0];
}

function lastCode() {
  const code = lastEmail()?.subject.match(/\d{8}/u)?.[0];

  if (!code) {
    throw new Error("No code was mailed");
  }

  return code;
}

/** The session the last sign-in to `email` started. */
function newestSession(email: string) {
  return db.query.sessions
    .findFirst({ orderBy: { createdAt: "desc" }, where: { user: { email } } })
    .then(foundRow);
}

/** A session no claim code opened, such as one from Google or from last week. */
function sessionFixture(user: Pick<User, "id">) {
  return db
    .insert(tables.sessions)
    .values({ expiresAt: new Date(Date.now() + MS_PER_DAY), token: randomUUID(), userId: user.id })
    .returning()
    .then(foundRow);
}

function wrong(code: string) {
  return code === "12345678" ? "87654321" : "12345678";
}

function ownersOf(organizationId: string) {
  return db.query.members.findMany({
    columns: { role: true, userId: true },
    where: { organizationId },
  });
}

describe("Claiming a page with no account", () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockReset();
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  it("signs in and proves the address with one code, and takes the page only on a press there", async () => {
    const { ask, finish, onSite, organizationId } = await setup();
    const { code, email, id } = await ask();

    expect(lastEmail()).toMatchObject({ to: email });
    expect(lastEmail()?.htmlBody).toContain("It also logs you in to Zoonk.");
    await expect(getClaimCodeEmail(id)).resolves.toBe(email);
    await expect(db.$count(tables.users, eq(tables.users.email, email))).resolves.toBe(0);

    await expect(enterClaimCode({ code, id })).resolves.toBe("signedIn");

    const session = await newestSession(email);
    onSite(session.token);

    await expect(getProvenEmail(organizationId)).resolves.toBe(email);

    await expect(
      db.query.brandSites.findFirst({ where: { organizationId } }),
    ).resolves.toMatchObject({ claimedAt: null });

    await expect(finish()).resolves.toStrictEqual({ status: "claimed" });

    await expect(ownersOf(organizationId)).resolves.toStrictEqual([
      { role: "owner", userId: session.userId },
    ]);

    await expect(getProvenEmail(organizationId)).resolves.toBeNull();
  });

  it("counts for the session that entered the code, no other of that account's and no one else's", async () => {
    const { ask, domain, finish, onSite, organizationId } = await setup();
    const email = `claire@${domain}`;
    const [claire, stranger] = await Promise.all([userFixture({ email }), userFixture()]);

    const [older, another] = await Promise.all([sessionFixture(claire), sessionFixture(stranger)]);

    // An account at the address proves nothing by itself, however it signed in.
    onSite(older.token);

    await expect(finish()).resolves.toStrictEqual({ status: "expired" });

    const { code, id } = await ask(email);

    await expect(enterClaimCode({ code, id })).resolves.toBe("signedIn");

    const fresh = await newestSession(email);

    for (const { token } of [older, another]) {
      onSite(token);

      // oxlint-disable-next-line no-await-in-loop -- Each session tries before the one that may.
      await expect(finish()).resolves.toStrictEqual({ status: "expired" });
    }

    await expect(ownersOf(organizationId)).resolves.toStrictEqual([]);

    onSite(fresh.token);

    await expect(finish()).resolves.toMatchObject({ status: "claimed" });
  });

  it("takes nothing from an ordinary sign-in code, and an ordinary sign-in nothing from a claim's", async () => {
    const { ask, finish, onSite } = await setup();
    const { code, email } = await ask();

    await expect(auth.api.signInEmailOTP({ body: { email, otp: code } })).rejects.toThrow();

    const otp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });
    const { token } = await auth.api.signInEmailOTP({ body: { email, otp } });
    onSite(token);

    await expect(finish()).resolves.toStrictEqual({ status: "expired" });
  });

  it("tries a code once, for ten minutes, and a proof as long", async () => {
    const { ask, finish, onSite, organizationId } = await setup();
    const typo = await ask();

    await expect(enterClaimCode({ code: wrong(typo.code), id: typo.id })).resolves.toBe("refused");
    await expect(enterClaimCode(typo)).resolves.toBe("expired");

    const late = await ask();

    await db
      .update(tables.verifications)
      .set({ expiresAt: LONG_AGO })
      .where(eq(tables.verifications.id, late.id));

    await expect(enterClaimCode(late)).resolves.toBe("expired");
    await expect(db.$count(tables.users, eq(tables.users.email, late.email))).resolves.toBe(0);

    const good = await ask();
    const both = await Promise.all([enterClaimCode(good), enterClaimCode(good)]);

    expect(both.toSorted()).toStrictEqual(["expired", "signedIn"]);

    const session = await newestSession(good.email);

    await db
      .update(tables.verifications)
      .set({ expiresAt: LONG_AGO })
      .where(
        eq(tables.verifications.identifier, `brand-claim-proven:${session.id}:${organizationId}`),
      );

    onSite(session.token);

    await expect(finish()).resolves.toStrictEqual({ status: "expired" });
  });

  it("claims once when two tabs press together", async () => {
    const { ask, finish, onSite, organizationId } = await setup();
    const code = await ask();
    await enterClaimCode(code);
    const session = await newestSession(code.email);
    onSite(session.token);

    const results = await Promise.all([finish(), finish()]);

    expect(results.filter(({ status }) => status === "claimed")).toHaveLength(1);
    await expect(ownersOf(organizationId)).resolves.toHaveLength(1);
    await expect(finish()).resolves.toStrictEqual({ status: "expired" });
  });

  it("counts for the one company it was asked for", async () => {
    const [mine, theirs] = await Promise.all([setup(), setup()]);
    const code = await mine.ask();
    await enterClaimCode(code);
    const session = await newestSession(code.email);
    theirs.onSite(session.token);

    await expect(theirs.finish()).resolves.toStrictEqual({ status: "expired" });

    mine.onSite(session.token);

    await expect(theirs.finish()).resolves.toStrictEqual({ status: "expired" });
    await expect(mine.finish()).resolves.toMatchObject({ status: "claimed" });
  });

  it("mails nobody at a shared inbox, another domain or a page this browser can't see", async () => {
    const { domain, name, onSite, press } = await setup();
    onSite();

    for (const email of [
      `info@${domain}`,
      `claire@mail.${domain}`,
      `claire@${name}.co`,
      `claire@${domain}.evil.example`,
      `claire@evil.example@${domain}`,
      "claire@gmail.com",
      "",
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- The same visitor tries one address after another.
      await expect(press(email)).resolves.toStrictEqual({ status: "address" });
    }

    onSite(undefined, randomUUID());

    await expect(press(`claire@${domain}`)).resolves.toStrictEqual({ status: "refused" });

    onZoonk();

    await expect(press(`claire@${domain}`)).resolves.toStrictEqual({ status: "refused" });

    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("mails a company only so many, again included, and the same code while it still works", async () => {
    const { ask, domain, onSite, press } = await setup();
    const first = await ask();

    await expect(resendClaimCode(first.id)).resolves.toBe("sent");
    expect(lastCode()).toBe(first.code);

    await enterClaimCode({ code: wrong(first.code), id: first.id });

    await expect(resendClaimCode(first.id)).resolves.toBe("sent");

    const second = lastCode();

    expect(second).not.toBe(first.code);

    await ask(`made-up1@${domain}`);
    await ask(`made-up2@${domain}`);
    vi.mocked(sendEmail).mockClear();

    await expect(resendClaimCode(first.id)).resolves.toBe("limited");

    onSite();

    await expect(press(`ben@${domain}`)).resolves.toStrictEqual({ status: "mailLimited" });
    expect(sendEmail).not.toHaveBeenCalled();

    // Ten minutes later there's room again, up to the day's twenty.
    const past = new Date(Date.now() + MS_PER_DAY - 11 * MS_PER_MINUTE);
    const identifier = `brand-claim-mail:visitor:${domain}`;

    await db
      .update(tables.verifications)
      .set({ expiresAt: past })
      .where(eq(tables.verifications.identifier, identifier));

    await db
      .insert(tables.verifications)
      .values(Array.from({ length: 15 }, () => ({ expiresAt: past, identifier, value: "" })));

    await expect(press(`ben@${domain}`)).resolves.toStrictEqual({ status: "mailLimited" });

    onZoonk();

    await expect(enterClaimCode({ code: second, id: first.id })).resolves.toBe("signedIn");
  });

  it("still mails someone with an account once visitors used up theirs, and the reverse", async () => {
    const { ask, domain, onSite, press } = await setup();
    const founder = await userFixture();
    const { token } = await sessionFixture(founder);

    for (const name of ["a1", "a2", "a3", "a4", "a5"]) {
      // oxlint-disable-next-line no-await-in-loop -- One stranger asks for one made-up address after another.
      await ask(`${name}@${domain}`);
    }

    onSite();

    await expect(press(`claire@${domain}`)).resolves.toStrictEqual({ status: "mailLimited" });

    onSite(token);

    await expect(press(`claire@${domain}`)).resolves.toMatchObject({ status: "sent" });

    await db
      .delete(tables.verifications)
      .where(eq(tables.verifications.identifier, `brand-claim-mail:visitor:${domain}`));

    for (const name of ["b1", "b2", "b3", "b4"]) {
      // oxlint-disable-next-line no-await-in-loop -- The same account uses up its share.
      await expect(press(`${name}@${domain}`)).resolves.toMatchObject({ status: "sent" });
    }

    await expect(press(`b5@${domain}`)).resolves.toStrictEqual({ status: "mailLimited" });

    onSite();

    await expect(press(`claire@${domain}`)).resolves.toMatchObject({ status: "signIn" });
  });

  it("keeps the account this browser already has, whatever address the code went to", async () => {
    const { ask, finish, onSite, organizationId } = await setup();
    const founder = await userFixture();
    const { token } = await sessionFixture(founder);
    const { code, email, id } = await ask();
    onZoonk(token);

    await expect(enterClaimCode({ code, id })).resolves.toBe("signedIn");
    await expect(db.$count(tables.users, eq(tables.users.email, email))).resolves.toBe(0);

    onSite(token);

    await expect(finish()).resolves.toMatchObject({ status: "claimed" });
    await expect(ownersOf(organizationId)).resolves.toMatchObject([{ userId: founder.id }]);
  });

  it("gives a banned account nothing, and nobody a page that went to someone else meanwhile", async () => {
    const [closed, taken] = await Promise.all([setup(), setup()]);
    const banned = await userFixture({ email: `claire@${closed.domain}` });
    await db.update(tables.users).set({ banned: true }).where(eq(tables.users.id, banned.id));
    const theirs = await closed.ask(banned.email);

    await expect(enterClaimCode(theirs)).rejects.toThrow();

    await expect(db.$count(tables.sessions, eq(tables.sessions.userId, banned.id))).resolves.toBe(
      0,
    );

    const late = await taken.ask();
    await enterClaimCode(late);
    const { token } = await newestSession(late.email);

    await db
      .update(tables.brandSites)
      .set({ claimProof: "dns", claimedAt: new Date() })
      .where(eq(tables.brandSites.organizationId, taken.organizationId));

    taken.onSite(token);

    await expect(taken.finish()).resolves.toStrictEqual({ status: "hasOwner" });
    await expect(resendClaimCode(late.id)).resolves.toBe("gone");
  });

  it("can't be finished with the id of a code that signs in", async () => {
    const { ask, onSite, organizationId } = await setup();
    const user = await userFixture();
    const { token } = await sessionFixture(user);
    const { code, email, id } = await ask();
    onSite(token);

    await expect(
      finishBrandClaim({ email, id, method: "email", organizationId, token: code }),
    ).resolves.toStrictEqual({ status: "expired" });
  });
});
