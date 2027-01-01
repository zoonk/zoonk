import { type WritingCost } from "@/components/courses/writing-price";
import { Give } from "@/components/give/give";
import { type GiveFrom, type NamedThing } from "@/components/give/giving";
import { useDueValues } from "@/components/given/day";
import { HeadCount, HeadLine, ThingHead } from "@/components/look/thing-head";
import { SIDE_COLUMN_CLASS } from "@/components/side-column";
import { getRequirementPath } from "@/lib/required-paths";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findEverybodysDay } from "@zoonk/core/teams/results/_utils/whose-day";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PresentationIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { GiveLaw } from "./give-law";
import { LawCover } from "./law-cover";
import { LawFour } from "./law-four";
import { useNoCourseLabel } from "./no-course";
import { ObstacleCard } from "./obstacle";
import { type PartRow, type Requirement, toFacts } from "./part-words";
import { Reminder } from "./reminder";
import { MOST_FACES, type ShownPeople, TrainingPeople, getEverybodyPath } from "./training-people";
import { useRecordWords } from "./use-record-words";
import { canRemind, isRecorded, isTaughtHere, toReminder, useWhatsNext } from "./whats-next";
import { YourPart } from "./your-part";

type Shown = { company: string; required: Requirement; runs: boolean };

/** It was given, and nobody has it: its course is being written, or is whole and about to reach them. */
function isOnItsWay({ all, isGiven, ours }: Requirement): boolean {
  return isGiven && ours !== null && (ours.course !== "written" || (ours.isGoing && all === 0));
}

function toNamedThing({ id, lawGiving: law, title }: Requirement): NamedThing {
  return { law, thing: { kind: "training", trainingId: id }, title };
}

export function getGiveFrom(required: Requirement): GiveFrom {
  return { what: toNamedThing(required) };
}

export function canGive(required: Requirement): boolean {
  return required.isReady && isTaughtHere(required);
}

function HeadState({ required }: { required: Requirement }) {
  const t = useExtracted();
  const noCourse = useNoCourseLabel();
  const { isInPerson, isOwnCourse, taught } = required;
  const taughtBy = isInPerson ? "inPerson" : taught;

  if (isOnItsWay(required)) {
    return (
      <HeadLine>
        {t({
          description: "Under a course the company gave to people before all of it was written.",
          message: "People get it once it’s ready",
        })}
      </HeadLine>
    );
  }

  return (
    <HeadLine>
      {taughtBy === "inPerson" && <PresentationIcon aria-hidden="true" />}
      {(!isOwnCourse || isInPerson ? noCourse(taughtBy) : null) ??
        t({
          description: "Under a course the company set up and gave to nobody.",
          message: "Not given yet",
        })}
    </HeadLine>
  );
}

/** Its picture, its name, and how many have it by which day. */
function RequirementHead({
  color,
  company,
  required,
}: Omit<Shown, "runs"> & { color: string | null }) {
  const toDue = useDueValues(required.today);
  const { all, cardId, covered, done, id, missing, picture, title, today } = required;
  const people = covered.length + missing.length;

  const day = findEverybodysDay(
    missing.flatMap(({ dueOn, excused }) =>
      excused ? [] : [{ dueOn: dueOn ? new Date(dueOn) : null }],
    ),
    today,
  );

  return (
    <ThingHead ground={cardId ? "neutral" : { company: color }} picture={picture} title={title}>
      {all > 0 ? (
        <HeadCount
          by={day ? toDue(day) : undefined}
          done={done}
          open={
            people > MOST_FACES
              ? { href: getEverybodyPath({ company, trainingId: id }) }
              : undefined
          }
          total={all}
        />
      ) : (
        <HeadState required={required} />
      )}
    </ThingHead>
  );
}

