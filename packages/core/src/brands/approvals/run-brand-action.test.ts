import { randomUUID } from "node:crypto";
import { db, matching, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { TEAM_LOCK, runTogether } from "../../_test-utils/learner-lock";
import { lockTeam } from "../team/lock-team";
import { type BrandActionInput } from "./brand-actions";
import { runBrandAction } from "./run-brand-action";

async function companyFixture() {
  const { member, organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;
  const teammate = await brandMemberFixture({ organizationId, role: "admin" });
  await signInAs(owner);
  return { organizationId, owner, ownerMember: member, teammate };
}

function readTeam(organizationId: string) {
  return Promise.all([
    db.query.members.findMany({ orderBy: { id: "asc" }, where: { organizationId } }),
    db.query.invitations.findMany({ where: { organizationId } }),
    db.query.brandSites.findFirst({ where: { organizationId } }),
  ]);
}

/** One of each that changes something and asks nothing outside our database. */
function everyChange(memberId: string): BrandActionInput[] {
  return [
    { input: { memberId, role: "member" }, kind: "lowerMemberRole" },
    { input: { email: "new@example.test" }, kind: "inviteMember" },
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
      db.$count(
        tables.verifications,
        matching.verifications({ value: { like: `%${organizationId}%` } }),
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

    await db.delete(tables.members).where(matching.members({ organizationId, userId: admin.id }));

    await expect(readTeam(organizationId)).resolves.toStrictEqual(before);
  });

  it("gives nobody a role that can export people without a passkey, however it's asked", async () => {
    const { organizationId } = await companyFixture();
    const { member } = await brandMemberFixture({ organizationId, role: "member" });
    const memberId = member.id;
    const before = await readTeam(organizationId);

    const answers = await Promise.all(
      [
        { input: { memberId }, kind: "makeAdmin" },
        { input: { memberId }, kind: "makeOwner" },
        { input: { email: "new@example.test" }, kind: "inviteAdmin" },
        { input: { email: "new@example.test" }, kind: "inviteOwner" },
        { input: { memberId, role: "admin" }, kind: "lowerMemberRole" },
        { input: { memberId, role: "owner" }, kind: "lowerMemberRole" },
        { input: { email: "new@example.test", role: "admin" }, kind: "inviteMember" },
      ].map((action) => runBrandAction({ action, organizationId })),
    );

    expect(answers.map(({ status }) => status)).toStrictEqual([
      "approvalNeeded",
      "approvalNeeded",
      "approvalNeeded",
      "approvalNeeded",
      "refused",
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

    const answers = await runTogether({
      lock: (tx) => lockTeam(tx, organizationId),
      runs: [ownerMember.id, other.member.id].map(
        (memberId) => () =>
          runBrandAction({ action: { input: { memberId }, kind: "removeMember" }, organizationId }),
      ),
      statement: TEAM_LOCK,
    });

    expect(answers).toContainEqual(expect.objectContaining({ status: "done" }));
    expect(answers).toContainEqual(expect.objectContaining({ status: "refused" }));

    await expect(
      db.$count(tables.members, matching.members({ organizationId, role: "owner" })),
    ).resolves.toBe(1);
  });

  it("drops the invitations an owner sent when they stop being one", async () => {
    const { organizationId, owner } = await companyFixture();
    const other = await brandMemberFixture({ organizationId, role: "owner" });
    const invitation = { expiresAt: new Date("2099-01-01"), organizationId, role: "owner" };

    await db.insert(tables.invitations).values([
      { ...invitation, email: "friend@example.test", inviterId: other.user.id },
      { ...invitation, email: "colleague@example.test", inviterId: owner.id },
    ]);

    await expect(
      runBrandAction({
        action: { input: { memberId: other.member.id, role: "admin" }, kind: "lowerMemberRole" },
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(
      db.query.invitations.findMany({ columns: { email: true }, where: { organizationId } }),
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
