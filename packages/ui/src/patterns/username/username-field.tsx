"use client";

import { CheckIcon, GlobeIcon } from "lucide-react";
import { useId } from "react";
import { Field, FieldLabel } from "../../components/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "../../components/input-group";
import { Spinner } from "../../components/spinner";
import { ZoonkLogo } from "../../components/zoonk-logo";
import { cn } from "../../lib/utils";

const ADDRESS_ROW_CLASS = "flex min-w-0 items-center gap-2.5";
const NAME_CLASS = "text-foreground font-medium";

/** What the username opens. `site` is null for one that can't be a web address. */
export type UsernameAddresses = {
  page: { before: string; name: string };
  site: { after: string; name: string } | null;
};

export type UsernameFieldState = "available" | "checking" | "idle" | "refused";

function StateMark({ state }: { state: UsernameFieldState }) {
  if (state === "checking") {
    return <Spinner aria-hidden="true" className="size-4" />;
  }

  return state === "available" ? (
    <CheckIcon aria-hidden="true" className="text-success size-4" />
  ) : null;
}

function Addresses({
  addresses: { page, site },
  noSite,
  siteNote,
}: {
  addresses: UsernameAddresses;
  noSite: string;
  siteNote: string | null;
}) {
  return (
    <ul className="text-muted-foreground flex flex-col gap-2.5 text-sm">
      <li className={ADDRESS_ROW_CLASS}>
        <ZoonkLogo className="size-4 shrink-0" />
        <span className="min-w-0 wrap-anywhere">
          {page.before}
          <span className={NAME_CLASS}>{page.name}</span>
        </span>
      </li>
      <li className={ADDRESS_ROW_CLASS}>
        <GlobeIcon aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 wrap-anywhere">
          {site ? (
            <>
              <span className={NAME_CLASS}>{site.name}</span>
              {site.after}
            </>
          ) : (
            noSite
          )}
        </span>
        {site && siteNote && <span className="shrink-0 text-xs">{siteNote}</span>}
      </li>
    </ul>
  );
}

/**
 * The one field for a username, with what it opens as they type. A name they can't have puts
 * `message` in the addresses' place, so nothing under it moves; any other `message` is only heard.
 */
export function UsernameField({
  addresses,
  label,
  message,
  noSite,
  onChange,
  siteNote,
  state,
  ...input
}: {
  addresses: UsernameAddresses;
  label: string;
  message: string | null;
  /** Said in the second address's place when the username can't be one. */
  noSite: string;
  onChange: (value: string) => void;
  siteNote: string | null;
  state: UsernameFieldState;
  value: string;
} & Pick<React.ComponentProps<"input">, "maxLength" | "minLength">) {
  const id = useId();
  const messageId = useId();
  const refused = state === "refused";

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupAddon>
          <InputGroupText>@</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput
          aria-describedby={messageId}
          aria-invalid={refused}
          autoCapitalize="none"
          autoComplete="username"
          autoCorrect="off"
          id={id}
          name="username"
          onChange={(event) => onChange(event.target.value)}
          required
          spellCheck={false}
          {...input}
        />
        <InputGroupAddon align="inline-end" className="empty:hidden">
          <StateMark state={state} />
        </InputGroupAddon>
      </InputGroup>
      <div className="grid *:col-start-1 *:row-start-1">
        <div className={cn(refused && "invisible")}>
          <Addresses addresses={addresses} noSite={noSite} siteNote={siteNote} />
        </div>
        <p aria-live="polite" className="text-destructive-text text-sm" id={messageId}>
          <span className={cn(!refused && "sr-only")}>{message}</span>
        </p>
      </div>
    </Field>
  );
}
