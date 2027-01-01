"use client";

import { useSettingChange } from "@/lib/use-setting-change";
import { type NoteSettings as Settings } from "@zoonk/core/schools/notes/note-settings";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { Switch } from "@zoonk/ui/components/switch";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useOptimistic, useState } from "react";
import { useNoteKindName } from "../notes/note-kind-name";
import { changeNoteKindsAction } from "./safety-actions";

const MOST = 12;
const MAX_NAME = 40;

type Kind = Settings["kinds"][number];

/** What a teacher can say about a student with one tap: the school's own list, and who hears about the serious ones. */
export function NoteSettings({
  schoolId,
  settings: { kinds: saved, tells },
}: {
  schoolId: string;
  settings: Settings;
}) {
  const t = useExtracted();
  const tellsId = useId();
  const nameOf = useNoteKindName();
  const { change } = useSettingChange();
  const [kinds, show] = useOptimistic(saved);
  const [typed, setTyped] = useState("");
  const own = typed.trim();
  const isNew = !kinds.some((kind) => nameOf(kind).toLowerCase() === own.toLowerCase());

  const save = (next: Kind[], onDone?: () => void) =>
    change(
      () =>
        changeNoteKindsAction({
          kinds: next.map(({ isSerious, key }) => ({ isSerious, key })),
          schoolId,
        }),
      { onDone, show: () => show(next) },
    );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col">
        {tells && (
          <p
            className="text-muted-foreground flex justify-end pe-[calc(var(--control-height)/2+17px)] pb-1 text-xs"
            id={tellsId}
          >
            {t({
              description:
                "[toggle] When a teacher writes this kind of note about a student, this adult hears about it.",
              message: "Tells {name}",
              values: { name: tells },
            })}
          </p>
        )}
        <ListGroup>
          {kinds.map((kind) => {
            const name = nameOf(kind);
            const nameId = `${tellsId}-${kind.key}`;

            return (
              <ListRow className="items-center" key={kind.key}>
                <ListRowContent>
                  <ListRowTitle className="wrap-anywhere" id={nameId}>
                    {name}
                  </ListRowTitle>
                </ListRowContent>
                {tells && (
                  <Switch
                    aria-labelledby={`${nameId} ${tellsId}`}
                    checked={kind.isSerious}
                    onCheckedChange={(isSerious) =>
                      save(kinds.map((one) => (one.key === kind.key ? { ...one, isSerious } : one)))
                    }
                  />
                )}
                <Button
                  aria-label={t("Remove {name}", { name })}
                  disabled={kinds.length === 1}
                  edge="end"
                  icon={<XIcon aria-hidden="true" />}
                  onClick={() => save(kinds.filter(({ key }) => key !== kind.key))}
                  size="icon-bar"
                  variant="ghost"
                />
              </ListRow>
            );
          })}
        </ListGroup>
      </div>
      {kinds.length < MOST && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();

            if (own && isNew) {
              save([...kinds, { isSerious: false, key: own, name: own }], () => setTyped(""));
            }
          }}
        >
          <Input
            aria-label={t({
              description: "[kind-of-note] A kind of note this school names itself.",
              message: "Add your own",
            })}
            maxLength={MAX_NAME}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={t({
              description: "[kind-of-note] A kind of note this school names itself.",
              message: "Add your own",
            })}
            value={typed}
          />
          <Button disabled={!own || !isNew} size="lg" type="submit" variant="outline">
            {t("Add")}
          </Button>
        </form>
      )}
    </div>
  );
}
