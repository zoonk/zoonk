import { and, countRows, prisma } from "@zoonk/db";
import { createPasskeyApprovalOptions, verifyPasskeyApproval } from "./passkey-approval";
import { type PasskeyApprovalOptions, type PasskeyAssertion } from "./passkey-approval-contract";
import { type PasskeyChange } from "./passkey-change-contract";
import { PASSKEY_REGISTRATION_ORIGIN } from "./relying-party";
import { storeSingleUseValue, takeSingleUseValue } from "./single-use-values";

/** Long enough to confirm with one passkey and then create the next one. */
const CONFIRMATION_MS = 300_000;

/** Long enough to sign up with a code, say your name and reach the first thing that takes a passkey. */
const FIRST_PASSKEY_MS = 600_000;

/** What an emailed code confirms, as a confirmation's stored value. */
const FIRST_PASSKEY = "firstPasskey";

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

function confirmationKey({ sessionId, userId }: Owner, step: ConfirmedStep): string {
  return `passkey-change:${userId}:${sessionId}:${step}`;
}

/**
 * Starts confirming a change to `userId`'s passkeys: one of their existing passkeys signs a
 * single-use challenge with user verification. Null when they have none: an account's first passkey
 * is confirmed by a code we email instead (`allowFirstPasskey`).
 */
export async function createPasskeyChangeOptions({
  change,
  ...owner
}: Owner & { change: PasskeyChange }): Promise<PasskeyApprovalOptions | null> {
  const options = await createPasskeyApprovalOptions(owner.userId);

  if (options) {
    await storeSingleUseValue({
      identifier: challengeKey(owner, toStep(change)),
      ttlMs: CONFIRMATION_MS,
      value: options.challenge,
    });
  }

  return options;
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

/**
 * Lets the session that just signed in with an emailed code add the account's first passkey. Later
 * ones take a confirmation from a passkey the person already has.
 */
export async function allowFirstPasskey(owner: Owner): Promise<void> {
  const passkeys = await countRows(prisma.orm.public.Passkey.where({ userId: owner.userId }));

  if (passkeys === 0) {
    await storeSingleUseValue({
      identifier: confirmationKey(owner, "add"),
      ttlMs: FIRST_PASSKEY_MS,
      value: FIRST_PASSKEY,
    });
  }
}

/** Whether this session signed in with an emailed code just now and hasn't used it for a passkey yet. */
export async function mayAddFirstPasskey(owner: Owner): Promise<boolean> {
  const allowed = await countRows(
    prisma.orm.public.Verification.where((row) =>
      and(
        row.expiresAt.gt(new Date()),
        row.identifier.eq(confirmationKey(owner, "add")),
        row.value.eq(FIRST_PASSKEY),
      ),
    ),
  );

  return allowed > 0;
}

/**
 * Whether `userId` may take `step` now. A session isn't enough, since whatever drives the signed-in
 * browser could add its own passkey and approve with it: the step spends a confirmation, and
 * starting a registration leaves one for finishing it. One an emailed code gave is only for a first
 * passkey, so it's worth nothing once the account has another.
 */
export async function spendPasskeyConfirmation({
  step,
  ...owner
}: Owner & { step: ConfirmedStep }): Promise<boolean> {
  const confirmed = await takeSingleUseValue(confirmationKey(owner, step));

  if (!confirmed) {
    return false;
  }

  const passkeys =
    confirmed === FIRST_PASSKEY
      ? await countRows(prisma.orm.public.Passkey.where({ userId: owner.userId }))
      : 0;

  if (passkeys > 0) {
    return false;
  }

  if (step === "add") {
    await storeSingleUseValue({
      identifier: confirmationKey(owner, "register"),
      ttlMs: CONFIRMATION_MS,
      value: confirmed,
    });
  }

  return true;
}
