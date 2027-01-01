"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { HeartHandshakeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindPicture } from "../look/picture";
import { SigningMenuItem, useSigningChoice } from "../signing/signing-choice";
import { useOwnStudent } from "../student-app/own-student";
import { isAdult } from "../student-app/student-ages";

const PICTURE_SIZE = 28;

/**
 * Asks for a person, in the same corner of every page and task. A child raises a hand for this already, and a grown-up
 * has no picture of one.
 */
export function RaisedHand({ className, isForAdult }: { className?: string; isForAdult: boolean }) {
  const t = useExtracted();

  return (
    <LearnLink
      className={cn(
        "bg-muted press hit-area focus-visible:ring-ring/50 relative grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px]",
        className,
      )}
      data-slot="raised-hand"
      href="/talk"
    >
      {isForAdult ? (
        <HeartHandshakeIcon aria-hidden="true" className="size-5" />
      ) : (
        <KindPicture className="size-7" kind="askAdult" size={PICTURE_SIZE} />
      )}
      <span className="sr-only">
        {isForAdult
          ? t({
              description:
                "Where a grown-up student asks for a person at their college to talk to, with no reason asked.",
              message: "Talk to somebody",
            })
          : t({
              description:
                "Read aloud on a picture of a raised hand: where a child asks for an adult at school, with no reason asked.",
              message: "Ask an adult to come",
            })}
      </span>
    </LearnLink>
  );
}

/** At the end of a task's header, for whoever is doing it. */
export function TaskHand() {
  return <RaisedHand className="size-10" isForAdult={isAdult(useOwnStudent()?.age ?? null)} />;
}

/** What a school's own task ends its header with: one menu, where the screen has any choice, and then the hand. */
export function TaskHeaderEnd({ option = null }: { option?: React.ReactNode }) {
  const signing = useSigningChoice();

  return (
    <>
      {(option || signing) && (
        // It lines up with the page's edge where it's the last one, and here the hand is.
        <span className="flex [&_.edge]:me-1">
          <TaskHeaderMenu>
            {option}
            {signing && <SigningMenuItem />}
          </TaskHeaderMenu>
        </span>
      )}
      <TaskHand />
    </>
  );
}
