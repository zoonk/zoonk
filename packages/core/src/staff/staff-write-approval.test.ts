import { randomUUID } from "node:crypto";
import { found, likePattern, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import {
  passkeyFixture,
  signApproval,
} from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { mockAdminSession, mockSession } from "../_test-utils/mock-session";
import { signInStaffWithPasskey } from "../_test-utils/staff-approval";
import { type StaffWrite, approveStaffWrite } from "./staff-write-approval";

function revokeSessionsOf(userId: string): StaffWrite {
  return { kind: "revokeSessions", userId };
}

async function challengeFor(write: StaffWrite): Promise<string> {
  const started = await approveStaffWrite({ write });

  if (started.status !== "approvalNeeded") {
    throw new Error(`Expected a challenge, got ${started.status}`);
  }

  return started.options.challenge;
}

describe(approveStaffWrite, () => {
  it("asks for a passkey first, then lets the write run once that passkey signs it", async () => {
    const { key, user } = await signInStaffWithPasskey();
    const write = revokeSessionsOf(randomUUID());

    const started = await approveStaffWrite({ write });

    expect(started).toMatchObject({
      options: { userVerification: "required" },
      status: "approvalNeeded",
    });

    const challenge = await challengeFor(write);

    await expect(
      approveStaffWrite({ approval: signApproval({ challenge, key }), write }),
    ).resolves.toStrictEqual({ status: "ready", userId: user.id });
  });

  it("spends a signature on its first use, so replaying it runs nothing", async () => {
    const { key } = await signInStaffWithPasskey();
    const write = revokeSessionsOf(randomUUID());
    const approval = signApproval({ challenge: await challengeFor(write), key });

    const [first, second] = await Promise.all([
      approveStaffWrite({ approval, write }),
      approveStaffWrite({ approval, write }),
    ]);

    expect([first.status, second.status].toSorted()).toStrictEqual(["approvalRefused", "ready"]);
  });

  it("refuses a signature for one write on another, even of the same kind", async () => {
    const { key } = await signInStaffWithPasskey();
    const approved = revokeSessionsOf(randomUUID());
    const approval = signApproval({ challenge: await challengeFor(approved), key });

    await expect(
      approveStaffWrite({ approval, write: revokeSessionsOf(randomUUID()) }),
    ).resolves.toStrictEqual({ status: "approvalRefused" });
  });

  it("refuses a passkey that isn't the signed-in staff person's own", async () => {
    const someoneElse = await userFixture({ role: "admin" });
    const theirKey = await passkeyFixture(someoneElse.id);
    await signInStaffWithPasskey();
    const write = revokeSessionsOf(randomUUID());

    const approval = signApproval({ challenge: await challengeFor(write), key: theirKey });

    await expect(approveStaffWrite({ approval, write })).resolves.toStrictEqual({
      status: "approvalRefused",
    });
  });

  it("refuses a passkey that didn't verify the person, or signed on another site", async () => {
    const { key } = await signInStaffWithPasskey();
    const write = revokeSessionsOf(randomUUID());

    const unverified = signApproval({
      challenge: await challengeFor(write),
      key,
      userVerified: false,
    });

    await expect(approveStaffWrite({ approval: unverified, write })).resolves.toStrictEqual({
      status: "approvalRefused",
    });

    const elsewhere = signApproval({
      challenge: await challengeFor(write),
      key,
      origin: "https://evil.example",
    });

    await expect(approveStaffWrite({ approval: elsewhere, write })).resolves.toStrictEqual({
      status: "approvalRefused",
    });
  });

  it("refuses a signature after its challenge expired", async () => {
    const { key, user } = await signInStaffWithPasskey();
    const write = revokeSessionsOf(randomUUID());
    const approval = signApproval({ challenge: await challengeFor(write), key });

    await prisma.orm.public.Verification.where((row) =>
      row.identifier.like(likePattern.startsWith(`staff-write:${user.id}:`)),
    ).updateAndCount({ expiresAt: new Date(Date.now() - 1000) });

    await expect(approveStaffWrite({ approval, write })).resolves.toStrictEqual({
      status: "approvalRefused",
    });
  });

  it("tells staff without a passkey to add one", async () => {
    const user = await userFixture({ role: "admin" });
    mockAdminSession(user.id);

    await expect(
      approveStaffWrite({ write: revokeSessionsOf(randomUUID()) }),
    ).resolves.toStrictEqual({ status: "needsPasskey" });
  });

  it("refuses anyone who isn't staff, and staff who were banned", async () => {
    const learner = await userFixture();
    await passkeyFixture(learner.id);
    mockSession(learner.id);

    await expect(
      approveStaffWrite({ write: revokeSessionsOf(randomUUID()) }),
    ).resolves.toStrictEqual({ status: "forbidden" });

    const banned = await userFixture({ role: "admin" });
    await found(prisma.orm.public.User.where({ id: banned.id }).updateAll({ banned: true }));
    await passkeyFixture(banned.id);
    mockAdminSession(banned.id);

    await expect(
      approveStaffWrite({ write: revokeSessionsOf(randomUUID()) }),
    ).resolves.toStrictEqual({ status: "forbidden" });

    mockSession(null);

    await expect(
      approveStaffWrite({ write: revokeSessionsOf(randomUUID()) }),
    ).resolves.toStrictEqual({ status: "unauthorized" });
  });
});
