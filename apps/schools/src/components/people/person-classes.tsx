"use client";

import { FormSheet } from "@/components/app/form-sheet";
import {
  changeGradeAction,
  leaveSchoolAction,
  moveStudentAction,
  undoEnrollmentAction,
} from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type ClassChoice } from "@zoonk/core/schools/people/class-choices";
import { type SeenPerson } from "@zoonk/core/schools/people/see-person";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatIsoDate, useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useLocalName } from "../setup/use-local-name";
import { ClassFields, useClassPick } from "./class-fields";
import { usePersonReasons } from "./use-person-reasons";

type Place = SeenPerson["enrollments"][number];

/** Grades come with the names their own place gives them. */
const NO_OTHERS: readonly string[] = [];

function useUndo(personId: string) {
  const t = useExtracted();
  const { change } = useChange(usePersonReasons());

  /** Takes back this change and no other, however long the message stays. */
  return (said: string, changeId: string) =>
    showSuccessToast(said, {
      label: t("Undo"),
      onClick: () => change(() => undoEnrollmentAction({ changeId, personId })),
    });
}

/** The class they're in on a day, or the next one they start in. One who leaves next week is still in theirs. */
function findPlace(places: readonly Place[], today: string): Place | null {
  const main = places.filter(
    ({ endsOn, kind }) => kind === "main" && (endsOn === null || endsOn >= today),
  );

  return main.find(({ startsOn }) => startsOn <= today) ?? main.at(-1) ?? null;
}

function MoveForm({
  classes,
  now,
  onClose,
  open,
  person,
}: {
  classes: ClassChoice[];
  /** Their class today, when they have one. */
  now: Place | null;
  onClose: () => void;
  open: boolean;
  person: SeenPerson;
}) {
  const t = useExtracted();
  const id = useId();
  const today = useIsoToday();
  const sayDone = useUndo(person.id);
  const { change, pending } = useChange(usePersonReasons());
  // Someone with a last day may also stay where they are.
  const choices = classes.filter((one) => one.id !== now?.classId || now.endsOn !== null);
  const pick = useClassPick({ classes: choices, grade: now?.gradeKey });
  const [from, setFrom] = useState(today);
  const { classId, className, gradeKey, isReady } = pick;

  return (
    <FormSheet
      busy={pending}
      canSave={isReady}
      onClose={onClose}
      onSubmit={() =>
        change(() => moveStudentAction({ classId, from, gradeKey, personId: person.id }), {
          onDone: ({ changeId }) => {
            onClose();

            sayDone(
              t("{name} is in class {class}", { class: className, name: person.givenName }),
              changeId,
            );
          },
        })
      }
      open={open}
      title={now ? t("Change class") : t("Put in a class")}
    >
      <ClassFields classes={choices} pick={pick} />
      <Field>
        <FieldLabel htmlFor={`${id}-from`}>{t("Starts")}</FieldLabel>
        <Input
          id={`${id}-from`}
          onChange={(event) => setFrom(event.target.value)}
          required
          type="date"
          value={from}
        />
      </Field>
    </FormSheet>
  );
}

