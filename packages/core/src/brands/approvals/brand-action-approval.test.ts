import { randomUUID } from "node:crypto";
import { db, eq, matching, tables } from "@zoonk/db";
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
import { runBrandAction } from "./run-brand-action";

function makeOwner(memberId: string): BrandActionInput {
  return { input: { memberId }, kind: "makeOwner" };
}

async function teamFixture() {
  const { member, organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;
  const teammate = await brandMemberFixture({ organizationId, role: "member" });
  const key = await signInWithPasskey(owner);
  return { key, organization, organizationId, owner, ownerMember: member, teammate };
}

function roleOf(memberId: string) {
  return db.query.members.findFirst({ columns: { role: true }, where: { id: memberId } });
}

describe(approveBrandAction, () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  it("runs only after the person's passkey signs what the page showed, then once", async () => {
    const { key, organization, organizationId, teammate } = await teamFixture();
    const memberId = teammate.member.id;
    const requestId = await openBrandAction({ action: makeOwner(memberId), organizationId });

    await expect(getBrandActionRequest(requestId)).resolves.toMatchObject({
      action: { details: { email: teammate.user.email }, kind: "makeOwner" },
      company: { name: organization.name },
      status: "ready",
    });

    const signed = await signBrandAction({ key, requestId });

    await expect(roleOf(memberId)).resolves.toStrictEqual({ role: "member" });

    const answers = await Promise.all([approveBrandAction(signed), approveBrandAction(signed)]);

    expect(answers.filter((answer) => answer.status === "done")).toHaveLength(1);
    await expect(roleOf(memberId)).resolves.toStrictEqual({ role: "owner" });

    await expect(approveBrandAction(signed)).resolves.toStrictEqual({
      returnTo: `https://${organization.slug}.zoonk.app/dashboard/settings/team`,
      status: "done",
    });
  });

  it("refuses a signature for another request, another passkey or a changed screen", async () => {
    const { key, organizationId, owner, teammate } = await teamFixture();
    const action = makeOwner(teammate.member.id);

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

    await db
      .update(tables.users)
      .set({ name: "Someone" })
      .where(eq(tables.users.id, teammate.user.id));

    await signInAs(owner);

    await expect(approveBrandAction(signed)).resolves.toStrictEqual({ status: "changed" });

    const forged = await signBrandAction({ key: stranger, requestId });

    await expect(approveBrandAction(forged)).resolves.toStrictEqual({ status: "approvalRefused" });
    await expect(roleOf(teammate.member.id)).resolves.toStrictEqual({ role: "member" });
  });

  it("belongs to the person who asked, for as long as they hold the role", async () => {
    const { key, organizationId, owner, teammate } = await teamFixture();
    const action = makeOwner(teammate.member.id);
    const requestId = await openBrandAction({ action, organizationId });
    const signed = await signBrandAction({ key, requestId });

    const second = await brandMemberFixture({ organizationId, role: "owner" });
    await signInWithPasskey(second.user);

    await expect(getBrandActionRequest(requestId)).resolves.toStrictEqual({ status: "notFound" });
    await expect(approveBrandAction(signed)).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(owner);

    await db
      .update(tables.members)
      .set({ role: "admin" })
      .where(matching.members({ organizationId, userId: owner.id }));

    await expect(approveBrandAction(signed)).resolves.toStrictEqual({ status: "forbidden" });

    await db.delete(tables.members).where(matching.members({ organizationId, userId: owner.id }));

    await expect(approveBrandAction(signed)).resolves.toStrictEqual({ status: "notFound" });
    await expect(roleOf(teammate.member.id)).resolves.toStrictEqual({ role: "member" });
  });

  it("refuses another company's member the same way as one that doesn't exist", async () => {
    const [{ organizationId }, elsewhere] = await Promise.all([teamFixture(), brandSiteFixture()]);

    const ask = (memberId: string) =>
      runBrandAction({ action: makeOwner(memberId), organizationId });

    const { user } = await brandMemberFixture({ organizationId, role: "owner" });
    await signInAs(user);

    const theirs = await ask(elsewhere.member.id);

    expect(theirs).toStrictEqual({ problem: "gone", status: "refused" });
    await expect(ask(randomUUID())).resolves.toStrictEqual(theirs);

    await expect(
      runBrandAction({
        action: makeOwner(elsewhere.member.id),
        organizationId: elsewhere.organization.id,
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("can be approved again when running it failed", async () => {
    const { key, organizationId } = await teamFixture();
    const email = `${randomUUID()}@example.test`;
    const action: BrandActionInput = { input: { email }, kind: "inviteOwner" };
    const requestId = await openBrandAction({ action, organizationId });

    vi.mocked(sendEmail).mockResolvedValueOnce({ data: null, error: new Error("offline") });

    await expect(approveBrandAction(await signBrandAction({ key, requestId }))).rejects.toThrow(
      "offline",
    );

    await expect(
      approveBrandAction(await signBrandAction({ key, requestId })),
    ).resolves.toMatchObject({ status: "done" });

    await expect(
      db.$count(
        tables.invitations,
        matching.invitations({ email, organizationId, status: "pending" }),
      ),
    ).resolves.toBe(1);
  });

  it("finds nothing in a link an earlier release made for what no longer needs a passkey", async () => {
    const { organizationId, owner, teammate } = await teamFixture();
    const requestId = randomUUID();
    const input = { memberId: teammate.member.id, role: "owner" };

    await db
      .insert(tables.verifications)
      .values({
        expiresAt: new Date("2099-01-01"),
        identifier: `brand-action:${requestId}`,
        value: JSON.stringify({
          action: { input, kind: "changeMemberRole" },
          organizationId,
          status: "waiting",
          userId: owner.id,
        }),
      });

    await expect(getBrandActionRequest(requestId)).resolves.toStrictEqual({ status: "notFound" });
  });
});
