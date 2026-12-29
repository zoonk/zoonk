"use client";

import { AuthField, AuthForm, AuthStatus, AuthSubmit } from "@/components/auth-form";
import { isNameChangeTooLong } from "@zoonk/auth/name-rules";
import { supportsPasskeys } from "@zoonk/auth/passkeys/passkey-support";
import { useUsernameAvailability } from "@zoonk/core/auth/hooks/use-username-availability";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useId, useState } from "react";
import { type SetupState, setupProfileAction } from "./actions";
import { OFFER_PASSKEY_FIELD } from "./offer-passkey";
import { SetupUsername } from "./setup-username";

export function SetupProfileForm({
  defaultName,
  redirectTo,
  suggestedUsername,
}: {
  defaultName: string;
  redirectTo: string | null;
  /** Null where the username is given without asking. */
  suggestedUsername: string | null;
}) {
  const t = useExtracted();
  const statusId = useId();
  const isMounted = useIsMounted();
  const [name, setName] = useState(defaultName);

  const [state, formAction] = useActionState<SetupState, FormData>(
    async (previous, formData) => {
      const result = await untilNavigation(
        supportsPasskeys().then((canOffer) => {
          formData.set(OFFER_PASSKEY_FIELD, canOffer ? "true" : "");
          return setupProfileAction(redirectTo, suggestedUsername, previous, formData);
        }),
      ).catch((error: unknown): SetupState => {
        unstable_rethrow(error);
        return { status: "error" };
      });

      return result === LEFT ? { status: "idle" } : result;
    },
    { status: "idle" },
  );

  const { setUsername, status, username } = useUsernameAvailability(suggestedUsername);
  const isTaken = state.status === "usernameTaken" && state.username === username;
  const usernameStatus = isTaken ? "taken" : status;

  const refusesUsername =
    suggestedUsername !== null &&
    (!username || usernameStatus === "taken" || usernameStatus === "invalid");

  const isNameTooLong = isNameChangeTooLong({ name, savedName: defaultName });
  const tellsNameTooLong = isNameTooLong || state.status === "nameTooLong";

  const failure = state.status === "error" ? t("We couldn’t save your profile. Try again.") : "";

  return (
    <AuthForm action={formAction}>
      <AuthField>
        <Label htmlFor="name">
          {t({
            description:
              "[profile-or-buddy-name] Label for the learner’s name during account setup.",
            message: "Name",
          })}
        </Label>
        <Input
          aria-describedby={statusId}
          aria-invalid={tellsNameTooLong}
          autoComplete="name"
          autoFocus
          id="name"
          name="name"
          onChange={(event) => setName(event.target.value)}
          required
          type="text"
          value={name}
        />
      </AuthField>

      {suggestedUsername !== null && (
        <SetupUsername
          onChange={setUsername}
          savedUsername={suggestedUsername}
          status={usernameStatus}
          username={username}
        />
      )}

      <AuthSubmit disabled={isNameTooLong || (isMounted && (!name.trim() || refusesUsername))}>
        {t("Continue")}
      </AuthSubmit>
      <AuthStatus id={statusId}>
        {tellsNameTooLong ? t("Use 150 characters or fewer.") : failure}
      </AuthStatus>
    </AuthForm>
  );
}
