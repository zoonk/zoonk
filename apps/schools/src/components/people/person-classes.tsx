"use client";

import { leaveSchoolAction, moveStudentAction, undoEnrollmentAction } from "@/lib/people-actions";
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
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { ClassFields, useClassPick } from "./class-fields";
import { FormSheet } from "./form-sheet";
import { usePersonReasons } from "./use-person-reasons";

type Place = SeenPerson["enrollments"][number];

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
      onSave={() =>
        change(() => moveStudentAction({ classId, from, gradeKey, personId: person.id }), {
          onDone: ({ changeId }) => {
            onClose();

            sayDone(
              t("{name} is in {class}", { class: className, name: person.givenName }),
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
      onSave={() =>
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
            <ListRow key={row.id}>
              <ListRowContent>
                <ListRowTitle
                  className={row.endsOn && row.endsOn < today ? "text-muted-foreground" : undefined}
                >
                  {row.className}
                </ListRowTitle>
              </ListRowContent>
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
