"use client";

import { openHealthAction, settleAskedAlertAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type AskedAlert, type HealthNote } from "@zoonk/core/schools/people/health-notes";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PictureCard } from "@zoonk/learn/_components/picture-card";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { LockIcon, MessageCircleIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { Doors } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { useSecondStep } from "../second-step/second-step-provider";
import { type HealthDraft, HealthNoteSheet, useKindNames } from "./health-note-sheet";

const NEW_NOTE: HealthDraft = { isAlert: true, kind: "allergy", words: "" };

/** What to know, as a card: amber for what everyone with the student sees, locked for what stays here. */
function NoteCard({ note, onOpen }: { note: HealthNote; onOpen: (() => void) | null }) {
  const t = useExtracted();
  const names = useKindNames();

  const seenBy = note.isAlert
    ? t({
        description: "Beside a note about a child's health.",
        message: "Everyone who’s with them sees it",
      })
    : t({
        description:
          "Beside a note about a child's health that only a few people at school may open.",
        message: "Only here",
      });

  return (
    <PictureCard
      chevron={false}
      ground={note.isAlert ? "attention" : "neutral"}
      mark={
        !note.isAlert && <LockIcon aria-hidden="true" className="text-muted-foreground size-4" />
      }
      open={onOpen ? { onClick: onOpen } : undefined}
      picture={getKindPicture("health")}
      title={<span className="whitespace-pre-line">{note.words}</span>}
    >
      {`${names[note.kind]} · ${seenBy}`}
    </PictureCard>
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
export function PersonHealth({
  back,
  canChange,
  personId,
}: {
  back: { href: string; label: string };
  canChange: boolean;
  personId: string;
}) {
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

  const isEmpty = notes !== null && asked.length + notes.length === 0;
  const add = { "aria-haspopup": "dialog", onClick: () => setDraft(NEW_NOTE), size: "lg" } as const;

  return (
    <PlaceChildPage
      action={
        notes &&
        !isEmpty &&
        canChange && (
          <Button {...add} icon={<PlusIcon aria-hidden="true" />} variant="outline">
            {t("Add something to know")}
          </Button>
        )
      }
      back={back}
      className="gap-8"
      title={t({ description: "A section about a student's health.", message: "Health" })}
    >
      {asked.length > 0 && (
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
        </ListGroup>
      )}
      {notes && notes.length > 0 && (
        <Doors>
          {notes.map((note) => (
            <NoteCard key={note.id} note={note} onOpen={canChange ? () => setDraft(note) : null} />
          ))}
        </Doors>
      )}
      {isEmpty && (
        <CoverShelf>
          <SchoolCover
            actions={canChange && <EnterButton {...add}>{t("Add something to know")}</EnterButton>}
            ground="unwritten"
            picture={getKindPicture("health")}
            title={t("Nothing written")}
          />
        </CoverShelf>
      )}
      {!notes && (
        <Button
          busy={isOpening}
          className="self-start"
          icon={<LockIcon aria-hidden="true" />}
          onClick={open}
          variant="outline"
        >
          {t({
            description: "[button] Asks for a code, and then shows what is private.",
            message: "Unlock",
          })}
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
    </PlaceChildPage>
  );
}
