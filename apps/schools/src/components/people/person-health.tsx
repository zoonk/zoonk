"use client";

import { openHealthAction, settleAskedAlertAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import {
  type AskedAlert,
  type HealthKind,
  type HealthNote,
} from "@zoonk/core/schools/people/health-notes";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection } from "@zoonk/learn/_components/page";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import {
  CircleAlertIcon,
  LockIcon,
  type LucideIcon,
  MessageCircleIcon,
  PillIcon,
  PlusIcon,
  StethoscopeIcon,
  StickyNoteIcon,
  UtensilsIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { useSecondStep } from "../second-step/second-step-provider";
import { type HealthDraft, HealthNoteSheet, useKindNames } from "./health-note-sheet";

const NEW_NOTE: HealthDraft = { isAlert: true, kind: "allergy", words: "" };

const ICONS: Record<HealthKind, LucideIcon> = {
  allergy: CircleAlertIcon,
  condition: StethoscopeIcon,
  diet: UtensilsIcon,
  medicine: PillIcon,
  other: StickyNoteIcon,
};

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

/** What the family says is wrong or missing. Whoever answers changes the notes under it, then says it's done. */
function AskedRow({
  asked: { by, id, words },
  onDone,
  personId,
}: {
  asked: AskedAlert;
  onDone: (() => void) | null;
  personId: string;
}) {
  const t = useExtracted();

  const { change, pending } = useChange({
    alreadyAnswered: t("Somebody already answered this one"),
  });

  return (
    <ListRow className="items-center">
      <ListRowIcon>
        <MessageCircleIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className="whitespace-pre-line">{words}</ListRowTitle>
        <ListRowDescription>{t("Asked by {name}", { name: by })}</ListRowDescription>
      </ListRowContent>
      {onDone && (
        <Button
          disabled={pending}
          onClick={() =>
            change(() => settleAskedAlertAction({ personId, requestId: id }), { onDone })
          }
          variant="outline"
        >
          {t({ description: "[button] Something was taken care of.", message: "Done" })}
        </Button>
      )}
    </ListRow>
  );
}

/**
 * What the school wrote about a student's health. It's asked for once the page is open, since each opening is written
 * down, and until then it says nothing about whether there's anything.
 */
export function PersonHealth({ canChange, personId }: { canChange: boolean; personId: string }) {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const withSecondStep = useSecondStep();
  const [asked, setAsked] = useState<AskedAlert[]>([]);
  const [notes, setNotes] = useState<HealthNote[] | null>(null);
  const [draft, setDraft] = useState<HealthDraft | null>(null);
  const [isOpening, startOpening] = useTransition();

  function open() {
    startOpening(async () => {
      const { data } = await safeAsync(() => withSecondStep(() => openHealthAction(personId)));

      if (data?.status === "ready") {
        setAsked(data.data.asked);
        setNotes(data.data.notes);
      } else if (data?.status !== "secondStepNeeded") {
        onFailed();
      }
    });
  }

  const openFirst = useEffectEvent(open);

  // The door was the press: whoever came here asked for it, and the second step still stands before it.
  useEffect(() => {
    openFirst();
  }, []);

  return (
    <PageSection>
      {notes && asked.length + notes.length > 0 && (
        <ListGroup>
          {asked.map((one) => (
            <AskedRow
              asked={one}
              key={one.id}
              onDone={
                canChange
                  ? () => setAsked((before) => before.filter(({ id }) => id !== one.id))
                  : null
              }
              personId={personId}
            />
          ))}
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
          onClick={() => setDraft(NEW_NOTE)}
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
