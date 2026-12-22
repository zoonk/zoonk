import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { PASSKEY_REGISTRATION_ORIGIN } from "@zoonk/auth/passkeys/relying-party";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import {
  passkeyFixture,
  signApproval,
} from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { type RestoreKeyAuthenticator } from "../../../auth/src/restore-keys/_test-utils/restore-key-authenticator";
import {
  approveBrandAction,
  getBrandActionRequest,
} from "../brands/approvals/brand-action-approval";
import { type BrandActionInput } from "../brands/approvals/brand-actions";
import { requestBrandAction } from "../brands/approvals/request-brand-action";
import { approveBrandChanges } from "../brands/changes/decide-brand-changes";
import { getBrandChangeReview } from "../brands/changes/get-brand-change-review";
import { type BrandRole } from "../brands/team/roles";
import { mockAccountSession } from "./mock-session";

type User = { email: string; id: string; name: string };

/** Signs `user` in on zoonk.com with a real session row, which every company read checks. */
export async function signInAs(user: User): Promise<void> {
  const session = await prisma.session.create({
    data: {
      expiresAt: new Date(Date.now() + MS_PER_DAY),
      token: crypto.randomUUID(),
      userId: user.id,
    },
  });

  mockAccountSession({ sessionId: session.id, user });
}

export async function brandMemberFixture({
  organizationId,
  role,
}: {
  organizationId: string;
  role: BrandRole;
}) {
  const user = await userFixture();
  const member = await prisma.member.create({ data: { organizationId, role, userId: user.id } });
  return { member, user };
}

/** A member signed in with a passkey, as approving needs. */
export async function signInWithPasskey(user: User): Promise<RestoreKeyAuthenticator> {
  const [key] = await Promise.all([passkeyFixture(user.id), signInAs(user)]);
  return key;
}

export function signOnMain({
  challenge,
  key,
}: {
  challenge: string;
  key: RestoreKeyAuthenticator;
}): PasskeyAssertion {
  return signApproval({ challenge, key, origin: PASSKEY_REGISTRATION_ORIGIN });
}

/** What a review shows as waiting and this person's signature over it, ready to send. */
export async function signBrandChanges({
  batchId,
  key,
  organizationId,
}: {
  batchId: string;
  key: RestoreKeyAuthenticator;
  organizationId: string;
}) {
  const review = await getBrandChangeReview({ batchId });

  if (review.status !== "ready") {
    throw new Error(`Expected a review, got ${review.status}`);
  }

  const { reviewed } = review;
  const decision = { batchId, fixIds: review.waitingIds, organizationId, reviewed };
  const started = await approveBrandChanges(decision);

  if (started.status !== "approvalNeeded") {
    throw new Error(`Expected a challenge, got ${started.status}`);
  }

  return { ...decision, approval: signOnMain({ challenge: started.options.challenge, key }) };
}

export async function openBrandAction(input: {
  action: BrandActionInput;
  organizationId: string;
}): Promise<string> {
  const asked = await requestBrandAction(input);

  if (asked.status !== "approvalNeeded") {
    throw new Error(`Expected an approval to open, got ${asked.status}`);
  }

  return new URL(asked.url).pathname.split("/").at(-1) ?? "";
}

/** What the page showed and this person's signature over it, ready to send. */
export async function signBrandAction({
  key,
  requestId,
}: {
  key: RestoreKeyAuthenticator;
  requestId: string;
}) {
  const shown = await getBrandActionRequest(requestId);

  if (shown.status !== "ready") {
    throw new Error(`Expected a request to approve, got ${shown.status}`);
  }

  const { reviewed } = shown;
  const started = await approveBrandAction({ requestId, reviewed });

  if (started.status !== "approvalNeeded") {
    throw new Error(`Expected a challenge, got ${started.status}`);
  }

  return {
    approval: signOnMain({ challenge: started.options.challenge, key }),
    requestId,
    reviewed,
  };
}

/** The owner reads an action on zoonk.com and approves it with a passkey. */
export async function approveOnZoonk({
  action,
  organizationId,
  owner,
}: {
  action: BrandActionInput;
  organizationId: string;
  owner: User;
}) {
  const key = await signInWithPasskey(owner);
  const requestId = await openBrandAction({ action, organizationId });
  return approveBrandAction(await signBrandAction({ key, requestId }));
}
