"use client";

import { Faces } from "@/components/app/faces";
import { FreshVisit } from "@/components/app/fresh-visit";
import { ByDay, useDayWords } from "@/components/given/day";
import { NowCard } from "@/components/given/now-card";
import { useLeavesAt } from "@/components/hears/use-leaves-at";
import { useTellSent } from "@/components/hears/use-tell-sent";
import { useChange } from "@/components/use-change";
import { type Hears } from "@zoonk/core/teams/messages/who-hears";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { daysBetween } from "@zoonk/utils/calendar-day";
import { CheckIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { writeToPeopleAction } from "./lead-actions";
import { useStillHas } from "./use-still-has";

const FACES = 5;

type Wrote = { isSent: boolean; leavesAt: Date | null; on: Date; personId: string; words: string };

type Thing = {
  dueOn: Date | null;
  id: string;
  kind: "situation" | "training";
  minutes: number | null;
  people: readonly { id: string; name: string }[];
  title: string;
};

/** A day that passed isn't said: it's theirs to do, and never late. */
export function useWritten(
  { dueOn, minutes, title }: Pick<Thing, "dueOn" | "minutes" | "title">,
  today: Date,
): string {
  const t = useExtracted();
  const words = useDayWords(today);

  const ask = t({
    description: "Ends a short message from whoever leads somebody.",
    message: "Is anything in your way?",
  });

  const time =
    minutes &&
    t({
      description: "In a short message from whoever leads somebody, about a course.",
      message: "It’s {minutes} minutes.",
      values: { minutes: String(minutes) },
    });

  const hello =
    dueOn && dueOn > today
      ? t({
          description:
            "Begins a short message from whoever leads somebody. {title} is a course and {day} a weekday or a date.",
          message: "Hi! “{title}” is for {day}.",
          values: { day: words(dueOn, "sentence"), title },
        })
      : t({
          description:
            "Begins a short message from whoever leads somebody. {title} is a course they still have.",
          message: "Hi! You still have “{title}”.",
          values: { title },
        });

  return [hello, time, ask].filter(Boolean).join(" ");
}

/** Once it's sent it says so, and when, for as long as another about the same thing wouldn't leave. */
export function WriteTo(props: React.ComponentProps<typeof Message>) {
  return (
    <FreshVisit>
      <Message {...props} />
    </FreshVisit>
  );
}

function SentWords({
  leavesAt,
  sentOn,
  today,
}: {
  leavesAt: Date | null;
  sentOn: Date;
  today: Date;
}) {
  const t = useExtracted();
  const dayWords = useDayWords(today);
  const toLeavesAt = useLeavesAt();

  if (leavesAt) {
    return t({
      description:
        "A message was written outside people's work hours. {when} is a weekday with a time, such as “Monday at 9:00 AM”, with no preposition.",
      message: "It leaves {when}",
      values: { when: toLeavesAt(leavesAt) },
    });
  }

  return daysBetween(sentOn, today) === 0
    ? t({ description: "A message to people was sent today.", message: "Sent today" })
    : t({
        description:
          "A message to people was sent on an earlier day. {day} is a date, such as January 5.",
        message: "Sent {day}",
        values: { day: dayWords(sentOn, "sentence") },
      });
}

/** It goes to each of them alone. */
function Message({
  company,
  isOnItsPage = false,
  thing,
  today,
  wrote,
}: {
  company: string;
  isOnItsPage?: boolean;
  thing: Thing;
  today: Date;
  wrote: readonly Wrote[];
}) {
  const t = useExtracted();
  const dayWords = useDayWords(today);
  const written = useWritten(thing, today);
  const stillHas = useStillHas()({ ...thing, isOnItsPage });
  const { dueOn, id, kind, people } = thing;
  const theirs = wrote.filter(({ personId }) => people.some((person) => person.id === personId));
  const sent = new Set(theirs.filter(({ isSent: is }) => is).map(({ personId }) => personId));
  const toWrite = people.filter((person) => !sent.has(person.id));
  // The latest is first.
  const [last] = theirs;
  const isAllSent = toWrite.length === 0;
  const [words, setWords] = useState(isAllSent && last ? last.words : written);
  const [isWriting, setIsWriting] = useState(false);
  const [justSent, setJustSent] = useState<Hears | null>(null);
  const isSent = justSent !== null || isAllSent;
  const sentOn = justSent || !last ? today : last.on;
  const leavesAt = justSent ? justSent.leavesAt : (last?.leavesAt ?? null);
  const tellSent = useTellSent(company);
  const { change, pending } = useChange();

  const send = () =>
    change(
      () =>
        writeToPeopleAction({
          company,
          input: { about: { id, kind }, personIds: toWrite.map((person) => person.id), words },
        }),
      {
        onReady: (hears) => {
          setIsWriting(false);

          if (hears.people > 0) {
            setJustSent(hears);
          }

          if (hears.without.length > 0) {
            tellSent(null, { ...hears, leavesAt: null });
          }
        },
      },
    );

  return (
    <NowCard
      action={
        isSent ? (
          <p className="flex h-11 items-center gap-2 text-sm font-medium" role="status">
            <CheckIcon aria-hidden="true" className="text-success size-4" />
            <SentWords leavesAt={leavesAt} sentOn={sentOn} today={today} />
          </p>
        ) : (
          <Button busy={pending} disabled={words.trim() === ""} onClick={send} size="lg">
            {t({
              description: "A button. Sends a message to the people counted beside it.",
              message: "{count, plural, one {Send} other {Send to the #}}",
              values: { count: toWrite.length },
            })}
          </Button>
        )
      }
    >
      <Faces more={people.length - FACES} people={people.slice(0, FACES)} size="lg" />
      {dueOn && (
        <Eyebrow>
          <ByDay day={dueOn} today={today} />
        </Eyebrow>
      )}
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-balance">{stillHas}</h2>
      {!isSent && last && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Over a message to somebody who still has a course: when the reader last wrote about it. {day} is a date, such as January 5.",
            message: "You wrote on {day}",
            values: { day: dayWords(last.on, "sentence") },
          })}
        </p>
      )}
      {isWriting ? (
        <Textarea
          aria-label={t({ description: "A field with a message to people.", message: "Message" })}
          autoFocus
          className="sm:w-md"
          maxLength={1000}
          onChange={(event) => setWords(event.target.value)}
          value={words}
        />
      ) : (
        <div className="flex max-w-[52ch] items-start gap-1.25">
          {!isSent && (
            <Button
              aria-label={t({
                description: "A button. Lets somebody change the words of a message.",
                message: "Change the message",
              })}
              // The button is 6px taller than the first line it's level with.
              className="-my-0.75"
              edge="start"
              onClick={() => setIsWriting(true)}
              size="icon-sm"
              variant="ghost"
            >
              <PencilIcon aria-hidden="true" />
            </Button>
          )}
          <p className="min-w-0 text-sm leading-6 wrap-anywhere whitespace-pre-line">{words}</p>
        </div>
      )}
    </NowCard>
  );
}
