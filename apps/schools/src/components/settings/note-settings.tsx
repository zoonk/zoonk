"use client";

import { useChange } from "@/lib/use-change";
import { type NoteSettings as Settings } from "@zoonk/core/schools/notes/note-settings";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useNoteKindName } from "../notes/note-kind-name";
import { changeNoteKindsAction } from "./safety-actions";

const MOST = 12;
const MAX_NAME = 40;

type Kind = Settings["kinds"][number];

/** What a teacher can say about a student with one tap: the school's own list, and who hears about the serious ones. */
export function NoteSettings({ schoolId, settings }: { schoolId: string; settings: Settings }) {
  const t = useExtracted();
  const nameOf = useNoteKindName();
  const [kinds, setKinds] = useState(settings.kinds);
  const [typed, setTyped] = useState("");
  const { change, pending } = useChange();
  const { tells } = settings;
  const own = typed.trim();
  const isNew = !kinds.some((kind) => nameOf(kind).toLowerCase() === own.toLowerCase());

  const setSerious = (key: string, isSerious: boolean) =>
    setKinds((earlier) => earlier.map((one) => (one.key === key ? { ...one, isSerious } : one)));

  const save = () =>
    change(
      () =>
        changeNoteKindsAction({
          kinds: kinds.map(({ isSerious, key }) => ({ isSerious, key })),
          schoolId,
        }),
      {
        onDone: () =>
          showSuccessToast(
            t({
              description: "[item-status] What someone just changed was saved.",
              message: "Saved",
            }),
          ),
      },
    );

  const drawKind = (kind: Kind) => {
    const name = nameOf(kind);

    return (
      <li className="border-border flex items-center gap-2 border-b py-2" key={kind.key}>
        <span className="min-w-0 flex-1 text-base font-medium wrap-anywhere">{name}</span>
        {tells && (
          <Toggle
            onPressedChange={(isPressed) => setSerious(kind.key, isPressed)}
            pressed={kind.isSerious}
            variant="outline"
          >
            {t({
              description:
                "[toggle] When a teacher writes this kind of note about a student, this adult hears about it.",
              message: "Tells {name}",
              values: { name: tells },
            })}
          </Toggle>
        )}
        <Button
          aria-label={t("Remove {name}", { name })}
          disabled={kinds.length === 1}
          edge="end"
          icon={<XIcon aria-hidden="true" />}
          onClick={() => setKinds((earlier) => earlier.filter(({ key }) => key !== kind.key))}
          size="icon-bar"
          variant="ghost"
        />
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-7">
      <ul>{kinds.map((kind) => drawKind(kind))}</ul>
      {kinds.length < MOST && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();

            if (own && isNew) {
              setKinds((earlier) => [...earlier, { isSerious: false, key: own, name: own }]);
              setTyped("");
            }
          }}
        >
          <Input
            aria-label={t("Add your own")}
            maxLength={MAX_NAME}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={t("Add your own")}
            value={typed}
          />
          <Button disabled={!own || !isNew} type="submit" variant="outline">
            {t("Add")}
          </Button>
        </form>
      )}
      <EnterButton busy={pending} className="self-start" enter="off" onClick={save} size="lg">
        {t("Save")}
      </EnterButton>
    </div>
  );
}
