"use client";

import { type NoteKind } from "@zoonk/core/schools/notes/note-kinds";
import { type PersonNoteView } from "@zoonk/core/schools/notes/person-notes";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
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
              {[words && nameOf(kind), writtenBy].filter(Boolean).join(" · ")}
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

/** A student's notes on their page, and the way to write one. */
export function StudentNotes({
  canWrite,
  hasFamilies,
  kinds,
  name,
  notes,
  personId,
  today,
}: {
  canWrite: boolean;
  hasFamilies: boolean;
  kinds: readonly NoteKind[];
  name: string;
  notes: readonly PersonNoteView[];
  personId: string;
  /** By the school's clock, so a note of another year says so. */
  today: string;
}) {
  const t = useExtracted();
  const [isWriting, setIsWriting] = useState(false);

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{t("Teachers’ notes")}</PageSectionTitle>
        {canWrite && (
          <Button
            edge="end"
            icon={<PlusIcon aria-hidden="true" />}
            onClick={() => setIsWriting(true)}
            size="sm"
            variant="ghost"
          >
            {t("Add a note")}
          </Button>
        )}
      </PageSectionHeader>
      {notes.length > 0 && <NoteRows notes={notes} today={today} />}
      <QuickNote
        hasFamilies={hasFamilies}
        kinds={kinds}
        onClose={() => setIsWriting(false)}
        person={isWriting ? { id: personId, name } : null}
      />
    </PageSection>
  );
}
