"use client";

import { type SiteFormAction } from "@/lib/talk-action";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { initBotId } from "botid/client/core";
import { CheckIcon } from "lucide-react";
import { useActionState, useEffect, useId, useState } from "react";

/** Browsers accept `name@host`; a mail address needs a dot in its domain, as the server's check does. */
const DOTTED_DOMAIN = String.raw`[^@\s]+@[^@\s]+\.[^@\s]+`;

/** As many as the server takes. */
const MOST_WORDS = 2000;

/** The page's words here are white, and a field is a sheet of its own. */
const OWN_INK = "text-foreground";

export type SiteFormField = {
  /** What a browser may fill in. */
  autoComplete?: string;
  hint?: string;
  label: string;
  /** `long` is a box for sentences. */
  kind?: "email" | "long" | "tel";
  name: string;
  required?: boolean;
  /** Takes the whole line on a computer. */
  wide?: boolean;
};

function FormField({
  field: { autoComplete, hint, kind, label, name, required, wide },
  written,
}: {
  field: SiteFormField;
  written: string | undefined;
}) {
  const id = useId();

  const shared = {
    className: OWN_INK,
    defaultValue: written,
    id,
    name,
    placeholder: hint,
    required,
  };

  return (
    <Field className={cn("gap-1.5", wide && "sm:col-span-2")}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {kind === "long" ? (
        <Textarea {...shared} maxLength={MOST_WORDS} />
      ) : (
        <Input
          {...shared}
          autoComplete={autoComplete}
          pattern={kind === "email" ? DOTTED_DOMAIN : undefined}
          type={kind ?? "text"}
        />
      )}
    </Field>
  );
}

/** What a visitor writes to our team, on the page they're on. */
export function SiteForm({
  action,
  fields,
  words,
}: {
  action: SiteFormAction;
  fields: readonly SiteFormField[];
  words: { done: string; failed: string; submit: string };
}) {
  /**
   * React empties a form after its action, so a failed one is filled again with this. The boxes are the browser's
   * own until then: what somebody types before the page's scripts are here stays.
   */
  const [written, setWritten] = useState<Record<string, string>>({});

  // Here and not for the whole app, whose other screens are children's.
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_VERCEL_ENV) {
      initBotId({ protect: [{ method: "POST", path: "/*" }] });
    }
  }, []);

  const [isSent, send, pending] = useActionState(
    async (_previous: boolean | null, form: FormData) => {
      const typed = Object.fromEntries(
        fields.map(({ name }) => [name, parseFormField(form, name) ?? ""]),
      );

      setWritten(typed);
      const { data } = await safeAsync(() => action(typed));
      return data === true;
    },
    null,
  );

  if (isSent) {
    return (
      <p
        className="st-card schools-talk flex items-center gap-3"
        ref={(node) => node?.focus()}
        role="status"
        tabIndex={-1}
      >
        <CheckIcon aria-hidden="true" className="size-5 shrink-0" />
        {words.done}
      </p>
    );
  }

  return (
    <form action={send} className="st-card schools-talk grid gap-x-4 gap-y-5 sm:grid-cols-2">
      {fields.map((field) => (
        <FormField field={field} key={field.name} written={written[field.name]} />
      ))}
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Button busy={pending} className="st-button st-card" type="submit">
          {words.submit}
        </Button>
        <p aria-live="polite" className="text-base">
          {isSent === false && !pending ? words.failed : null}
        </p>
      </div>
    </form>
  );
}
