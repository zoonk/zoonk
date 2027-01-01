"use client";

import { type PersonNoteView } from "@zoonk/core/schools/notes/person-notes";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { PlusIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useNoteKindName } from "../notes/note-kind-name";
import { QuickNote } from "../notes/quick-note";

/** What happened and what was said, newest first. */
export function NoteRows({
  notes,
  today,
}: {
  notes: readonly PersonNoteView[];
  /** By the school's clock, so a note of another year says so. */
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameOf = useNoteKindName();

  return (
    <ListGroup>
      {notes.map(({ day, familySees, id, kind, words, writtenBy }) => (
        <ListRow key={id}>
          <ListRowContent>
            <ListRowTitle>{words ?? nameOf(kind)}</ListRowTitle>
            <ListRowDescription>
              <FactSegments facts={[words && nameOf(kind), writtenBy]} />
            </ListRowDescription>
          </ListRowContent>
          <ListRowTrailing>
            {familySees && (
              <>
                <UsersIcon aria-hidden="true" className="size-3.5" />
                <span className="sr-only">{t("Their family can read it")}</span>
              </>
            )}
            {formatIsoDate({ isoDate: day, locale, today })}
          </ListRowTrailing>
        </ListRow>
      ))}
    </ListGroup>
  );
}

/** Writes a note about a student, by the title of their notes or as the first one. */
export function AddNote({
  isFirst = false,
  ...note
}: Omit<React.ComponentProps<typeof QuickNote>, "onClose" | "person"> & {
  isFirst?: boolean;
  person: NonNullable<React.ComponentProps<typeof QuickNote>["person"]>;
}) {
  const t = useExtracted();
  const { person, ...rest } = note;
  const [isWriting, setIsWriting] = useState(false);

  return (
    <>
      <Button
        aria-haspopup="dialog"
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setIsWriting(true)}
        size="lg"
        variant={isFirst ? "default" : "outline"}
      >
        {t("Add a note")}
      </Button>
      <QuickNote {...rest} onClose={() => setIsWriting(false)} person={isWriting ? person : null} />
    </>
  );
}
