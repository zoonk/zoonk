"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import {
  changeGradeAction,
  leaveSchoolAction,
  moveStudentAction,
  undoEnrollmentAction,
} from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type ClassChoice } from "@zoonk/core/schools/people/class-choices";
import { type SeenPerson } from "@zoonk/core/schools/people/see-person";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate, useTodayInZone } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassCircle } from "../look/class-circle";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { useLocalName } from "../setup/use-local-name";
import { ClassFields, useClassPick } from "./class-fields";
import { usePersonReasons } from "./use-person-reasons";

const CIRCLE = 40;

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
  today,
}: {
  classes: ClassChoice[];
  /** Their class today, when they have one. */
  now: Place | null;
  onClose: () => void;
  open: boolean;
  person: SeenPerson;
  /** The school's own day. */
  today: string;
}) {
  const t = useExtracted();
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
      <TextField label={t("Starts")} onChange={setFrom} required type="date" value={from} />
    </FormSheet>
  );
}

function LeaveForm({
  onClose,
  open,
  person,
  today,
}: {
  onClose: () => void;
  open: boolean;
  person: SeenPerson;
  /** The school's own day. */
  today: string;
}) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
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
      <TextField label={t("Last day")} onChange={setLastDay} required type="date" value={lastDay} />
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

/** Moves a student to another class or puts them in their first, by the title of the page about their classes. */
export function MoveButton({
  classes,
  person,
  startsOpen,
  timeZone,
}: {
  classes: ClassChoice[];
  person: SeenPerson;
  /** They came to move this student. */
  startsOpen: boolean;
  /** The school's. */
  timeZone: string;
}) {
  const t = useExtracted();
  const today = useTodayInZone(timeZone);
  const [isOpen, setIsOpen] = useState(startsOpen);
  const now = findPlace(person.enrollments, today);

  return (
    classes.length > (now ? 1 : 0) && (
      <>
        <Button
          aria-haspopup="dialog"
          onClick={() => setIsOpen(true)}
          size="lg"
          variant={now ? "outline" : "default"}
        >
          {now ? t("Change class") : t("Put in a class")}
        </Button>
        <MoveForm
          classes={classes}
          key={now?.id ?? ""}
          now={now}
          onClose={() => setIsOpen(false)}
          open={isOpen}
          person={person}
          today={today}
        />
      </>
    )
  );
}

/** Where they are and where they've been, each class as its circle. Leaving and moving keep everything they did. */
export function PersonClasses({
  isLeaving,
  person,
  timeZone,
}: {
  /** They came to say when this student's last day is. */
  isLeaving: boolean;
  person: SeenPerson;
  /** The school's. */
  timeZone: string;
}) {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();
  const today = useTodayInZone(timeZone);
  const [asksLastDay, setAsksLastDay] = useState(isLeaving);

  const toSpan = ({ endsOn, startsOn }: Place) => {
    const from = formatDate(startsOn);

    if (endsOn) {
      return `${from} – ${formatDate(endsOn)}`;
    }

    return startsOn > today ? t("from {date}", { date: from }) : t("since {date}", { date: from });
  };

  return (
    <>
      {person.enrollments.length === 0 && (
        <CoverShelf>
          <SchoolCover
            ground="unwritten"
            picture={getKindPicture("wall")}
            title={t({
              description: "A student of a school who's in none of its classes.",
              message: "{name} has no class",
              values: { name: person.givenName },
            })}
          />
        </CoverShelf>
      )}
      {person.enrollments.length > 0 && (
        <ListGroup>
          {person.enrollments.map((row) => (
            <ListRow className="items-center" key={row.id}>
              <ClassCircle isNamed name={row.className} size={CIRCLE} />
              <ListRowContent>
                <ListRowTitle
                  className={row.endsOn && row.endsOn < today ? "text-muted-foreground" : undefined}
                >
                  {row.className}
                </ListRowTitle>
                <ListRowDescription>{toSpan(row)}</ListRowDescription>
              </ListRowContent>
              {row.grades.length > 1 && (
                <PlaceGrade
                  canChange={!row.endsOn || row.endsOn >= today}
                  person={person}
                  place={row}
                />
              )}
            </ListRow>
          ))}
        </ListGroup>
      )}
      <LeaveForm
        onClose={() => setAsksLastDay(false)}
        open={asksLastDay}
        person={person}
        today={today}
      />
    </>
  );
}
