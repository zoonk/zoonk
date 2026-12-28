"use client";

import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  isUsernameSyntaxValid,
} from "@zoonk/auth/username-rules";
import { type UsernameStatus } from "@zoonk/core/auth/hooks/use-username-availability";
import { getPersonAddress, toPersonHost } from "@zoonk/core/people/addresses/person-addresses";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@zoonk/ui/components/input-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, GlobeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";

const ADDRESS_ROW_CLASS = "flex min-w-0 items-center gap-2.5";
const NAME_CLASS = "text-foreground font-medium";

function StatusMark({ status }: { status: UsernameStatus }) {
  if (status === "checking") {
    return <Spinner aria-hidden="true" className="size-4" />;
  }

  return status === "available" ? (
    <CheckIcon aria-hidden="true" className="text-success size-4" />
  ) : null;
}

/** What the username opens: the page on Zoonk, and the address a subscription adds. */
function Addresses({ hasPlus, username }: { hasPlus: boolean; username: string }) {
  const t = useExtracted();
  const page = getPersonAddress(username).label;
  const host = toPersonHost(username);
  const nameEnd = host?.indexOf(".") ?? 0;

  return (
    <ul className="text-muted-foreground flex flex-col gap-2.5 text-sm">
      <li className={ADDRESS_ROW_CLASS}>
        <ZoonkLogo className="size-4 shrink-0" />
        <span className="min-w-0 wrap-anywhere">
          {page.slice(0, page.length - username.length)}
          <span className={NAME_CLASS}>{username}</span>
        </span>
      </li>
      <li className={ADDRESS_ROW_CLASS}>
        <GlobeIcon aria-hidden="true" className="size-4 shrink-0" />
        {host ? (
          <span className="min-w-0 flex-1 wrap-anywhere">
            <span className={NAME_CLASS}>{host.slice(0, nameEnd)}</span>
            {host.slice(nameEnd)}
          </span>
        ) : (
          <span className="min-w-0 flex-1">{t("This username can’t be a web address")}</span>
        )}
        {host && !hasPlus && <span className="shrink-0 text-xs">{t("With a subscription")}</span>}
      </li>
    </ul>
  );
}

/**
 * The one field for a username, with what it opens as they type. A name they can't have takes the
 * addresses' place, so nothing under it moves. `savedUsername` is already theirs to use.
 */
export function UsernameField({
  hasPlus = false,
  onChange,
  savedUsername,
  status,
  username,
}: {
  hasPlus?: boolean;
  onChange: (value: string) => void;
  savedUsername: string;
  status: UsernameStatus;
  username: string;
}) {
  const t = useExtracted();
  const id = useId();
  const hintId = useId();
  const refused = status === "invalid" || status === "taken";
  const isOwn = status === "idle" && username === savedUsername && isUsernameSyntaxValid(username);

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("Username")}</FieldLabel>
      <InputGroup>
        <InputGroupAddon>
          <InputGroupText>@</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput
          aria-describedby={hintId}
          aria-invalid={refused}
          autoCapitalize="none"
          autoComplete="username"
          autoCorrect="off"
          id={id}
          maxLength={USERNAME_MAX_LENGTH}
          minLength={USERNAME_MIN_LENGTH}
          name="username"
          onChange={(event) => onChange(event.target.value)}
          required
          spellCheck={false}
          value={username}
        />
        <InputGroupAddon align="inline-end" className="empty:hidden">
          <StatusMark status={isOwn ? "available" : status} />
        </InputGroupAddon>
      </InputGroup>
      <div className="grid *:col-start-1 *:row-start-1">
        <div className={cn(refused && "invisible")}>
          <Addresses hasPlus={hasPlus} username={username} />
        </div>
        <p aria-live="polite" className="text-destructive-text text-sm" id={hintId}>
          {status === "taken" && t("{username} is already taken", { username })}
          {status === "invalid" &&
            t("3–30 characters. Letters a–z, numbers, and underscores only.")}
          {status === "available" && (
            <span className="sr-only">{t("{username} is available", { username })}</span>
          )}
        </p>
      </div>
    </Field>
  );
}
