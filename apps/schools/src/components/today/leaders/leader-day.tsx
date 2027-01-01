"use client";

import { getAbsencePath, getAbsencesPath } from "@/lib/absence-paths";
import { getRoundPath } from "@/lib/rounds/round-paths";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { type seeTestsLeft } from "@zoonk/core/schools/rounds/see-tests-left";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { FaceStack, PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { AwayCover, MissingCovers } from "../../absences/missing-covers";
import { getKindPicture } from "../../look/kind-stickers";
import { SchoolCover } from "../../look/school-cover";
import { WaitingCards, type WaitingThing } from "../../look/waiting-cards";
import { useClassesDone } from "../../rounds/use-classes-done";
import { type MyStep } from "../my-steps";
import { useNow } from "../use-now";
import { type PrivateCount } from "../use-private-counts";
import { type WaitingSchool } from "../use-waiting-lines";
import { WAITING_PATH } from "../waiting-path";
import { ClassCircles } from "./class-circles";
import { type LeaderThing } from "./draw-thing";
import { useLeaderThings } from "./use-leader-things";
import { type FamilyRequest } from "./use-request-words";

export type LeaderFacts = {
  /** Children of the school that's open nobody has heard from, the most urgent first. */
  away: { absences: readonly WaitingAbsence[]; timeZone: string; today: string } | null;
  counts: Promise<PrivateCount[]> | null;
  day: SchoolDay | null;
  requests: readonly FamilyRequest[];
  schoolId: string;
  schools: readonly WaitingSchool[];
  /** What the weekly talk left with this person. */
  steps: readonly MyStep[];
  tests: z.output<typeof seeTestsLeft.output>["tests"];
};

/** Everything that waits, tests under way and their own steps included, in the order it's asked for. */
export function useAllThings({
  counts,
  now,
  requests,
  schoolId,
  schools,
  steps,
  tests,
}: Omit<LeaderFacts, "away" | "day"> & { now: number }): {
  /** Children away and whoever asked for this person come before a child's name is read on a card. */
  own: LeaderThing[];
  quiet: WaitingThing[];
} {
  const sayDone = useClassesDone();
  const own = useLeaderThings({ counts, now, requests, schoolId, schools });

  return {
    own,
    quiet: [
      ...steps.map(({ name, personId, step }) => ({
        art: <PersonFace isNamed person={{ id: personId, name }} size="88cqw" />,
        key: `${personId}:${step}`,
        line: name,
        open: { href: `${WAITING_PATH}#steps` },
        title: step,
      })),
      ...tests.map(({ done, of, roundId, title }) => ({
        key: roundId,
        line: sayDone({ done, of }),
        open: { href: getRoundPath(roundId) },
        picture: getKindPicture("test"),
        title,
      })),
    ],
  };
}

/** With nobody to look for and nothing to do, a good day says so and asks for nothing. */
function CalmCover({ day, hasFamilies }: { day: SchoolDay | null; hasFamilies: boolean }) {
  const t = useExtracted();
  const came = day && day.day === day.today ? day.came : null;
  const isComplete = day?.classes.every((one) => one.came !== null) ?? false;
  const isClosed = day !== null && day.day !== day.today;

  const line =
    came &&
    t({
      description: "How many students are at school today and how many aren't.",
      message: "{here, number} here, {away, number} away",
      values: { away: came.of - came.here, here: came.here },
    });

  const accounted = isComplete
    ? t({
        description: "Over the day of a school when every child who's away was explained.",
        message: "Everybody’s accounted for",
      })
    : t({
        description:
          "Over the day of a school when every child who's away was explained, while some class has taken no attendance.",
        message: "Everybody’s accounted for so far",
      });

  const quiet = isClosed
    ? t({ description: "Over a day when no class meets.", message: "No classes today" })
    : t("Nothing waiting for you");

  return (
    <SchoolCover
      line={line}
      picture={getKindPicture("nothing")}
      title={hasFamilies && came ? accounted : quiet}
    />
  );
}

/** The first thing that waits, when no child does. */
function ThingCover({ thing }: { thing: LeaderThing }) {
  const { action, art, href, isNeeded, line, picture, title } = thing;

  return (
    <SchoolCover
      actions={
        <EnterLink href={href} size="lg">
          {action}
        </EnterLink>
      }
      {...(art ? { art } : { picture: picture ?? null })}
      ground={isNeeded ? "needed" : "next"}
      line={line}
      title={title}
    />
  );
}

/** While a child is missing, all the rest is one line: it can wait, and it says that it's there. */
function RestRow({ count }: { count: number }) {
  const t = useExtracted();

  return (
    count > 0 && (
      <ListGroup>
        <PictureRow
          open={{ href: WAITING_PATH }}
          picture={getKindPicture("notice")}
          title={t({
            description: "What else waits for somebody, while a child is missing.",
            message: "{count, plural, one {# more thing} other {# more things}}",
            values: { count },
          })}
        />
      </ListGroup>
    )
  );
}

/** The children who aren't on the cover: the only one by name, and several as one card. */
function useAlsoAway() {
  const t = useExtracted();

  return ({
    isMore,
    left,
    schoolId,
  }: {
    /** One of them is on the cover. */
    isMore: boolean;
    left: readonly WaitingAbsence[];
    schoolId: string;
  }): WaitingThing[] => {
    const [first, ...others] = left;

    if (!first) {
      return [];
    }

    if (others.length === 0) {
      return [
        {
          art: (
            <PersonFace isNamed person={{ id: first.personId, name: first.name }} size="88cqw" />
          ),
          key: "also-away",
          line: first.className,
          open: { href: getAbsencePath({ absenceId: first.absenceId, schoolId }) },
          title: t({
            description: "A child isn't at school and nobody said why.",
            message: "Where is {name}?",
            values: { name: first.firstName },
          }),
        },
      ];
    }

    return [
      {
        art: (
          <FaceStack
            isNamed
            people={left.map(({ name, personId }) => ({ id: personId, name }))}
            size="40cqw"
          />
        ),
        key: "also-away",
        open: { href: getAbsencesPath(schoolId) },
        title: isMore
          ? t({
              description:
                "Children who aren't at school, whom nobody explained yet, besides the one just named.",
              message: "{count, number} more away, and nobody knows why",
              values: { count: left.length },
            })
          : t({
              description: "Children who aren't at school, whom nobody explained yet.",
              message: "{count, number} away, and nobody knows why",
              values: { count: left.length },
            }),
      },
    ];
  };
}

/** A day with no alarm: a child nobody explained, else the first thing that waits, and the rest as cards. */
function UsualCovers({
  away,
  child,
  day,
  hasFamilies,
  others,
  quiet,
  schoolId,
}: Pick<LeaderFacts, "away" | "day" | "schoolId"> & {
  /** Whoever is on the cover. Null when something else comes first. */
  child: WaitingAbsence | null;
  hasFamilies: boolean;
  others: readonly LeaderThing[];
  quiet: readonly WaitingThing[];
}) {
  const sayAlsoAway = useAlsoAway();
  const [first, ...after] = others;
  const absences = away?.absences ?? [];

  return (
    <CoverShelf>
      {away && child && (
        <AwayCover
          absence={child}
          isFirst
          schoolId={schoolId}
          timeZone={away.timeZone}
          today={away.today}
        />
      )}
      {!child && first && <ThingCover thing={first} />}
      {!child && !first && <CalmCover day={day} hasFamilies={hasFamilies} />}
      <WaitingCards
        moreHref={WAITING_PATH}
        things={[
          ...sayAlsoAway({
            isMore: child !== null,
            left: child ? absences.slice(1) : absences,
            schoolId,
          }),
          ...(child ? others : after),
          ...quiet,
        ]}
      />
    </CoverShelf>
  );
}

/**
 * The day of whoever runs a school, answers its phone or looks after its students: who needs them first, up to three
 * things that wait, and every class as its circle.
 */
export function LeaderDay({
  asOf,
  away,
  day,
  hasFamilies,
  mayTake,
  start,
  ...facts
}: LeaderFacts & {
  /** The moment it was read at. */
  asOf: string;
  /** At a university nobody looks for a student who didn't come. */
  hasFamilies: boolean;
  mayTake: boolean;
  /** A new school's first step, in place of a calm day. */
  start?: React.ReactNode;
}) {
  const { schoolId } = facts;
  const now = useNow(asOf);
  const { own, quiet } = useAllThings({ ...facts, now });
  const absences = away?.absences ?? [];
  const missing = absences.filter(({ state }) => state === "alarm");
  const [firstAway] = absences;

  // The school that's open shows its children themselves. Another one's are a card with its crest.
  const isShownWhole = ({ key, kind }: LeaderThing) =>
    away !== null && key.startsWith(schoolId) && (kind === "absent" || kind === "missing");

  const others = own.filter((thing) => !isShownWhole(thing));
  const circles = day && <ClassCircles day={day} mayTake={mayTake} />;

  if (away && missing.length > 0) {
    return (
      <>
        <MissingCovers
          absences={missing}
          schoolId={schoolId}
          timeZone={away.timeZone}
          today={away.today}
        />
        <RestRow count={absences.length - missing.length + others.length + quiet.length} />
        {circles}
      </>
    );
  }

  const [first] = others;
  const isAsked = first?.kind === "ask" || first?.kind === "missing";
  const showsChild = away !== null && firstAway !== undefined && !isAsked;

  if (start && !showsChild && !first) {
    return (
      <>
        {start}
        {quiet.length > 0 && (
          <CoverShelf>
            <WaitingCards moreHref={WAITING_PATH} things={quiet} />
          </CoverShelf>
        )}
        {circles}
      </>
    );
  }

  return (
    <>
      <UsualCovers
        away={away}
        child={showsChild ? firstAway : null}
        day={day}
        hasFamilies={hasFamilies}
        others={others}
        quiet={quiet}
        schoolId={schoolId}
      />
      {circles}
    </>
  );
}
