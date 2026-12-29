import "server-only";
import { auth, reauthorizeEmail } from "@zoonk/auth";
import { passkeyAssertionSchema } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { readPasskeyAttemptToken, withPasskeyAttempt } from "@zoonk/auth/passkeys/passkey-attempt";
import {
  confirmPasskeyChange,
  deleteConfirmedPasskey,
  rememberFreshLogin,
  startPasskeyChange,
} from "@zoonk/auth/passkeys/passkey-change";
import {
  type DeletedPasskey,
  type PasskeyChange,
} from "@zoonk/auth/passkeys/passkey-change-contract";
import { db, eq, matching, tables } from "@zoonk/db";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { headers } from "next/headers";
import { getSession } from "./get-session";
import { type PasskeyProof } from "./passkey-proof-contract";
import { type PasskeyView } from "./passkeys";

type Account = { email: string; sessionId: string; userId: string };

type NoAccount = { status: "accountRequired" | "unauthorized" };

/**
 * How the person can prove it's them. `requestJson` is for one of their passkeys to sign, null when
 * they have none.
 */
export type PasskeyConfirmation = { emailCodeWorks: boolean; requestJson: string | null };

/** The options for the device's prompt, and the token that names their single-use challenge. */
export type PasskeyAttempt = { attemptToken: string; requestJson: string };

async function getAccount(): Promise<NoAccount | (Account & { status: "account" })> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const { email, id, isAnonymous } = session.user;

  return isAnonymous
    ? { status: "accountRequired" }
    : { email, sessionId: session.session.id, status: "account", userId: id };
}

/** Throws Better Auth's own error for a wrong, expired or locked code. */
async function proveWithCode(code: string, { email, sessionId, userId }: Account): Promise<void> {
  const { sessionToken } = await reauthorizeEmail({
    credentials: { email, otp: code },
    expectedUserId: userId,
  });

  await db.delete(tables.sessions).where(eq(tables.sessions.token, sessionToken));
  await rememberFreshLogin({ sessionId, userId });
}

/**
 * Null once `proof`, or how they just logged in, shows the change is theirs. A proof that shows
 * nothing answers like none.
 */
async function askForProof({
  account,
  change,
  proof: { emailCode, passkeyResponseJson },
}: {
  account: Account;
  change: PasskeyChange;
  proof: PasskeyProof;
}): Promise<PasskeyConfirmation | null> {
  const { sessionId, userId } = account;

  if (emailCode) {
    await proveWithCode(emailCode, account);
  }

  if (passkeyResponseJson) {
    const assertion = passkeyAssertionSchema.parse(parseJsonOrNull(passkeyResponseJson));
    await confirmPasskeyChange({ assertion, change, sessionId, userId });
  }

  const { codeNeeded, codeWorks, options } = await startPasskeyChange({
    change,
    sessionId,
    userId,
  });

  return codeNeeded || options
    ? { emailCodeWorks: codeWorks, requestJson: options && JSON.stringify(options) }
    : null;
}

/** Starts adding a passkey from one of our apps. */
export async function startAddingPasskey(
  proof: PasskeyProof,
): Promise<
  | NoAccount
  | { attempt: PasskeyAttempt; status: "started" }
  | { confirmation: PasskeyConfirmation; status: "proofNeeded" }
> {
  const account = await getAccount();

  if (account.status !== "account") {
    return account;
  }

  const confirmation = await askForProof({ account, change: { action: "add" }, proof });

  if (confirmation) {
    return { confirmation, status: "proofNeeded" };
  }

  const started = await auth.api.generatePasskeyRegistrationOptions({
    headers: await headers(),
    query: {},
    returnHeaders: true,
  });

  return {
    attempt: {
      attemptToken: readPasskeyAttemptToken(started.headers),
      requestJson: JSON.stringify(started.response),
    },
    status: "started",
  };
}

/** Throws Better Auth's own error for a passkey that doesn't verify or that nothing confirmed. */
export async function savePasskey({
  attemptToken,
  name,
  responseJson,
}: {
  attemptToken: string;
  name?: string;
  responseJson: string;
}): Promise<NoAccount | { passkey: PasskeyView; status: "saved" }> {
  const account = await getAccount();

  if (account.status !== "account") {
    return account;
  }

  const saved = await auth.api.verifyPasskeyRegistration({
    body: { name, response: parseJsonOrNull(responseJson) },
    headers: withPasskeyAttempt({ attemptToken, headers: await headers() }),
  });

  return {
    passkey: { createdAt: saved.createdAt, id: saved.id, name: saved.name ?? null },
    status: "saved",
  };
}

export async function renamePasskey({
  id,
  name,
}: {
  id: string;
  name: string;
}): Promise<NoAccount | { passkey: PasskeyView; status: "renamed" } | { status: "notFound" }> {
  const account = await getAccount();

  if (account.status !== "account") {
    return account;
  }

  const [passkey] = await db
    .update(tables.passkeys)
    .set({ name })
    .where(matching.passkeys({ id, userId: account.userId }))
    .returning({
      createdAt: tables.passkeys.createdAt,
      id: tables.passkeys.id,
      name: tables.passkeys.name,
    });

  return passkey ? { passkey, status: "renamed" } : { status: "notFound" };
}

/** Deletes a passkey from one of our apps. */
export async function removePasskey({
  id,
  proof,
}: {
  id: string;
  proof: PasskeyProof;
}): Promise<
  | NoAccount
  | { confirmation: PasskeyConfirmation; status: "proofNeeded" }
  | { deletedPasskey: DeletedPasskey; status: "deleted" }
  | { status: "notFound" | "unconfirmed" }
> {
  const account = await getAccount();

  if (account.status !== "account") {
    return account;
  }

  const { sessionId, userId } = account;

  if ((await db.$count(tables.passkeys, matching.passkeys({ id, userId }))) === 0) {
    return { status: "notFound" };
  }

  const confirmation = await askForProof({
    account,
    change: { action: "delete", passkeyId: id },
    proof,
  });

  return confirmation
    ? { confirmation, status: "proofNeeded" }
    : deleteConfirmedPasskey({ passkeyId: id, sessionId, userId });
}
