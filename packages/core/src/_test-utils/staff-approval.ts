import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { userFixture } from "@zoonk/testing/fixtures/users";
import {
  passkeyFixture,
  signApproval,
} from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { type RestoreKeyAuthenticator } from "../../../auth/src/restore-keys/_test-utils/restore-key-authenticator";
import { mockAdminSession } from "./mock-session";

/** A signed-in staff person with a passkey, as Admin's approvals need. */
export async function signInStaffWithPasskey() {
  const user = await userFixture({ role: "admin" });
  const key = await passkeyFixture(user.id);
  mockAdminSession(user.id);
  return { key, user };
}

/**
 * Runs a write the way Admin does: once to get the challenge, then again with `key` signing it.
 * A write that doesn't ask for a passkey (refused before it) returns its first answer.
 */
export async function withApproval<Result extends { status: string }>(
  key: RestoreKeyAuthenticator,
  run: (approval?: PasskeyAssertion) => Promise<Result>,
): Promise<Result> {
  const first = await run();
  const challenge = challengeOf(first);

  return challenge ? run(signApproval({ challenge, key })) : first;
}

/**
 * The signature a write needs, made ahead, for a test that has to send the write itself at a
 * precise moment, such as while another transaction holds a lock.
 */
export async function approvalFor(
  key: RestoreKeyAuthenticator,
  run: (approval?: PasskeyAssertion) => Promise<{ status: string }>,
): Promise<PasskeyAssertion> {
  const challenge = challengeOf(await run());

  if (!challenge) {
    throw new Error("Expected the write to ask for a passkey");
  }

  return signApproval({ challenge, key });
}

function challengeOf(result: { status: string }): string | null {
  if (result.status !== "approvalNeeded" || !("options" in result)) {
    return null;
  }

  const { options } = result;

  if (typeof options !== "object" || options === null || !("challenge" in options)) {
    return null;
  }

  return typeof options.challenge === "string" ? options.challenge : null;
}
