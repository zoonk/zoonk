"use client";

import { Faces } from "@/components/app/faces";
import { FreshVisit } from "@/components/app/fresh-visit";
import { useDayWords } from "@/components/given/day";
import { NowCard } from "@/components/given/now-card";
import { useChange } from "@/components/use-change";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { CheckIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { writeToPeopleAction } from "./lead-actions";

const FACES = 5;

type Thing = {
  dueOn: Date | null;
  id: string;
  kind: "situation" | "training";
  minutes: number | null;
  people: readonly { id: string; name: string }[];
  title: string;
};

/** The message, written for them. A day that passed isn't said: it's theirs to do, and never late. */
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

/** Who it's about and their day. What it's about is on the page, and in the message. */
function useToGo({ dueOn, people }: Thing, today: Date): string {
  const t = useExtracted();
  const words = useDayWords(today);
  const [first] = people;
  const count = people.length;
  const isToday = dueOn?.getTime() === today.getTime();

  if (first && count === 1) {
    if (isToday) {
      return t({
        description: "One person still has a course on its last day. {name} is that person.",
        message: "{name} has 1 to go today",
        values: { name: first.name },
      });
    }

    return dueOn && dueOn > today
      ? t({
          description:
            "One person still has a course. {name} is that person, and {day} a weekday or a date.",
          message: "{name} has 1 to go by {day}",
          values: { day: words(dueOn, "sentence"), name: first.name },
        })
      : t({
          description: "One person still has a course. {name} is that person.",
          message: "{name} has 1 to go",
          values: { name: first.name },
        });
  }

  if (isToday) {
    return t({
      description: "How many people still have a course on its last day.",
      message: "{count, number} to go today",
      values: { count },
    });
  }

  return dueOn && dueOn > today
    ? t({
        description: "How many people still have a course. {day} is a weekday or a date.",
        message: "{count, number} to go by {day}",
        values: { count, day: words(dueOn, "sentence") },
      })
    : t({
        description: "How many people still have a course.",
        message: "{count, number} to go",
        values: { count },
      });
}

/** Once it's sent it says so, until the page is opened again: the next message is a new one. */
export function WriteTo(props: React.ComponentProps<typeof Message>) {
  return (
    <FreshVisit>
      <Message {...props} />
    </FreshVisit>
  );
}

/** Who still has it and one message for them, already written. It goes to each of them alone. */
function Message({ company, thing, today }: { company: string; thing: Thing; today: Date }) {
  const t = useExtracted();
  const written = useWritten(thing, today);
  const toGo = useToGo(thing, today);
  const [words, setWords] = useState(written);
  const [isWriting, setIsWriting] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const { change, pending } = useChange();
  const { id, kind, people } = thing;

  const send = () =>
    change(
      () =>
        writeToPeopleAction({
          company,
          input: { about: { id, kind }, personIds: people.map((person) => person.id), words },
        }),
      {
        onReady: () => {
          setIsWriting(false);
          setIsSent(true);
        },
      },
    );

  return (
    <NowCard
      action={
        isSent ? (
          <p className="flex h-11 items-center gap-2 text-sm font-medium" role="status">
            <CheckIcon aria-hidden="true" className="text-success size-4" />
            {t({
              description: "A message was sent. It arrives inside people's working hours.",
              message: "They get it in their work hours",
            })}
          </p>
        ) : (
          <Button busy={pending} disabled={words.trim() === ""} onClick={send} size="lg">
            {t({
              description: "A button. Sends a message to the people counted beside it.",
              message: "{count, plural, one {Send} other {Send to the #}}",
              values: { count: people.length },
            })}
          </Button>
        )
      }
    >
      <Faces more={people.length - FACES} people={people.slice(0, FACES)} size="lg" />
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-balance">{toGo}</h2>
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
          <p className="text-sm leading-6 whitespace-pre-line">{words}</p>
        </div>
      )}
    </NowCard>
  );
}
