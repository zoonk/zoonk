/* oxlint-disable no-magic-numbers -- Where drawn cards and marks lie, in a phone's pixels. */
"use client";

import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { AnswerBars, Crest, SCHOOLS, SchoolScreen } from "./school-frame";

/** A phone's camera over the room, with what it read under it. */
function CameraScreen({ children, seen }: { children: ReactNode; seen: ReactNode }) {
  return (
    <SchoolScreen>
      <div className="relative flex-1 overflow-hidden bg-[radial-gradient(120%_80%_at_50%_10%,#8b8f98_0%,#565b66_45%,#2a2d35_100%)]">
        <span className="absolute top-4 left-4 flex size-10 items-center justify-center rounded-full bg-black/35 text-white">
          <XIcon aria-hidden="true" className="size-5" />
        </span>
        {seen}
      </div>
      <div className="flex flex-col gap-5 p-4 pb-6">{children}</div>
    </SchoolScreen>
  );
}

const LETTERS = ["A", "B", "C", "D"] as const;
const QUARTER_TURN = 90;

/** A printed card: the side that's up is the answer. */
function PaperCard({
  at: [left, top],
  letter,
  name,
  read,
  seed,
}: {
  at: readonly [number, number];
  letter: (typeof LETTERS)[number];
  name: string;
  read: boolean;
  seed: number;
}) {
  return (
    <span className="absolute flex w-16 flex-col items-center gap-1" style={{ left, top }}>
      <span
        className={cn(
          "rounded-meter grid size-14 grid-cols-5 bg-white p-1.5 shadow-lg",
          read && "ring-success ring-3",
        )}
        style={{
          transform: `rotate(${LETTERS.indexOf(letter) * QUARTER_TURN + (seed % 7) - 3}deg)`,
        }}
      >
        {Array.from({ length: 25 }, (_, index) => (
          <span
            className={cn(
              (index < 5 || index % 5 === 0 || (index * 7 + seed * (index % 4)) % 5 < 2) &&
                "bg-neutral-900",
            )}
            key={index}
          />
        ))}
      </span>
      {read && (
        <span className="rounded-sm bg-black/60 px-1.5 text-[11px] font-medium text-white">
          {name}
        </span>
      )}
    </span>
  );
}

const CLASS_SIZE = 24;

const CARDS = [
  { at: [16, 84], letter: "B", name: "Ava" },
  { at: [102, 64], letter: "B", name: "Camila" },
  { at: [190, 88], letter: "A", name: "Daniel" },
  { at: [276, 68], letter: "B", name: "Ella" },
  { at: [50, 178], letter: "B", name: "Farah" },
  { at: [140, 164], letter: "D", name: "Gabriel" },
  { at: [234, 178], letter: "B", name: "Hana" },
  { at: [16, 272], letter: "B", name: "Isaac" },
  { at: [106, 268], letter: "A", name: "Jada" },
  { at: [194, 278], letter: "B", name: "Kofi" },
  { at: [278, 266], letter: "B", name: "Layla" },
] as const;

const READ = 9;

/** One phone reads the whole class. */
export function CardsScan() {
  const t = useExtracted("schoolDemo");

  return (
    <CameraScreen
      seen={CARDS.map((card, index) => (
        <PaperCard key={card.name} {...card} read={index < READ} seed={index * 5 + 7} />
      ))}
    >
      <BigQuantity>
        {t({
          description: "How many cards of the class a phone's camera has read so far.",
          message: "{read} of {all}",
          values: { all: String(CLASS_SIZE), read: "18" },
        })}
      </BigQuantity>
      <AnswerBars
        answers={[
          { count: 4, label: "A" },
          { count: 11, label: "B", right: true },
          { count: 1, label: "C" },
          { count: 2, label: "D" },
        ]}
      />
      <Button size="lg">{t("Next question")}</Button>
    </CameraScreen>
  );
}

const STUDENT = "Daniel Kim";

/** What the student picked in each question, then what was right. */
const ANSWERS = ["BB", "CC", "AA", "DD", "BB", "AA", "BB", "CC", "AD", "CA"].map((pair, index) => ({
  number: index + 1,
  picked: pair[0],
  right: pair[1],
}));

function Bubbles({ picked, right }: { picked?: string; right?: string }) {
  return (
    <span className="flex gap-1.5">
      {LETTERS.map((letter) => (
        <span
          className={cn(
            "flex size-4 items-center justify-center rounded-full border border-neutral-400 text-[8px]",
            picked === letter && "border-neutral-900 bg-neutral-900 text-white ring-2",
            picked === letter && (right === letter ? "ring-[#4a97e8]" : "ring-[#e11d48]"),
          )}
          key={letter}
        >
          {letter}
        </span>
      ))}
    </span>
  );
}

function Sheet() {
  const t = useExtracted("schoolDemo");

  return (
    <div className="absolute top-16 left-1/2 flex w-[286px] -translate-x-1/2 -rotate-2 flex-col gap-4 rounded-sm bg-white p-5 text-neutral-900 shadow-2xl">
      <div className="flex items-start justify-between">
        <span className="flex flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-[9px] font-semibold">
            <Crest className="size-3.5" school="riverbend" />
            {SCHOOLS.riverbend.name}
          </span>
          <span className="mt-1 text-sm font-semibold">{STUDENT}</span>
          <span className="text-[9px] text-neutral-500">{t("Ratios test")}</span>
        </span>
        <span className="grid size-11 grid-cols-7 gap-px">
          {Array.from({ length: 49 }, (_, index) => (
            <span
              className={cn(
                ((index * 11 + 3) % 5 < 2 || index < 3 || index % 7 === 0) && "bg-neutral-900",
              )}
              key={index}
            />
          ))}
        </span>
      </div>
      <ol className="flex flex-col gap-1.5">
        {ANSWERS.map(({ number, picked, right }) => (
          <li className="flex items-center justify-between" key={number}>
            <span className="w-4 font-mono text-[10px] text-neutral-500">{number}</span>
            <span
              className="mr-3 h-1.5 flex-1 rounded-full bg-neutral-200"
              style={{ maxWidth: `${50 + ((number * 17) % 45)}%` }}
            />
            <Bubbles picked={picked} right={right} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A phone over a pile of paper tests. */
export function PaperScan() {
  const t = useExtracted("schoolDemo");

  return (
    <CameraScreen seen={<Sheet />}>
      <span className="flex items-end justify-between">
        <span className="flex flex-col gap-1">
          <span className="text-base font-medium">{STUDENT}</span>
          <BigQuantity>
            {t({
              description: "A test's score: right answers, of all questions.",
              message: "{right} of {all}",
              values: { all: "10", right: "8" },
            })}
          </BigQuantity>
        </span>
        <DoneMark className="size-8" />
      </span>
      <Meter>
        <MeterFill className="bg-success" share={17 / CLASS_SIZE} />
      </Meter>
      <span className="text-muted-foreground flex justify-between font-mono text-xs">
        <span>
          {t({
            description: "How many paper tests a phone's camera has read so far.",
            message: "{count, plural, one {# read} other {# read}}",
            values: { count: 17 },
          })}
        </span>
        <span>{CLASS_SIZE}</span>
      </span>
    </CameraScreen>
  );
}
