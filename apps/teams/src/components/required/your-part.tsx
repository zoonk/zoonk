"use client";

import { TickCircle } from "@/components/tick-circle";
import { readWords } from "@/lib/read-words";
import { getRequirementPath } from "@/lib/required-paths";
import { getCoursePath } from "@/lib/training-paths";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { DutyRows } from "./duties";
import { type Duty } from "./list-own";
import { type LawChange, type Task, type listTasks } from "./list-tasks";
import { LooseRow } from "./loose-row";
import { PhotosRow, PrintRow } from "./paper-rows";
import { PartSaid, PartToWrite } from "./part-rows";
import { type RequirementFacts } from "./part-words";
import { NextTask, TaskRow } from "./task-row";

type OfTraining = { company: string; required: RequirementFacts };

function ChangeRow({ change, company, required: { id } }: OfTraining & { change: LawChange }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <TaskRow
      action={t({
        description: "A button beside a law that changes. Opens what's new in it.",
        message: "See what’s new",
      })}
      // Its words say from which day.
      chip={t({
        description:
          "A label on a row about a law that changes, such as its dates or who it's for.",
        message: "Changes",
      })}
      open={{ href: getRequirementPath(company, id, "/change") }}
      picture="calendar"
      title={readWords(change.words, locale)}
    />
  );
}

/** The company changed the lesson that taught what the law asks. */
function UntaughtRow({
  ask: { words },
  company,
  required: { id: trainingId },
}: OfTraining & { ask: LawCard["asks"][number] }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <TaskRow
      action={t({
        description:
          "A button. Opens a course's lessons, to see whether one still teaches what a law asks.",
        message: "See the lessons",
      })}
      chip={t({
        description:
          "Beside something a law asks, once the company changed the lesson that taught it.",
        message: "Check it’s still there",
      })}
      open={{ href: getCoursePath({ company, trainingId }) }}
      picture="magnifying glass"
      title={readWords(words, locale)}
    />
  );
}

function ClassRow({ company, required }: OfTraining) {
  const t = useExtracted();

  return (
    <TaskRow
      action={t({
        description:
          "Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
        message: "Record a class",
      })}
      open={{ href: getRequirementPath(company, required.id, "/taught") }}
      picture="blackboard"
      title={t({
        description:
          "Row that opens the page where somebody records a training a person taught in a room.",
        message: "Record who was taught in person",
      })}
    />
  );
}

type Part = OfTraining & { card: LawCard | null };

function DutyTask({ card, company, duty, required }: Part & { card: LawCard; duty: Duty }) {
  const { changesOn, id: trainingId, rules } = required;

  return (
    <DutyRows
      card={card}
      change={
        changesOn
          ? { href: getRequirementPath(company, trainingId, "/change"), since: changesOn }
          : undefined
      }
      company={company}
      duties={[duty]}
      place={rules?.place}
      textIds={rules?.texts ?? []}
      trainingId={trainingId}
    />
  );
}

function OneTask({ task, ...ofPart }: Part & { task: Task }) {
  const { card, company, required } = ofPart;
  const { id: trainingId, part } = required;

  switch (task.kind) {
    case "change":
      return <ChangeRow change={task.change} company={company} required={required} />;
    case "class":
      return <ClassRow company={company} required={required} />;
    case "duty":
      return card && <DutyTask {...ofPart} card={card} duty={task.duty} />;
    case "loose":
      return <LooseRow company={company} loose={task.loose} required={required} />;
    case "part":
      return <PartToWrite company={company} part={part} row={task.row} trainingId={trainingId} />;
    case "photos":
      return <PhotosRow company={company} people={task.people} />;
    case "print":
      return <PrintRow company={company} people={task.people} trainingId={trainingId} />;
    case "said":
      return <PartSaid company={company} part={part} rows={task.rows} trainingId={trainingId} />;
    case "untaught":
      return <UntaughtRow ask={task.ask} company={company} required={required} />;
    default:
      return task satisfies never;
  }
}

function getKey(task: Task): string {
  switch (task.kind) {
    case "duty":
      return task.duty.ask.id;
    case "loose":
      return task.loose.title;
    case "part":
      return task.row.id;
    case "untaught":
      return task.ask.id;
    case "change":
    case "class":
    case "photos":
    case "print":
    case "said":
      return task.kind;
    default:
      return task satisfies never;
  }
}

/**
 * What only the company itself can do: the next thing as one card, and the rest behind how many they are. While
 * something else stands first (`waits`), all of it is behind that count.
 */
export function YourPart({
  tasks: { done, open },
  waits,
  ...part
}: Part & { tasks: ReturnType<typeof listTasks>; waits: boolean }) {
  const t = useExtracted();
  const next = waits ? null : open[0];
  const rest = next ? open.slice(1) : open;

  const title = t({
    description:
      "On the page of a training a law asks for, over what the company itself has to do, such as a poster to hang.",
    message: "Your part",
  });

  if (open.length + done.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-4">
      {next && (
        <NextTask>
          <OneTask key={getKey(next)} task={next} {...part} />
        </NextTask>
      )}
      {rest.length + done.length > 0 && (
        <Drawer>
          <DrawerTrigger render={<Button className="self-start" variant="outline" />}>
            {rest.length > 0 ? (
              t({
                description:
                  "A button under what a company does next for a training. Opens the other things it still has to do.",
                message: "{count, plural, one {# more to do} other {# more to do}}",
                values: { count: rest.length },
              })
            ) : (
              <>
                <TickCircle isDone />
                {title}
              </>
            )}
          </DrawerTrigger>
          <DrawerPopup>
            <SheetHeader>
              <DrawerTitle>{title}</DrawerTitle>
            </SheetHeader>
            <DrawerContent className="pt-2 pb-6">
              <ListGroup>
                {[...rest, ...done].map((task) => (
                  <OneTask key={getKey(task)} task={task} {...part} />
                ))}
              </ListGroup>
            </DrawerContent>
          </DrawerPopup>
        </Drawer>
      )}
    </div>
  );
}
