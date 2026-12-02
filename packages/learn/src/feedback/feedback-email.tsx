"use client";

import { Field, FieldContent, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useEffect, useId, useState } from "react";
import { type ContentFeedbackContextValue } from "./feedback-context";

export function useViewerEmail({
  defaultEmail,
  feedback,
}: {
  defaultEmail?: string | null;
  feedback: ContentFeedbackContextValue | null;
}): string | null | undefined {
  const [viewerEmail, setViewerEmail] = useState(defaultEmail);

  useEffect(() => {
    if (defaultEmail !== undefined || !feedback) {
      return;
    }

    let isCurrent = true;

    void feedback.adapters.getViewerEmail().then((email) => {
      if (isCurrent) {
        setViewerEmail(email);
      }
    });

    return () => {
      isCurrent = false;
    };
  }, [defaultEmail, feedback]);

  return feedback ? viewerEmail : null;
}

export function EmailField({
  onChange,
  required,
  value,
}: {
  onChange: (email: string) => void;
  required: boolean;
  value: string;
}) {
  const t = useExtracted("feedback");
  const emailId = useId();

  return (
    <Field>
      <FieldContent>
        <FieldLabel htmlFor={emailId}>
          {required ? t("Your email, for our reply") : t("Your email, if you'd like a reply")}
        </FieldLabel>
        <Input
          autoComplete="email"
          id={emailId}
          name="email"
          onChange={(event) => onChange(event.target.value)}
          placeholder={t({
            description:
              'An example email address in an empty email field. Localize "you" and keep example.com.',
            message: "you@example.com",
          })}
          required={required}
          type="email"
          value={value}
        />
      </FieldContent>
    </Field>
  );
}
