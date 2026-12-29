"use server";

import { getAuthError } from "@zoonk/auth/errors";
import { suggestCurrentUsername, updateCurrentUser } from "@zoonk/core/users/current-user";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { logRefusedInput } from "../../lib/refused-input";

/** Read as somebody without one is about to publish. */
export async function suggestUsernameAction(): Promise<string> {
  const { data, error } = await safeAsync(() => suggestCurrentUsername());

  if (error) {
    reportFailure("No username was suggested for somebody's page", {
      error,
      key: "suggestUsernameAction",
    });
  }

  return data ?? "";
}

export async function saveUsernameAction(
  username: Unchecked<string>,
  name?: Unchecked<string>,
): Promise<"failed" | "saved" | "taken"> {
  if (typeof username !== "string" || (name !== undefined && typeof name !== "string")) {
    await logRefusedInput("saveUsernameAction");
    return "failed";
  }

  const { data: user, error } = await safeAsync(() =>
    updateCurrentUser({ input: { name, username } }),
  );

  if (getAuthError(error)?.code === "USERNAME_IS_ALREADY_TAKEN") {
    return "taken";
  }

  if (error || !user) {
    reportFailure("A username for somebody's page didn't save", {
      error,
      key: "saveUsernameAction",
    });

    return "failed";
  }

  return "saved";
}
