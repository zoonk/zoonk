import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { db, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { type PasskeyApprovalOptions, type PasskeyAssertion } from "./passkey-approval-contract";
import { PASSKEY_APPROVAL_ORIGIN, PASSKEY_RP_ID } from "./relying-party";

const APPROVAL_TIMEOUT_MS = 300_000;

/**
 * Asks for one of `userId`'s own passkeys with user verification, under a new challenge the caller
 * stores and later passes to `verifyPasskeyApproval`. Null when the person has no passkey.
 */
export async function createPasskeyApprovalOptions(
  userId: string,
): Promise<PasskeyApprovalOptions | null> {
  const passkeys = await db.query.passkeys.findMany({
    columns: { credentialID: true, transports: true },
    where: { userId },
  });

  if (passkeys.length === 0) {
    return null;
  }

  const options = await generateAuthenticationOptions({
    allowCredentials: passkeys.map((passkey) => ({
      id: passkey.credentialID,
      transports: passkey.transports ? passkey.transports.split(",") : undefined,
    })),
    rpID: PASSKEY_RP_ID,
    timeout: APPROVAL_TIMEOUT_MS,
    userVerification: "required",
  });

  return {
    allowCredentials: (options.allowCredentials ?? []).map((credential) => ({
      id: credential.id,
      transports: credential.transports,
      type: "public-key",
    })),
    challenge: options.challenge,
    rpId: PASSKEY_RP_ID,
    timeout: APPROVAL_TIMEOUT_MS,
    userVerification: "required",
  };
}

/**
 * True only for an assertion `userId`'s own passkey signed over `expectedChallenge` with user
 * verification on a page of `origin`, which is Admin's unless the caller names another. It records
 * the passkey's new signature counter, and never signs anyone in.
 */
export async function verifyPasskeyApproval({
  assertion,
  expectedChallenge,
  origin = PASSKEY_APPROVAL_ORIGIN,
  userId,
}: {
  assertion: PasskeyAssertion;
  expectedChallenge: string;
  origin?: string | string[];
  userId: string;
}): Promise<boolean> {
  const passkey = await db.query.passkeys.findFirst({
    where: { credentialID: assertion.id, userId },
  });

  if (!passkey) {
    return false;
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- An assertion that fails verification is a refused approval, not a failure.
  const { data: verification } = await safeAsync(() =>
    verifyAuthenticationResponse({
      credential: {
        counter: passkey.counter,
        id: passkey.credentialID,
        publicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64")),
      },
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: PASSKEY_RP_ID,
      requireUserVerification: true,
      response: assertion,
    }),
  );

  if (!verification?.verified) {
    return false;
  }

  const count =
    (
      await db
        .update(tables.passkeys)
        .set({ counter: verification.authenticationInfo.newCounter })
        .where(matching.passkeys({ counter: passkey.counter, id: passkey.id }))
    ).rowCount ?? 0;

  return count === 1;
}
