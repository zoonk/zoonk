"use client";

import { useDayWords } from "@/components/given/day";
import { useAway } from "@/components/people/away-sheet";
import { useChange } from "@/components/use-change";
import { excusePersonAction, seeRecordAction } from "@/lib/actions/required-actions";
import { getPersonPath } from "@/lib/lead-paths";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowIconLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { getFirstName } from "@zoonk/utils/first-name";
import {
  CalendarOffIcon,
  type LucideIcon,
  PencilIcon,
  UndoIcon,
  UserIcon,
  UserMinusIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { CorrectSheet, type Correctable } from "./correct-record";
import { ExcuseSheet } from "./excuse-sheet";
import { type TrainingPerson } from "./list-people";
import { useWhatsLeftWords } from "./whats-left";

type Shown = { person: TrainingPerson; today: Date };

/** Each fact of theirs about this training, a sentence a line. */
function useFacts({ person, today }: Shown): string[] {
  const t = useExtracted();
  const words = useDayWords(today);
  const leftWords = useWhatsLeftWords();
  const dayOf = (day: string) => words(new Date(day), "sentence");

  if (person.kind === "covered") {
    return [
      person.doneOn &&
        t({
          description: "On a sheet about one person and one training. {day} is a date.",
          message: "Done on {day}",
          values: { day: dayOf(person.doneOn) },
        }),
      person.until &&
        t({
          description:
            "On a sheet about one person and one training: the last day their record of it counts. {day} is a date.",
          message: "Good until {day}",
          values: { day: dayOf(person.until) },
        }),
    ].filter((fact) => typeof fact === "string");
  }

  const { dueOn, excused, hasStarted, left } = person;

  if (excused) {
    const until = excused.until && dayOf(excused.until);

    return [
      excused.isAway &&
        !until &&
        t({ description: "Beside a person's name: they're on leave.", message: "Away" }),
      excused.isAway &&
        until &&
        t({
          description: "Beside a person's name. {day} is a weekday or a date.",
          message: "Away until {day}",
          values: { day: until },
        }),
      !excused.isAway &&
        until &&
        t({
          description: "Beside somebody who doesn't need a training for now. {day} is a date.",
          message: "Excused until {day}",
          values: { day: until },
        }),
      excused.why,
    ].filter((fact) => typeof fact === "string");
  }

  return [
    dueOn &&
      new Date(dueOn) >= today &&
      t({
        description:
          "The day something is for, over its title. {day} is a weekday, such as Friday, or a date, such as January 15.",
        message: "By {day}",
        values: { day: dayOf(dueOn) },
      }),
    left && leftWords[left],
    !left &&
      hasStarted &&
      t({ description: "Beside somebody who began a training.", message: "Started" }),
    !left &&
      !hasStarted &&
      t({
        description: "[goal-status] Over the names of the people who haven't taken a training yet.",
        id: "notYet",
        message: "Not yet",
      }),
  ].filter((fact) => typeof fact === "string");
}

function ActionRow({
  busy,
  children,
  icon: Icon,
  onClick,
}: {
  busy?: boolean;
  children: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  return (
    <ListRowButton aria-busy={busy} chevron={false} disabled={busy} onClick={onClick}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

function useExcuse({
  company,
  onDone,
  workId,
}: {
  company: string;
  onDone: () => void;
  workId: string | null;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();

  const excuse = (until: string | null, why: string | null) =>
    workId &&
    change(() => excusePersonAction({ company, input: { until, why, workId } }), {
      onReady: onDone,
      refusals: {
        notYourself: t({
          description: "Whoever leads a team tried to excuse themselves from a training.",
          message: "Somebody else has to say it for you.",
        }),
      },
    });

  return { excuse, pending };
}

function useRecord(about: { company: string; personId: string; trainingId: string }) {
  const t = useExtracted();
  const [record, setRecord] = useState<Correctable | null>(null);
  const [isReading, startReading] = useTransition();

  const read = () =>
    startReading(async () => {
      const { data } = await safeAsync(() => seeRecordAction(about));

      if (data) {
        setRecord(data);
      } else {
        showErrorToast(t("Something went wrong. Try again."));
      }
    });

  return { isReading, read, record };
}

function getFaceState(person: TrainingPerson) {
  if (person.kind === "covered") {
    return "done";
  }

  return person.hasStarted ? "underWay" : undefined;
}

function PersonHead({ person, today }: Shown) {
  const facts = useFacts({ person, today });

  return (
    <div className="flex items-center gap-4">
      <PersonFace isNamed person={person} size={64} state={getFaceState(person)} />
      <p className="text-muted-foreground flex min-w-0 flex-col gap-1 text-sm">
        {facts.map((fact) => (
          <span key={fact}>{fact}</span>
        ))}
      </p>
    </div>
  );
}

function PageRow({ company, person }: Pick<Shown, "person"> & { company: string }) {
  const t = useExtracted();

  return (
    <ListRowIconLink
      href={getPersonPath(company, person.id)}
      icon={<UserIcon aria-hidden="true" />}
      title={t({
        description:
          "A button. Opens the page of somebody about to start, with what they'll get. {name} is that person.",
        message: "Open {name}’s page",
        values: { name: getFirstName(person.name) },
      })}
    />
  );
}

export function TrainingPersonSheet({
  company,
  onClose,
  person,
  runs,
  today,
  trainingId,
}: Shown & { company: string; onClose: () => void; runs: boolean; trainingId: string }) {
  const t = useExtracted();
  const { id, name } = person;
  const isMissing = person.kind === "missing";
  const excused = isMissing ? person.excused : null;
  const workId = isMissing ? person.workId : null;
  const isAway = excused?.isAway === true;

  const [isExcusing, setIsExcusing] = useState(false);
  const { excuse, pending } = useExcuse({ company, onDone: onClose, workId });
  const away = useAway({ company, person: { id, isAway, name } });
  const { isReading, read, record } = useRecord({ company, personId: id, trainingId });

  if (record) {
    return (
      <CorrectSheet company={company} onClose={onClose} record={record} today={toIsoDay(today)} />
    );
  }

  if (isExcusing) {
    return (
      <ExcuseSheet
        busy={pending}
        onClose={onClose}
        onSave={({ until, why }) => excuse(until, why)}
        person={person}
        today={today}
      />
    );
  }

  return (
    <>
      <Drawer onOpenChange={(open) => !open && onClose()} open={!away.sheet}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{name}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-4 pt-2 pb-6">
            <PersonHead person={person} today={today} />
            <ListGroup>
              {workId && !excused && (
                <ActionRow icon={UserMinusIcon} onClick={() => setIsExcusing(true)}>
                  {t({
                    description:
                      "Menu item: somebody doesn't need this training until a day, such as since they took it elsewhere.",
                    message: "Excuse from this one",
                  })}
                </ActionRow>
              )}
              {workId && excused && !isAway && (
                <ActionRow busy={pending} icon={UndoIcon} onClick={() => excuse(null, null)}>
                  {t({
                    description:
                      "Menu item: somebody excused from a training has to take it after all.",
                    message: "Not excused anymore",
                  })}
                </ActionRow>
              )}
              {isMissing && (
                <ActionRow busy={away.pending} icon={CalendarOffIcon} onClick={away.press}>
                  {away.label}
                </ActionRow>
              )}
              {!isMissing && runs && (
                <ActionRow busy={isReading} icon={PencilIcon} onClick={read}>
                  {t({
                    description:
                      "A row about somebody who took a training: fixes what's wrong in the record of it.",
                    message: "Correct the record",
                  })}
                </ActionRow>
              )}
              <PageRow company={company} person={person} />
            </ListGroup>
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
      {away.sheet}
    </>
  );
}
