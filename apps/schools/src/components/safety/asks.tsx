"use client";

import { getStudentPath } from "@/lib/school-paths";
import { type SeenAsk } from "@zoonk/core/schools/safety/see-asks";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useFormatMomentDate, useFormatMomentTime } from "@zoonk/learn/_utils/iso-date";
import { useLearnerClock } from "@zoonk/learn/_utils/learner-clock";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { Face } from "../class/face";
import { useNoteKindName } from "../notes/note-kind-name";
import { goToStudentAction, openAsksAction, sayWeTalkedAction } from "./talk-actions";

type Opened = { asks: SeenAsk[]; opensStudents: boolean };

function AskRow({
  ask: { askedAt, className, going, id, initials, name, notes, personId, why, words },
  onChanged,
  opens,
}: {
  ask: SeenAsk;
  onChanged: () => void;
  /** Whoever only answers here has no page of the student's to open. */
  opens: boolean;
}) {
  const t = useExtracted();
  const nameOf = useNoteKindName();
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

  return (
    <li className="ring-border flex flex-col gap-5 rounded-2xl p-5 ring-1 ring-inset">
      <div className="flex items-center gap-3">
        <Face className="size-11 text-sm" initials={initials} />
        <span className="flex min-w-0 flex-1 flex-col">
          {opens ? (
            <LearnLink
              className="text-lg font-semibold wrap-anywhere"
              href={getStudentPath(personId)}
            >
              {name}
            </LearnLink>
          ) : (
            <span className="text-lg font-semibold wrap-anywhere">{name}</span>
          )}
          <span className="text-muted-foreground text-sm">
            {[className, when].filter(Boolean).join(" · ")}
          </span>
        </span>
      </div>
      {why === "wroteSomething" && (
        <div className="flex flex-col gap-2">
          <p className="text-muted-foreground text-sm">
            {t({
              description:
                "Over a student's own words from a lesson or a text, which made us think an adult should read them.",
              message: "Wrote this",
            })}
          </p>
          {words.map((said) => (
            <blockquote
              className="bg-muted/60 rounded-xl p-4 text-base wrap-anywhere whitespace-pre-line"
              key={said}
            >
              {said}
            </blockquote>
          ))}
        </div>
      )}
      {notes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {notes.map(({ id: noteId, kind, words: said, writtenBy }) => (
            <li className="bg-muted/60 flex flex-col gap-1 rounded-xl p-4" key={noteId}>
              <span className="text-base font-medium">{nameOf(kind)}</span>
              {said && <span className="text-base wrap-anywhere">{said}</span>}
              {writtenBy && <span className="text-muted-foreground text-sm">{writtenBy}</span>}
            </li>
          ))}
        </ul>
      )}
      {going && !going.isMe && (
        <p className="flex items-center gap-2 text-sm">
          <DoneMark />
          {t({
            description: "Another adult said they're going to the student who asked.",
            message: "{name} is going",
            values: { name: going.name },
          })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {going ? (
          <EnterButton busy={isSaving} enter="off" onClick={close} size="lg">
            {t({
              description: "[button] The adult and the student have talked.",
              message: "We talked",
            })}
          </EnterButton>
        ) : (
          <>
            <EnterButton
              busy={isSaving}
              enter="off"
              onClick={() => run(() => goToStudentAction(personId))}
              size="lg"
            >
              {t({
                description:
                  "[button] An adult says they're on their way to the student who asked.",
                message: "I’m going",
              })}
            </EnterButton>
            <Button disabled={isSaving} onClick={close} size="lg" variant="outline">
              {t({
                description: "[button] The adult and the student have talked.",
                message: "We talked",
              })}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

/** Who asked for this person. It's opened here and not with the page, since each opening is written down. */
export function Asks({ schoolId }: { schoolId: string }) {
  const t = useExtracted();
  const [seen, setSeen] = useState<Opened | "failed" | null>(null);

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

  return seen.asks.length > 0 ? (
    <ul className="flex flex-col gap-3">
      {seen.asks.map((ask) => (
        <AskRow ask={ask} key={ask.id} onChanged={open} opens={seen.opensStudents} />
      ))}
    </ul>
  ) : (
    <p className="flex items-center gap-2.5 text-base">
      <DoneMark className="size-5" />
      {t("Nobody is waiting")}
    </p>
  );
}
