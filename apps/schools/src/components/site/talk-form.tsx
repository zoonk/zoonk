"use client";

import { askToTalkAction } from "@/lib/talk-action";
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

/** The page's words here are white, and a field is a sheet of its own. */
const OWN_INK = "text-foreground";

const EMPTY = { email: "", name: "", network: "", phone: "", role: "", words: "" };
type Typed = typeof EMPTY;

export type TalkWords = Record<keyof Typed, string> & {
  done: string;
  failed: string;
  submit: string;
  wordsHint: string;
};

function TalkField({
  className,
  label,
  long = false,
  onType,
  ...input
}: { className?: string; label: string; long?: boolean; onType: (value: string) => void } & Pick<
  React.ComponentProps<"input">,
  "autoComplete" | "name" | "pattern" | "placeholder" | "required" | "type" | "value"
>) {
  const id = useId();

  return (
    <Field className={cn("gap-1.5", className)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {long ? (
        <Textarea
          className={OWN_INK}
          id={id}
          name={input.name}
          onChange={(event) => onType(event.target.value)}
          placeholder={input.placeholder}
          value={input.value}
        />
      ) : (
        <Input
          className={OWN_INK}
          id={id}
          onChange={(event) => onType(event.target.value)}
          {...input}
        />
      )}
    </Field>
  );
}

/** A town buys by talking to us, so this is its page's one action. */
export function TalkForm({ words }: { words: TalkWords }) {
  // React resets a form after its action, and a failed one keeps what was typed.
  const [typed, setTyped] = useState(EMPTY);

  // Here and not for the whole app, whose other screens are children's.
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_VERCEL_ENV) {
      initBotId({ protect: [{ method: "POST", path: "/*" }] });
    }
  }, []);

  const [isSent, send, pending] = useActionState(
    async (_previous: boolean | null, form: FormData) => {
      const { data } = await safeAsync(() =>
        askToTalkAction({
          email: parseFormField(form, "email") ?? "",
          name: parseFormField(form, "name") ?? "",
          network: parseFormField(form, "network") ?? "",
          phone: parseFormField(form, "phone"),
          role: parseFormField(form, "role"),
          words: parseFormField(form, "words"),
        }),
      );

      return data === true;
    },
    null,
  );

  const field = (name: keyof Typed) => ({
    label: words[name],
    name,
    onType: (value: string) => setTyped((before) => ({ ...before, [name]: value })),
    value: typed[name],
  });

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
      <TalkField
        {...field("network")}
        autoComplete="organization"
        className="sm:col-span-2"
        required
      />
      <TalkField {...field("name")} autoComplete="name" required />
      <TalkField {...field("role")} autoComplete="organization-title" />
      <TalkField
        {...field("email")}
        autoComplete="email"
        pattern={DOTTED_DOMAIN}
        required
        type="email"
      />
      <TalkField {...field("phone")} autoComplete="tel" type="tel" />
      <TalkField {...field("words")} className="sm:col-span-2" long placeholder={words.wordsHint} />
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
