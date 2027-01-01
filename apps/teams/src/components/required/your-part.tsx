"use client";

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
import { isInTheWay } from "./find-obstacle";
import { type Duty, listOwn } from "./list-own";
import { type listWaiting } from "./list-waiting";
import { LooseRow } from "./loose-row";
import { PhotosRow, PrintRow } from "./paper-rows";
import { PartSaid, PartToWrite } from "./part-rows";
import { type PartRow, type RequirementFacts } from "./part-words";
import { NextTask, TaskRow } from "./task-row";

type OfTraining = { company: string; required: RequirementFacts };

type Change = NonNullable<LawCard["changes"]>[number];

/** A change of its law that isn't about one of the company's own lines. */
function findChange(card: LawCard, changesOn: string | null): Change | undefined {
  const isOfDuty = card.asks.some((ask) => ask.by === "company" && ask.since === changesOn);
  return isOfDuty ? undefined : card.changes?.find(({ since }) => since === changesOn);
}

function ChangeRow({ change, company, required: { id } }: OfTraining & { change: Change }) {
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

type Part = OfTraining & {
  card: LawCard | null;
  /** Recording a class is a row here, and not the page's button. */
  recordsHere: boolean;
  rows: readonly PartRow[];
  runs: boolean;
  /** Whose certificate waits to be signed on paper. */
  waiting: ReturnType<typeof listWaiting>;
};

/** What's left, in the order to do it, and what's done. Only whoever runs training has more than the papers. */
function listTasks({ card, company, recordsHere, required, rows, runs, waiting }: Part) {
  const { changesOn, duties, id: trainingId, isOwnCourse, loose, part, rules } = required;
  const ofPart = { company, part, trainingId };
  const own = runs && card ? listOwn(card, duties) : [];
  const said = runs ? rows.filter(({ isMissing }) => !isMissing) : [];
  const change = runs && card ? findChange(card, changesOn) : undefined;
  const untaught = new Set(runs && isOwnCourse ? required.untaughtIds : []);

  const toRow = (duty: Duty) =>
    card && (
      <DutyRows
        card={card}
        change={
          changesOn
            ? { href: getRequirementPath(company, trainingId, "/change"), since: changesOn }
            : undefined
        }
        company={company}
        duties={[duty]}
        key={duty.ask.id}
        place={rules?.place}
        textIds={rules?.texts ?? []}
        trainingId={trainingId}
      />
    );

  return {
    done: [
      ...own.filter(({ done }) => done !== null).map((duty) => toRow(duty)),
      said.length > 0 && <PartSaid key="said" rows={said} {...ofPart} />,
    ].filter(Boolean),
    open: [
      ...(waiting.length > 0
        ? [
            <PrintRow company={company} key="print" people={waiting} trainingId={trainingId} />,
            <PhotosRow company={company} key="photos" people={waiting} />,
          ]
        : []),
      required.takesClass && recordsHere && (
        <ClassRow company={company} key="class" required={required} />
      ),
      ...(runs ? rows.filter((row) => row.isMissing && !isInTheWay(row)) : []).map((row) => (
        <PartToWrite key={row.id} row={row} {...ofPart} />
      )),
      ...(card?.asks ?? [])
        .filter(({ id }) => untaught.has(id))
        .map((ask) => <UntaughtRow ask={ask} company={company} key={ask.id} required={required} />),
      change && <ChangeRow change={change} company={company} key="change" required={required} />,
      ...(runs ? loose : []).map((one) => (
        <LooseRow company={company} key={one.title} loose={one} required={required} />
      )),
      ...own.filter(({ done }) => done === null).map((duty) => toRow(duty)),
    ].filter(Boolean),
  };
}

/**
 * What only the company itself can do: the next thing as one card, and the rest behind how many they are. While
 * something else stands first (`waits`), all of it is behind that count.
 */
export function YourPart({ waits, ...part }: Part & { waits: boolean }) {
  const t = useExtracted();
  const { done, open } = listTasks(part);
  const next = waits ? null : open[0];
  const rest = next ? open.slice(1) : open;

  if (open.length + done.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-4">
      {next && <NextTask>{next}</NextTask>}
      {rest.length + done.length > 0 && (
        <Drawer>
          <DrawerTrigger render={<Button className="self-start" variant="outline" />}>
            {rest.length > 0
              ? t({
                  description:
                    "A button under what a company does next for a training. Opens the other things it still has to do.",
                  message: "{count, plural, one {# more to do} other {# more to do}}",
                  values: { count: rest.length },
                })
              : t({
                  description:
                    "Under what a company still has to do for a training: opens the things that are done.",
                  message: "{count, number} done",
                  values: { count: done.length },
                })}
          </DrawerTrigger>
          <DrawerPopup>
            <SheetHeader>
              <DrawerTitle>
                {t({
                  description:
                    "On the page of a training a law asks for, over what the company itself has to do, such as a poster to hang.",
                  message: "Your part",
                })}
              </DrawerTitle>
            </SheetHeader>
            <DrawerContent className="pt-2 pb-6">
              <ListGroup>
                {rest}
                {done}
              </ListGroup>
            </DrawerContent>
          </DrawerPopup>
        </Drawer>
      )}
    </div>
  );
}
