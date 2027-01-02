"use client";

import { getStudentPath } from "@/lib/school-paths";
import { type SeenAsk } from "@zoonk/core/schools/safety/see-asks";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useFormatMomentDate, useFormatMomentTime } from "@zoonk/learn/_utils/iso-date";
import { useLearnerClock } from "@zoonk/learn/_utils/learner-clock";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { Pager } from "../look/pager";
import { SchoolCover } from "../look/school-cover";
import { useNoteKindName } from "../notes/note-kind-name";
import { goToStudentAction, openAsksAction, sayWeTalkedAction } from "./talk-actions";

type Opened = { asks: SeenAsk[]; opensStudents: boolean };

/** What an adult reads before they go: the student's own words, and what teachers wrote. */
function AskFacts({
  ask: { name, notes, personId, why, words },
  opens,
}: {
  ask: SeenAsk;
  opens: boolean;
}) {
  const t = useExtracted();
  const nameOf = useNoteKindName();

  return (
    <>
      {why === "wroteSomething" && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "Over a student's own words from a lesson or a text, which made us think an adult should read them.",
              message: "Wrote this",
            })}
          </PageSectionTitle>
          {words.map((one) => (
            <blockquote
              className="bg-muted/70 rounded-xl p-5 text-lg wrap-anywhere whitespace-pre-line"
              key={one}
            >
              {one}
            </blockquote>
          ))}
        </PageSection>
      )}
      {(opens || notes.length > 0) && (
        <ListGroup>
          {notes.map(({ id: noteId, kind, words: written, writtenBy }) => (
            <ListRow key={noteId}>
              <ListRowContent>
                <ListRowTitle>{nameOf(kind)}</ListRowTitle>
                {written && <span className="text-base wrap-anywhere">{written}</span>}
                {writtenBy && <ListRowDescription>{writtenBy}</ListRowDescription>}
              </ListRowContent>
            </ListRow>
          ))}
          {opens && (
            <PictureRow
              art={<PersonFace isNamed person={{ id: personId, name }} size="100cqw" />}
              open={{ href: getStudentPath(personId) }}
              title={t({
                description: "Opens a student's own page. {name} is the student.",
                message: "{name}’s page",
                values: { name },
              })}
            />
          )}
        </ListGroup>
      )}
    </>
  );
}

/** One student who needs this person, large, since nobody goes to two at once. */
function Ask({
  ask,
  onChanged,
  opens,
  pager,
}: {
  ask: SeenAsk;
  onChanged: () => void;
  /** Whoever only answers here has no page of the student's to open. */
  opens: boolean;
  /** Goes to the next one, when several asked. */
  pager: React.ReactNode;
}) {
  const t = useExtracted();
  const { askedAt, className, going, id, name, personId, why } = ask;
  const clock = useLearnerClock();
  const formatDate = useFormatMomentDate();
  const formatTime = useFormatMomentTime();
  const failed = useChangeSaveFailed();
  const [isSaving, startSaving] = useTransition();

  const dayOf = (now: Date) => getIsoDay({ now, timeZone: clock.timeZone });
  const isToday = dayOf(new Date(askedAt)) === dayOf(clock.now);
  const when = [!isToday && formatDate(askedAt), formatTime(askedAt)].filter(Boolean).join(" ");

  const run = (change: () => Promise<boolean>, onDone?: () => void) =>
    startSaving(async () => {
      const { data: isSaved } = await safeAsync(change);

      if (isSaved) {
        onChanged();
        onDone?.();
      } else {
        failed();
      }
    });

  const talked = (isTalked: boolean) =>
    sayWeTalkedAction({ askIds: [id], personId, talked: isTalked });

  const close = () =>
    run(
      () => talked(true),
      () =>
        showSuccessToast(t("Taken care of"), {
          label: t("Undo"),
          onClick: () => run(() => talked(false)),
        }),
    );

  const isMine = going?.isMe === true;

  const said = {
    going: t({
      description: "[button] An adult says they're on their way to the student who asked.",
      message: "I’m going",
    }),
    talked: t({
      description: "[button] The adult and the student have talked.",
      message: "We talked",
    }),
  };

  return (
    <div className="flex flex-col gap-6" data-slot="ask">
      <CoverShelf>
        <SchoolCover
          actions={
            going ? (
              <EnterButton busy={isSaving} enter="off" onClick={close} size="lg">
                {said.talked}
              </EnterButton>
            ) : (
              <EnterButton
                busy={isSaving}
                enter="off"
                onClick={() => run(() => goToStudentAction(personId))}
                size="lg"
              >
                {said.going}
              </EnterButton>
            )
          }
          art={<CoverFaces people={[{ id: personId, name }]} />}
          chip={pager}
          ground="needed"
          line={
            <FactSegments
              facts={[
                className,
                when,
                going &&
                  !isMine &&
                  t({
                    description: "Another adult said they're going to the student who asked.",
                    message: "{name} is going",
                    values: { name: going.name },
                  }),
              ]}
            />
          }
          note={
            !going && (
              <button
                className="hit-area focus-visible:ring-ring/50 relative rounded-md outline-none hover:underline focus-visible:ring-[3px]"
                disabled={isSaving}
                onClick={close}
                type="button"
              >
                {said.talked}
              </button>
            )
          }
          title={
            why === "wroteSomething"
              ? t({
                  description:
                    "To an adult at school: something a student wrote made us think somebody should talk to them.",
                  message: "Talk to {name}",
                  values: { name },
                })
              : t({
                  description: "To an adult at school whom a student asked to talk to.",
                  message: "{name} asked for you",
                  values: { name },
                })
          }
        />
      </CoverShelf>
      <AskFacts ask={ask} opens={opens} />
    </div>
  );
}

/** Who asked for this person. It's opened here and not with the page, since each opening is written down. */
export function Asks({ schoolId }: { schoolId: string }) {
  const t = useExtracted();
  const [seen, setSeen] = useState<Opened | "failed" | null>(null);
  const [at, setAt] = useState(0);

  const open = () =>
    void safeAsync(() => openAsksAction(schoolId)).then(({ data }) => setSeen(data ?? "failed"));

  const openFirst = useEffectEvent(open);

  useEffect(() => {
    openFirst();
  }, []);

  if (seen === null) {
    return <Skeleton className="h-40 rounded-2xl" />;
  }

  if (seen === "failed") {
    return (
      <Button className="self-start" onClick={open} variant="outline">
        {t("Try again")}
      </Button>
    );
  }

  const { asks } = seen;
  const ask = asks[at % Math.max(asks.length, 1)];

  return ask ? (
    <Ask
      ask={ask}
      key={ask.id}
      onChanged={open}
      opens={seen.opensStudents}
      pager={
        <Pager
          current={(at % asks.length) + 1}
          of={asks.length}
          open={{ onClick: () => setAt(at + 1) }}
        />
      }
    />
  ) : (
    <CoverShelf>
      <SchoolCover picture={getKindPicture("nothing")} title={t("Nobody is waiting")} />
    </CoverShelf>
  );
}
