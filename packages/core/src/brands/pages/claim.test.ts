import { randomUUID } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { prisma } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { Response as PageResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { getSession } from "../../users/get-session";
import { beginBrandClaim, finishBrandClaim } from "./claim";
import { listClaimDisputes, settleClaimDispute } from "./claim-disputes";
import { undoHandover } from "./handovers";
import { checkBrandPreview } from "./preview";
import { checkWebProof, eligibleAddress } from "./proofs";
import { requestBrandPage } from "./request-page";

vi.mock("node:dns/promises", () => ({ resolveTxt: vi.fn() }));

const html = (body: string) => new PageResponse(body, { headers: { "content-type": "text/html" } });

async function setup() {
  const slug = `elm${randomUUID().replaceAll("-", "")}`;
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

  const token = vi.mocked(sendEmail).mock.calls.at(-1)?.[0].subject.match(/\d{6}/u)?.[0];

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

    await expect(checkBrandPreview(page)).resolves.toBe(true);

    const a = await startEmail(page, owner);
    const b = await startEmail(page, other);
    const first = await sessionOf(owner);
    const second = await sessionOf(other);
    vi.mocked(getSession).mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const results = await Promise.all([finishBrandClaim(a), finishBrandClaim(b)]);

    expect(results.filter((result) => result.status === "claimed")).toHaveLength(1);
    await expect(checkBrandPreview(page)).resolves.toBe(false);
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

  it("blocks reserved and visually similar names and gives a released name no access to the previous site", async () => {
    const [original, second, owner, other] = await Promise.all([
      setup(),
      setup(),
      userFixture(),
      userFixture(),
    ]);

    await signInAs(other);
    const claim = { method: "dns" as const, organizationId: second.organizationId };

    await expect(beginBrandClaim({ ...claim, slug: "admin" })).resolves.toMatchObject({
      status: "reserved",
    });

    await expect(beginBrandClaim({ ...claim, slug: original.slug })).resolves.toMatchObject({
      status: "taken",
    });

    await expect(
      beginBrandClaim({ ...claim, slug: original.slug.replace("elm", "elrn") }),
    ).resolves.toMatchObject({ status: "lookalike" });

    const moved = await startEmail({ ...original, slug: `new${original.slug}` }, owner);

    await expect(finishBrandClaim(moved)).resolves.toMatchObject({ status: "claimed" });

    const reused = await startEmail({ ...second, slug: original.slug }, other);

    await expect(finishBrandClaim(reused)).resolves.toMatchObject({ status: "claimed" });
    await expect(checkBrandPreview(original)).resolves.toBe(false);

    await expect(
      prisma.member.findFirst({
        where: { organizationId: original.organizationId, userId: other.id },
      }),
    ).resolves.toBeNull();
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

  it("sends an address only so many codes, however many accounts ask", async () => {
    const [page, ...users] = await Promise.all([
      setup(),
      ...Array.from({ length: 6 }, () => userFixture()),
    ]);

    const last = users.pop();

    for (const user of users) {
      // oxlint-disable-next-line no-await-in-loop -- Each account asks after the one before.
      await startEmail(page, user);
    }

    await expect(last && startEmail(page, last)).rejects.toThrow("limited");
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

    for (const domain of ["gmail.com", "campus.edu", "school.ac.uk"]) {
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
        new PageResponse("", { headers: { location: "https://other.com/" }, status: 302 }),
      )
      .mockResolvedValueOnce(new PageResponse("zoonk-verification=test-token"));

    await expect(checkWebProof(input)).resolves.toBe(false);
    await expect(checkWebProof(input)).resolves.toBe(true);
    await expect(checkWebProof({ ...input, method: "file" })).rejects.toThrow("redirect");
    await expect(checkWebProof({ ...input, method: "file" })).resolves.toBe(true);
  });
});
