"use client";

import { BeltBadge } from "@zoonk/learn/_components/belt-badge";
import { BeltTicks } from "@zoonk/learn/_components/belt-ticks";
import { Belt, LevelBelt } from "@zoonk/ui/components/belt";
import { Button } from "@zoonk/ui/components/button";
import { BELT_COLORS_ORDER, LEVELS_PER_COLOR } from "@zoonk/utils/belt-level";
import { useState } from "react";

const START = 3;
const EARNED = 2;
const HALFWAY = 0.6;
const LEVELS = [0, 1, START + 1, LEVELS_PER_COLOR - 1, LEVELS_PER_COLOR];

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <h2 className="text-label">{children}</h2>;
}

function Page({ children }: { children: React.ReactNode }) {
  return <div className="max-w-column mx-auto flex w-full flex-col gap-6 p-6">{children}</div>;
}

/** A level earned on each press, so the new stripe's one beat plays. */
function Live() {
  const [level, setLevel] = useState(START);

  return (
    <Page>
      <div className="flex min-h-60 items-center justify-center">
        <LevelBelt
          arrives={level > START ? { delayMs: 0 } : null}
          className="w-full max-w-75"
          color="yellow"
          key={level}
          level={level}
          marked={level > START}
        />
      </div>

      <Button
        className="self-center"
        onClick={() => setLevel(level === LEVELS_PER_COLOR ? START : level + 1)}
        variant="outline"
      >
        {level === LEVELS_PER_COLOR ? "Start over" : "Earn a level"}
      </Button>
    </Page>
  );
}

function Levels() {
  return (
    <Page>
      {LEVELS.map((level) => (
        <div className="flex items-center gap-4" key={level}>
          <span className="text-muted-foreground w-6 font-mono text-xs tabular-nums">{level}</span>
          <LevelBelt
            className="w-56"
            color="blue"
            level={level}
            share={level === 1 ? HALFWAY : undefined}
          />
        </div>
      ))}
    </Page>
  );
}

function Colors() {
  return (
    <Page>
      <div className="grid grid-cols-2 gap-x-6 gap-y-5">
        {BELT_COLORS_ORDER.map((color, index) => (
          <LevelBelt className="w-full" color={color} key={color} level={index + 1} />
        ))}
      </div>
    </Page>
  );
}

function Marks() {
  return (
    <Page>
      <SectionLabel>Earned and ahead</SectionLabel>
      <div className="flex">
        {BELT_COLORS_ORDER.map((color, index) => (
          <span className="flex h-7 min-w-0 flex-1 items-center justify-center" key={color}>
            <Belt className="w-6" color={color} tied={index <= EARNED} />
          </span>
        ))}
      </div>

      <SectionLabel>In a row</SectionLabel>
      <div className="flex flex-col gap-2">
        <span className="flex items-center gap-3">
          <BeltBadge color="orange" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-semibold">Orange belt, level 4</span>
            <span className="text-muted-foreground text-xs">Green belt comes after level 10</span>
          </span>
        </span>
        <BeltTicks color="orange" level={START + 1} />
      </div>

      <SectionLabel>Every size</SectionLabel>
      <div className="flex items-end gap-6">
        <Belt className="w-4" color="green" />
        <Belt className="w-6" color="green" />
        <Belt className="w-10" color="green" />
        <Belt className="w-20" color="green" />
        <Belt className="w-20" color="green" tied={false} />
      </div>
    </Page>
  );
}

export function BeltSpecimen({ state }: { state: string }) {
  if (state === "levels") {
    return <Levels />;
  }

  if (state === "colors") {
    return <Colors />;
  }

  return state === "marks" ? <Marks /> : <Live />;
}
