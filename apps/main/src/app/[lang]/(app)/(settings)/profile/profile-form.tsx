"use client";

import { isNameChangeTooLong } from "@zoonk/auth/name-rules";
import { useUsernameAvailability } from "@zoonk/core/auth/hooks/use-username-availability";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { UsernameField } from "@zoonk/learn/account/username-field";
import { useFrameLearner } from "@zoonk/learner-web/components/learner/learner-seed-provider";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { parseFormField } from "@zoonk/utils/form";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useActionState, useId, useState } from "react";
import { type ProfileFormStatus, profileFormAction } from "./actions";
import { CertificateNamePreview, PROFILE_FORM_CLASS } from "./certificate-name-preview";

const initialState = { status: "idle" as ProfileFormStatus, username: "" };

/** `children` sit between the fields and the bar, whose Save belongs to the fields alone. */
export function ProfileForm({
  children,
  defaultName,
  defaultUsername,
}: {
  children?: React.ReactNode;
  defaultName: string;
  defaultUsername: string;
}) {
  const t = useExtracted();
  const formId = useId();
  const nameHintId = useId();
  const learner = useFrameLearner();

  const saveFailed = useChangeSaveFailed();

  const [saved, setSaved] = useState({ name: defaultName, username: defaultUsername });
  const [previousProfile, setPreviousProfile] = useState(saved);

  if (defaultName !== previousProfile.name || defaultUsername !== previousProfile.username) {
    const profile = { name: defaultName, username: defaultUsername };
    setPreviousProfile(profile);
    setSaved(profile);
  }

  /** A save's answer goes in a toast, so Save and the rows under it stay where they are. */
  const tellResult = (result: typeof initialState, name: string) => {
    if (result.status === "success") {
      setSaved({ name, username: result.username });
      showSuccessToast(t("Saved."));
    } else if (result.status === "usernameTaken") {
      showErrorToast(t("{username} is already taken", { username: result.username }));
    } else if (result.status === "nameRefused") {
      showErrorToast(t("Your page is public. Choose another name for it."));
    } else if (result.status === "nameTooLong") {
      showErrorToast(t("Use 150 characters or fewer."));
    } else if (result.status === "error") {
      saveFailed();
    }
  };

  const [state, formAction, isSaving] = useActionState(
    async (previous: typeof initialState, formData: FormData) => {
      const result = await untilNavigation(
        noteAppWrite(profileFormAction(previous, formData)),
      ).catch(() => ({ ...previous, status: "error" as const }));

      if (result === LEFT) {
        return initialState;
      }

      tellResult(result, parseFormField(formData, "name") ?? "");
      return result;
    },
    initialState,
  );

  const { setUsername, status, username } = useUsernameAvailability(defaultUsername);
  const [name, setName] = useState(defaultName);

  const isNameTooLong = isNameChangeTooLong({ name, savedName: defaultName });
  // Until the page hydrates Save stays open, so a name typed and saved early is queued, not lost.
  const hydrated = useIsMounted();
  const changed = name.trim() !== saved.name || username !== saved.username;

  const canSave =
    (changed || !hydrated) && !isNameTooLong && (status === "idle" || status === "available");

  return (
    <>
      <form action={formAction} className={PROFILE_FORM_CLASS} id={formId}>
        <CertificateNamePreview name={name} />

        <FieldGroup className="gap-6">
          <Field>
            <FieldLabel htmlFor="name">
              {t({
                description: "[profile-or-buddy-name] Label for the learner’s profile name.",
                message: "Name",
              })}
            </FieldLabel>
            <Input
              aria-describedby={isNameTooLong ? nameHintId : undefined}
              aria-invalid={
                isNameTooLong || state.status === "error" || state.status === "nameTooLong"
              }
              autoComplete="name"
              id="name"
              name="name"
              onChange={(event) => setName(event.target.value)}
              required
              type="text"
              value={name}
            />
            {isNameTooLong && (
              <FieldDescription className="text-destructive-text" id={nameHintId}>
                {t("Use 150 characters or fewer.")}
              </FieldDescription>
            )}
          </Field>

          <UsernameField
            hasPlus={learner.status === "ready" && learner.summary.tier === "plus"}
            onChange={setUsername}
            savedUsername={defaultUsername}
            status={status}
            username={username}
          />
        </FieldGroup>
      </form>

      {children}

      <BottomBar>
        <BottomBarActions>
          <EnterButton busy={isSaving} disabled={!canSave} form={formId} type="submit">
            {t("Save")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
