import { db, eq, matching, tables } from "@zoonk/db";
import { approvesWithPasskey } from "./approver";
import { createPasskeyApprovalOptions, verifyPasskeyApproval } from "./passkey-approval";
import { type PasskeyApprovalOptions, type PasskeyAssertion } from "./passkey-approval-contract";
import { type DeletedPasskey, type PasskeyChange } from "./passkey-change-contract";
import { PASSKEY_LOGIN_ORIGINS, PASSKEY_RP_ID } from "./relying-party";
import { storeSingleUseValue, takeSingleUseValue } from "./single-use-values";

/** Long enough to confirm with one passkey and then create the next one. */
const CONFIRMATION_MS = 300_000;

/** Long enough to log in with a code, say your name and reach the first thing that takes a passkey. */
export const FRESH_LOGIN_MS = 600_000;

/** The confirmation a fresh login gives, as its key's last part and its stored value. */
const FRESH_LOGIN = "freshLogin";

/** What a confirmation allows, once: adding one passkey, or deleting the one it names. */
type ConfirmedStep = "add" | `delete:${string}`;

function toStep(change: PasskeyChange): ConfirmedStep {
  return change.action === "add" ? "add" : `delete:${change.passkeyId}`;
}

/** Only the session that confirmed can spend it, so another signed-in session can't race it. */
type Owner = { sessionId: string; userId: string };

function challengeKey({ sessionId, userId }: Owner, step: ConfirmedStep): string {
  return `passkey-change-challenge:${userId}:${sessionId}:${step}`;
}

function confirmationKey(
  { sessionId, userId }: Owner,
  step: ConfirmedStep | typeof FRESH_LOGIN,
): string {
  return `passkey-change:${userId}:${sessionId}:${step}`;
}

/**
 * Whether proving the mailbox is enough to change `userId`'s passkeys. It always is for a first
 * one. Later it isn't for someone who approves changes with theirs, or whoever reads their email
 * could approve too; anyone else has to get by without the passkey on a phone they lost.
 */
async function freshLoginConfirms(userId: string): Promise<boolean> {
  const [passkeys, approves] = await Promise.all([
    db.$count(tables.passkeys, eq(tables.passkeys.userId, userId)),
    approvesWithPasskey(userId),
  ]);

  return passkeys === 0 || !approves;
}

/** Whether this session has a confirmation it hasn't used yet. */
async function hasConfirmation(
  owner: Owner,
  step: ConfirmedStep | typeof FRESH_LOGIN,
): Promise<boolean> {
  const confirmations = await db.$count(
    tables.verifications,
    matching.verifications({
      expiresAt: { gt: new Date() },
      identifier: confirmationKey(owner, step),
    }),
  );

  return confirmations > 0;
}

/** Whether this session may make the account's first passkey with nothing more to confirm. */
export async function mayAddFirstPasskey(owner: Owner): Promise<boolean> {
  const [passkeys, isFresh] = await Promise.all([
    db.$count(tables.passkeys, eq(tables.passkeys.userId, owner.userId)),
    hasConfirmation(owner, FRESH_LOGIN),
  ]);

  return isFresh && passkeys === 0;
}

/**
 * Starts confirming a change to `userId`'s passkeys: one of their existing passkeys signs a
 * single-use challenge with user verification. No `options` when a code we email confirms it
 * instead, or already has (`codeNeeded` false). With `codeWorks`, a code will do for someone whose
 * passkey doesn't confirm.
 */
export async function startPasskeyChange({
  change,
  ...owner
}: Owner & { change: PasskeyChange }): Promise<{
  codeNeeded: boolean;
  codeWorks: boolean;
  options: PasskeyApprovalOptions | null;
}> {
  const [codeWorks, isFresh, isConfirmed] = await Promise.all([
    freshLoginConfirms(owner.userId),
    hasConfirmation(owner, FRESH_LOGIN),
    hasConfirmation(owner, toStep(change)),
  ]);

  if (isConfirmed || (codeWorks && isFresh)) {
    return { codeNeeded: false, codeWorks, options: null };
  }

  const options = await createPasskeyApprovalOptions(owner.userId);

  if (options) {
    await storeSingleUseValue({
      identifier: challengeKey(owner, toStep(change)),
      ttlMs: CONFIRMATION_MS,
      value: options.challenge,
    });
  }

  return { codeNeeded: !options, codeWorks, options };
}

/**
 * True once `assertion` is `userId`'s own passkey signing this change's challenge on this app's page
 * or in our iPhone or Android app. The change may then go ahead once, within a few minutes.
 */
export async function confirmPasskeyChange({
  assertion,
  change,
  ...owner
}: Owner & { assertion: PasskeyAssertion; change: PasskeyChange }): Promise<boolean> {
  const step = toStep(change);
  const expectedChallenge = await takeSingleUseValue(challengeKey(owner, step));

  if (!expectedChallenge) {
    return false;
  }

  const verified = await verifyPasskeyApproval({
    assertion,
    expectedChallenge,
    origin: PASSKEY_LOGIN_ORIGINS,
    userId: owner.userId,
  });

  if (verified) {
    await storeSingleUseValue({
      identifier: confirmationKey(owner, step),
      ttlMs: CONFIRMATION_MS,
      value: step,
    });
  }

  return verified;
}

/** Lets the session that just proved who it is change a passkey once (`freshLoginConfirms`). */
export async function rememberFreshLogin(owner: Owner): Promise<void> {
  await storeSingleUseValue({
    identifier: confirmationKey(owner, FRESH_LOGIN),
    ttlMs: FRESH_LOGIN_MS,
    value: FRESH_LOGIN,
  });
}

/**
 * Whether `userId` may take `step` now. A session isn't enough, since whatever drives the signed-in
 * browser could add its own passkey and log in or approve with it: the step spends a confirmation.
 * Call it as the change is saved, with the session that makes it, so closing the device's prompt
 * and trying again works.
 */
export async function spendPasskeyConfirmation({
  step,
  ...owner
}: Owner & { step: ConfirmedStep }): Promise<boolean> {
  const signed = await takeSingleUseValue(confirmationKey(owner, step));

  return (
    signed !== null ||
    ((await freshLoginConfirms(owner.userId)) &&
      (await takeSingleUseValue(confirmationKey(owner, FRESH_LOGIN))) !== null)
  );
}

/** Deletes `userId`'s own passkey, which takes a confirmation for that passkey. */
export async function deleteConfirmedPasskey({
  passkeyId,
  ...owner
}: Owner & { passkeyId: string }): Promise<
  { deletedPasskey: DeletedPasskey; status: "deleted" } | { status: "notFound" | "unconfirmed" }
> {
  if (!(await spendPasskeyConfirmation({ step: `delete:${passkeyId}`, ...owner }))) {
    return { status: "unconfirmed" };
  }

  const [deleted] = await db
    .delete(tables.passkeys)
    .where(matching.passkeys({ id: passkeyId, userId: owner.userId }))
    .returning({ credentialId: tables.passkeys.credentialID });

  return deleted
    ? { deletedPasskey: { ...deleted, rpId: PASSKEY_RP_ID }, status: "deleted" }
    : { status: "notFound" };
}
