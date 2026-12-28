"use client";

import { isNameChangeTooLong } from "@zoonk/auth/name-rules";
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from "@zoonk/auth/username-rules";
import {
  type UsernameStatus as UsernameStatusType,
  useUsernameAvailability,
} from "@zoonk/core/auth/hooks/use-username-availability";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@zoonk/ui/components/input-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { parseFormField } from "@zoonk/utils/form";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useActionState, useId, useState } from "react";
import { type ProfileFormStatus, profileFormAction } from "./actions";
import { CertificateNamePreview, PROFILE_FORM_CLASS } from "./certificate-name-preview";

/** Nothing while the username is fine as it is; its rules only once it breaks one. */
function UsernameHint({ status, username }: { status: UsernameStatusType; username: string }) {
  const t = useExtracted();

  if (status === "idle") {
    return null;
  }

  if (status === "checking") {
    return (
      <span className="inline-flex items-center gap-1">
        <Spinner aria-hidden="true" className="size-3" />
        {t("Checking...")}
      </span>
    );
  }

  if (status === "available") {
    return <span className="text-success-text">{t("{username} is available", { username })}</span>;
  }

  if (status === "taken") {
    return (
      <span className="text-destructive-text">
        {t("{username} is already taken", { username })}
      </span>
    );
  }

  return (
    <span className="text-destructive-text">
      {t("3–30 characters. Letters a–z, numbers, and underscores only.")}
    </span>
  );
}

function UsernameInput({
  describedBy,
  invalid,
  onChange,
  value,
}: {
  describedBy: string;
  invalid: boolean;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <InputGroup>
      <InputGroupAddon>
        <InputGroupText>@</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput
        aria-describedby={describedBy}
        aria-invalid={invalid}
        autoCapitalize="none"
        autoComplete="username"
        autoCorrect="off"
        id="username"
        maxLength={USERNAME_MAX_LENGTH}
        minLength={USERNAME_MIN_LENGTH}
        name="username"
        onChange={(event) => onChange(event.target.value)}
        required
        spellCheck={false}
        value={value}
      />
    </InputGroup>
  );
}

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
  const usernameHintId = useId();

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

          <Field>
            <FieldLabel htmlFor="username">{t("Username")}</FieldLabel>
            <UsernameInput
              describedBy={usernameHintId}
              invalid={status === "invalid" || status === "taken"}
              onChange={setUsername}
              value={username}
            />
            <FieldDescription className="empty:hidden" id={usernameHintId}>
              <UsernameHint status={status} username={username} />
            </FieldDescription>
          </Field>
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
