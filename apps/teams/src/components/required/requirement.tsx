import { Give } from "@/components/give/give";
import { type GiveFrom } from "@/components/give/giving";
import { toIsoDay } from "@/lib/days";
import { readWords } from "@/lib/laws";
import { getRequirementPath } from "@/lib/required-paths";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type OurLesson } from "@zoonk/core/teams/try/our-lessons";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { CalendarIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeCourse } from "./change-course";
import { Coming } from "./coming";
import { CoveredBar } from "./covered";
import { Duties } from "./duties";
import { FillNext } from "./fill-next";
import { LawColumns, LawFacts } from "./law-facts";
import { LawLines } from "./law-lines";
import { MissingPeople } from "./missing-people";
import { NoCourseNote } from "./no-course";
import { PartRows } from "./part-rows";
import { type Requirement, usePartRows } from "./part-words";
import { RecordRow } from "./record-row";
import { Reminder } from "./reminder";
import { WaitingSheets } from "./waiting-sheets";

type Shown = { company: string; required: Requirement };

/** A company's own copy is as long as the company makes it. */
function isTaughtHere({ isOwnCourse, taught }: Requirement): boolean {
  return taught === "here" || isOwnCourse;
}

/** Whoever has something to do, and not only a paper to sign. */
function listOpen({ missing }: Requirement) {
  return missing.filter(({ excused, waitsForSheet }) => !excused && !waitsForSheet);
}

/** The day most of them share is the soonest one that hasn't passed. */
function getNextDay({ missing, today }: Requirement): Date | null {
  const [first] = missing
    .flatMap(({ dueOn, excused }) => (dueOn && !excused ? [new Date(dueOn)] : []))
    .filter((day) => day >= today)
    .toSorted((one, two) => Number(one) - Number(two));

  return first ?? null;
}

/** How many have it. */
function PeopleCovered({ required: { all, done } }: Pick<Shown, "required">) {
  const t = useExtracted();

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
    </div>
  );
}

/** A law for everybody at the company starts with everybody picked. */
function isForEveryone({ who }: LawCard): boolean {
  return who.conditions.every(({ roles }) => !roles);
}

/** What the sheet that gives it starts from, with how often and by when its law wants it. */
export function getGiveFrom({ cardId, dates, id, title }: Requirement): GiveFrom {
  const card = cardId ? findLawCard(cardId) : null;

  return {
    ...(card && {
      law: {
        days: dates?.dueInDays ?? null,
        everyMonths: dates?.everyMonths ?? null,
        everyone: isForEveryone(card),
      },
    }),
    what: { thing: { kind: "training", trainingId: id }, title },
  };
}

/** Whether giving it to somebody is one of the things to do here, now or later. */
export function canGive(required: Requirement): boolean {
  return required.isReady && isTaughtHere(required);
}

function RecordAction({ company, required }: Shown) {
  const t = useExtracted();

  return (
    <EnterLink href={getRequirementPath(company, required.id, "/taught")}>
      {required.taught === "elsewhere"
        ? t({
            description:
              "Row that opens the page where somebody records who took a training outside Zoonk.",
            message: "Record who took it",
          })
        : t({
            description:
              "[navigation-action] Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
            message: "Record a class",
          })}
    </EnterLink>
  );
}

/** The one next step: write to whoever still has it, give it, or say who was in the room. */
function NextStep({ company, required }: Shown) {
  const { id, isGiven, isReady, title, today } = required;
  const open = listOpen(required);

  if (!isReady) {
    return null;
  }

  if (!isTaughtHere(required)) {
    return <RecordAction company={company} required={required} />;
  }

  if (!isGiven) {
    return (
      <Give
        company={company}
        from={getGiveFrom(required)}
        size="xl"
        today={today}
        variant="default"
      />
    );
  }

  return (
    open.length > 0 && (
      <Reminder
        company={company}
        dueOn={getNextDay(required)}
        id={id}
        people={open.map((person) => ({ id: person.id, name: person.name }))}
        title={title}
        today={today}
      />
    )
  );
}

function hasNextStep(required: Requirement): boolean {
  return (
    required.isReady &&
    (!isTaughtHere(required) || !required.isGiven || listOpen(required).length > 0)
  );
}

