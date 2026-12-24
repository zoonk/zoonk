"use client";

import { type ClaimMethod } from "@/lib/claim-methods";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@zoonk/ui/components/input-group";
import { RadioInput } from "@zoonk/ui/components/radio-input";
import { cn } from "@zoonk/ui/lib/utils";
import { getCompanyTermsUrl } from "@zoonk/utils/url";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type WebMethod, useMethodNames } from "./claim-words";

const OPTION_CLASS =
  "border-input has-checked:border-foreground has-checked:bg-muted min-h-control flex cursor-pointer items-center gap-3 rounded-lg border px-3 text-sm font-medium";

const WEB_METHODS: WebMethod[] = ["dns", "tag", "file"];

/** A field that ends with what everyone's ends with, such as `@acme.com`. */
export function EndedField({
  end,
  label,
  onChange,
  value,
}: {
  end: string;
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupInput
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          id={id}
          onChange={(event) => onChange(event.target.value)}
          required
          spellCheck={false}
          value={value}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupText>{end}</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}

export function WebMethods({
  hideLabel = false,
  method,
  onChange,
}: {
  /** Where a title over it says it already. */
  hideLabel?: boolean;
  method: ClaimMethod;
  onChange: (method: WebMethod) => void;
}) {
  const t = useExtracted();
  const names = useMethodNames();

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={cn("mb-2 text-sm font-medium", hideLabel && "sr-only")}>
        {t({
          description:
            "Over the three ways to show that a website is yours: a DNS record, a tag or a file.",
          message: "How to show it’s your website",
        })}
      </legend>
      {WEB_METHODS.map((option) => (
        <label className={OPTION_CLASS} key={option}>
          <RadioInput
            checked={method === option}
            name="method"
            onChange={() => onChange(option)}
            value={option}
          />
          {names[option]}
        </label>
      ))}
    </fieldset>
  );
}

function linkToTerms(locale: string) {
  return function TermsLink(chunks: React.ReactNode) {
    return (
      <a className="soft-link" href={getCompanyTermsUrl(locale)} rel="noopener" target="_blank">
        {chunks}
      </a>
    );
  };
}

/** The address a code just proved, in the place of the field it was typed in. */
function ProvenEmail({ email }: { email: string }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{t("Your work email")}</p>
      <p className="flex items-start gap-2 text-base">
        <CheckIcon aria-hidden="true" className="text-success mt-1 size-4 shrink-0" />
        <span className="min-w-0 wrap-anywhere">{email}</span>
      </p>
    </div>
  );
}

/** How the person shows the company is theirs. Its button is the step's own, in the bar. */
export function ClaimForm({
  busy,
  emailAllowed,
  id,
  method,
  name,
  onMethod,
  onName,
  onSubmit,
  owner,
  proven,
  website,
}: {
  busy: boolean;
  /** False for a website whose page waits for proof that only its site can give. */
  emailAllowed: boolean;
  id: string;
  method: ClaimMethod;
  name: string;
  onMethod: (method: ClaimMethod) => void;
  onName: (name: string) => void;
  onSubmit: () => void;
  /** Who the page goes to, on the way's last step. */
  owner: React.ReactNode;
  /** The address they signed in with, which already shows it's theirs. */
  proven: string | null;
  website: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const byEmail = method === "email";

  return (
    <form
      className="flex flex-col gap-6"
      id={id}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {proven && <ProvenEmail email={proven} />}

      {!proven && byEmail && (
        <EndedField
          end={`@${website}`}
          label={t("Your work email")}
          // Pasted whole, only what comes before the @ is kept.
          onChange={(value) => onName(value.replace(/@.*$/u, ""))}
          value={name}
        />
      )}

      {!proven && !byEmail && <WebMethods hideLabel method={method} onChange={onMethod} />}

      {owner}

      {emailAllowed && !proven && (
        <Button
          className="self-start"
          disabled={busy}
          edge="start"
          onClick={() => onMethod(byEmail ? "dns" : "email")}
          size="sm"
          type="button"
          variant="ghost"
        >
          {byEmail ? t("I don’t have that email") : t("Use my work email")}
        </Button>
      )}

      <p className="text-muted-foreground text-xs text-pretty">
        {t.rich({
          description:
            "Under the way someone shows a company is theirs. <terms> is a link to what the company agrees to.",
          message: "By continuing, you agree to our <terms>terms for companies</terms>.",
          values: { terms: linkToTerms(locale) },
        })}
      </p>
    </form>
  );
}
