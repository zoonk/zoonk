import { randomUUID } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { Response as PageResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { getSession } from "../../users/get-session";
import { getSite } from "../sites/get-site";
import { proveWebsite, typedPage } from "./_test-utils/page-claims";
import { beginBrandClaim, finishBrandClaim } from "./claim";
import { listClaimDisputes, settleClaimDispute } from "./claim-disputes";
import { eligibleAddress } from "./company-email";
import { undoHandover } from "./handovers";
import { checkBrandPreview } from "./preview";
import { checkWebProof } from "./proofs";

vi.mock("node:dns/promises", () => ({ resolveTxt: vi.fn() }));

const html = (body: string) => new PageResponse(body, { headers: { "content-type": "text/html" } });

async function startEmail(
  page: Awaited<ReturnType<typeof typedPage>>,
  user: Awaited<ReturnType<typeof userFixture>>,
) {
  await signInAs(user);

  const input = {
    email: `ana@${page.domain}`,
    method: "email" as const,
    organizationId: page.organizationId,
  };

  const result = await beginBrandClaim(input);

  if (result.status !== "sent") {
    throw new Error(result.status);
  }

  const token = vi.mocked(sendEmail).mock.calls.at(-1)?.[0].subject.match(/\d{8}/u)?.[0];

  if (!token) {
    throw new Error("No verification code");
  }

  return { ...input, id: result.id, token };
}

/** What the mocked request answers while `user` is signed in. */
async function sessionOf(user: User) {
  await signInAs(user);
  return getSession();
}

type User = Awaited<ReturnType<typeof userFixture>>;

function ownersOf(organizationId: string) {
  return db.query.members.findMany({
    columns: { role: true, userId: true },
    where: { organizationId },
  });
}

describe("Page claims", () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  it("limits a code to one person, site, address, method and attempt", async () => {
    const [page, owner, other] = await Promise.all([typedPage(), userFixture(), userFixture()]);
    const code = await startEmail(page, owner);
    await signInAs(other);

    await expect(finishBrandClaim(code)).resolves.not.toMatchObject({ status: "claimed" });

    await signInAs(owner);

    for (const change of [
      { email: `ben@${page.domain}` },
      { organizationId: randomUUID() },
      { method: "file" as const },
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- Each replay uses the same outstanding challenge.
      await expect(finishBrandClaim({ ...code, ...change })).resolves.not.toMatchObject({
        status: "claimed",
      });
    }

    await expect(finishBrandClaim({ ...code, token: "wrong" })).resolves.toMatchObject({
      status: "refused",
    });

    await expect(finishBrandClaim(code)).resolves.toMatchObject({ status: "expired" });

    const fresh = await startEmail(page, owner);

    await db
      .update(tables.verifications)
      .set({ expiresAt: new Date(0) })
      .where(eq(tables.verifications.id, fresh.id));

    await expect(finishBrandClaim(fresh)).resolves.toMatchObject({ status: "expired" });
  });

  it("settles two claimants once, invalidates the private link and lets DNS replace a provisional owner", async () => {
    const [page, owner, other] = await Promise.all([typedPage(), userFixture(), userFixture()]);
    const { organizationId } = page;

    const link = { previewKey: page.previewKey, slug: page.address };

    await expect(checkBrandPreview(link)).resolves.toBe(true);

    const a = await startEmail(page, owner);
    const b = await startEmail(page, other);
    const first = await sessionOf(owner);
    const second = await sessionOf(other);
    vi.mocked(getSession).mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const results = await Promise.all([finishBrandClaim(a), finishBrandClaim(b)]);

    expect(results.filter((result) => result.status === "claimed")).toHaveLength(1);
    await expect(checkBrandPreview(link)).resolves.toBe(false);

    await expect(
      db.$count(tables.members, eq(tables.members.organizationId, organizationId)),
    ).resolves.toBe(1);

    const challenger = results[0].status === "claimed" ? other : owner;
    await signInAs(challenger);
    const input = { method: "dns" as const, organizationId };
    const proof = await beginBrandClaim(input);

    if (proof.status !== "proof") {
      throw new Error(proof.status);
    }

    vi.mocked(resolveTxt)
      .mockResolvedValueOnce([["zoonk-verification=old"]])
      .mockResolvedValue([[proof.record.value]]);

    await expect(
      finishBrandClaim({ ...input, id: proof.id, token: proof.token }),
    ).resolves.toMatchObject({ status: "pending" });

    await expect(
      finishBrandClaim({ ...input, id: proof.id, token: proof.token }),
    ).resolves.toMatchObject({ status: "claimed" });

    await expect(db.query.members.findMany({ where: { organizationId } })).resolves.toMatchObject([
      { role: "owner", userId: challenger.id },
    ]);
  });

  it("gives a company we found to an owner who had nothing to fix in it", async () => {
    const [page, owner] = await Promise.all([typedPage({ state: "found" }), userFixture()]);

    await expect(proveWebsite(page, owner, { added: [], removed: [] })).resolves.toStrictEqual({
      status: "claimed",
    });
  });

  it("gives a company we found to its owner alone, with what they fixed in it", async () => {
    const [page, owner] = await Promise.all([typedPage({ state: "found" }), userFixture()]);
    const { organizationId } = page;

    const [kept, wrong] = await Promise.all([
      productFixture({ name: "Rye bread", normalizedName: "ryebread", organizationId }),
      productFixture({ name: "Fernwood Bank", organizationId }),
    ]);

    // Another company's product, which nobody here can take away.
    const { product: other } = await brandSiteFixture();

    await expect(
      proveWebsite(page, owner, {
        added: ["Bread knives", "rye BREAD"],
        line: "Bread baked every night.",
        name: "Fernwood Bakery",
        removed: [wrong.id, other.id],
      }),
    ).resolves.toStrictEqual({ status: "claimed" });

    await expect(
      db.query.organizations
        .findFirst({
          columns: { description: true, name: true },
          where: { id: organizationId },
          with: {
            brandSite: { columns: { state: true } },
            products: {
              columns: { name: true },
              orderBy: { name: "asc" },
              where: { archivedAt: { isNull: true } },
            },
          },
        })
        .then(foundRow),
    ).resolves.toStrictEqual({
      brandSite: { state: "found" },
      description: "Bread baked every night.",
      name: "Fernwood Bakery",
      products: [{ name: "Bread knives" }, { name: kept.name }],
    });

    await expect(db.query.products.findFirst({ where: { id: other.id } })).resolves.toMatchObject({
      archivedAt: null,
    });

    // Its own link shows it to nobody anymore: it's the team's until they go live.
    await expect(getSite(`${page.address}.zoonk.app`)).resolves.toBeNull();
    await expect(checkBrandPreview({ ...page, slug: page.address })).resolves.toBe(false);
  });

  it("keeps a page we made ahead from everyone but its new team, as we wrote it", async () => {
    const [page, owner] = await Promise.all([typedPage(), userFixture()]);
    const { organizationId } = page;
    const corrections = { added: ["Anything"], name: "Someone else", removed: [] };

    await expect(proveWebsite(page, owner, corrections)).resolves.toStrictEqual({
      status: "claimed",
    });

    await expect(
      db.query.brandSites.findFirst({ where: { organizationId } }),
    ).resolves.toMatchObject({ state: "draft" });

    await expect(
      db.query.organizations.findFirst({ where: { id: organizationId }, with: { products: true } }),
    ).resolves.toMatchObject({ name: page.domain, products: [] });

    await expect(getSite(`${page.address}.zoonk.app`)).resolves.toBeNull();

    // Its courses are written already, so nothing else would ask for the first lesson.
    await expect(
      db.$count(tables.followUps, matching.followUps({ kind: "writeAcademy", userId: owner.id })),
    ).resolves.toBe(1);
  });

  it("takes its domain back from a company that showed only a mailbox there", async () => {
    const [byMail, byRecord, owner] = await Promise.all([
      typedPage({ name: "mail" }),
      typedPage({ name: "record" }),
      userFixture(),
    ]);

    const { organization } = await brandSiteFixture();

    const connect = ({ domain }: { domain: string }) =>
      db
        .insert(tables.brandDocuments)
        .values({
          organizationId: organization.id,
          origin: "site",
          proof: "email",
          provedAt: new Date(),
          provedDomain: domain,
          state: "ready",
          title: domain,
          url: `https://${domain}`,
        })
        .returning()
        .then(foundRow);

    const [mailed, recorded] = await Promise.all([connect(byMail), connect(byRecord)]);

    await expect(finishBrandClaim(await startEmail(byMail, owner))).resolves.toMatchObject({
      status: "claimed",
    });

    await expect(proveWebsite(byRecord, owner)).resolves.toMatchObject({ status: "claimed" });

    await expect(
      db.query.brandDocuments.findMany({
        columns: { id: true, provedDomain: true },
        orderBy: { createdAt: "asc" },
        where: { id: { in: [mailed.id, recorded.id] } },
      }),
    ).resolves.toStrictEqual(
      expect.arrayContaining([
        { id: mailed.id, provedDomain: byMail.domain },
        { id: recorded.id, provedDomain: null },
      ]),
    );
  });

  it("goes to whoever runs the website, however many others a stranger connected to it", async () => {
    const [page, stranger, owner] = await Promise.all([typedPage(), userFixture(), userFixture()]);

    await expect(finishBrandClaim(await startEmail(page, stranger))).resolves.toMatchObject({
      status: "claimed",
    });

    const { id } = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({
          organizationId: page.organizationId,
          origin: "site",
          title: "velocino.example",
          url: "https://velocino.example",
        })
        .returning(),
    );

    await expect(proveWebsite(page, owner)).resolves.toMatchObject({ status: "claimed" });

    await expect(ownersOf(page.organizationId)).resolves.toStrictEqual([
      { role: "owner", userId: owner.id },
    ]);

    // Its words would otherwise end up in the owner's lessons.
    await expect(
      db.$count(
        tables.brandDocuments,
        matching.brandDocuments({
          archivedAt: { isNull: true },
          id,
          organizationId: page.organizationId,
        }),
      ),
    ).resolves.toBe(0);
  });

  it("leaves a page two people proved to staff, and gives it whole to the one they pick", async () => {
    const [page, owner, other] = await Promise.all([typedPage(), userFixture(), userFixture()]);
    const { organizationId } = page;

    await expect(proveWebsite(page, owner)).resolves.toMatchObject({ status: "claimed" });
    await expect(proveWebsite(page, other)).resolves.toStrictEqual({ status: "disputed" });
    await expect(proveWebsite(page, other)).resolves.toStrictEqual({ status: "disputed" });

    await db
      .insert(tables.invitations)
      .values({
        email: "teammate@zoonk.test",
        expiresAt: new Date("2099-01-01"),
        inviterId: owner.id,
        organizationId,
      });

    await expect(listClaimDisputes()).resolves.toMatchObject({ status: "forbidden" });

    const { key } = await signInStaffWithPasskey();
    const waiting = await listClaimDisputes();

    const [dispute, ...more] =
      waiting.status === "ready"
        ? waiting.disputes.filter((row) => row.company.id === organizationId)
        : [];

    expect(more).toStrictEqual([]);

    expect(dispute).toMatchObject({
      company: { claimProof: "dns", members: [{ user: { id: owner.id } }] },
      proof: "dns",
      user: { id: other.id },
    });

    await expect(ownersOf(organizationId)).resolves.toMatchObject([{ userId: owner.id }]);

    const settle = () =>
      withApproval(key, (approval) =>
        settleClaimDispute({ approval, disputeId: dispute?.id ?? "", outcome: "granted" }),
      );

    await expect(settle()).resolves.toStrictEqual({ status: "settled" });
    await expect(settle()).resolves.toStrictEqual({ status: "notFound" });

    await expect(ownersOf(organizationId)).resolves.toStrictEqual([
      { role: "owner", userId: other.id },
    ]);

    await expect(
      db.$count(tables.invitations, eq(tables.invitations.organizationId, organizationId)),
    ).resolves.toBe(0);

    const told = vi.mocked(sendEmail).mock.calls.map(([email]) => email.to);

    expect(told).toStrictEqual(expect.arrayContaining([owner.email, other.email]));
  });

  it("keeps an established team when someone else proves the website or its owner does", async () => {
    const [page, owner, other, teammate] = await Promise.all([
      typedPage(),
      userFixture(),
      userFixture(),
      userFixture(),
    ]);

    const { organizationId } = page;
    await finishBrandClaim(await startEmail(page, owner));

    await db.insert(tables.members).values({ organizationId, role: "member", userId: teammate.id });

    await expect(proveWebsite(page, other)).resolves.toStrictEqual({ status: "disputed" });
    await expect(proveWebsite(page, owner)).resolves.toMatchObject({ status: "claimed" });

    await expect(ownersOf(organizationId)).resolves.toHaveLength(2);

    await expect(
      db.query.brandSites.findFirst({ where: { organizationId } }),
    ).resolves.toMatchObject({ claimProof: "dns" });
  });

  it("never lets whoever lost a page to an undo take it again without staff", async () => {
    const [page, owner, other] = await Promise.all([typedPage(), userFixture(), userFixture()]);
    const { organizationId } = page;
    await finishBrandClaim(await startEmail(page, owner));

    await subscriptionFixture({ plan: "company", referenceId: organizationId });

    await expect(proveWebsite(page, other)).resolves.toStrictEqual({ status: "disputed" });

    const { id: disputeId } = foundRow(
      await db.query.brandClaimDisputes.findFirst({ where: { organizationId } }),
    );

    const { key } = await signInStaffWithPasskey();

    await withApproval(key, (approval) =>
      settleClaimDispute({ approval, disputeId, outcome: "granted" }),
    );

    await expect(undoHandover({ disputeId })).resolves.toMatchObject({ status: "approvalNeeded" });

    await expect(
      withApproval(key, (approval) => undoHandover({ approval, disputeId })),
    ).resolves.toStrictEqual({ status: "undone" });

    await expect(proveWebsite(page, other)).resolves.toStrictEqual({ status: "disputed" });
    await expect(ownersOf(organizationId)).resolves.toMatchObject([{ userId: owner.id }]);
  });

  it("mails a company only so many codes, whoever asks, and still takes proof from its website", async () => {
    const [page, founder, ...strangers] = await Promise.all([
      typedPage(),
      ...Array.from({ length: 6 }, () => userFixture()),
    ]);

    const { domain, organizationId } = page;
    const key = `brand-claim-mail:${domain}`;

    const ask = async (user: User, email: string) => {
      await signInAs(user);
      return beginBrandClaim({ email, method: "email", organizationId });
    };

    for (const [index, stranger] of strangers.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- Each account asks after the one before.
      await expect(ask(stranger, `made-up${index}@${domain}`)).resolves.toMatchObject({
        status: "sent",
      });
    }

    vi.mocked(sendEmail).mockClear();

    if (!founder) {
      throw new Error("Missing founder");
    }

    await expect(ask(founder, `ana@${domain}`)).resolves.toStrictEqual({ status: "mailLimited" });

    // The open ones are ten minutes old, and the day has room for more.
    const past = new Date(Date.now() + MS_PER_DAY - 11 * MS_PER_MINUTE);

    await db
      .update(tables.verifications)
      .set({ expiresAt: past })
      .where(eq(tables.verifications.identifier, key));

    await expect(ask(founder, `ana@${domain}`)).resolves.toMatchObject({ status: "sent" });

    await db
      .insert(tables.verifications)
      .values(Array.from({ length: 14 }, () => ({ expiresAt: past, identifier: key, value: "" })));

    await expect(ask(founder, `ana@${domain}`)).resolves.toStrictEqual({ status: "mailLimited" });
    expect(sendEmail).toHaveBeenCalledOnce();

    await expect(proveWebsite(page, founder)).resolves.toMatchObject({ status: "claimed" });
  });

  it("keeps shared inboxes, schools, public mail, lookalikes and another tenant out", () => {
    for (const email of [
      "support",
      "Support+case",
      "catch-all",
      "help.desk",
      "sales",
      "info",
      "billing",
      "feedback",
      "no-reply",
    ]) {
      expect(eligibleAddress({ domain: "elmpond.com", email: `${email}@elmpond.com` })).toBe(false);
    }

    for (const domain of [
      "gmail.com",
      "globo.com",
      "oi.com.br",
      "r7.com",
      "hey.com",
      "mailbox.org",
      "campus.edu",
      "school.ac.uk",
    ]) {
      expect(eligibleAddress({ domain, email: `ana@${domain}` })).toBe(false);
    }

    expect(eligibleAddress({ domain: "elmpond.com", email: "ana@elrnpond.com" })).toBe(false);
    expect(eligibleAddress({ domain: "elmpond.com", email: "ana@notes.elmpond.com" })).toBe(false);
    expect(eligibleAddress({ domain: "a.github.io", email: "ana@b.github.io" })).toBe(false);
  });

  it("accepts a tag only in the head and refuses a file redirected to another domain", async () => {
    const input = { domain: "elmpond.com", method: "tag", token: "test-token" };
    const tag = '<meta name="zoonk-verification" content="test-token">';

    vi.mocked(fetch)
      .mockResolvedValueOnce(html(`<body>${tag}</body>`))
      .mockResolvedValueOnce(html(`<head>${tag}</head>`))
      .mockResolvedValueOnce(
        new PageResponse("", { headers: { location: "https://other.example/" }, status: 302 }),
      )
      .mockResolvedValueOnce(new PageResponse("zoonk-verification=test-token"));

    await expect(checkWebProof(input)).resolves.toBe(false);
    await expect(checkWebProof(input)).resolves.toBe(true);
    await expect(checkWebProof({ ...input, method: "file" })).rejects.toThrow("redirect");
    await expect(checkWebProof({ ...input, method: "file" })).resolves.toBe(true);
  });
});
