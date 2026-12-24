import { Give } from "@/components/give/give";
import { readWords } from "@/lib/laws";
import { getRequirementPath } from "@/lib/required-paths";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type OurLesson } from "@zoonk/core/teams/try/our-lessons";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { CalendarIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeCourse } from "./change-course";
import { Coming } from "./coming";
import { CoveredBar } from "./covered";
import { LawColumns, LawFacts } from "./law-facts";
import { LawLessons } from "./law-lessons";
import { LawLines } from "./law-lines";
import { MissingPeople } from "./missing-people";
import { NoCourseNote } from "./no-course";
import { PartRows } from "./part-rows";
import { type Requirement, usePartRows } from "./part-words";
import { RecordRow } from "./record-row";
import { Reminder } from "./reminder";
import { WaitingSheets } from "./waiting-sheets";

type Shown = { company: string; required: Requirement };

/** The day most of them share is the soonest one that hasn't passed. */
function getNextDay({ missing, today }: Requirement): Date | null {
  const [first] = missing
    .flatMap(({ dueOn, excused }) => (dueOn && !excused ? [new Date(dueOn)] : []))
    .filter((day) => day >= today)
    .toSorted((one, two) => Number(one) - Number(two));

  return first ?? null;
}

/** How many have it, and the message for whoever doesn't. */
function PeopleCovered({ company, required }: Shown) {
  const t = useExtracted();
  const { all, done, id, missing, title, today } = required;
  const waiting = missing.filter(({ excused, waitsForSheet }) => !excused && !waitsForSheet);

  return (
    <div className="flex flex-col gap-4">
      <BigQuantity>
        {t({
          description: "A big number: how many of the people who have to take a training took it.",
          message: "{done, number} of {all, plural, one {# person} other {# people}}",
          values: { all, done },
        })}
      </BigQuantity>
      <CoveredBar all={all} done={done} />
      {waiting.length > 0 && (
        <Reminder
          company={company}
          thing={{
            dueOn: getNextDay(required),
            id,
            kind: "training",
            minutes: null,
            people: waiting.map((person) => ({ id: person.id, name: person.name })),
            title,
          }}
          today={today}
        />
      )}
    </div>
  );
}

/** A law for everybody at the company starts with everybody picked. */
function isForEveryone({ who }: LawCard): boolean {
  return who.conditions.every(({ roles }) => !roles);
}

function GiveIt({ company, required }: Shown) {
  const { cardId, dates, id, title, today } = required;
  const card = cardId ? findLawCard(cardId) : null;

  return (
    <Give
      company={company}
      from={{
        ...(card && {
          law: {
            days: dates?.dueInDays ?? null,
            everyMonths: dates?.everyMonths ?? null,
            everyone: isForEveryone(card),
          },
        }),
        what: { thing: { kind: "training", trainingId: id }, title },
      }}
      today={today}
      variant={required.isGiven ? "outline" : "default"}
    />
  );
}

function LawPart({ card, company, required }: Shown & { card: LawCard }) {
  const { id, part } = required;
  const rows = usePartRows(card, part);

  return rows.length > 0 && <PartRows company={company} part={part} rows={rows} trainingId={id} />;
}

/** Who has it, and what whoever leads them does next. */
function PeoplePart({ card, company, required }: Shown & { card: LawCard | null }) {
  const { isGiven, isReady, missing, today } = required;
  // A company's own copy is as long as the company makes it.
  const isTaughtHere = required.taught === "here" || required.isOwnCourse;
  const hasRoom = !card || !isTaughtHere || card.asks.some(({ by }) => by === "person");
  const others = missing.filter(({ waitsForSheet }) => !waitsForSheet);

  const waiting = missing.flatMap(({ id, name, waitsForSheet, workId }) =>
    waitsForSheet && workId ? [{ id, name, workId }] : [],
  );

  return (
    <>
      {isGiven && <PeopleCovered company={company} required={required} />}
      {isReady && isTaughtHere && (
        <div>
          <GiveIt company={company} required={required} />
        </div>
      )}
      {isReady && hasRoom && (
        <RecordRow
          href={getRequirementPath(company, required.id, "/taught")}
          isElsewhere={required.taught === "elsewhere"}
        />
      )}
      {waiting.length > 0 && (
        <WaitingSheets company={company} people={waiting} trainingId={required.id} />
      )}
      {others.length > 0 && <MissingPeople company={company} people={others} today={today} />}
    </>
  );
}

/** What its law says from a day, while that's new, which opens what to do about it. */
function LawChange({ card, company, required: { changesOn, id } }: Shown & { card: LawCard }) {
  const locale = useAppLocale();
  const change = changesOn && card.changes?.find(({ since }) => since === changesOn);

  return (
    change && (
      <ListGroup>
        <ListRowLink href={getRequirementPath(company, id, "/change")}>
          <ListRowIcon>
            <CalendarIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{readWords(change.words, locale)}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    )
  );
}

/**
 * One thing a law or the company makes its people do. What it still needs comes first, then who has it, and what
 * the law asks beside the lesson that covers it.
 */
export function RequirementView({
  company,
  lessons,
  required,
  runs,
}: Shown & {
  /** Ours, for a law's course they take as we wrote it. */
  lessons: readonly OurLesson[] | null;
  runs: boolean;
}) {
  const { askIds, cardId, dates, isReady, keepYears, part } = required;
  const card = cardId ? findLawCard(cardId) : null;
  const people = <PeoplePart card={card} company={company} required={required} />;

  if (!card) {
    return people;
  }

  const said = runs && <LawPart card={card} company={company} required={required} />;

  const isTaughtHere = required.taught === "here" || required.isOwnCourse;

  return (
    <LawColumns
      aside={
        <LawFacts
          answerers={[part.answerer, part.otherAnswerer].flatMap((person) => person?.name ?? [])}
          card={card}
          everyMonths={dates?.everyMonths ?? null}
          isCompanysChoice={dates?.isCompanysChoice}
          keepYears={keepYears}
        />
      }
    >
      {runs && <LawChange card={card} company={company} required={required} />}
      {runs && <Coming card={card} />}
      {people}
      {!isReady && said}
      <LawLines
        action={
          runs &&
          isTaughtHere &&
          isReady && (
            <ChangeCourse
              company={company}
              isOwnCourse={required.isOwnCourse}
              trainingId={required.id}
            />
          )
        }
        // What the company itself does isn't for whoever leads a team.
        asks={card.asks.filter(({ by, id }) => askIds.includes(id) && (runs || by !== "company"))}
        card={card}
        hasPolicy={part.policy !== null}
        isTaughtHere={isTaughtHere}
        own={required.isOwnCourse ? { untaughtIds: required.untaughtIds } : undefined}
        readsAt={lessons ? company : undefined}
      />
      {lessons && <LawLessons cardId={card.id} company={company} lessons={lessons} />}
      {!isTaughtHere && <NoCourseNote card={card} taught={required.taught} />}
      {isReady && said}
    </LawColumns>
  );
}
