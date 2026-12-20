"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { CheckIcon } from "lucide-react";
import { useActionState, useId, useState } from "react";

/** Browsers accept `name@host`; a mail address needs a dot in its domain, as the server's check does. */
const DOTTED_DOMAIN = String.raw`[^@\s]+@[^@\s]+\.[^@\s]+`;

/**
 * Wide, the words take two thirds and the field the last third, so on a 12-column page the field
 * spans its last four columns; narrow, they stack at full width.
 */
export function EmailSignupFormBody({
  action,
  description,
  done,
  failed,
  inputId,
  label,
  placeholder,
  submit,
}: {
  action: (email: string) => Promise<boolean>;
  description: string;
  done: string;
  failed: string;
  inputId?: string;
  label: string;
  placeholder: string;
  submit: string;
}) {
  const id = useId();
  const fieldId = inputId ?? id;
  const descriptionId = `${id}-description`;
  const [email, setEmail] = useState("");

  const [saved, send, pending] = useActionState(
    async (_previous: boolean | null, form: FormData) => {
      const address = parseFormField(form, "email");

      if (!address) {
        return false;
      }

      const { data } = await safeAsync(() => action(address));
      return data === true;
    },
    null,
  );

  return (
    <form action={send} className="@container w-full">
      <Field className="grid gap-x-6 gap-y-4 @2xl:grid-cols-3 @2xl:items-center">
        <FieldContent className="@2xl:col-span-2">
          {saved ? (
            <span className="text-sm leading-snug font-medium">{label}</span>
          ) : (
            <FieldLabel htmlFor={fieldId}>{label}</FieldLabel>
          )}
          <FieldDescription id={descriptionId}>{description}</FieldDescription>
        </FieldContent>

        <div className="flex flex-col gap-2">
          <div className="grid auto-rows-[minmax(var(--control-height),auto)] gap-2 @sm:grid-cols-[1fr_auto]">
            {saved ? (
              <div
                className="col-span-full row-span-2 flex items-center gap-2 text-sm @sm:row-span-1"
                id={inputId}
                role="status"
                tabIndex={-1}
              >
                <CheckIcon aria-hidden="true" className="text-success size-4 shrink-0" />
                {done}
              </div>
            ) : (
              <>
                <Input
                  aria-describedby={descriptionId}
                  autoComplete="email"
                  id={fieldId}
                  name="email"
                  onChange={(event) => setEmail(event.target.value)}
                  pattern={DOTTED_DOMAIN}
                  placeholder={placeholder}
                  readOnly={pending}
                  required
                  type="email"
                  value={email}
                />
                <Button busy={pending} size="lg" type="submit" variant="outline">
                  {submit}
                </Button>
              </>
            )}
          </div>
          {saved === false && <FieldError>{failed}</FieldError>}
        </div>
      </Field>
    </form>
  );
}
