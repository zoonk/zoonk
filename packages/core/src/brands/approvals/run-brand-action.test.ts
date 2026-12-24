import { randomUUID } from "node:crypto";
import { countRows, likePattern, prisma } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { type BrandActionInput } from "./brand-actions";
import { runBrandAction } from "./run-brand-action";

async function companyFixture() {
  const { member, organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;
  const teammate = await brandMemberFixture({ organizationId, role: "member" });
  await signInAs(owner);
  return { organizationId, owner, ownerMember: member, teammate };
}

function readTeam(organizationId: string) {
  return Promise.all([
    prisma.orm.public.Member.where({ organizationId })
      .orderBy((member) => member.id.asc())
      .all(),
    prisma.orm.public.Invitation.where({ organizationId }).all(),
    prisma.orm.public.BrandSite.where({ organizationId }).first(),
  ]);
}

/** One of each that changes something and asks nothing outside our database. */
function everyChange(memberId: string): BrandActionInput[] {
  return [
    { input: { memberId, role: "admin" }, kind: "changeMemberRole" },
    { input: { email: "new@example.test", role: "member" }, kind: "inviteMember" },
    { input: { memberId }, kind: "removeMember" },
    { input: { allowed: true }, kind: "setToolsSeeTeam" },
    { input: { limitCents: 9900 }, kind: "setMonthlyLimit" },
    { input: {}, kind: "payForApplicants" },
  ];
}

describe(runBrandAction, () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  it("does what an owner presses at once, with no passkey", async () => {
    const { organizationId, teammate } = await companyFixture();

    for (const action of everyChange(teammate.member.id)) {
      // oxlint-disable-next-line no-await-in-loop -- One person presses one after another.
      await expect(runBrandAction({ action, organizationId })).resolves.toStrictEqual({
        status: "done",
      });
    }

    const [members, invitations, site] = await readTeam(organizationId);

    expect(members.map(({ role }) => role)).toStrictEqual(["owner"]);
    expect(invitations).toMatchObject([{ email: "new@example.test", role: "member" }]);

    expect(site).toMatchObject({
      monthlyLimitMicros: 99_000_000n,
      paysJobPrep: true,
      toolsSeeTeam: true,
    });

    await expect(
      countRows(
        prisma.orm.public.Verification.where((verification) =>
          verification.value.like(likePattern.contains(organizationId)),
        ),
      ),
    ).resolves.toBe(0);
  });

  it("changes nothing for an admin, or for another company's owner", async () => {
    const { organizationId, teammate } = await companyFixture();
    const before = await readTeam(organizationId);
    const actions = everyChange(teammate.member.id);

    const pressAll = () =>
      Promise.all(actions.map((action) => runBrandAction({ action, organizationId })));

    const { user: admin } = await brandMemberFixture({ organizationId, role: "admin" });
    await signInAs(admin);
    const asAdmin = await pressAll();

    const { owner: stranger } = await brandSiteFixture();
    await signInAs(stranger);
    const asStranger = await pressAll();

    expect(asAdmin).toStrictEqual(actions.map(() => ({ status: "forbidden" })));
    expect(asStranger).toStrictEqual(actions.map(() => ({ status: "notFound" })));

    await prisma.orm.public.Member.where({ organizationId, role: "admin" }).deleteAndCount();

    await expect(readTeam(organizationId)).resolves.toStrictEqual(before);
  });

  it("only asks for a passkey to make an owner or export people, however it's asked", async () => {
    const { organizationId, teammate } = await companyFixture();
    const memberId = teammate.member.id;
    const before = await readTeam(organizationId);

    const answers = await Promise.all(
      [
        { input: { memberId }, kind: "makeOwner" },
        { input: { email: "new@example.test" }, kind: "inviteOwner" },
        { input: { memberId, role: "owner" }, kind: "changeMemberRole" },
        { input: { email: "new@example.test", role: "owner" }, kind: "inviteMember" },
      ].map((action) => runBrandAction({ action, organizationId })),
    );

    expect(answers.map(({ status }) => status)).toStrictEqual([
      "approvalNeeded",
      "approvalNeeded",
      "invalid",
      "invalid",
    ]);

    await expect(readTeam(organizationId)).resolves.toStrictEqual(before);
  });

  it.each([
    null,
    { input: {}, kind: "constructor" },
    { input: {}, kind: "__proto__" },
    { input: {}, kind: { not: "removeMember" } },
  ])("refuses a member who asks for what isn't an action: %j", async (action) => {
    const { organizationId } = await companyFixture();
    const { user } = await brandMemberFixture({ organizationId, role: "member" });
    await signInAs(user);

    await expect(runBrandAction({ action, organizationId })).resolves.toStrictEqual({
      status: "invalid",
    });
  });

  it("never leaves a company without an owner, even when both removals run at once", async () => {
    const { organizationId, ownerMember } = await companyFixture();
    const other = await brandMemberFixture({ organizationId, role: "owner" });

    const answers = await Promise.all(
      [ownerMember.id, other.member.id].map((memberId) =>
        runBrandAction({ action: { input: { memberId }, kind: "removeMember" }, organizationId }),
      ),
    );

    expect(answers).toContainEqual(expect.objectContaining({ status: "done" }));
    expect(answers).toContainEqual(expect.objectContaining({ status: "refused" }));

    await expect(
      countRows(prisma.orm.public.Member.where({ organizationId, role: "owner" })),
    ).resolves.toBe(1);
  });

  it("drops the invitations an owner sent when they stop being one", async () => {
    const { organizationId, owner } = await companyFixture();
    const other = await brandMemberFixture({ organizationId, role: "owner" });
    const invitation = { expiresAt: new Date("2099-01-01"), organizationId, role: "owner" };

    await prisma.orm.public.Invitation.createAndCount([
      { ...invitation, email: "friend@example.test", inviterId: other.user.id },
      { ...invitation, email: "colleague@example.test", inviterId: owner.id },
    ]);

    await expect(
      runBrandAction({
        action: { input: { memberId: other.member.id, role: "admin" }, kind: "changeMemberRole" },
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(
      prisma.orm.public.Invitation.where({ organizationId }).select("email").all(),
    ).resolves.toStrictEqual([{ email: "colleague@example.test" }]);
  });

  it("refuses another company's member the same way as one that doesn't exist", async () => {
    const [{ organizationId }, elsewhere] = await Promise.all([
      companyFixture(),
      brandSiteFixture(),
    ]);

    const { user } = await brandMemberFixture({ organizationId, role: "owner" });
    await signInAs(user);

    const remove = (memberId: string) =>
      runBrandAction({ action: { input: { memberId }, kind: "removeMember" }, organizationId });

    const theirs = await remove(elsewhere.member.id);

    expect(theirs).toStrictEqual({ problem: "gone", status: "refused" });
    await expect(remove(randomUUID())).resolves.toStrictEqual(theirs);
  });
});
