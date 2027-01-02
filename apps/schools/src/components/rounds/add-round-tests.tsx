"use client";

import { addRoundTestsAction } from "@/lib/rounds/round-actions";
import { useChange } from "@/lib/use-change";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Choices } from "../app/choices";
import { FormSheet } from "../app/form-sheet";
import { useRoundNames } from "./use-round-names";
import { useRoundReasons } from "./use-round-reasons";

/** The grades some class learns a subject in which have no test yet. */
export function listOpenGrades({
  rooms,
  round: { tests },
}: Pick<RoundPage, "rooms" | "round">): ReadonlyMap<string, string[]> {
  const has = new Set(tests.map(({ gradeKey, subjectKey }) => `${gradeKey}:${subjectKey}`));
  const open = rooms.filter(({ gradeKey, subjectKey }) => !has.has(`${gradeKey}:${subjectKey}`));

  return new Map(
    [...Map.groupBy(open, ({ subjectKey }) => subjectKey)].map(([subjectKey, own]) => [
      subjectKey,
      own.map(({ gradeKey }) => gradeKey),
    ]),
  );
}

/** One subject, and a test for each grade picked. The questions come picked too. */
export function AddRoundTests({
  gradeLabel,
  onClose,
  page,
}: {
  /** What this place calls one, such as "Grade" or "Year". */
  gradeLabel: string;
  onClose: () => void;
  page: Pick<RoundPage, "rooms" | "round">;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useRoundReasons());
  const { round } = page;
  const { sayGrade, saySubject } = useRoundNames(round);
  const open = listOpenGrades(page);

  const subjects = round.subjects.filter(({ key }) => open.has(key));
  const [subjectKey, setSubjectKey] = useState(subjects[0]?.key ?? "");
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const grades = open.get(subjectKey) ?? [];
  const gradeKeys = grades.filter((key) => !left.has(key));

  const toggle = (key: string) =>
    setLeft((now) => {
      const next = new Set(now);

      if (!next.delete(key)) {
        next.add(key);
      }

      return next;
    });

  return (
    <FormSheet
      action={t("Add")}
      busy={pending}
      canSave={gradeKeys.length > 0}
      onClose={onClose}
      onSubmit={() =>
        change(() => addRoundTestsAction({ gradeKeys, roundId: round.id, subjectKey }), {
          onDone: onClose,
        })
      }
      title={t({
        description:
          "On a button and over what it opens. A test many classes take gets one more subject.",
        message: "Add a subject to it",
      })}
    >
      <Choices label={t("Subject")}>
        {subjects.map(({ key }) => (
          <Toggle
            key={key}
            onPressedChange={() => setSubjectKey(key)}
            pressed={key === subjectKey}
            size="lg"
            variant="outline"
          >
            {saySubject(key)}
          </Toggle>
        ))}
      </Choices>
      <Choices label={gradeLabel}>
        {grades.map((key) => (
          <Toggle
            key={key}
            onPressedChange={() => toggle(key)}
            pressed={!left.has(key)}
            size="lg"
            variant="outline"
          >
            {sayGrade(key)}
          </Toggle>
        ))}
      </Choices>
    </FormSheet>
  );
}
