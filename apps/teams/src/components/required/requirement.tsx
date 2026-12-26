import { Give } from "@/components/give/give";
import { type GiveFrom, type NamedThing } from "@/components/give/giving";
import { LawLeavesOut } from "@/components/laws/law-leaves-out";
import { readWords } from "@/lib/read-words";
import { getRequirementPath } from "@/lib/required-paths";
import { readCardIn } from "@zoonk/core/requirements/card-in";
import { asksStateFor } from "@zoonk/core/requirements/law-views";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { findWhoseDay } from "@zoonk/core/teams/results/_utils/whose-day";
import { type OurLesson } from "@zoonk/core/teams/try/our-lessons";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { ChangeCourse } from "./change-course";
import { Coming } from "./coming";
import { PeopleCovered } from "./covered";
import { Duties } from "./duties";
import { FillNext } from "./fill-next";
import { GiveLaw } from "./give-law";
import { LawChangeRow } from "./law-change-row";
import { LawColumns, LawFacts } from "./law-facts";
import { LawLines } from "./law-lines";
import { AskState } from "./law-picks";
import { LawSchedule } from "./law-schedule";
import { LooseRecords } from "./loose-records";
import { MissingPeople } from "./missing-people";
import { NoCourseNote } from "./no-course";
import { NotForHere } from "./not-for-here";
import { PartRows } from "./part-rows";
import { type PartRow, type Requirement, usePartRows } from "./part-words";
import { RecordRow } from "./record-row";
import { Reminder } from "./reminder";
import { WaitingSheets } from "./waiting-sheets";

type Shown = { company: string; required: Requirement };

/** A company's own copy is as long as the company makes it. */
function isTaughtHere({ isOwnCourse, taught }: Requirement): boolean {
  return taught === "here" || isOwnCourse;
}

function listOpen({ missing }: Requirement) {
  return missing.filter(({ excused, left }) => !excused && left !== "sheet");
}

const NOTHING_MISSING: readonly PartRow[] = [];

function toNamedThing({ id, lawGiving: law, title }: Requirement): NamedThing {
  return { law, thing: { kind: "training", trainingId: id }, title };
}

export function getGiveFrom(required: Requirement): GiveFrom {
  return { what: toNamedThing(required) };
}

export function canGive(required: Requirement): boolean {
  return required.isReady && isTaughtHere(required);
}

function RecordAction({ company, required }: Shown) {
  const t = useExtracted();

  return (
    <EnterLink href={getRequirementPath(company, required.id, "/taught")}>
      {required.taught === "inPerson"
        ? t({
            description:
              "[navigation-action] Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
            message: "Record a class",
          })
        : t({
            description:
              "Row that opens the page where somebody records who took a training outside Zoonk.",
            message: "Record who took it",
          })}
    </EnterLink>
  );
}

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
    return <Give company={company} from={getGiveFrom(required)} isMain today={today} />;
  }

  const { dueOn, people } = findWhoseDay(
    open.map((person) => ({ ...person, dueOn: person.dueOn ? new Date(person.dueOn) : null })),
    today,
  );

  return (
    people.length > 0 && (
      <Reminder
        company={company}
        dueOn={dueOn}
        id={id}
        isMain
        people={people.map((person) => ({ id: person.id, name: person.name }))}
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

function OpenPeople({ company, required: { id: trainingId, missing, today } }: Shown) {
  const others = missing.filter(({ left }) => left !== "sheet");

  const waiting = missing.flatMap(({ id, left, name, workId }) =>
    left === "sheet" && workId ? [{ id, name, workId }] : [],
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

function OwnTraining({ company, required }: Shown) {
  return (
    <>
      {required.isGiven && <PeopleCovered all={required.all} done={required.done} />}
      {required.takesClass && (
        <RecordRow href={getRequirementPath(company, required.id, "/taught")} />
      )}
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

function CompanyPart({ card, company, required, runs }: OfLaw) {
  const { id, part } = required;
  const rows = usePartRows(card, required);

  return (
    runs &&
    rows.length > 0 && <PartRows company={company} part={part} rows={rows} trainingId={id} />
  );
}

function MainAction({ card, company, required, runs }: OfLaw) {
  const { id, isGiven, isReady, part, today } = required;
  const rows = usePartRows(card, required);
  const fills = runs && !isReady;

  if (isTaughtHere(required) && !isGiven && (runs || isReady)) {
    return (
      <BottomBar>
        <BottomBarActions>
          <GiveLaw
            company={company}
            part={part}
            rows={isReady ? NOTHING_MISSING : rows}
            today={today}
            trainingId={id}
            what={toNamedThing(required)}
          />
        </BottomBarActions>
      </BottomBar>
    );
  }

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

function Learned({
  card,
  company,
  lessons,
  required,
  runs,
}: OfLaw & { lessons: readonly OurLesson[] | null }) {
  const { askIds, id, isOwnCourse, isReady, takesClass, taught, untaughtIds } = required;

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
        place={required.rules?.place}
        recordFor={takesClass && isHere ? id : undefined}
        untaughtIds={isOwnCourse ? untaughtIds : undefined}
      />
      {!isHere && <NoCourseNote taught={taught} />}
    </>
  );
}

function Schedule({ card: { schedules }, company, required, runs }: OfLaw) {
  const locale = useAppLocale();

  return (
    runs &&
    schedules && (
      <LawSchedule
        company={company}
        picked={required.lawSchedule}
        schedules={schedules.map(({ id, words }) => ({ id, words: readWords(words, locale) }))}
        trainingId={required.id}
      />
    )
  );
}

function LawTraining({ lessons, ...ofLaw }: OfLaw & { lessons: readonly OurLesson[] | null }) {
  const { company, required, runs } = ofLaw;
  // Once they said which one is theirs, its lines are the only ones here, and its name on each would say nothing.
  const card = {
    ...(required.rules ? readCardIn(ofLaw.card, required.rules.place) : ofLaw.card),
    ...(required.lawSchedule && { schedules: undefined }),
  };

  const given = { ...ofLaw, card };
  const { duties, id, isGiven, isReady, notForHere, part, rules, today } = required;

  return (
    <>
      <LawColumns
        aside={
          <LawFacts
            answerers={[part.answerer, part.otherAnswerer].flatMap((person) => person?.name ?? [])}
            card={card}
            rules={rules}
          >
            <LawLeavesOut card={card} textIds={rules?.texts ?? []} />
          </LawFacts>
        }
      >
        {/* One it added for people of its own in another state is right beside the one for here. */}
        {notForHere && !notForHere.right?.trainingId && (
          <NotForHere company={company} notForHere={notForHere} />
        )}
        {runs && rules && asksStateFor(card, rules.place) && (
          <AskState company={company} country={rules.place.country} isElsewhere={false} />
        )}
        <Schedule {...ofLaw} />
        {!isReady && <CompanyPart {...given} />}
        <LooseRecords company={company} required={required} />
        {runs && <LawChangeRow card={card} company={company} required={required} />}
        {runs && <Coming card={card} />}
        {isGiven && <PeopleCovered all={required.all} done={required.done} />}
        {/* What the company itself does isn't for whoever leads a team. */}
        {runs && (
          <Duties
            card={card}
            company={company}
            duties={duties}
            place={rules?.place}
            textIds={rules?.texts ?? []}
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
