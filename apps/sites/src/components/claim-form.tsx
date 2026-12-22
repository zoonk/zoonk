"use client";

import { type ClaimMethod } from "@/lib/claim-methods";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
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
import { getCompanyTermsUrl } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type WebMethod, useMethodNames } from "./claim-words";

const WEB_METHODS: WebMethod[] = ["dns", "tag", "file"];

/** A field that ends with what everyone's ends with, such as `@acme.com`. */
function EndedField({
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

function WebMethods({
  method,
  onChange,
}: {
  method: ClaimMethod;
  onChange: (method: WebMethod) => void;
}) {
  const t = useExtracted();
  const names = useMethodNames();

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">
        {t({
          description:
            "Over the three ways to show that a website is yours: a DNS record, a tag or a file.",
          message: "How to show it’s yours",
        })}
      </legend>
      {WEB_METHODS.map((option) => (
        <label
          className="border-input has-checked:border-foreground has-checked:bg-muted min-h-control flex cursor-pointer items-center gap-3 rounded-lg border px-3 text-sm font-medium"
          key={option}
        >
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

/** The page's address, already filled in with the one we kept, and how the person shows it's theirs. */
export function ClaimForm({
  busy,
  emailAllowed,
  error,
  hasOwner,
  method,
  name,
  onMethod,
  onName,
  onSlug,
  onSubmit,
  slug,
  website,
}: {
  busy: boolean;
  /** False for a website whose page waits for proof that only its site can give. */
  emailAllowed: boolean;
  error: React.ReactNode;
  hasOwner: boolean;
  method: ClaimMethod;
  name: string;
  onMethod: (method: ClaimMethod) => void;
  onName: (name: string) => void;
  onSlug: (slug: string) => void;
  onSubmit: () => void;
  slug: string;
  website: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const byEmail = method === "email";

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {!hasOwner && (
        <EndedField
          end=".zoonk.app"
          label={t("Your page’s address")}
          onChange={onSlug}
          value={slug}
        />
      )}

      {byEmail ? (
        <EndedField
          end={`@${website}`}
          label={t("Your work email")}
          // Pasted whole, only what comes before the @ is kept.
          onChange={(value) => onName(value.replace(/@.*$/u, ""))}
          value={name}
        />
      ) : (
        <WebMethods method={method} onChange={onMethod} />
      )}

      <div className="flex flex-col gap-3">
        <EnterButton busy={busy} className="w-full" enter="host" size="lg" type="submit">
          {byEmail ? t("Send me a code") : t("Continue")}
        </EnterButton>
        {error}
        <p className="text-muted-foreground text-center text-xs text-balance">
          {t.rich({
            description:
              "Under the button that starts taking over a company's page. <terms> is a link to what the company agrees to.",
            message: "By continuing, you agree to our <terms>terms for companies</terms>.",
            values: { terms: linkToTerms(locale) },
          })}
        </p>
        {emailAllowed && (
          <Button
            className="mx-auto"
            onClick={() => onMethod(byEmail ? "dns" : "email")}
            type="button"
            variant="ghost"
          >
            {byEmail ? t("I don’t have that email") : t("Use my work email")}
          </Button>
        )}
      </div>
    </form>
  );
}
