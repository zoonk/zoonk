import { getString } from "@zoonk/utils/json";
import { createAuthClient } from "better-auth/client";
import { InferServerPlugin as inferServerPlugin } from "better-auth/client/plugins";
import { type auth } from "../auth";
import { BETTER_AUTH_BASE_PATH } from "../config";
import { type PasskeyChange } from "./passkey-change-contract";

const client = createAuthClient({
  basePath: BETTER_AUTH_BASE_PATH,
  plugins: [inferServerPlugin<typeof auth, "passkey" | "passkey-change">()],
});

/**
 * `codeNeeded`: an account's first passkey needs a sign-in with an emailed code in the last few
 * minutes. `signInAgain`: adding one needs a session started in the last day. `notConfirmed`: an
 * existing passkey didn't confirm the change, which every change after the first passkey needs.
 */
export type PasskeyChangeFailure =
  | "alreadyAdded"
  | "cancelled"
  | "codeNeeded"
  | "failed"
  | "notConfirmed"
  | "signInAgain";

export type AddedPasskey = { createdAt: Date; id: string; name: string | null };

const FAILURES_BY_CODE: Partial<Record<string, PasskeyChangeFailure>> = {
  ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: "alreadyAdded",
  ERROR_CEREMONY_ABORTED: "cancelled",
  PASSKEY_CONFIRMATION_REQUIRED: "notConfirmed",
  SESSION_NOT_FRESH: "signInAgain",
};

function toFailure(error: unknown): PasskeyChangeFailure {
  return FAILURES_BY_CODE[getString(error, "code") ?? ""] ?? "failed";
}

async function confirmChange(change: PasskeyChange) {
  // Waiting for the prompt code before requesting the challenge could lose the tap's activation.
  const [started, { prompts }] = await Promise.all([
    client.passkeyChange.options(change),
    import("./passkey-prompts"),
  ]);

  if (!started.data) {
    return { failure: "failed" } as const;
  }

  if (!started.data.options) {
    return { isFirst: true, prompts };
  }

  const assertion = await prompts.sign(started.data.options);

  if (!assertion) {
    return { failure: "notConfirmed" } as const;
  }

  const confirmed = await client.passkeyChange.approval({ assertion, change });
  return confirmed.data ? { isFirst: false, prompts } : ({ failure: "notConfirmed" } as const);
}

/**
 * Whether this account's first passkey waits for a code we email. It doesn't right after signing in
 * with one, which proved the same mailbox for this session.
 */
export async function needsCodeForPasskey(): Promise<boolean> {
  const started = await client.passkeyChange.options({ action: "add" });
  return started.data?.codeNeeded ?? true;
}

export async function addPasskey(): Promise<
  { passkey: AddedPasskey; status: "added" } | { status: PasskeyChangeFailure }
> {
  const result = await confirmChange({ action: "add" });

  if (result.failure) {
    return { status: result.failure };
  }

  const added = await result.prompts.register();

  if (!added.data) {
    const failure = toFailure(added.error);
    const needsCode = result.isFirst && (failure === "notConfirmed" || failure === "signInAgain");
    return { status: needsCode ? "codeNeeded" : failure };
  }

  const { createdAt, id, name } = added.data;
  return { passkey: { createdAt, id, name: name ?? null }, status: "added" };
}

export async function deletePasskey(id: string): Promise<PasskeyChangeFailure | "deleted"> {
  const { failure } = await confirmChange({ action: "delete", passkeyId: id });

  if (failure) {
    return failure;
  }

  const deleted = await client.passkey.deletePasskey({ id });
  return deleted.data ? "deleted" : toFailure(deleted.error);
}

export async function renamePasskey({
  id,
  name,
}: {
  id: string;
  name: string;
}): Promise<"failed" | "renamed"> {
  const renamed = await client.passkey.updatePasskey({ id, name });
  return renamed.data ? "renamed" : "failed";
}
