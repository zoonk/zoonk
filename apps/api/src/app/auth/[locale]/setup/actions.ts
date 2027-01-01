"use server";

import { getBrowserLocale } from "@/i18n/locale";
import { getAuthError } from "@zoonk/auth/errors";
import { NAME_TOO_LONG_ERROR_CODE } from "@zoonk/auth/name-rules";
import { suggestCurrentUsername, updateCurrentUser } from "@zoonk/core/users/current-user";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { reportFailure } from "@zoonk/utils/logger";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { redirect } from "next/navigation";
import { getCallbackHref, getPasskeyHref } from "../../_utils/auth-redirect";
import { isSchoolReturn } from "../../_utils/return-app";
import { OFFER_PASSKEY_FIELD } from "./offer-passkey";

export type SetupState =
  | { status: "error" | "idle" | "nameTooLong" }
  | { status: "usernameTaken"; username: string };

/** One they didn't choose is picked again here, since somebody may have taken it meanwhile. */
async function pickUsername({ suggested, typed }: { suggested: unknown; typed: string | null }) {
  return typed && typed !== suggested ? typed : suggestCurrentUsername();
}

export async function setupProfileAction(
  redirectTo: Unchecked<string | null>,
  suggested: Unchecked<string | null>,
  _prevState: SetupState,
  formData: FormData,
): Promise<SetupState> {
  const returnTo = typeof redirectTo === "string" ? redirectTo : null;
  const name = parseFormField(formData, "name");
  const typed = parseFormField(formData, "username");
  const username = isSchoolReturn(returnTo) ? undefined : await pickUsername({ suggested, typed });

  if (!name || username === null) {
    return { status: "error" };
  }

  const { data, error } = await safeAsync(() => updateCurrentUser({ input: { name, username } }));
  const errorCode = getAuthError(error)?.code;

  if (errorCode === NAME_TOO_LONG_ERROR_CODE) {
    return { status: "nameTooLong" };
  }

  if (errorCode === "USERNAME_IS_ALREADY_TAKEN" && username && typed === username) {
    return { status: "usernameTaken", username };
  }

  if (error || !data) {
    reportFailure("Profile setup failed", { error, key: errorCode });
    return { status: "error" };
  }

  redirect(
    parseFormField(formData, OFFER_PASSKEY_FIELD)
      ? getPasskeyHref({ locale: await getBrowserLocale(), redirectTo: returnTo })
      : getCallbackHref(returnTo),
  );
}
