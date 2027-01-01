"use client";

import { getGround } from "@zoonk/learn/_components/ground";
import { cn } from "@zoonk/ui/lib/utils";
import { getFirstName } from "@zoonk/utils/first-name";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PersonCard, PersonColumns, PersonFacts } from "./person-card";
import { ReadScript } from "./read-script";
import { ScriptHead } from "./script-head";
import { ScriptSheet } from "./script-sheet";
import { saveSituationAction } from "./situation-actions";
import { type ScriptPart, type Situation, useScript } from "./use-script";

const CARDS = { gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))" };
const SECRETS = { gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 11rem), 1fr))" };

const PRESSED_CLASS =
  "group/part press hover:ring-border hover:ring-1 focus-visible:ring-ring/50 rounded-xl text-start outline-none focus-visible:ring-[3px]";

/** What people still have there while the change waits for its test. */
function StillHave({
  part,
  situation: { inUse, page },
}: {
  part: ScriptPart;
  situation: Situation;
}) {
  const t = useExtracted();

  return (
    inUse &&
    part.fields
      .filter((field) => field.read(inUse) !== field.read(page))
      .map((field) => (
        <span className="text-muted-foreground text-xs" key={field.label}>
          {t({
            description:
              "Under a line somebody changed on the page of a conversation people practice. {words} is the line as people still have it.",
            message: "People still have: {words}",
            values: { words: field.read(inUse) },
          })}
        </span>
      ))
  );
}

function PartWords({ part, situation }: { part: ScriptPart; situation: Situation }) {
  return (
    <span className="flex flex-col gap-1.5 text-sm leading-normal text-pretty wrap-anywhere whitespace-pre-line">
      {part.fields[0]?.read(situation.page)}
      <StillHave part={part} situation={situation} />
    </span>
  );
}

function isWrong({ problem }: ScriptPart, { test }: Situation): boolean {
  return problem !== undefined && Boolean(test?.problems.includes(problem));
}

/** A part with a problem is amber. */
function getPartGround(part: ScriptPart, situation: Situation) {
  return getGround(isWrong(part, situation) ? "attention" : "neutral");
}

/** What the test found wrong on this part, and what to write here instead. */
function WhatToFix({ part, situation }: { part: ScriptPart; situation: Situation }) {
  const t = useExtracted();
  const name = getFirstName(situation.page.person.name);

  if (!part.problem || !isWrong(part, situation)) {
    return null;
  }

  const words = {
    neverLeaves: t({
      description:
        "What to fix in a conversation to practice, after a test of it: the other person never leaves, however badly they're treated. It stands on the card with what makes them angrier. {name} is them, such as Diane.",
      message: "{name} stays even when nobody tries to help. Add what would make {name} leave.",
      values: { name },
    }),
    saysLimit: t({
      description:
        "What to fix in a conversation to practice, after a test of it: the other person said the least they accept. It stands on the card with what they want. {name} is them, such as Diane.",
      message: "{name} says right away the least that would do. Take that out of here.",
      values: { name },
    }),
    tooEasy: t({
      description:
        "What to fix in a conversation to practice, after a test of it: it's too easy. It stands on the cards with what they keep to themselves and the least they accept. {name} is them, such as Diane.",
      message: "Being rude to {name} still works. Make {name} ask for more here.",
      values: { name },
    }),
    tooHard: t({
      description:
        "What to fix in a conversation to practice, after a test of it: it's too hard. It stands on the card with what people can offer. {name} is the other person, such as Diane.",
      message: "Even a good answer doesn’t work on {name}. Add something {name} would accept.",
      values: { name },
    }),
  }[part.problem];

  return <span className="text-sm font-medium text-pretty">{words}</span>;
}

type OfScript = { onOpen: (part: ScriptPart) => void; situation: Situation };

