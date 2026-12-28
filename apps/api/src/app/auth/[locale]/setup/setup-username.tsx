"use client";

// copied-on-purpose: these pages load only their own words, and the learn kit's would bring its screens.
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  isUsernameSyntaxValid,
} from "@zoonk/auth/username-rules";
import { type UsernameStatus } from "@zoonk/core/auth/hooks/use-username-availability";
import { splitPersonAddresses } from "@zoonk/core/people/addresses/person-addresses";
import { UsernameField } from "@zoonk/ui/patterns/username/username-field";
import { useExtracted } from "next-intl";

function useMessage({ status, username }: { status: UsernameStatus; username: string }) {
  const t = useExtracted();

  if (status === "taken") {
    return t("{username} is already taken", { username });
  }

  if (status === "invalid") {
    return t("3–30 characters. Letters a–z, numbers, and underscores only.");
  }

  return status === "available" ? t("{username} is available", { username }) : null;
}

/** `savedUsername` is already theirs to use. */
export function SetupUsername({
  onChange,
  savedUsername,
  status,
  username,
}: {
  onChange: (value: string) => void;
  savedUsername: string;
  status: UsernameStatus;
  username: string;
}) {
  // copied-on-purpose: the words above are these pages' own, and this only hands them on.
  const t = useExtracted();
  const message = useMessage({ status, username });
  const isOwn = username === savedUsername && isUsernameSyntaxValid(username);
  const checked = status === "idle" && isOwn ? "available" : status;

  return (
    <UsernameField
      addresses={splitPersonAddresses(username)}
      label={t("Username")}
      maxLength={USERNAME_MAX_LENGTH}
      message={message}
      minLength={USERNAME_MIN_LENGTH}
      noSite={t("This username can’t be a web address")}
      onChange={onChange}
      siteNote={t("With a subscription")}
      state={checked === "taken" || checked === "invalid" ? "refused" : checked}
      value={username}
    />
  );
}