/** Who's done but for a paper, and who still has it. */
function OpenPeople({ company, required: { id: trainingId, missing, today } }: Shown) {
  const others = missing.filter(({ waitsForSheet }) => !waitsForSheet);

  const waiting = missing.flatMap(({ id, name, waitsForSheet, workId }) =>
    waitsForSheet && workId ? [{ id, name, workId }] : [],
  );

  return (
    <>
      {waiting.length > 0 && (
        <WaitingSheets company={company} people={waiting} trainingId={trainingId} />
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

/** A course the company made and asks for every so often. No law stands behind it. */
function OwnTraining({ company, required }: Shown) {
  return (
    <>
      {required.isGiven && <PeopleCovered required={required} />}
      <RecordRow href={getRequirementPath(company, required.id, "/taught")} />
      <OpenPeople company={company} required={required} />
      {hasNextStep(required) && (
        <BottomBar>
          <BottomBarActions>
            <NextStep company={company} required={required} />
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}

type OfLaw = Shown & { card: LawCard; runs: boolean };

/** What only the company can say, for whoever runs training. */
function CompanyPart({ card, company, required: { id, part }, runs }: OfLaw) {
  const rows = usePartRows(card, part);

  return (
    runs &&
    rows.length > 0 && <PartRows company={company} part={part} rows={rows} trainingId={id} />
  );
}

/** The page's main action: fill in what's missing, and once nothing is, the next step with its people. */
function MainAction({ card, company, required, runs }: OfLaw) {
  const { id, isReady, part } = required;
  const rows = usePartRows(card, part);
  const fills = runs && !isReady;

  return (
    (fills || hasNextStep(required)) && (
      <BottomBar>
        <BottomBarActions>
          {fills ? (
            <FillNext company={company} part={part} rows={rows} trainingId={id} />
          ) : (
            <NextStep company={company} required={required} />
          )}
        </BottomBarActions>
      </BottomBar>
    )
  );
}

/** What the law asks people to learn, with what somebody may do about each part of it. */
function Learned({
  card,
  company,
  lessons,
  required,
  runs,
}: OfLaw & { lessons: readonly OurLesson[] | null }) {
  const { askIds, id, isOwnCourse, isReady, taught, untaughtIds } = required;
  const isHere = isTaughtHere(required);
  const canChange = runs && isHere && isReady;

  return (
    <>
      <LawLines
        action={
          canChange && <ChangeCourse company={company} isOwnCourse={isOwnCourse} trainingId={id} />
        }
        askIds={askIds}
        card={card}
        company={company}
        isTaughtHere={isHere}
        lessons={lessons}
        recordFor={isReady && isHere ? id : undefined}
        untaughtIds={isOwnCourse ? untaughtIds : undefined}
      />
      {!isHere && <NoCourseNote card={card} taught={taught} />}
    </>
  );
}

/**
 * One thing a law makes a company's people do. What it still needs from the company comes first, then who has it, what
 * the company itself has to do, and what the law asks people to learn.
 */
function LawTraining({ lessons, ...given }: OfLaw & { lessons: readonly OurLesson[] | null }) {
  const { card, company, required, runs } = given;
  const { dates, duties, id, isGiven, isReady, keepYears, part, today } = required;

  return (
    <>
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
        {!isReady && <CompanyPart {...given} />}
        {runs && <LawChange card={card} company={company} required={required} />}
        {runs && <Coming card={card} />}
        {isGiven && <PeopleCovered required={required} />}
        {/* What the company itself does isn't for whoever leads a team. */}
        {runs && (
          <Duties
            card={card}
            company={company}
            duties={duties}
            today={toIsoDay(today)}
            trainingId={id}
          />
        )}
        <OpenPeople company={company} required={required} />
        <Learned lessons={lessons} {...given} />
        {isReady && <CompanyPart {...given} />}
      </LawColumns>
      <MainAction {...given} />
    </>
  );
}

/** One thing a law or the company makes its people do, for whoever runs training or leads some of them. */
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
  const card = required.cardId ? findLawCard(required.cardId) : null;

  return card ? (
    <LawTraining card={card} company={company} lessons={lessons} required={required} runs={runs} />
  ) : (
    <OwnTraining company={company} required={required} />
  );
}