function ScriptCard({ onOpen, part, situation }: OfScript & { part: ScriptPart }) {
  const { className, style } = getPartGround(part, situation);

  return (
    <button
      className={cn(PRESSED_CLASS, "flex flex-col gap-2.5 p-4", className)}
      onClick={() => onOpen(part)}
      style={style}
      type="button"
    >
      {part.sticker && (
        <ScriptHead sticker={part.sticker} title={part.title}>
          <PencilIcon
            aria-hidden="true"
            className={cn(
              "ms-auto size-4 shrink-0",
              isWrong(part, situation)
                ? "text-foreground"
                : "text-faint hidden group-hover/part:block pointer-coarse:block",
            )}
          />
        </ScriptHead>
      )}
      <WhatToFix part={part} situation={situation} />
      <PartWords part={part} situation={situation} />
    </button>
  );
}

/** One of them is theirs each time, so they lie side by side as cards to draw from. */
function SecretCards({
  onOpen,
  secrets,
  situation,
  title,
}: OfScript & { secrets: readonly ScriptPart[]; title: string }) {
  const [first] = secrets;
  const ground = first && getPartGround(first, situation);

  return (
    <section
      className={cn("flex flex-col gap-3 rounded-xl p-4", ground?.className)}
      style={ground?.style}
    >
      <h2>
        <ScriptHead sticker="puzzle piece" title={title} />
      </h2>
      {first && <WhatToFix part={first} situation={situation} />}
      <div className="grid gap-2" style={SECRETS}>
        {secrets.map((part) => (
          <button
            className={cn(PRESSED_CLASS, "bg-background flex p-3")}
            key={part.key}
            onClick={() => onOpen(part)}
            type="button"
          >
            <PartWords part={part} situation={situation} />
          </button>
        ))}
      </div>
    </section>
  );
}

/**
 * What somebody has to check before people get it: what's true of their company, and a change. While a test found
 * something wrong, only that.
 */
function isToCheck(part: ScriptPart, situation: Situation): boolean {
  const { inUse, page, test } = situation;

  if (test && test.problems.length > 0) {
    return isWrong(part, situation);
  }

  return (
    part.key === "offer" ||
    part.key === "goals" ||
    (inUse !== null && part.fields.some((field) => field.read(inUse) !== field.read(page)))
  );
}

/**
 * The script of somebody to practice with: they say the first line, and a card beside them holds each other thing.
 * It's read and changed in one place, where pressing a part opens it. What a test found wrong is amber. `isShort` is
 * for the yes before people get it, with the rest of their character a press away.
 */
export function PersonScript({
  company,
  isShort = false,
  situation,
}: {
  company: string;
  isShort?: boolean;
  situation: Situation;
}) {
  const [opened, setOpened] = useState<ScriptPart | null>(null);
  const { channels, id: situationId, page } = situation;
  const { parts, says, secrets, secretTitle, story } = useScript(page);

  const isShown = (part: ScriptPart) => !isShort || isToCheck(part, situation);

  return (
    <PersonColumns>
      <PersonCard
        isSmall
        onSays={isShort ? undefined : () => setOpened(says)}
        person={page.person}
        says={page.opening}
        starts={page.starts}
      >
        <StillHave part={says} situation={situation} />
        {isShort ? (
          <ReadScript company={company} situationId={situationId} />
        ) : (
          <button
            className={cn(PRESSED_CLASS, "flex min-h-11 max-w-xs items-center text-center")}
            onClick={() => setOpened(story)}
            type="button"
          >
            <PartWords part={story} situation={situation} />
          </button>
        )}
      </PersonCard>
      <PersonFacts>
        <div className="flex flex-col gap-4">
          <div className="grid gap-4" style={CARDS}>
            {parts
              .filter((part) => isShown(part))
              .map((part) => (
                <ScriptCard key={part.key} onOpen={setOpened} part={part} situation={situation} />
              ))}
          </div>
          {secrets.some((part) => isShown(part)) && (
            <SecretCards
              onOpen={setOpened}
              secrets={secrets}
              situation={situation}
              title={secretTitle}
            />
          )}
        </div>
      </PersonFacts>
      {opened && (
        <ScriptSheet
          onClose={() => setOpened(null)}
          onSave={async (changed) =>
            (await saveSituationAction({ channels, company, page: changed, situationId })) === null
          }
          page={page}
          part={opened}
        />
      )}
    </PersonColumns>
  );
}
