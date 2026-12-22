import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { getTeamInvitation, joinTeam } from "./invitations";
import { type BrandRole } from "./roles";

async function invited(role: BrandRole = "admin", verified = true) {
  const [{ organization, owner }, user] = await Promise.all([brandSiteFixture(), userFixture()]);
  const organizationId = organization.id;

  const [invitation] = await Promise.all([
    prisma.invitation.create({
      data: {
        email: user.email,
        expiresAt: new Date("2099-01-01"),
        inviterId: owner.id,
        organizationId,
        role,
      },
    }),
    prisma.user.update({ data: { emailVerified: verified }, where: { id: user.id } }),
  ]);

  return { invitation, organization, organizationId, user };
}

function rolesOf(organizationId: string, userId: string) {
  return prisma.member.findMany({ select: { role: true }, where: { organizationId, userId } });
}

describe(joinTeam, () => {
  it("adds the invited person once, however many times they accept", async () => {
    const { invitation, organization, organizationId, user } = await invited();
    await signInAs(user);

    await expect(getTeamInvitation(invitation.id)).resolves.toMatchObject({
      company: { name: organization.name },
      role: "admin",
      status: "ready",
    });

    const answers = await Promise.all([joinTeam(invitation.id), joinTeam(invitation.id)]);

    expect(answers.map((answer) => answer.status).toSorted()).toStrictEqual(["joined", "notFound"]);
    await expect(rolesOf(organizationId, user.id)).resolves.toStrictEqual([{ role: "admin" }]);
  });

  it("refuses anyone but the proved owner of the address it was sent to", async () => {
    const [sent, unproved] = await Promise.all([invited(), invited("owner", false)]);
    const pattern = sent.user.email.replaceAll("-", "_");
    const stranger = await userFixture({ email: pattern });
    await prisma.user.update({ data: { emailVerified: true }, where: { id: stranger.id } });

    await signInAs(stranger);

    const answers = [
      await getTeamInvitation(sent.invitation.id),
      await joinTeam(sent.invitation.id),
      await joinTeam(randomUUID()),
    ];

    await signInAs(unproved.user);
    answers.push(await joinTeam(unproved.invitation.id));

    expect(answers).toStrictEqual(answers.map(() => ({ status: "notFound" })));
    await expect(rolesOf(sent.organizationId, stranger.id)).resolves.toStrictEqual([]);
  });

  it("refuses an expired invitation, and never takes a role away", async () => {
    const { invitation, organizationId } = await invited("member");
    const { user } = await brandMemberFixture({ organizationId, role: "owner" });
    const where = { id: invitation.id };

    await prisma.user.update({ data: { emailVerified: true }, where: { id: user.id } });
    await prisma.invitation.update({ data: { email: user.email }, where });
    await signInAs(user);

    await expect(joinTeam(invitation.id)).resolves.toMatchObject({ status: "joined" });
    await expect(rolesOf(organizationId, user.id)).resolves.toStrictEqual([{ role: "owner" }]);

    await prisma.invitation.update({
      data: { expiresAt: new Date(Date.now() - 1000), status: "pending" },
      where,
    });

    await expect(joinTeam(invitation.id)).resolves.toStrictEqual({ status: "notFound" });
  });
});