function LeaveForm({
  onClose,
  open,
  person,
}: {
  onClose: () => void;
  open: boolean;
  person: SeenPerson;
}) {
  const t = useExtracted();
  const id = useId();
  const formatDate = useFormatIsoDate();
  const today = useIsoToday();
  const sayDone = useUndo(person.id);
  const { change, pending } = useChange(usePersonReasons());
  const [lastDay, setLastDay] = useState(today);

  return (
    <FormSheet
      busy={pending}
      onClose={onClose}
      onSubmit={() =>
        change(() => leaveSchoolAction({ lastDay, personId: person.id }), {
          onDone: ({ changeId }) => {
            onClose();

            sayDone(
              lastDay < today
                ? t("{name} has left", { name: person.givenName })
                : t("{name}’s last day is {date}", {
                    date: formatDate(lastDay, "sentence"),
                    name: person.givenName,
                  }),
              changeId,
            );
          },
        })
      }
      open={open}
      title={t("{name} is leaving", { name: person.givenName })}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-day`}>{t("Last day")}</FieldLabel>
        <Input
          id={`${id}-day`}
          onChange={(event) => setLastDay(event.target.value)}
          required
          type="date"
          value={lastDay}
        />
      </Field>
    </FormSheet>
  );
}

/** Their grade in a class of several. Picking another changes it at once, and Undo puts it back. */
function PlaceGrade({
  canChange,
  person,
  place,
}: {
  canChange: boolean;
  person: SeenPerson;
  place: Place;
}) {
  const t = useExtracted();
  const toName = useLocalName(NO_OTHERS);
  const { change, pending } = useChange(usePersonReasons());
  const { className, gradeKey, grades, id: enrollmentId } = place;
  const names = new Map(grades.map(({ key, name }) => [key, toName(name)]));

  const pick = (next: string, was: string, onDone?: () => void) =>
    change(() => changeGradeAction({ enrollmentId, gradeKey: next, was }), { onDone });

  if (!canChange) {
    return <span className="text-muted-foreground text-sm">{names.get(gradeKey)}</span>;
  }

  return (
    <NativeSelect
      aria-label={t("{name}’s grade in {class}", { class: className, name: person.givenName })}
      disabled={pending}
      onChange={(event) => {
        const next = event.target.value;

        pick(next, gradeKey, () =>
          showSuccessToast(
            t("{name} is in {grade}", { grade: names.get(next) ?? "", name: person.givenName }),
            { label: t("Undo"), onClick: () => pick(gradeKey, next) },
          ),
        );
      }}
      size="sm"
      value={gradeKey}
    >
      {[...names].map(([key, name]) => (
        <NativeSelectOption key={key} value={key}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

/** Where they are and where they've been. Leaving and moving keep everything they did. */
export function PersonClasses({ classes, person }: { classes: ClassChoice[]; person: SeenPerson }) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const today = useIsoToday();
  const [open, setOpen] = useState<"leave" | "move" | null>(null);
  const now = findPlace(person.enrollments, today);

  const toSpan = ({ endsOn, startsOn }: Place) => {
    const from = formatDate(startsOn);

    if (endsOn) {
      return `${from} – ${formatDate(endsOn)}`;
    }

    return startsOn > today ? t("from {date}", { date: from }) : t("since {date}", { date: from });
  };

  return (
    <PageSection>
      <PageSectionTitle>{t("Class")}</PageSectionTitle>
      {person.enrollments.length > 0 && (
        <ListGroup>
          {person.enrollments.map((row) => (
            <ListRow className="items-center" key={row.id}>
              <ListRowContent>
                <ListRowTitle
                  className={row.endsOn && row.endsOn < today ? "text-muted-foreground" : undefined}
                >
                  {row.className}
                </ListRowTitle>
              </ListRowContent>
              {row.grades.length > 1 && (
                <PlaceGrade
                  canChange={!row.endsOn || row.endsOn >= today}
                  person={person}
                  place={row}
                />
              )}
              <ListRowTrailing>{toSpan(row)}</ListRowTrailing>
            </ListRow>
          ))}
        </ListGroup>
      )}
      <div className="flex flex-wrap gap-2">
        {classes.length > (now ? 1 : 0) && (
          <Button onClick={() => setOpen("move")} variant="outline">
            {now ? t("Change class") : t("Put in a class")}
          </Button>
        )}
        {now && (
          <Button onClick={() => setOpen("leave")} variant="outline">
            {t({
              description: "Records that a student is leaving the school, with their last day.",
              message: "Leaving the school",
            })}
          </Button>
        )}
      </div>
      <MoveForm
        classes={classes}
        key={now?.id ?? ""}
        now={now}
        onClose={() => setOpen(null)}
        open={open === "move"}
        person={person}
      />
      <LeaveForm onClose={() => setOpen(null)} open={open === "leave"} person={person} />
    </PageSection>
  );
}
