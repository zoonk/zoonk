"use client";

import { readWords } from "@/lib/read-words";
import { getRequirementPath } from "@/lib/required-paths";
import { getDraftPath } from "@/lib/training-paths";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Disclosure } from "@zoonk/ui/components/disclosure";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { DutyRows } from "./duties";
import { isInTheWay } from "./find-obstacle";
import { listWaiting } from "./has-part";
import { listOwn } from "./list-own";
import { LooseRow } from "./loose-row";
import { PaperRows } from "./paper-rows";
import { PartSaid, PartToWrite } from "./part-rows";
import { type PartRow, type Requirement } from "./part-words";
import { TaskRow } from "./task-row";

/** So many things done fold behind one line, and what's left is all in sight. */
const FOLDED_FROM = 2;

type OfTraining = { company: string; required: Requirement };

/** A change of its law that isn't about one of the company's own lines. */
function ChangeRow({ card, company, required }: OfTraining & { card: LawCard }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { changesOn, id, today } = required;
  const change = changesOn && card.changes?.find(({ since }) => since === changesOn);

  if (!change || card.asks.some((ask) => ask.by === "company" && ask.since === changesOn)) {
    return null;
  }

  return (
    <TaskRow
      chip={t({
        description:
          "A label on something a company has to do by law, when the law asks it from a day still ahead. {day} is a date, such as Feb 18.",
        message: "From {day}",
        values: {
          day: formatIsoDate({ isoDate: changesOn, locale, role: "row", today: toIsoDay(today) }),
        },
      })}
      open={{ href: getRequirementPath(company, id, "/change") }}
      title={readWords(change.words, locale)}
    />
  );
}

/** The company changed the lesson that taught what the law asks. */
function UntaughtRows({ card, company, required }: OfTraining & { card: LawCard }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { id: trainingId, isOwnCourse, untaughtIds } = required;

  return (
    isOwnCourse &&
    card.asks
      .filter(({ id }) => untaughtIds.includes(id))
      .map(({ id, words }) => (
        <TaskRow
          chip={t({
            description:
              "Beside something a law asks, once the company changed the lesson that taught it.",
            message: "Check it’s still there",
          })}
          key={id}
          open={{ href: getDraftPath({ company, trainingId }) }}
          title={readWords(words, locale)}
        />
      ))
  );
}

function ClassRow({ company, required }: OfTraining) {
  const t = useExtracted();

  return (
    <TaskRow
      open={{ href: getRequirementPath(company, required.id, "/taught") }}
      title={t({
        description:
          "Row that opens the page where somebody records a training a person taught in a room.",
        message: "Record who was taught in person",
      })}
    />
  );
}

/** What whoever runs the training still writes, checks or files for it. */
function OpenRows({
  card,
  company,
  ofPart,
  required,
  rows,
}: OfTraining & {
  card: LawCard | null;
  ofPart: Pick<React.ComponentProps<typeof PartToWrite>, "company" | "part" | "trainingId">;
  rows: readonly PartRow[];
}) {
  return (
    <>
      {rows
        .filter((row) => row.isMissing && !isInTheWay(row))
        .map((row) => (
          <PartToWrite key={row.id} row={row} {...ofPart} />
        ))}
      {card && <UntaughtRows card={card} company={company} required={required} />}
      {card && <ChangeRow card={card} company={company} required={required} />}
      {required.loose.map((one) => (
        <LooseRow company={company} key={one.title} loose={one} required={required} />
      ))}
    </>
  );
}

/** Only what the company itself has to do, each with where it stands. */
export function YourPart({
  card,
  company,
  recordsHere,
  required,
  rows,
  runs,
}: OfTraining & {
  card: LawCard | null;
  /** Recording a class is a row here, and not the page's button. */
  recordsHere: boolean;
  rows: readonly PartRow[];
  runs: boolean;
}) {
  const t = useExtracted();
  const { changesOn, duties, id: trainingId, part, rules, takesClass } = required;
  const waiting = listWaiting(required);
  const said = rows.filter(({ isMissing }) => !isMissing);
  const own = card ? listOwn(card, duties) : [];
  const ofPart = { company, part, trainingId };

  const ofLaw = card && {
    card,
    change: changesOn
      ? { href: getRequirementPath(company, trainingId, "/change"), since: changesOn }
      : undefined,
    company,
    place: rules?.place,
    textIds: rules?.texts ?? [],
    trainingId,
  };

  const done = own.filter((duty) => duty.done !== null);
  const doneCount = done.length + Number(said.length > 0);

  const doneRows = runs && (
    <>
      {ofLaw && <DutyRows {...ofLaw} duties={done} />}
      {said.length > 0 && <PartSaid rows={said} {...ofPart} />}
    </>
  );

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "On the page of a training a law asks for, over what the company itself has to do, such as a poster to hang.",
          message: "Your part",
        })}
      </PageSectionTitle>
      <ListGroup>
        {waiting.length > 0 && (
          <PaperRows company={company} people={waiting} trainingId={trainingId} />
        )}
        {takesClass && recordsHere && <ClassRow company={company} required={required} />}
        {runs && (
          <OpenRows card={card} company={company} ofPart={ofPart} required={required} rows={rows} />
        )}
        {runs && ofLaw && <DutyRows {...ofLaw} duties={own.filter((duty) => duty.done === null)} />}
        {doneCount < FOLDED_FROM && doneRows}
      </ListGroup>
      {doneCount >= FOLDED_FROM && doneRows && (
        <Disclosure
          summary={t({
            description:
              "Under what a company still has to do for a training: opens the things that are done.",
            message: "{count, number} done",
            values: { count: doneCount },
          })}
        >
          <ListGroup>{doneRows}</ListGroup>
        </Disclosure>
      )}
    </PageSection>
  );
}
