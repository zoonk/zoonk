import { getString } from "@zoonk/utils/json";
import { createAuthClient } from "better-auth/client";
import { InferServerPlugin as inferServerPlugin } from "better-auth/client/plugins";
import { type auth } from "../auth";
import { BETTER_AUTH_BASE_PATH } from "../config";
import { getDeviceName } from "./device-name";
import { type PasskeyChange } from "./passkey-change-contract";

const client = createAuthClient({
  basePath: BETTER_AUTH_BASE_PATH,
  plugins: [inferServerPlugin<typeof auth, "passkey" | "passkey-change">()],
});

/**
 * `codeNeeded`: the change needs a login with an emailed code in the last few minutes.
 * `codeWorks`: an existing passkey didn't confirm it, and such a login would. `notConfirmed`: it
 * didn't, and nothing else can. `outdated`: this browser is too old to add one from this page.
 */
export type PasskeyChangeFailure =
  | "alreadyAdded"
  | "cancelled"
  | "codeNeeded"
  | "codeWorks"
  | "failed"
  | "notConfirmed"
  | "outdated";

export type AddedPasskey = { createdAt: Date; id: string; name: string | null };

const FAILURES_BY_CODE: Partial<Record<string, PasskeyChangeFailure>> = {
  ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: "alreadyAdded",
  ERROR_CEREMONY_ABORTED: "cancelled",
  PASSKEY_CONFIRMATION_REQUIRED: "notConfirmed",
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

  if (change.action === "add" && !(await prompts.canRegister())) {
    return { failure: "outdated" } as const;
  }

  const { codeNeeded, codeWorks, options } = started.data;

  if (codeNeeded) {
    return { failure: "codeNeeded" } as const;
  }

  if (!options) {
    return { prompts };
  }

  const assertion = await prompts.sign(options);
  const confirmed = assertion && (await client.passkeyChange.approval({ assertion, change }));

  return confirmed?.data
    ? { prompts }
    : ({ failure: codeWorks ? "codeWorks" : "notConfirmed" } as const);
}

/** Whether adding a passkey waits for a code we email, which a login with one just now spares. */
export async function needsCodeForPasskey(): Promise<boolean> {
  const started = await client.passkeyChange.options({ action: "add" });
  return started.data?.codeNeeded ?? true;
}

export async function addPasskey(): Promise<
  { passkey: AddedPasskey; status: "added" } | { status: PasskeyChangeFailure }
> {
  const { failure, prompts } = await confirmChange({ action: "add" });

  if (failure) {
    return { status: failure };
  }

  const added = await prompts.register();

  if (!added.data) {
    return { status: toFailure(added.error) };
  }

  const { createdAt, id } = added.data;
  const name = getDeviceName();

  // Better Auth would show a name given while it's made as the account's own in the device's prompts.
  const renamed = name ? await renamePasskey({ id, name }) : "failed";

  return { passkey: { createdAt, id, name: renamed === "renamed" ? name : null }, status: "added" };
}

export async function deletePasskey(id: string): Promise<PasskeyChangeFailure | "deleted"> {
  const { failure, prompts } = await confirmChange({ action: "delete", passkeyId: id });

  if (failure) {
    return failure;
  }

  const deleted = await client.passkeyChange.delete({ passkeyId: id });

  if (!deleted.data) {
    return toFailure(deleted.error);
  }

  if (deleted.data.deletedPasskey) {
    // Never waited for: a password manager that takes its time would keep the page busy.
    void prompts.forget(deleted.data.deletedPasskey);
  }

  return "deleted";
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
