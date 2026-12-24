"use client";

import { FormSheet } from "@/components/app/form-sheet";
import {
  addColumnAction,
  addSkillColumnsAction,
  changeColumnAction,
  removeColumnAction,
} from "@/lib/marks-actions";
import { getGivenPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type SkillToGrade } from "@zoonk/core/schools/marks/get-marks";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { HabitsField, findTermBefore, listTitles, readHabits } from "./habits-field";
import { type GradeColumn, isLine, marksHabits } from "./sheet-view";
import { SkillRows, usePickedSkills } from "./skill-sheet";

const MAX_TITLE = 60;
const MAX_WEIGHT = 100;
const BY_HAND = "byHand";
const HOMEWORK = "homework";
const HABITS = "habits";
const SKILLS = "skills";

function useColumnWords() {
  const t = useExtracted();

  return {
    habits: t({
      description:
        "[switch] How students work, such as listening to others: each habit gets its own level, apart from the grade.",
      message: "Habits of work",
    }),
    homework: t({ description: "Everything a class was given to do.", message: "Homework" }),
    recovery: t("Second exam"),
    skills: t({
      description:
        "[option] New columns of grades, one for each official skill, for the grades of a class whose report cards go by skill.",
      message: "Skills",
    }),
    why: { termClosed: t("These grades are closed.") },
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
  grades,
  onClose,
  skills,
  termKey,
}: {
  grades: SeenGrades;
  onClose: () => void;
  /** For a class where some of the grades have a level for each. */
  skills: readonly SkillToGrade[];
  termKey: string;
}) {
  const t = useExtracted();
  const words = useColumnWords();
  const { itemIds, ...skillRows } = usePickedSkills({ grades, skills, termKey });
  const { change, pending } = useChange(words.why);
  const { classSubjectId, columns, couldCount, hasHomework, terms } = grades;

  const offersHomework =
    hasHomework && !columns.some((one) => one.kind === "homework" && one.termKey === termKey);

  const choices = [
    ...couldCount.map(({ id, title }) => ({ label: title ?? "", value: id })),
    ...(offersHomework ? [{ label: words.homework, value: HOMEWORK }] : []),
    ...(skillRows.offered.length > 0 ? [{ label: words.skills, value: SKILLS }] : []),
    ...(marksHabits(grades) ? [{ label: words.habits, value: HABITS }] : []),
    { label: t("Something else"), value: BY_HAND },
  ];

  const [source, setSource] = useState(choices[0]?.value ?? BY_HAND);
  const [ownTitle, setOwnTitle] = useState("");
  const [weight, setWeight] = useState("1");

  const [habits, setHabits] = useState(() => {
    const isNew = listTitles({ columns, kind: "habit", termKey }).length === 0;
    const before = isNew ? findTermBefore({ termKey, terms }) : undefined;
    return listTitles({ columns, kind: "habit", termKey: before }).join("\n");
  });

  const picked = choices.find(({ value }) => value === source);
  const title = source === BY_HAND ? ownTitle.trim() : (picked?.label ?? "").slice(0, MAX_TITLE);
  const read = readWeight(weight);
  const ways = readHabits(habits);

  /** What has a level of its own, instead of a column that counts. */
  const lines = {
    habits: source === HABITS ? ways : [],
    itemIds: source === SKILLS ? itemIds : [],
  };

  const hasLines = source === HABITS || source === SKILLS;

  const add = () => {
    if (hasLines) {
      change(() => addSkillColumnsAction({ classSubjectId, ...lines, termKey }), {
        onDone: onClose,
      });

      return;
    }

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
    );
  };

  return (
    <FormSheet
      action={t({ description: "Saves a new column of marks.", message: "Add" })}
      busy={pending}
      canSave={
        hasLines ? lines.habits.length + lines.itemIds.length > 0 : title !== "" && read !== null
      }
      onClose={onClose}
      onSubmit={add}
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
      {source === SKILLS && <SkillRows {...skillRows} />}
      {source === HABITS && <HabitsField onChange={setHabits} text={habits} />}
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
  const hasLevels = isLine(column.kind);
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
        hasLevels
          ? t({
              description: "[button] Ends what a person was doing and closes it.",
              message: "Done",
            })
          : undefined
      }
      busy={pending}
      canSave={hasLevels || (title.trim() !== "" && read !== null)}
      onClose={onClose}
      onSubmit={() =>
        hasLevels
          ? onClose()
          : change(
              () => changeColumnAction({ ...ofColumn, title: title.trim(), weight: read ?? 1 }),
              { onDone: onClose },
            )
      }
      title={column.title}
    >
      {!hasLevels && (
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
