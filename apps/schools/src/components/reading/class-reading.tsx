"use client";

import { type ClassReading } from "@zoonk/core/schools/reading/see-class-reading";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { StudentNames } from "../class/student-names";
import { MissedMost } from "../work/missed-most";

/** What was hard for several, so it can be taught to everyone. A press says for whom. */
export function HardWords({
  hard,
  students,
}: {
  hard: ClassReading["hard"];
  students: NamedAssignment["students"];
}) {
  const t = useExtracted();
  const [openWord, setOpenWord] = useState<string | null>(null);
  const open = hard.find(({ word }) => word === openWord);

  return (
    <MissedMost
      label={t({ description: "Words several students misread.", message: "Hard for several" })}
      question={
        <span className="flex flex-col gap-2">
          <span className="-mx-2 flex flex-wrap gap-x-2 gap-y-1 text-2xl">
            {hard.map(({ word }) => (
              <button
                aria-expanded={word === openWord}
                className="focus-visible:ring-ring/50 hover:bg-foreground/5 aria-expanded:bg-background/70 rounded-lg px-2 py-0.5 outline-none focus-visible:ring-[3px]"
                key={word}
                onClick={() => setOpenWord(word === openWord ? null : word)}
                type="button"
              >
                {word}
              </button>
            ))}
          </span>
          {open && (
            <span className="text-sm leading-6 font-normal tracking-normal">
              <StudentNames
                students={students.filter(({ personId }) => open.personIds.includes(personId))}
              />
            </span>
          )}
        </span>
      }
    />
  );
}

/** Where most students of this grade are, with who measured it, and what a teacher should know of every number here. */
export function ReadingNote({ range }: Pick<ClassReading, "range">) {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground max-w-column text-sm leading-6">
      {range && (
        <>
          {t("Half of this grade reads {from, number} to {to, number} at this time of year.", {
            from: range.from,
            to: range.to,
          })}{" "}
          <a className="underline" href={range.source} rel="noreferrer" target="_blank">
            {t({ description: "Opens the study a number comes from.", message: "Source" })}
          </a>
          {" · "}
        </>
      )}
      {t({
        description:
          "Under how fast each child read aloud, for their teacher. It's true of our tests: it has only heard adults, and it often misses a word said badly.",
        message: "We’re still testing this, so listen yourself before you rely on it.",
      })}
    </p>
  );
}
