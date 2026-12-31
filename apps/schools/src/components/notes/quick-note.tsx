"use client";

import { useSentKey } from "@/lib/use-sent-key";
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
import { Switch } from "@zoonk/ui/components/switch";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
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
  const switchId = useId();
  const nameOf = useNoteKindName();
  const keyOf = useSentKey();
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

    const key = keyOf([familySees, kind, words]);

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
          <label className="flex min-h-11 items-center justify-between gap-4" htmlFor={switchId}>
            <span className="flex min-w-0 flex-col">
              <span className="font-medium">
                {t({
                  description: "A switch: a note about a student is shown to their family.",
                  message: "The family sees it",
                })}
              </span>
              <span className="text-muted-foreground text-sm">
                {/* The same for every child: who the school keeps from one is never told here. */}
                {t({
                  description:
                    "Under the switch that shows a note about a student to their family: only the adults their school allows read it.",
                  message: "The adults your school lets see them",
                })}
              </span>
            </span>
            <Switch checked={familySees} id={switchId} onCheckedChange={setFamilySees} />
          </label>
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
