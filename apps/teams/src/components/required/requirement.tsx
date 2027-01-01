import { type WritingCost } from "@/components/courses/writing-price";
import { Give } from "@/components/give/give";
import { type GiveFrom, type NamedThing } from "@/components/give/giving";
import { useDueValues } from "@/components/given/day";
import { HeadCount, HeadLine, ThingHead } from "@/components/look/thing-head";
import { SIDE_COLUMN_CLASS } from "@/components/side-column";
import { getRequirementPath } from "@/lib/required-paths";
import { readCardIn } from "@zoonk/core/requirements/card-in";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type OurCourse } from "@zoonk/core/teams/required/read-our-course";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PresentationIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { findObstacle } from "./find-obstacle";
import { GiveLaw } from "./give-law";
import { hasPart, listWaiting } from "./has-part";
import { LawCourse } from "./law-course";
import { LawFour } from "./law-four";
import { NoCourseNote, useNoCourseLabel } from "./no-course";
import { ObstacleCard } from "./obstacle";
import { type PartRow, type Requirement, toFacts, usePartRows } from "./part-words";
import { Reminder } from "./reminder";
import { MOST_FACES, type ShownPeople, TrainingPeople, getEverybodyPath } from "./training-people";
import { YourPart } from "./your-part";

type Shown = { company: string; required: Requirement; runs: boolean };

/** A company's own copy is as long as the company makes it. */
export function isTaughtHere({ isOwnCourse, taught }: Requirement): boolean {
  return taught === "here" || isOwnCourse;
}

function toNamedThing({ id, lawGiving: law, title }: Requirement): NamedThing {
  return { law, thing: { kind: "training", trainingId: id }, title };
}

export function getGiveFrom(required: Requirement): GiveFrom {
  return { what: toNamedThing(required) };
}

/** Somebody else teaches it, so what's done here is to keep who took it. */
function isRecorded(required: Requirement): boolean {
  return !isTaughtHere(required) || required.isInPerson;
}

export function canGive(required: Requirement): boolean {
  return required.isReady && isTaughtHere(required);
}

function HeadState({ isOnItsWay, required }: { isOnItsWay: boolean; required: Requirement }) {
  const t = useExtracted();
  const noCourse = useNoCourseLabel();
  const { isInPerson, isOwnCourse, taught } = required;

  if (isInPerson || (taught === "inPerson" && !isOwnCourse)) {
    return (
      <HeadLine>
        <PresentationIcon aria-hidden="true" />
        {noCourse("inPerson")}
      </HeadLine>
    );
  }

  if (isOnItsWay) {
    return (
      <HeadLine>
        {t({
          description: "Under a course the company gave to people before all of it was written.",
          message: "People get it once it’s ready",
        })}
      </HeadLine>
    );
  }

  return isTaughtHere(required) ? (
    <HeadLine>
      {t({
        description: "Under a course the company set up and gave to nobody.",
        message: "Not given yet",
      })}
    </HeadLine>
  ) : (
    <NoCourseNote taught={taught} />
  );
}

/** Its picture, its name, and how many have it by which day. */
function RequirementHead({
  color,
  company,
  isOnItsWay,
  required,
}: Omit<Shown, "runs"> & {
  color: string | null;
  /** It was given, and nobody has it before all of it is written. */
  isOnItsWay: boolean;
}) {
  const toDue = useDueValues(required.today);
  const { all, cardId, covered, done, id, missing, picture, remind, title } = required;
  const people = covered.length + missing.length;

  return (
    <ThingHead ground={cardId ? "neutral" : { company: color }} picture={picture} title={title}>
      {all > 0 ? (
        <HeadCount
          by={remind.dueOn ? toDue(new Date(remind.dueOn)) : undefined}
          done={done}
          open={
            people > MOST_FACES
              ? { href: getEverybodyPath({ company, trainingId: id }) }
              : undefined
          }
          total={all}
        />
      ) : (
        <HeadState isOnItsWay={isOnItsWay} required={required} />
      )}
    </ThingHead>
  );
}

