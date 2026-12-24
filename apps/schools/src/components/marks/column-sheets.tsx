"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { addColumnAction, changeColumnAction, removeColumnAction } from "@/lib/marks-actions";
import { getGivenPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type GradeColumn } from "./sheet-view";

const MAX_TITLE = 60;
const MAX_WEIGHT = 100;
const BY_HAND = "byHand";
const HOMEWORK = "homework";

function useColumnWords() {
  const t = useExtracted();

  return {
    homework: t({ description: "Everything a class was given to do.", message: "Homework" }),
    recovery: t("Second exam"),
    why: { termClosed: t("This term is closed.") },
  };
}

function ColumnFields({
  onTitle,
  onWeight,
  title,
  weight,
}: {
  onTitle: (title: string) => void;
  onWeight: (weight: string) => void;
  title: string;
  weight: string;
}) {
  const t = useExtracted();
  const ids = { title: useId(), weight: useId() };

  return (
    <>
      <Field>
        <FieldLabel htmlFor={ids.title}>
          {t({
            description: "[profile-or-buddy-name] What a person, a class or a role is called.",
            message: "Name",
          })}
        </FieldLabel>
        <Input
          autoComplete="off"
          id={ids.title}
          maxLength={MAX_TITLE}
          onChange={(event) => onTitle(event.target.value)}
          value={title}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={ids.weight}>
          {t({
            description: "How many times one mark counts in the average, usually 1.",
            message: "Weight",
          })}
        </FieldLabel>
        <Input
          autoComplete="off"
          className="w-24 font-mono"
          id={ids.weight}
          inputMode="decimal"
          onChange={(event) => onWeight(event.target.value)}
          value={weight}
        />
      </Field>
    </>
  );
}

function readWeight(text: string): number | null {
  const weight = Number(text.replace(",", "."));
  return Number.isFinite(weight) && weight > 0 && weight <= MAX_WEIGHT ? weight : null;
}

/** A new column: a test or work that's already there, everything done at home, or one filled by hand. */
export function AddColumnSheet({
  grades: { classSubjectId, columns, couldCount, hasHomework },
  onClose,
  termKey,
}: {
  grades: SeenGrades;
  onClose: () => void;
  termKey: string;
}) {
  const t = useExtracted();
  const words = useColumnWords();
  const { change, pending } = useChange(words.why);

  const offersHomework =
    hasHomework && !columns.some((one) => one.kind === "homework" && one.termKey === termKey);

  const choices = [
    ...couldCount.map(({ id, title }) => ({ label: title ?? "", value: id })),
    ...(offersHomework ? [{ label: words.homework, value: HOMEWORK }] : []),
    { label: t("Something else"), value: BY_HAND },
  ];

  const [source, setSource] = useState(choices[0]?.value ?? BY_HAND);
  const [ownTitle, setOwnTitle] = useState("");
  const [weight, setWeight] = useState("1");
  const picked = choices.find(({ value }) => value === source);
  const title = source === BY_HAND ? ownTitle.trim() : (picked?.label ?? "").slice(0, MAX_TITLE);
  const read = readWeight(weight);

  return (
    <FormSheet
      action={t({ description: "Saves a new column of marks.", message: "Add" })}
      busy={pending}
      canSave={title !== "" && read !== null}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            addColumnAction({
              classSubjectId,
              source:
                source === BY_HAND || source === HOMEWORK
                  ? { is: source }
                  : { assignmentId: source, is: "work" },
              termKey,
              title,
              weight: read ?? 1,
            }),
          { onDone: onClose },
        )
      }
      title={t({ description: "Adds a column to a class's marks.", message: "Add a column" })}
    >
      {choices.length > 1 && (
        <ChoiceRows
          choices={choices}
          label={t("What is it?")}
          onChange={setSource}
          value={source}
        />
      )}
      {source === BY_HAND && (
        <ColumnFields onTitle={setOwnTitle} onWeight={setWeight} title={ownTitle} weight={weight} />
      )}
    </FormSheet>
  );
}

/** A column's name, how much it counts and where it comes from. Taking it out says what goes with it. */
export function ColumnSheet({
  classSubjectId,
  column,
  marks,
  onClose,
}: {
  classSubjectId: string;
  column: GradeColumn;
  /** How many marks somebody wrote in it. */
  marks: number;
  onClose: () => void;
}) {
  const t = useExtracted();
  const words = useColumnWords();
  const { change, pending } = useChange(words.why);
  const [title, setTitle] = useState(column.title);
  const [weight, setWeight] = useState(String(column.weight));
  const [isAsking, setIsAsking] = useState(false);
  const isLine = column.kind === "habit" || column.kind === "skill";
  const read = readWeight(weight);
  const ofColumn = { classSubjectId, columnId: column.id };

  const remove = () => {
    if (marks > 0 && !isAsking) {
      setIsAsking(true);
    } else {
      change(() => removeColumnAction(ofColumn), { onDone: onClose });
    }
  };

  return (
    <FormSheet
      action={
        isLine
          ? t({
              description: "[button] Ends what a person was doing and closes it.",
              message: "Done",
            })
          : undefined
      }
      busy={pending}
      canSave={isLine || (title.trim() !== "" && read !== null)}
      onClose={onClose}
      onSubmit={() =>
        isLine
          ? onClose()
          : change(
              () => changeColumnAction({ ...ofColumn, title: title.trim(), weight: read ?? 1 }),
              { onDone: onClose },
            )
      }
      title={column.title}
    >
      {!isLine && (
        <ColumnFields onTitle={setTitle} onWeight={setWeight} title={title} weight={weight} />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {column.assignmentId && (
          <LearnLink
            className={buttonVariants({ size: "lg", variant: "outline" })}
            href={getGivenPath(column.assignmentId)}
          >
            {t({
              description: "Opens the test or the work a column of marks came from.",
              message: "See the work",
            })}
          </LearnLink>
        )}
        <Button
          onClick={remove}
          size="lg"
          type="button"
          variant={isAsking ? "destructive" : "outline"}
        >
          {isAsking
            ? t(
                "{count, plural, one {Remove it and its # grade} other {Remove it and its # grades}}",
                { count: marks },
              )
            : t({
                description: "Takes a column out of a class's marks.",
                message: "Remove column",
              })}
        </Button>
      </div>
    </FormSheet>
  );
}

/** The column for a second exam, once somebody has to take one. */
export function useAddRecovery({
  classSubjectId,
  termKey,
}: {
  classSubjectId: string;
  termKey: string;
}) {
  const words = useColumnWords();
  const { change, pending } = useChange(words.why);

  const add = () =>
    change(() =>
      addColumnAction({
        classSubjectId,
        source: { is: "recovery" },
        termKey,
        title: words.recovery,
        weight: 1,
      }),
    );

  return { add, pending };
}