function RecordLink({
  company,
  isMain,
  required,
  size,
}: Omit<Shown, "runs"> & {
  isMain: boolean;
  /** Left out in a bottom bar, which decides it. */
  size?: "lg";
}) {
  const recordWords = useRecordWords();
  const href = getRequirementPath(company, required.id, "/taught");

  const words = recordWords({ isInPerson: required.taught === "inPerson" || required.isInPerson });

  return isMain ? (
    <EnterLink href={href} size={size}>
      {words}
    </EnterLink>
  ) : (
    <LearnLink className={buttonVariants({ size: size ?? "xl", variant: "outline" })} href={href}>
      {words}
    </LearnLink>
  );
}

/**
 * One press for where it stands. It's filled only once nothing above it waits for somebody, and a reminder isn't there
 * before that: it would leave out whoever is stuck (`RequirementMenu` has it meanwhile).
 */
function toMainAction({
  card,
  isClear,
  isMain,
  rows,
  ...shown
}: Shown & { card: LawCard | null; isClear: boolean; isMain: boolean; rows: readonly PartRow[] }) {
  const { company, required, runs } = shown;
  const { id, isGiven, isReady, part, today } = required;

  if (isRecorded(required)) {
    return isReady && <RecordLink isMain={isMain} {...shown} />;
  }

  if (!isGiven) {
    if (card && (runs || isReady)) {
      return (
        <GiveLaw
          company={company}
          isMain={isMain}
          part={part}
          rows={isReady ? [] : rows}
          today={today}
          trainingId={id}
          what={toNamedThing(required)}
        />
      );
    }

    return (
      isReady && (
        <Give company={company} from={getGiveFrom(required)} isMain opensByAddress today={today} />
      )
    );
  }

  return (
    isClear && canRemind(required) && <Reminder isMain {...toReminder({ company, required })} />
  );
}

export function RequirementView({
  children,
  color,
  cost,
  shown,
  ...given
}: Shown & {
  /** What people learn in it. */
  children?: React.ReactNode;
  color: string | null;
  /** What writing costs, only while something isn't in a language some of them read. */
  cost: WritingCost | null;
  /** Which of its people, where they're too many for one page. */
  shown: ShownPeople;
}) {
  const { company, required, runs } = given;
  const { ours, rules } = required;
  const { card, isClear, obstacle, rows, tasks } = useWhatsNext({ required, runs });
  const recordsHere = !isRecorded(required);
  const isComing = isOnItsWay(required);
  const isWaiting = obstacle?.kind === "language" && obstacle.reader.state === "onItsWay";

  // The amber card over it has the filled button, while there's one.
  const isMain = isClear || isWaiting;

  const toSettle = (
    <div className="flex flex-col gap-4 empty:hidden">
      {obstacle && (
        <ObstacleCard
          company={company}
          cost={cost}
          obstacle={obstacle}
          required={{ id: required.id, part: required.part }}
        />
      )}
      {!isComing && (
        <YourPart
          card={card}
          company={company}
          required={toFacts(required)}
          tasks={tasks}
          waits={obstacle !== null}
        />
      )}
    </div>
  );

  // Nobody has a record of it yet, so there's only the law and the press that keeps the first.
  if (card && rules && required.all === 0 && required.isReady && !recordsHere) {
    return (
      <LawCover
        action={<RecordLink company={company} isMain={isMain} required={required} size="lg" />}
        askIds={required.askIds}
        card={card}
        picture={required.picture}
        rules={rules}
        taught={required.taught}
        title={required.title}
      >
        {toSettle}
      </LawCover>
    );
  }

  const action = !isComing && toMainAction({ card, isClear, isMain, rows, ...given });

  const main = (
    <div className="flex min-w-0 flex-col gap-7">
      <RequirementHead color={color} company={company} required={required} />
      {toSettle}
      <TrainingPeople shown={shown} {...given} />
      {children}
    </div>
  );

  return (
    <>
      {card && rules ? (
        <div className={SIDE_COLUMN_CLASS}>
          {main}
          <LawFour askIds={required.askIds} card={card} course={ours} rules={rules} />
        </div>
      ) : (
        main
      )}
      {action && (
        <BottomBar>
          <BottomBarActions>{action}</BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
