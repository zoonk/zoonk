"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { removeHealthNoteAction, saveHealthNoteAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type HealthKind, type HealthNote } from "@zoonk/core/schools/people/health-notes";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Textarea } from "@zoonk/ui/components/textarea";
import { Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { usePersonReasons } from "./use-person-reasons";

export function useKindNames(): Record<HealthKind, string> {
  const t = useExtracted();

  return {
    allergy: t("Allergy"),
    condition: t({
      description: "A kind of note about a child's health, such as asthma or epilepsy.",
      message: "Health condition",
    }),
    diet: t({
      description: "A kind of note about a child's health: what they may or may not eat.",
      message: "Food",
    }),
    medicine: t("Medicine"),
    other: t("Something else"),
  };
}

export type HealthDraft = Omit<HealthNote, "id"> & { id?: string };

const KINDS = ["allergy", "medicine", "condition", "diet", "other"] as const satisfies HealthKind[];

export function HealthNoteSheet({
  draft: first,
  onClose,
  onRemoved,
  onSaved,
  personId,
}: {
  draft: HealthDraft;
  onClose: () => void;
  onRemoved: (id: string) => void;
  onSaved: (note: HealthNote) => void;
  personId: string;
}) {
  const t = useExtracted();
  const names = useKindNames();
  const [kindId, wordsId] = [useId(), useId()];
  const { change, pending } = useChange(usePersonReasons());
  const [draft, setDraft] = useState(first);
  const { id: noteId, isAlert, kind, words } = draft;
  const set = (next: Partial<HealthDraft>) => setDraft((before) => ({ ...before, ...next }));

  return (
    <FormSheet
      busy={pending}
      canSave={words.trim() !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(() => saveHealthNoteAction({ isAlert, kind, noteId, personId, words }), {
          onDone: ({ id }) => {
            onSaved({ id, isAlert, kind, words: words.trim() });
            onClose();
          },
        })
      }

      title={t({ description: "A section about a student's health.", message: "Health" })}
    >
      <Field>
        <FieldLabel htmlFor={kindId}>{t("What is it?")}</FieldLabel>
        <NativeSelect
          id={kindId}
          onChange={(event) =>
            set({ kind: KINDS.find((one) => one === event.target.value) ?? "other" })
          }
          value={kind}
        >
          {KINDS.map((one) => (
            <NativeSelectOption key={one} value={one}>
              {names[one]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor={wordsId}>{t("What to know")}</FieldLabel>
        <Textarea
          id={wordsId}
          maxLength={2000}
          onChange={(event) => set({ words: event.target.value })}
          placeholder={t({
            description: "An example of a note about a child's allergy, in an empty box.",
            message: "Peanut allergy. The EpiPen is in the office.",
          })}
          rows={3}
          value={words}
        />
      </Field>
      <ListGroup>
        <SwitchSettingRow
          checked={isAlert}
          label={t({
            description:
              "A switch on a note about a child's health: teachers see it beside the child's name.",
            message: "Everyone who’s with them should know",
          })}
          onCheckedChange={(next) => set({ isAlert: next })}
        />
      </ListGroup>
      {noteId && (
        <Button
          className="self-start"
          disabled={pending}
          icon={<Trash2Icon aria-hidden="true" />}
          onClick={() =>
            change(() => removeHealthNoteAction({ noteId, personId }), {
              onDone: () => {
                onRemoved(noteId);
                onClose();
              },
            })
          }
          variant="outline"
        >
          {t("Take this note out")}
        </Button>
      )}
    </FormSheet>
  );
}
