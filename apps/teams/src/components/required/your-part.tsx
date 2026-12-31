"use client";

import { readWords } from "@/lib/read-words";
import { getRequirementPath } from "@/lib/required-paths";
import { getDraftPath } from "@/lib/training-paths";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { DutyRows } from "./duties";
import { isInTheWay } from "./find-obstacle";
import { listWaiting } from "./has-part";
import { LooseRow } from "./loose-row";
import { PaperRows } from "./paper-rows";
import { PartSaid, PartToWrite } from "./part-rows";
import { type PartRow, type Requirement } from "./part-words";
import { TaskRow } from "./task-row";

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
  const { changesOn, duties, id: trainingId, loose, part, rules, takesClass, today } = required;
  const waiting = listWaiting(required);
  const said = rows.filter(({ isMissing }) => !isMissing);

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
        {runs &&
          rows
            .filter((row) => row.isMissing && !isInTheWay(row))
            .map((row) => (
              <PartToWrite
                company={company}
                key={row.id}
                part={part}
                row={row}
                trainingId={trainingId}
              />
            ))}
        {runs && card && <UntaughtRows card={card} company={company} required={required} />}
        {runs && card && <ChangeRow card={card} company={company} required={required} />}
        {runs &&
          loose.map((one) => (
            <LooseRow company={company} key={one.title} loose={one} required={required} />
          ))}
        {runs && card && (
          <DutyRows
            card={card}
            change={
              changesOn
                ? { href: getRequirementPath(company, trainingId, "/change"), since: changesOn }
                : undefined
            }
            company={company}
            duties={duties}
            place={rules?.place}
            textIds={rules?.texts ?? []}
            today={toIsoDay(today)}
            trainingId={trainingId}
          />
        )}
        {runs && said.length > 0 && (
          <PartSaid company={company} part={part} rows={said} trainingId={trainingId} />
        )}
      </ListGroup>
    </PageSection>
  );
}
