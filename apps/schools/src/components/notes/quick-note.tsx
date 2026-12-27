"use client";

import { type NoteKind } from "@zoonk/core/schools/notes/note-kinds";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { Choices } from "../app/choices";
import { removeNoteAction, saveNoteAction } from "./note-actions";
import { useNoteKindName } from "./note-kind-name";

const MAX_WORDS = 1000;

function NoteForm({
  hasFamilies,
  kinds,
  onSaved,
  personId,
}: {
  hasFamilies: boolean;
  kinds: readonly NoteKind[];
  onSaved: () => void;
  personId: string;
}) {
  const t = useExtracted();
  const nameOf = useNoteKindName();
  const sent = useRef<{ key: string; words: string } | null>(null);
  const [kind, setKind] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [familySees, setFamilySees] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const isSerious = kinds.some((one) => one.key === kind && one.isSerious);

  const takeBack = async (noteId: string) => {
    const { data: removed } = await safeAsync(() => removeNoteAction({ noteId, personId }));

    if (!removed) {
      showErrorToast(t("The note is still there. Try again."));
    }
  };

  const save = () => {
    if (!kind) {
      return;
    }

    // The same words sent again after a lost answer are the same note, and other words are another.
    const said = JSON.stringify([familySees, kind, words]);
    const key = sent.current?.words === said ? sent.current.key : crypto.randomUUID();
    sent.current = { key, words: said };

    startSaving(async () => {
      setFailed(false);

      const { data: noteId } = await safeAsync(() =>
        saveNoteAction({ familySees, key, kind, personId, words }),
      );

      setFailed(!noteId);

      if (noteId) {
        onSaved();

        showSuccessToast(
          t({
            description: "[item-status] What someone just changed was saved.",
            message: "Saved",
          }),
          { label: t("Undo"), onClick: () => void takeBack(noteId) },
        );
      }
    });
  };

  return (
    <>
      <DrawerContent className="flex flex-col gap-6 pt-3">
        <Choices label={t("What happened?")}>
          {kinds.map((one) => (
            <Toggle
              key={one.key}
              onPressedChange={() => setKind(one.key)}
              pressed={kind === one.key}
              size="lg"
              variant="outline"
            >
              {nameOf(one)}
            </Toggle>
          ))}
        </Choices>
        <Input
          aria-label={t("Say more")}
          maxLength={MAX_WORDS}
          onChange={(event) => setWords(event.target.value)}
          placeholder={t("Say more")}
          value={words}
        />
        {hasFamilies && (
          <Choices label={t("Who can read it")}>
            <Toggle
              onPressedChange={() => setFamilySees(false)}
              pressed={!familySees}
              size="lg"
              variant="outline"
            >
              {t({
                description: "Who can read a note about a student: only the people who teach them.",
                message: "Their teachers",
              })}
            </Toggle>
            <Toggle
              onPressedChange={() => setFamilySees(true)}
              pressed={familySees}
              size="lg"
              variant="outline"
            >
              {t({
                description:
                  "Who can read a note about a student: their teachers and their family.",
                message: "Their family too",
              })}
            </Toggle>
          </Choices>
        )}
      </DrawerContent>
      <DrawerFooter
        note={
          <>
            {isSerious && (
              <p className="text-muted-foreground text-sm">
                {t("The school’s contact is told too")}
              </p>
            )}
            {failed && <ChangeSaveError />}
          </>
        }
      >
        <EnterButton busy={isSaving} className="w-full" disabled={!kind} onClick={save} size="lg">
          {t("Save")}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

type Person = { id: string; name: string };

/** Something that just happened, in two taps from a student's face. */
export function QuickNote({
  hasFamilies,
  kinds,
  onClose,
  person,
}: {
  /** Whether a family could read it, which is asked only then. */
  hasFamilies: boolean;
  kinds: readonly NoteKind[];
  onClose: () => void;
  /** Whom it's about. Null while it's closed. */
  person: Person | null;
}) {
  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open={person !== null}>
      <DrawerPopup opensOnField={false}>
        {person && (
          <>
            <SheetHeader>
              <DrawerTitle>{person.name}</DrawerTitle>
            </SheetHeader>
            <NoteForm
              hasFamilies={hasFamilies}
              key={person.id}
              kinds={kinds}
              onSaved={onClose}
              personId={person.id}
            />
          </>
        )}
      </DrawerPopup>
    </Drawer>
  );
}