function RecordLink({ company, isMain, required }: Shown & { isMain: boolean }) {
  const t = useExtracted();
  const href = getRequirementPath(company, required.id, "/taught");

  const words =
    required.taught === "inPerson" || required.isInPerson
      ? t({
          description:
            "Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
          message: "Record a class",
        })
      : t({
          description:
            "Row that opens the page where somebody records who took a training outside Zoonk.",
          message: "Record who took it",
        });

  return isMain ? (
    <EnterLink href={href}>{words}</EnterLink>
  ) : (
    <LearnLink className={buttonVariants({ size: "xl", variant: "outline" })} href={href}>
      {words}
    </LearnLink>
  );
}

/** One press for where it stands. It's filled only once nothing above it waits for somebody. */
function MainAction({
  card,
  isMain,
  rows,
  ...shown
}: Shown & { card: LawCard | null; isMain: boolean; rows: readonly PartRow[] }) {
  const { company, required, runs } = shown;
  const { id, isGiven, isReady, part, remind, title, today } = required;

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

  const { length: count } = remind.people;

  return (
    isReady &&
    count > 0 && (
      <Reminder
        company={company}
        count={count}
        dueOn={remind.dueOn ? new Date(remind.dueOn) : null}
        id={id}
        isMain={isMain}
        people={count <= MOST_FACES ? remind.people : null}
        title={title}
        today={today}
      />
    )
  );
}

export function RequirementView({
  color,
  cost,
  ours,
  shown,
  ...given
}: Shown & {
  color: string | null;
  /** What writing costs, only while something isn't in a language some of them read. */
  cost: WritingCost | null;
  /** Our course on its law, once it's given. */
  ours: OurCourse | null;
  /** Which of its people, where they're too many for one page. */
  shown: ShownPeople;
}) {
  const { company, required, runs } = given;
  const t = useExtracted();
  const { rules } = required;
  const locale = useAppLocale();
  const found = required.cardId ? findLawCard(required.cardId) : null;
  const card = found && rules ? readCardIn(found, rules.place) : found;
  const rows = usePartRows(card, required);
  const obstacle = runs ? findObstacle({ card, locale, required, rows }) : null;
  const recordsHere = !isRecorded(required);
  // It's whole a moment before whoever waited has it, and the page goes on until they do.
  const unwritten =
    ours && (ours.course !== "written" || (ours.isGoing && required.all === 0)) ? ours : null;

  const isWaiting = obstacle?.kind === "language" && obstacle.reader.state === "onItsWay";

  const main = (
    <div className="flex min-w-0 flex-col gap-7">
      <RequirementHead
        color={color}
        company={company}
        isOnItsWay={unwritten !== null}
        required={required}
      />
      {obstacle && (
        <ObstacleCard
          company={company}
          cost={cost}
          obstacle={obstacle}
          required={{ id: required.id, part: required.part }}
        />
      )}
      {unwritten && (
        <LawCourse
          company={company}
          course={unwritten}
          mayTryAgain={runs}
          trainingId={required.id}
        />
      )}
      {ours?.isGoing && (
        <>
          <p className="sr-only" role="status">
            {t("Getting ready…")}
          </p>
          <RefreshUntilReady again={t("Check again")} />
        </>
      )}
      <TrainingPeople shown={shown} {...given} />
      {hasPart(required, { recordsHere, rows, runs }) && (
        <YourPart
          card={card}
          company={company}
          recordsHere={recordsHere}
          required={toFacts(required)}
          rows={rows}
          runs={runs}
          waiting={listWaiting(required)}
        />
      )}
    </div>
  );

  return (
    <>
      {card && rules ? (
        <div className={SIDE_COLUMN_CLASS}>
          {main}
          <LawFour card={card} company={company} rules={rules} runs={runs} />
        </div>
      ) : (
        main
      )}
      <BottomBar>
        <BottomBarActions>
          <MainAction card={card} isMain={!obstacle || isWaiting} rows={rows} {...given} />
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
