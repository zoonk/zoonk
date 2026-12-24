"use client";

import {
  openHealthAction,
  removeHealthNoteAction,
  saveHealthNoteAction,
} from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type HealthKind, type HealthNote } from "@zoonk/core/schools/people/health-notes";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Textarea } from "@zoonk/ui/components/textarea";
import { safeAsync } from "@zoonk/utils/error";
import {
  CircleAlertIcon,
  LockIcon,
  type LucideIcon,
  PillIcon,
  PlusIcon,
  StethoscopeIcon,
  StickyNoteIcon,
  Trash2Icon,
  UtensilsIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useSecondStep } from "../second-step/second-step-provider";
import { FormSheet } from "./form-sheet";
import { usePersonReasons } from "./use-person-reasons";

const ICONS: Record<HealthKind, LucideIcon> = {
  allergy: CircleAlertIcon,
  condition: StethoscopeIcon,
  diet: UtensilsIcon,
  medicine: PillIcon,
  other: StickyNoteIcon,
};

function useKindNames(): Record<HealthKind, string> {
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

type Draft = Omit<HealthNote, "id"> & { id?: string };

const EMPTY: Draft = { isAlert: true, kind: "allergy", words: "" };

const KINDS = ["allergy", "medicine", "condition", "diet", "other"] as const satisfies HealthKind[];

function HealthNoteSheet({
  draft: first,
  onClose,
  onRemoved,
  onSaved,
  personId,
}: {
  draft: Draft;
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
  const set = (next: Partial<Draft>) => setDraft((before) => ({ ...before, ...next }));

  return (
    <FormSheet
      busy={pending}
      canSave={words.trim() !== ""}
      onClose={onClose}
      onSave={() =>
        change(() => saveHealthNoteAction({ isAlert, kind, noteId, personId, words }), {
          onDone: ({ id }) => {
            onSaved({ id, isAlert, kind, words: words.trim() });
            onClose();
          },
        })
      }
      open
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
          {t("Remove")}
        </Button>
      )}
    </FormSheet>
  );
}

function NoteRow({ note, onOpen }: { note: HealthNote; onOpen: (() => void) | null }) {
  const t = useExtracted();
  const names = useKindNames();
  const Icon = ICONS[note.kind];

  const inside = (
    <>
      <ListRowIcon className={note.isAlert ? "text-warning" : undefined}>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className="whitespace-pre-line">{note.words}</ListRowTitle>
        <ListRowDescription>
          {[
            names[note.kind],
            note.isAlert
              ? t({
                  description: "Beside a note about a child's health.",
                  message: "Everyone who’s with them sees it",
                })
              : t({
                  description:
                    "Beside a note about a child's health that only a few people at school may open.",
                  message: "Only here",
                }),
          ].join(" · ")}
        </ListRowDescription>
      </ListRowContent>
    </>
  );

  return onOpen ? (
    <ListRowButton onClick={onOpen}>{inside}</ListRowButton>
  ) : (
    <ListRow>{inside}</ListRow>
  );
}

/**
 * What the school wrote about a student's health. It opens on a press, since each opening is written down, and
 * until then it says nothing about whether there's anything.
 */
export function PersonHealth({ canChange, personId }: { canChange: boolean; personId: string }) {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const withSecondStep = useSecondStep();
  const [notes, setNotes] = useState<HealthNote[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isOpening, startOpening] = useTransition();

  function open() {
    startOpening(async () => {
      const { data } = await safeAsync(() => withSecondStep(() => openHealthAction(personId)));

      if (data?.status === "ready") {
        setNotes(data.data);
      } else if (data?.status !== "secondStepNeeded") {
        onFailed();
      }
    });
  }

  return (
    <PageSection id="health">
      <PageSectionTitle>
        {t({ description: "A section about a student's health.", message: "Health" })}
      </PageSectionTitle>
      {notes && notes.length > 0 && (
        <ListGroup>
          {notes.map((note) => (
            <NoteRow key={note.id} note={note} onOpen={canChange ? () => setDraft(note) : null} />
          ))}
        </ListGroup>
      )}
      {notes?.length === 0 && !canChange && (
        <p className="text-muted-foreground text-sm">{t("Nothing written")}</p>
      )}
      {!notes && (
        <Button
          busy={isOpening}
          className="self-start"
          icon={<LockIcon aria-hidden="true" />}
          onClick={open}
          variant="outline"
        >
          {t({ description: "[open-action] Opens what waits for someone.", message: "Open" })}
        </Button>
      )}
      {notes && canChange && (
        <Button
          className="self-start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => setDraft(EMPTY)}
          variant="outline"
        >
          {t("Add something to know")}
        </Button>
      )}
      {draft && (
        <HealthNoteSheet
          draft={draft}
          onClose={() => setDraft(null)}
          onRemoved={(id) => setNotes((before) => (before ?? []).filter((one) => one.id !== id))}
          onSaved={(saved) =>
            setNotes((before) =>
              before?.some(({ id }) => id === saved.id)
                ? before.map((one) => (one.id === saved.id ? saved : one))
                : [...(before ?? []), saved],
            )
          }
          personId={personId}
        />
      )}
    </PageSection>
  );
}
