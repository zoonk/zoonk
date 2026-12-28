import { db, eq, matching, tables } from "@zoonk/db";
import { approvesWithPasskey } from "./approver";
import { createPasskeyApprovalOptions, verifyPasskeyApproval } from "./passkey-approval";
import { type PasskeyApprovalOptions, type PasskeyAssertion } from "./passkey-approval-contract";
import { type PasskeyChange } from "./passkey-change-contract";
import { PASSKEY_REGISTRATION_ORIGIN } from "./relying-party";
import { storeSingleUseValue, takeSingleUseValue } from "./single-use-values";

/** Long enough to confirm with one passkey and then create the next one. */
const CONFIRMATION_MS = 300_000;

/** Long enough to log in with a code, say your name and reach the first thing that takes a passkey. */
export const FRESH_LOGIN_MS = 600_000;

/** The confirmation a fresh login gives, as its key's last part and its stored value. */
const FRESH_LOGIN = "freshLogin";

/**
 * What a confirmation allows, once: starting a registration, finishing the registration it
 * started, or deleting one passkey.
 */
type ConfirmedStep = "add" | "register" | `delete:${string}`;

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

/** Whether this session logged in with an emailed code just now and hasn't used it for a passkey yet. */
async function hasFreshLogin(owner: Owner): Promise<boolean> {
  const logins = await db.$count(
    tables.verifications,
    matching.verifications({
      expiresAt: { gt: new Date() },
      identifier: confirmationKey(owner, FRESH_LOGIN),
    }),
  );

  return logins > 0;
}

/** Whether this session may make the account's first passkey with nothing more to confirm. */
export async function mayAddFirstPasskey(owner: Owner): Promise<boolean> {
  const [passkeys, isFresh] = await Promise.all([
    db.$count(tables.passkeys, eq(tables.passkeys.userId, owner.userId)),
    hasFreshLogin(owner),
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
  const [codeWorks, isFresh] = await Promise.all([
    freshLoginConfirms(owner.userId),
    hasFreshLogin(owner),
  ]);

  if (codeWorks && isFresh) {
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
 * True once `assertion` is `userId`'s own passkey signing this change's challenge on this app's
 * page. The change may then go ahead once, within a few minutes.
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
    origin: PASSKEY_REGISTRATION_ORIGIN,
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
 * One an existing passkey signed for starting a registration leaves another for finishing it. A
 * fresh login is spent only as a passkey is saved or deleted, so closing the device's prompt and
 * trying again works.
 */
export async function spendPasskeyConfirmation({
  step,
  ...owner
}: Owner & { step: ConfirmedStep }): Promise<boolean> {
  const signed = await takeSingleUseValue(confirmationKey(owner, step));

  if (!signed) {
    return (
      (await freshLoginConfirms(owner.userId)) &&
      (step === "add"
        ? await hasFreshLogin(owner)
        : (await takeSingleUseValue(confirmationKey(owner, FRESH_LOGIN))) !== null)
    );
  }

  if (step === "add") {
    await storeSingleUseValue({
      identifier: confirmationKey(owner, "register"),
      ttlMs: CONFIRMATION_MS,
      value: signed,
    });
  }

  return true;
}
