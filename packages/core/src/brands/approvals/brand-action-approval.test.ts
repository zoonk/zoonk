import { randomUUID } from "node:crypto";
import { countRows, found, prisma } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  brandMemberFixture,
  openBrandAction,
  signBrandAction,
  signInAs,
  signInWithPasskey,
} from "../../_test-utils/brand-member";
import { approveBrandAction, getBrandActionRequest } from "./brand-action-approval";
import { type BrandActionInput } from "./brand-actions";
import { requestBrandAction } from "./request-brand-action";

function makeAdmin(memberId: string): BrandActionInput {
  return { input: { memberId, role: "admin" }, kind: "changeMemberRole" };
}

async function teamFixture() {
  const { member, organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;
  const teammate = await brandMemberFixture({ organizationId, role: "member" });
  const key = await signInWithPasskey(owner);
  return { key, organization, organizationId, owner, ownerMember: member, teammate };
}

function roleOf(memberId: string) {
  return prisma.orm.public.Member.where({ id: memberId }).select("role").first();
}

describe(approveBrandAction, () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  it("runs only after the person's passkey signs what the page showed, then once", async () => {
    const { key, organization, organizationId, teammate } = await teamFixture();
    const memberId = teammate.member.id;
    const requestId = await openBrandAction({ action: makeAdmin(memberId), organizationId });

    await expect(getBrandActionRequest(requestId)).resolves.toMatchObject({
      action: { details: { email: teammate.user.email, role: "admin" }, kind: "changeMemberRole" },
      company: { name: organization.name },
      status: "ready",
    });

    const signed = await signBrandAction({ key, requestId });

    await expect(roleOf(memberId)).resolves.toStrictEqual({ role: "member" });

    const answers = await Promise.all([approveBrandAction(signed), approveBrandAction(signed)]);

    expect(answers.filter((answer) => answer.status === "done")).toHaveLength(1);
    await expect(roleOf(memberId)).resolves.toStrictEqual({ role: "admin" });

    await expect(approveBrandAction(signed)).resolves.toStrictEqual({
      returnTo: `https://${organization.slug}.zoonk.app/dashboard/settings/team`,
      status: "done",
    });
  });

  it("refuses a signature for another request, another passkey or a changed screen", async () => {
    const { key, organizationId, owner, teammate } = await teamFixture();
    const action = makeAdmin(teammate.member.id);

    const [requestId, other] = await Promise.all([
      openBrandAction({ action, organizationId }),
      openBrandAction({ action, organizationId }),
    ]);

    const signed = await signBrandAction({ key, requestId });
    await signBrandAction({ key, requestId: other });

    await expect(approveBrandAction({ ...signed, requestId: other })).resolves.toStrictEqual({
      status: "approvalRefused",
    });

    const stranger = await signInWithPasskey(await userFixture());

    await found(
      prisma.orm.public.User.where({ id: teammate.user.id }).updateAll({ name: "Someone" }),
    );

    await signInAs(owner);

    await expect(approveBrandAction(signed)).resolves.toStrictEqual({ status: "changed" });

    const forged = await signBrandAction({ key: stranger, requestId });

    await expect(approveBrandAction(forged)).resolves.toStrictEqual({ status: "approvalRefused" });
    await expect(roleOf(teammate.member.id)).resolves.toStrictEqual({ role: "member" });
  });

  it("belongs to the person who asked, for as long as they hold the role", async () => {
    const { key, organizationId, owner, teammate } = await teamFixture();
    const action = makeAdmin(teammate.member.id);
    const requestId = await openBrandAction({ action, organizationId });
    const signed = await signBrandAction({ key, requestId });

    const second = await brandMemberFixture({ organizationId, role: "owner" });
    await signInWithPasskey(second.user);

    await expect(getBrandActionRequest(requestId)).resolves.toStrictEqual({ status: "notFound" });
    await expect(approveBrandAction(signed)).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(owner);

    await prisma.orm.public.Member.where({ organizationId, userId: owner.id }).updateAndCount({
      role: "admin",
    });

    await expect(approveBrandAction(signed)).resolves.toStrictEqual({ status: "forbidden" });

    await prisma.orm.public.Member.where({ organizationId, userId: owner.id }).deleteAndCount();

    await expect(approveBrandAction(signed)).resolves.toStrictEqual({ status: "notFound" });
    await expect(roleOf(teammate.member.id)).resolves.toStrictEqual({ role: "member" });
  });

  it("refuses another company's member the same way as one that doesn't exist", async () => {
    const [{ organizationId }, elsewhere] = await Promise.all([teamFixture(), brandSiteFixture()]);

    const ask = (memberId: string) =>
      requestBrandAction({ action: makeAdmin(memberId), organizationId });

    const { user } = await brandMemberFixture({ organizationId, role: "owner" });
    await signInAs(user);

    const theirs = await ask(elsewhere.member.id);

    expect(theirs).toStrictEqual({ problem: "gone", status: "refused" });
    await expect(ask(randomUUID())).resolves.toStrictEqual(theirs);

    await expect(
      requestBrandAction({
        action: makeAdmin(elsewhere.member.id),
        organizationId: elsewhere.organization.id,
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it.each([
    null,
    { input: {}, kind: "constructor" },
    { input: {}, kind: "__proto__" },
    { input: {}, kind: { not: "removeMember" } },
  ])("refuses a member who asks for what isn't an action: %j", async (action) => {
    const { organizationId } = await teamFixture();
    const { user } = await brandMemberFixture({ organizationId, role: "member" });
    await signInAs(user);

    await expect(requestBrandAction({ action, organizationId })).resolves.toStrictEqual({
      status: "invalid",
    });
  });

  it("never leaves a company without an owner, even when both removals run at once", async () => {
    const { key, organizationId, ownerMember } = await teamFixture();
    const other = await brandMemberFixture({ organizationId, role: "owner" });

    const signRemoval = async (memberId: string) =>
      signBrandAction({
        key,
        requestId: await openBrandAction({
          action: { input: { memberId }, kind: "removeMember" },
          organizationId,
        }),
      });

    const signed = [await signRemoval(ownerMember.id), await signRemoval(other.member.id)];
    const answers = await Promise.all(signed.map((approval) => approveBrandAction(approval)));

    expect(answers).toContainEqual(expect.objectContaining({ status: "done" }));
    expect(answers).toContainEqual(expect.objectContaining({ status: "refused" }));

    await expect(
      countRows(prisma.orm.public.Member.where({ organizationId, role: "owner" })),
    ).resolves.toBe(1);
  });

  it("drops the invitations an owner sent when they stop being one", async () => {
    const { key, organizationId, owner } = await teamFixture();
    const other = await brandMemberFixture({ organizationId, role: "owner" });
    const invitation = { expiresAt: new Date("2099-01-01"), organizationId, role: "owner" };

    await prisma.orm.public.Invitation.createAndCount([
      { ...invitation, email: "friend@example.test", inviterId: other.user.id },
      { ...invitation, email: "colleague@example.test", inviterId: owner.id },
    ]);

    const requestId = await openBrandAction({ action: makeAdmin(other.member.id), organizationId });

    await expect(
      approveBrandAction(await signBrandAction({ key, requestId })),
    ).resolves.toMatchObject({ status: "done" });

    await expect(
      prisma.orm.public.Invitation.where({ organizationId }).select("email").all(),
    ).resolves.toStrictEqual([{ email: "colleague@example.test" }]);
  });

  it("can be approved again when running it failed", async () => {
    const { key, organizationId } = await teamFixture();
    const email = `${randomUUID()}@example.test`;
    const action: BrandActionInput = { input: { email, role: "member" }, kind: "inviteMember" };
    const requestId = await openBrandAction({ action, organizationId });

    vi.mocked(sendEmail).mockResolvedValueOnce({ data: null, error: new Error("offline") });

    await expect(approveBrandAction(await signBrandAction({ key, requestId }))).rejects.toThrow(
      "offline",
    );

    await expect(
      approveBrandAction(await signBrandAction({ key, requestId })),
    ).resolves.toMatchObject({ status: "done" });

    await expect(
      countRows(prisma.orm.public.Invitation.where({ email, organizationId, status: "pending" })),
    ).resolves.toBe(1);
  });
});
