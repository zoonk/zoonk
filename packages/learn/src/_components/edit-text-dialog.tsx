"use client";

import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { EnterButton } from "./enter-button";
import { FormSheet } from "./form-sheet";
import { useChangeSaveFailed } from "./save-error";

/**
 * A sheet that takes one text: a title, an optional line, one field, Cancel and Save. Save stays
 * off until the text is there and differs from `value`. `onSave` resolves to whether the text was
 * saved: until then the sheet stays busy and can't be dismissed, then it closes when it was and
 * otherwise keeps the text to try again. A caller that resolves false has said what went wrong; a
 * save that throws gets the shared "didn't save" toast.
 */
export function EditTextDialog({
  description,
  draft,
  label,
  maxLength,
  multiline = false,
  onClose,
  onSave,
  placeholder,
  saveLabel,
  title,
  value,
}: {
  description?: string;
  /** Words already typed when it opens, which can be saved as they are. */
  draft?: string;
  /** The field's name, read to screen readers. */
  label: string;
  maxLength: number;
  multiline?: boolean;
  onClose: () => void;
  onSave: (text: string) => Promise<boolean>;
  placeholder?: string;
  /** What saving does, where that isn't keeping an edit. */
  saveLabel?: string;
  title: string;
  value: string;
}) {
  const t = useExtracted();
  const fieldId = useId();
  const [text, setText] = useState(draft ?? value);
  const [isPending, startTransition] = useTransition();
  const saveFailed = useChangeSaveFailed();
  const trimmed = text.trim();
  const Field = multiline ? Textarea : Input;

  return (
    <FormSheet
      actions={
        <>
          <Button disabled={isPending} onClick={onClose} size="lg" type="button" variant="outline">
            {t("Cancel")}
          </Button>
          <EnterButton
            busy={isPending}
            disabled={!trimmed || trimmed === value}
            size="lg"
            type="submit"
          >
            {saveLabel ?? t("Save")}
          </EnterButton>
        </>
      }
      busy={isPending}
      description={description}
      onClose={onClose}
      onSubmit={() => {
        startTransition(async () => {
          const saving = onSave(trimmed);
          const { data: saved, error } = await safeAsync(() => untilNavigation(saving));

          if (saved === LEFT) {
            const { data: isSaved } = await safeAsync(() => saving);

            // The page they left is kept as it was, and coming back shouldn't find this open.
            if (isSaved) {
              onClose();
            }

            return;
          }

          if (saved) {
            onClose();
          } else if (error) {
            saveFailed();
          }
        });
      }}
      title={title}
    >
      <label className="sr-only" htmlFor={fieldId}>
        {label}
      </label>
      <Field
        autoComplete="off"
        id={fieldId}
        maxLength={maxLength}
        onChange={(event) => setText(event.target.value)}
        placeholder={placeholder ?? (label === title ? undefined : label)}
        value={text}
      />
    </FormSheet>
  );
}
