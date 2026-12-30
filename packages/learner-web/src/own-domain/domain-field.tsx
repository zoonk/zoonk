"use client";

import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

/** Asks for an address of their own. The page then shows the record that proves it's theirs. */
export function DomainField({
  example,
  isBusy,
  onConnect,
}: {
  example: string;
  isBusy: boolean;
  onConnect: (hostname: string) => void;
}) {
  const t = useExtracted();
  const id = useId();
  const [hostname, setHostname] = useState("");
  const value = hostname.trim().toLowerCase();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        if (value) {
          onConnect(value);
        }
      }}
    >
      <Field>
        <FieldLabel htmlFor={id}>{t("Use your own domain")}</FieldLabel>
        <div className="flex gap-2">
          <Input
            autoCapitalize="none"
            autoComplete="off"
            className="flex-1"
            id={id}
            inputMode="url"
            onChange={(event) => setHostname(event.target.value)}
            placeholder={example}
            spellCheck={false}
            value={hostname}
          />
          <Button
            busy={isBusy}
            className="min-w-24"
            disabled={!value}
            type="submit"
            variant="outline"
          >
            {t({ description: "Connects somebody's own web address.", message: "Connect" })}
          </Button>
        </div>
      </Field>
    </form>
  );
}
