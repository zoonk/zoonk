"use client";

import { leaveSchoolAction, moveStudentAction, undoEnrollmentAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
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
import { FormSheet } from "./form-sheet";
import { usePersonReasons } from "./use-person-reasons";

type ClassChoice = { id: string; name: string };

function useUndo(personId: string) {
  const t = useExtracted();
  const { change } = useChange(usePersonReasons());

  return (said: string) =>
    showSuccessToast(said, {
      label: t("Undo"),
      onClick: () => change(() => undoEnrollmentAction(personId)),
    });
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
  now: string | null;
  onClose: () => void;
  open: boolean;
  person: SeenPerson;
}) {
  const t = useExtracted();
  const id = useId();
  const today = useIsoToday();
  const sayDone = useUndo(person.id);
  const { change, pending } = useChange(usePersonReasons());
  const others = classes.filter(({ name }) => name !== now);
  const [classId, setClassId] = useState(others[0]?.id ?? "");
  const [from, setFrom] = useState(today);
  const into = others.find((one) => one.id === classId)?.name ?? "";

  return (
    <FormSheet
      busy={pending}
      canSave={classId !== ""}
      onClose={onClose}
      onSave={() =>
        change(() => moveStudentAction({ classId, from, personId: person.id }), {
          onDone: () => {
            onClose();
            sayDone(t("{name} is in {class}", { class: into, name: person.givenName }));
          },
        })
      }
      open={open}
      title={now ? t("Change class") : t("Put in a class")}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-class`}>{t("Class")}</FieldLabel>
        <NativeSelect
          id={`${id}-class`}
          onChange={(event) => setClassId(event.target.value)}
          value={classId}
        >
          {others.map((one) => (
            <NativeSelectOption key={one.id} value={one.id}>
              {one.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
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
          onDone: () => {
            onClose();
            sayDone(t("{name} has left", { name: person.givenName }));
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
  const now = person.enrollments.find(({ endsOn, kind }) => endsOn === null && kind === "main");

  const toSpan = ({ endsOn, startsOn }: SeenPerson["enrollments"][number]) => {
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
                <ListRowTitle className={row.endsOn ? "text-muted-foreground" : undefined}>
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
        key={now?.className ?? ""}
        now={now?.className ?? null}
        onClose={() => setOpen(null)}
        open={open === "move"}
        person={person}
      />
      <LeaveForm onClose={() => setOpen(null)} open={open === "leave"} person={person} />
    </PageSection>
  );
}
