"use client";

import { getGround } from "@zoonk/learn/_components/ground";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PersonCard, PersonColumns, PersonFacts } from "./person-card";
import { ScriptSheet } from "./script-sheet";
import { saveSituationAction } from "./situation-actions";
import { type ScriptPart, type Situation, useScript } from "./use-script";

const STICKER_SIZE = 32;
const CARDS = { gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 15rem), 1fr))" };
const SECRETS = { gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 11rem), 1fr))" };

const PRESSED_CLASS =
  "press focus-visible:ring-ring/50 rounded-xl text-start outline-none focus-visible:ring-[3px]";

function PartHead({ sticker, title }: { sticker: StickerName; title: string }) {
  return (
    <span className="flex items-center gap-2.5 text-sm font-semibold">
      <LessonPicture
        className="size-8 shrink-0"
        picture={getSticker(sticker)}
        size={STICKER_SIZE}
      />
      {title}
    </span>
  );
}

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

/** A part with a problem is amber. */
function getPartGround({ problem }: ScriptPart, { test }: Situation) {
  return getGround(problem && test?.problems.includes(problem) ? "attention" : "neutral");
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
      {part.sticker && <PartHead sticker={part.sticker} title={part.title} />}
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
        <PartHead sticker="puzzle piece" title={title} />
      </h2>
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
 * The script of somebody to practice with: they say the first line, and a card beside them holds each other thing.
 * It's read and changed in one place, where pressing a part opens it. What a test found wrong is amber.
 */
export function PersonScript({ company, situation }: { company: string; situation: Situation }) {
  const [opened, setOpened] = useState<ScriptPart | null>(null);
  const { channels, id: situationId, page } = situation;
  const { parts, says, secrets, secretTitle, story } = useScript(page);

  return (
    <PersonColumns>
      <PersonCard
        onSays={() => setOpened(says)}
        person={page.person}
        says={page.opening}
        starts={page.starts}
      >
        <StillHave part={says} situation={situation} />
        <button
          className={cn(PRESSED_CLASS, "max-w-xs text-center")}
          onClick={() => setOpened(story)}
          type="button"
        >
          <PartWords part={story} situation={situation} />
        </button>
      </PersonCard>
      <PersonFacts>
        <div className="flex flex-col gap-4">
          <div className="grid gap-4" style={CARDS}>
            {parts.map((part) => (
              <ScriptCard key={part.key} onOpen={setOpened} part={part} situation={situation} />
            ))}
          </div>
          <SecretCards
            onOpen={setOpened}
            secrets={secrets}
            situation={situation}
            title={secretTitle}
          />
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
