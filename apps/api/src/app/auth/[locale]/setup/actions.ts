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
import { OFFER_PASSKEY_FIELD } from "./offer-passkey";

export type SetupState = { status: "error" | "idle" | "nameTooLong" };

export async function setupProfileAction(
  redirectTo: Unchecked<string | null>,
  _prevState: SetupState,
  formData: FormData,
): Promise<SetupState> {
  const name = parseFormField(formData, "name");
  // Picked here, not on the page: a username taken since then gets a new one on the next try.
  const username = await suggestCurrentUsername();

  if (!name || !username) {
    return { status: "error" };
  }

  const { data, error } = await safeAsync(() => updateCurrentUser({ input: { name, username } }));
  const errorCode = getAuthError(error)?.code;

  if (errorCode === NAME_TOO_LONG_ERROR_CODE) {
    return { status: "nameTooLong" };
  }

  if (error || !data) {
    reportFailure("Profile setup failed", { error, key: errorCode });
    return { status: "error" };
  }

  const returnTo = typeof redirectTo === "string" ? redirectTo : null;

  redirect(
    parseFormField(formData, OFFER_PASSKEY_FIELD)
      ? getPasskeyHref({ locale: await getBrowserLocale(), redirectTo: returnTo })
      : getCallbackHref(returnTo),
  );
}
