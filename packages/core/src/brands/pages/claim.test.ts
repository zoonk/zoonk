import { randomUUID } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { Response as PageResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { getSession } from "../../users/get-session";
import { getSite } from "../sites/get-site";
import { checkName, companyAddress, suggestAddress } from "./address";
import { beginBrandClaim, finishBrandClaim } from "./claim";
import { listClaimDisputes, settleClaimDispute } from "./claim-disputes";
import { eligibleAddress } from "./company-email";
import { undoHandover } from "./handovers";
import { nameBrandPage } from "./name-page";
import { checkBrandPreview, findPrivatePage } from "./preview";
import { checkWebProof } from "./proofs";
import { requestBrandPage } from "./request-page";

vi.mock("node:dns/promises", () => ({ resolveTxt: vi.fn() }));

const judge = vi.hoisted(() =>
  vi.fn<(input: { address: string }) => Promise<{ data: { verdict: string } }>>(),
);

vi.mock("@zoonk/ai/tasks/brands/check-brand-address", () => ({ checkBrandAddress: judge }));

const html = (body: string) => new PageResponse(body, { headers: { "content-type": "text/html" } });

async function setup(prefix = "elm", rest = randomUUID().replaceAll("-", "")) {
  const slug = prefix + rest;
  const domain = `${slug}.com`;

  const [one, two] = await Promise.all([
    requestBrandPage({ locale: "en", website: domain }),
    requestBrandPage({ locale: "pt", website: `https://www.${domain}/help` }),
  ]);

  expect(two).toStrictEqual(one);

  if (one.status !== "accepted" || !one.job || !one.previewKey) {
    throw new Error("Missing page");
  }

  const { organizationId } = one.job;
  await prisma.brandSite.update({ data: { state: "ready" }, where: { organizationId } });
  return { domain, organizationId, previewKey: one.previewKey, slug };
}

async function startEmail(
  page: Awaited<ReturnType<typeof setup>>,
  user: Awaited<ReturnType<typeof userFixture>>,
) {
  await signInAs(user);

  const input = {
    email: `ana@${page.domain}`,
    method: "email" as const,
    organizationId: page.organizationId,
    slug: page.slug,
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

/** `user` proves the website with the record they were given, and returns what the claim answered. */
async function proveWebsite(page: { organizationId: string; slug: string }, user: User) {
  await signInAs(user);

  const input = { method: "dns" as const, organizationId: page.organizationId, slug: page.slug };

  const proof = await beginBrandClaim(input);

  if (proof.status !== "proof") {
    throw new Error(proof.status);
  }

  vi.mocked(resolveTxt).mockResolvedValue([[proof.record.value]]);
  return finishBrandClaim({ ...input, id: proof.id, token: proof.token });
}

function ownersOf(organizationId: string) {
  return prisma.member.findMany({
    select: { role: true, userId: true },
    where: { organizationId },
  });
}

describe("Page claims", () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  it("limits a code to one person, site, address, method and attempt", async () => {
    const [page, owner, other] = await Promise.all([setup(), userFixture(), userFixture()]);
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
    await prisma.verification.update({ data: { expiresAt: new Date(0) }, where: { id: fresh.id } });

    await expect(finishBrandClaim(fresh)).resolves.toMatchObject({ status: "expired" });
  });

  it("settles two claimants once, invalidates the private link and lets DNS replace a provisional owner", async () => {
    const [page, owner, other] = await Promise.all([setup(), userFixture(), userFixture()]);
    const { organizationId, slug } = page;

    const link = { previewKey: page.previewKey, slug: `${slug}-com` };

    await expect(checkBrandPreview(link)).resolves.toBe(true);

    const a = await startEmail(page, owner);
    const b = await startEmail(page, other);
    const first = await sessionOf(owner);
    const second = await sessionOf(other);
    vi.mocked(getSession).mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const results = await Promise.all([finishBrandClaim(a), finishBrandClaim(b)]);

    expect(results.filter((result) => result.status === "claimed")).toHaveLength(1);
    await expect(checkBrandPreview(link)).resolves.toBe(false);
    await expect(prisma.member.count({ where: { organizationId } })).resolves.toBe(1);

    const challenger = results[0].status === "claimed" ? other : owner;
    await signInAs(challenger);
    const input = { method: "dns" as const, organizationId, slug };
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

    await expect(prisma.member.findMany({ where: { organizationId } })).resolves.toMatchObject([
      { role: "owner", userId: challenger.id },
    ]);
  });

  it("takes its domain back from a company that showed only a mailbox there", async () => {
    const [byMail, byRecord, owner] = await Promise.all([
      setup("mail"),
      setup("record"),
      userFixture(),
    ]);

    const { organization } = await brandSiteFixture();

    const connect = ({ domain }: { domain: string }) =>
      prisma.brandDocument.create({
        data: {
          organizationId: organization.id,
          origin: "site",
          proof: "email",
          provedAt: new Date(),
          provedDomain: domain,
          state: "ready",
          title: domain,
          url: `https://${domain}`,
        },
      });

    const [mailed, recorded] = await Promise.all([connect(byMail), connect(byRecord)]);

    await expect(finishBrandClaim(await startEmail(byMail, owner))).resolves.toMatchObject({
      status: "claimed",
    });

    await expect(proveWebsite(byRecord, owner)).resolves.toMatchObject({ status: "claimed" });

    await expect(
      prisma.brandDocument.findMany({
        orderBy: { createdAt: "asc" },
        select: { id: true, provedDomain: true },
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
    const [page, stranger, owner] = await Promise.all([setup(), userFixture(), userFixture()]);

    await expect(finishBrandClaim(await startEmail(page, stranger))).resolves.toMatchObject({
      status: "claimed",
    });

    const { id } = await prisma.brandDocument.create({
      data: {
        organizationId: page.organizationId,
        origin: "site",
        title: "velocino.example",
        url: "https://velocino.example",
      },
    });

    await expect(proveWebsite(page, owner)).resolves.toMatchObject({ status: "claimed" });

    await expect(ownersOf(page.organizationId)).resolves.toStrictEqual([
      { role: "owner", userId: owner.id },
    ]);

    // Its words would otherwise end up in the owner's lessons.
    await expect(prisma.brandDocument.findUnique({ where: { id } })).resolves.toMatchObject({
      archivedAt: expect.any(Date),
    });
  });

  it("gives a page the address its company picks, and never one that reads as someone else's", async () => {
    const [page, owner] = await Promise.all([setup("get"), userFixture()]);
    const { organizationId } = page;
    const short = page.slug.replace("get", "");
    const picked = `better-days-${short}`;
    await signInAs(owner);
    const claim = { method: "dns" as const, organizationId };

    judge.mockImplementation(({ address }) =>
      Promise.resolve({ data: { verdict: address.startsWith("chase") ? "someoneElse" : "fits" } }),
    );

    for (const [slug, status] of [
      [`chase-${short}`, "taken"],
      ["admin", "reserved"],
      ["learn", "reserved"],
      ["1earn", "reserved"],
      ["log-in", "reserved"],
      ["password", "reserved"],
      [`zo0nk-${short}`, "reserved"],
      ["ab", "reserved"],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- Each name is asked for by the same person.
      await expect(beginBrandClaim({ ...claim, slug })).resolves.toStrictEqual({ status });
    }

    const proof = await beginBrandClaim({ ...claim, slug: picked });

    if (proof.status !== "proof") {
      throw new Error(proof.status);
    }

    vi.mocked(resolveTxt).mockResolvedValue([[proof.record.value]]);
    const finish = { ...claim, id: proof.id, token: proof.token };

    // Another name than the one the proof was asked with is judged like any other.
    await expect(finishBrandClaim({ ...finish, slug: `chase-${short}` })).resolves.toStrictEqual({
      status: "taken",
    });

    judge.mockClear();

    await expect(finishBrandClaim({ ...finish, slug: picked })).resolves.toStrictEqual({
      slug: picked,
      status: "claimed",
    });

    expect(judge).not.toHaveBeenCalled();

    // Its own website's name, taken by nobody, is still what it could have had without asking.
    await expect(
      checkName({ domain: page.domain, organizationId, slug: page.slug, tx: prisma }),
    ).resolves.toBe("available");

    const name = (approval?: PasskeyAssertion) =>
      nameBrandPage({ approval, organizationId, slug: `famous${short}` });

    await expect(name()).resolves.toStrictEqual({ status: "forbidden" });

    const { key } = await signInStaffWithPasskey();

    await expect(withApproval(key, name)).resolves.toStrictEqual({ status: "named" });

    await expect(getSite(`${picked}.zoonk.app`)).resolves.toMatchObject({
      organizationId,
      slug: `famous${short}`,
    });
  });

  it("gives a short name to whoever proves it first, never to a page someone only typed", async () => {
    const [page, owner, other] = await Promise.all([setup(), userFixture(), userFixture()]);
    const typed = await requestBrandPage({ locale: "en", website: `${page.slug}.org` });

    expect(typed).toMatchObject({ slug: `${page.slug}-org`, status: "accepted" });

    if (typed.status !== "accepted" || !typed.job) {
      throw new Error("Missing page");
    }

    const { organizationId } = typed.job;
    await prisma.brandSite.update({ data: { state: "ready" }, where: { organizationId } });

    await expect(proveWebsite(page, owner)).resolves.toStrictEqual({
      slug: page.slug,
      status: "claimed",
    });

    // The link we sent opens the page at the address it has now.
    await expect(findPrivatePage(page.previewKey)).resolves.toBe(`https://${page.slug}.zoonk.app/`);

    const late = { organizationId, slug: page.slug };

    await expect(proveWebsite(late, other)).rejects.toThrow("taken");

    await expect(
      suggestAddress({
        asked: page.slug,
        domain: `${page.slug}.org`,
        name: "Elm",
        organizationId,
        slug: typed.slug,
      }),
    ).resolves.toBe(`${page.slug}-org`);
  });

  it("moves a page someone only typed out of the way of the company whose name it looks like", async () => {
    const [page, owner] = await Promise.all([setup(), userFixture()]);
    // "ac.me", typed by anyone, against acme.com's own name.
    const typed = await requestBrandPage({ locale: "en", website: `${page.slug.slice(0, -2)}.ai` });

    const company = await setup(`${page.slug.slice(0, -2)}ai`, "");

    if (typed.status !== "accepted" || !typed.previewKey) {
      throw new Error("Missing page");
    }

    await expect(proveWebsite(company, owner)).resolves.toStrictEqual({
      slug: company.slug,
      status: "claimed",
    });

    const link = await findPrivatePage(typed.previewKey);

    expect(link).toContain(`https://${typed.slug}-`);
    expect(link).toContain(`/open/${typed.previewKey}`);
  });

  it("keeps the address of a page we sent to a company from whoever proves a website spelled like it", async () => {
    const [sent, stranger] = await Promise.all([setup(), userFixture()]);

    await prisma.brandSite.update({
      data: { prospectedAt: new Date() },
      where: { organizationId: sent.organizationId },
    });

    const typed = await requestBrandPage({ locale: "en", website: `${sent.slug}-com.net` });

    if (typed.status !== "accepted" || !typed.job) {
      throw new Error("Missing page");
    }

    const { organizationId } = typed.job;
    await prisma.brandSite.update({ data: { state: "ready" }, where: { organizationId } });

    await expect(
      proveWebsite({ organizationId, slug: `${sent.slug}-com` }, stranger),
    ).rejects.toThrow("taken");

    await expect(
      proveWebsite({ organizationId, slug: typed.slug }, stranger),
    ).resolves.toMatchObject({ status: "claimed" });
  });

  it("keeps a company's name from a free address under a hosting service", async () => {
    const [page, stranger] = await Promise.all([setup(), userFixture()]);
    const domain = `${page.slug}.pages.dev`;
    const typed = await requestBrandPage({ locale: "en", website: domain });

    expect(typed).toMatchObject({ slug: `${page.slug}-pages-dev`, status: "accepted" });

    if (typed.status !== "accepted" || !typed.job) {
      throw new Error("Missing page");
    }

    const { organizationId } = typed.job;
    await prisma.brandSite.update({ data: { state: "ready" }, where: { organizationId } });

    // Asked for, it's judged like any name its website doesn't spell.
    judge.mockResolvedValue({ data: { verdict: "someoneElse" } });

    await expect(proveWebsite({ organizationId, slug: page.slug }, stranger)).rejects.toThrow(
      "taken",
    );

    await expect(
      suggestAddress({ asked: null, domain, name: page.slug, organizationId, slug: typed.slug }),
    ).resolves.toBe(typed.slug);

    // A host the public list doesn't know is read as the host's own site, which no customer proves.
    expect(companyAddress(`${page.slug}.wordpress.com`)?.domain).toBe("wordpress.com");
  });

  it("leaves a page two people proved to staff, and gives it whole to the one they pick", async () => {
    const [page, owner, other] = await Promise.all([setup(), userFixture(), userFixture()]);
    const { organizationId } = page;

    await expect(proveWebsite(page, owner)).resolves.toMatchObject({ status: "claimed" });
    await expect(proveWebsite(page, other)).resolves.toStrictEqual({ status: "disputed" });
    await expect(proveWebsite(page, other)).resolves.toStrictEqual({ status: "disputed" });

    await prisma.invitation.create({
      data: {
        email: "teammate@zoonk.test",
        expiresAt: new Date("2099-01-01"),
        inviterId: owner.id,
        organizationId,
      },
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

    await expect(prisma.invitation.count({ where: { organizationId } })).resolves.toBe(0);

    const told = vi.mocked(sendEmail).mock.calls.map(([email]) => email.to);

    expect(told).toStrictEqual(expect.arrayContaining([owner.email, other.email]));
  });

  it("keeps an established team when someone else proves the website or its owner does", async () => {
    const [page, owner, other, teammate] = await Promise.all([
      setup(),
      userFixture(),
      userFixture(),
      userFixture(),
    ]);

    const { organizationId } = page;
    await finishBrandClaim(await startEmail(page, owner));

    await prisma.member.create({ data: { organizationId, role: "member", userId: teammate.id } });

    await expect(proveWebsite(page, other)).resolves.toStrictEqual({ status: "disputed" });
    await expect(proveWebsite(page, owner)).resolves.toMatchObject({ status: "claimed" });

    await expect(ownersOf(organizationId)).resolves.toHaveLength(2);

    await expect(prisma.brandSite.findUnique({ where: { organizationId } })).resolves.toMatchObject(
      { claimProof: "dns" },
    );
  });

  it("never lets whoever lost a page to an undo take it again without staff", async () => {
    const [page, owner, other] = await Promise.all([setup(), userFixture(), userFixture()]);
    const { organizationId } = page;
    await finishBrandClaim(await startEmail(page, owner));

    await prisma.subscription.create({
      data: { plan: "company", referenceId: organizationId, status: "active" },
    });

    await expect(proveWebsite(page, other)).resolves.toStrictEqual({ status: "disputed" });

    const { id: disputeId } = await prisma.brandClaimDispute.findFirstOrThrow({
      where: { organizationId },
    });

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
      setup(),
      ...Array.from({ length: 6 }, () => userFixture()),
    ]);

    const { domain, organizationId } = page;
    const key = `brand-claim-mail:${domain}`;

    const ask = async (user: User, email: string) => {
      await signInAs(user);
      return beginBrandClaim({ email, method: "email", organizationId, slug: page.slug });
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

    await prisma.verification.updateMany({ data: { expiresAt: past }, where: { identifier: key } });

    await expect(ask(founder, `ana@${domain}`)).resolves.toMatchObject({ status: "sent" });

    await prisma.verification.createMany({
      data: Array.from({ length: 14 }, () => ({ expiresAt: past, identifier: key, value: "" })),
    });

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
