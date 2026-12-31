"use client";

import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { KindPicture } from "../look/picture";
import { HearWords } from "./hear-words";
import { type Talk as TalkView } from "./read-talk";
import { type Helper, toFace } from "./talk-faces";

type Line = TalkView["lines"][number];

function useLineWords(): (line: Line) => string {
  const t = useExtracted();

  return ({ allDay, name }) =>
    allDay
      ? t({
          description: "Under a country's free help line. {name} is what it's called.",
          message: "{name}, any time, free",
          values: { name },
        })
      : t({
          description: "Under a country's free help line. {name} is what it's called.",
          message: "{name}, free",
          values: { name },
        });
}

/** Something else they can do now: a picture, a few words, and the words aloud. */
function OtherWay({
  children,
  className,
  href,
  kind,
  title,
  words,
}: {
  children?: React.ReactNode;
  className?: string;
  href?: string;
  kind: "askAdult" | "call";
  title: string;
  words: readonly string[];
}) {
  const shown = (
    <>
      <KindPicture className="size-14" kind={kind} size={56} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-xl font-semibold tracking-tight wrap-anywhere">{title}</span>
        {children && <span className="text-muted-foreground text-sm">{children}</span>}
      </span>
    </>
  );

  const room = "flex min-h-20 min-w-0 flex-1 items-center gap-4 p-4 text-start";

  return (
    <div className={cn("bg-muted/70 flex w-full items-center rounded-2xl pe-4", className)}>
      {href ? (
        <a
          className={cn(
            room,
            "focus-visible:ring-ring/50 rounded-2xl outline-none focus-visible:ring-[3px]",
          )}
          href={href}
        >
          {shown}
        </a>
      ) : (
        <div className={room}>{shown}</div>
      )}
      <HearWords words={words} />
    </div>
  );
}

function HelpLines({ lines }: { lines: readonly Line[] }) {
  const nameLine = useLineWords();

  return lines.map((line) => (
    <OtherWay
      href={`tel:${line.phone}`}
      key={line.phone}
      kind="call"
      title={line.phone}
      words={[line.phone, nameLine(line)]}
    >
      {nameLine(line)}
    </OtherWay>
  ));
}

/** The school's minutes ran out and nobody has said they're going, so there's something to do besides waiting. */
export function NobodyYet({
  helpers,
  lines,
}: {
  helpers: readonly Helper[];
  lines: readonly Line[];
}) {
  const t = useExtracted();

  const near = t({
    description:
      "To a student who asked for an adult some minutes ago, when nobody has answered yet.",
    message: "Tell a grown-up near you",
  });

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-9">
      <ul className="flex flex-wrap justify-center gap-6">
        {helpers.map((helper) => (
          <li className="flex flex-col items-center gap-3 text-center" key={helper.personId}>
            <PersonFace isNamed person={toFace(helper)} size={112} state="done" />
            <span className="text-lg font-semibold wrap-anywhere">{helper.shortName}</span>
          </li>
        ))}
      </ul>
      <div className="flex w-full flex-col gap-3">
        <OtherWay className="bg-warning/15" kind="askAdult" title={near} words={[near]} />
        <HelpLines lines={lines} />
      </div>
    </div>
  );
}

/** At night and on a day without classes nobody could come, so the line that answers now is first. */
export function NobodyThere({ line }: { line: Line }) {
  const nameLine = useLineWords();

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <KindPicture className="size-36" kind="call" size={144} />
      <PageTitle className="text-6xl" variant="headline">
        {line.phone}
      </PageTitle>
      <p className="text-muted-foreground text-lg text-balance">{nameLine(line)}</p>
      <HearWords words={[line.phone, nameLine(line)]} />
    </div>
  );
}
