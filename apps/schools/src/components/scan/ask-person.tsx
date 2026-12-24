"use client";

import { type Doubt } from "@/lib/tests/pile";
import { type TestOnPaper } from "@zoonk/core/schools/tests/see-paper";
import { Button } from "@zoonk/ui/components/button";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

/** A piece of paper this phone just cut out, which never leaves it. */
function Paper({ alt, src }: { alt: string; src: string }) {
  return (
    // oxlint-disable-next-line next/no-img-element -- It's in this page's memory and has no address.
    <img
      alt={alt}
      className="ring-border h-20 w-full rounded-xl bg-white object-contain ring-1 ring-inset"
      src={src}
    />
  );
}

/** One row nobody could be sure of: the piece of paper, and what it says. */
export function AskRow({
  doubt: { bubbles, number, piece },
  name,
  onForget,
  onRow,
}: {
  doubt: Doubt;
  name: string | undefined;
  onForget: () => void;
  onRow: (row: { choice: number | null; number: number }) => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-lg font-medium">
          {t("Question {number, number}: which one is it?", { number })}
        </h1>
        <span className="text-muted-foreground shrink-0 text-sm">{name}</span>
      </div>
      {piece && <Paper alt={t("The row on the paper")} src={piece} />}
      <div className="flex flex-wrap gap-2">
        {LETTERS.slice(0, bubbles).map((letter, choice) => (
          <Button
            className="h-12 min-w-12 flex-1 text-base"
            key={letter}
            onClick={() => onRow({ choice, number })}
            variant="outline"
          >
            {letter}
          </Button>
        ))}
        <Button
          className="h-12 flex-1 text-base"
          onClick={() => onRow({ choice: null, number })}
          variant="outline"
        >
          {t({
            description: "[answer-status] A question a student didn't answer.",
            message: "Blank",
          })}
        </Button>
      </div>
      <Button className="self-start" onClick={onForget} variant="ghost">
        {t("Read this sheet again")}
      </Button>
    </div>
  );
}

/** A sheet printed with no name on it, or a name the class doesn't have anymore. */
export function AskOwner({
  nameStrip,
  onForget,
  onOwner,
  students,
}: {
  nameStrip: string | null;
  onForget: () => void;
  onOwner: (enrollmentId: string) => void;
  students: TestOnPaper["students"];
}) {
  const t = useExtracted();

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <h1 className="text-lg font-medium">{t("Whose test is this?")}</h1>
      {nameStrip && <Paper alt={t("The top of the sheet")} src={nameStrip} />}
      <div
        aria-label={t("Students")}
        className="flex max-h-48 flex-wrap gap-2 overflow-y-auto landscape:max-h-none"
        role="group"
      >
        {students.map(({ enrollmentId, name }) => (
          <Toggle
            key={enrollmentId}
            onPressedChange={() => onOwner(enrollmentId)}
            pressed={false}
            size="lg"
            variant="outline"
          >
            {name.short}
          </Toggle>
        ))}
      </div>
      <Button className="self-start" onClick={onForget} variant="ghost">
        {t("Skip this sheet")}
      </Button>
    </div>
  );
}

/** Nothing is marked on it. Someone who wasn't there gets no zero for that. */
export function AskBlank({
  name,
  onBlank,
  onLeaveOut,
}: {
  name: string;
  onBlank: () => void;
  onLeaveOut: () => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <span className="text-muted-foreground text-sm">{name}</span>
        <h1 className="text-lg font-medium">{t("Nothing is marked on this one")}</h1>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="h-12 flex-1 text-base" onClick={onLeaveOut} variant="outline">
          {t({ description: "A student who missed the test.", message: "Wasn’t here" })}
        </Button>
        <Button className="h-12 flex-1 text-base" onClick={onBlank} variant="outline">
          {t({
            description: "A student who was there and answered nothing.",
            message: "Left it blank",
          })}
        </Button>
      </div>
    </div>
  );
}
