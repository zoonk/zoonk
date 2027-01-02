"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { FormSheet } from "@zoonk/learn/_components/form-sheet";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { type ScriptPage, type ScriptPart } from "./use-script";

const MAX_CHARACTERS = 600;

/** Changes one part of the script: a secret has two things to type, and everything else has one. */
export function ScriptSheet({
  onClose,
  onSave,
  page,
  part: { fields, key, title },
}: {
  onClose: () => void;
  /** Whether it was saved. */
  onSave: (page: ScriptPage) => Promise<boolean>;
  page: ScriptPage;
  part: ScriptPart;
}) {
  const t = useExtracted();
  const id = useId();
  const showFailed = useChangeSaveFailed();
  const [typed, setTyped] = useState(() => fields.map((field) => field.read(page)));
  const [isSaving, startSaving] = useTransition();

  const isChanged = fields.some((field, index) => field.read(page) !== typed[index]?.trim());

  const threeLines = t({
    description:
      "Under “What good looks like”: how to write its three lines. “They” is whoever practices.",
    message: "Three things you could hear them do, one on each line",
  });

  const save = () => {
    const changed = fields.reduce<ScriptPage | null>(
      (so, field, index) => so && field.change((typed[index] ?? "").trim(), so),
      page,
    );

    if (!changed) {
      showErrorToast(threeLines);
      return;
    }

    startSaving(async () => {
      if (await onSave(changed).catch(() => false)) {
        onClose();
      } else {
        showFailed();
      }
    });
  };

  return (
    <FormSheet
      actions={
        <>
          <Button disabled={isSaving} onClick={onClose} size="lg" type="button" variant="outline">
            {t("Cancel")}
          </Button>
          <EnterButton
            busy={isSaving}
            disabled={!isChanged || typed.some((words) => !words.trim())}
            size="lg"
            type="submit"
          >
            {t("Save")}
          </EnterButton>
        </>
      }
      busy={isSaving}
      description={key === "goals" ? threeLines : undefined}
      onClose={onClose}
      onSubmit={save}
      title={title}
    >
      {fields.map(({ label }, index) => (
        <Field key={label}>
          <FieldLabel
            className={fields.length === 1 ? "sr-only" : undefined}
            htmlFor={`${id}-${index}`}
          >
            {label}
          </FieldLabel>
          <Textarea
            autoComplete="off"
            id={`${id}-${index}`}
            maxLength={MAX_CHARACTERS}
            onChange={(event) =>
              setTyped(typed.map((words, at) => (at === index ? event.target.value : words)))
            }
            value={typed[index]}
          />
        </Field>
      ))}
    </FormSheet>
  );
}
