"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { WaitingCards, WaitingList, type WaitingThing } from "@/components/look/waiting-cards";
import { useTestThing } from "@/components/rounds/round-covers";
import { useNow } from "@/components/today/use-now";
import { WAITING_PATH } from "@/components/today/waiting-path";
import { getRoundTestPath } from "@/lib/rounds/round-paths";
import { getInviteLeadersPath, getTownSchoolPath } from "@/lib/town-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type TownTests } from "@zoonk/core/schools/rounds/town-tests";
import { type TownSchool } from "@zoonk/core/schools/town/get-town";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";
import { CrestArt } from "./school-cards";
import { useSchoolNeed } from "./use-school-need";

export type LeaderToCall = { name: string; phone: string; phoneShown: string | null };

/** The school that needs a call before the others, with who runs it and their number where the town has it. */
function SchoolToCall({
  leader,
  need,
  school,
}: {
  leader: LeaderToCall | null;
  need: string;
  school: TownSchool;
}) {
  const t = useExtracted();

  return (
    <SchoolCover
      actions={
        leader ? (
          <a className={buttonVariants({ size: "lg" })} href={`tel:${leader.phone}`}>
            <PhoneIcon aria-hidden="true" data-icon="inline-start" />
            {t({
              description: "[phone] Opens the phone's own dialer on a principal's number.",
              id: "phoneSomeone",
              message: "Call {name}",
              values: { name: leader.name },
            })}
          </a>
        ) : (
          <EnterLink href={getTownSchoolPath(school.id)} size="lg">
            {t({
              description: "[button] Opens the school that needs its town.",
              message: "See the school",
            })}
          </EnterLink>
        )
      }
      art={
        <span className="block size-24 @min-[32rem]/cover:size-32">
          <SchoolCrest className="size-full text-4xl" school={school} />
        </span>
      }
      ground="needed"
      line={<FactSegments facts={[need, leader?.phoneShown]} />}
      title={school.name}
    />
  );
}

type TownFacts = {
  asOf: string;
  schools: readonly TownSchool[];
  tests: TownTests | null;
  /** The ones nobody was invited to run yet. */
  uninvitedIds: readonly string[];
};

type NeedySchool = { need: string; school: TownSchool };

function toSchoolThing({ need, school }: NeedySchool): WaitingThing {
  return {
    art: <CrestArt school={school} />,
    key: school.id,
    line: need,
    open: { href: getTownSchoolPath(school.id) },
    title: school.name,
  };
}

/** The one school to call first, then what else waits for a town's office, in order. */
function useTownThings({ asOf, schools, tests, uninvitedIds }: TownFacts) {
  const t = useExtracted();
  const language = useAppLocale();
  const now = useNow(asOf);
  const findNeed = useSchoolNeed();
  const toTestThing = useTestThing();

  const needy = schools.flatMap((school) => {
    const need = uninvitedIds.includes(school.id) ? null : findNeed({ now, school, uninvitedIds });

    return need ? [{ need, school }] : [];
  });

  // A school that's open and hasn't said who's there comes before one that hasn't begun.
  const [first, ...others] = needy.toSorted(
    (a, b) => Number(b.school.start === "ready") - Number(a.school.start === "ready"),
  );

  const things: WaitingThing[] = [
    ...(uninvitedIds.length > 0
      ? [
          {
            key: "invite",
            open: { href: getInviteLeadersPath() },
            picture: getKindPicture("message"),
            title: t(
              "{count, plural, one {Who runs your new school?} other {Who runs each of your # new schools?}}",
              { count: uninvitedIds.length },
            ),
          },
        ]
      : []),
    ...(tests?.keysToCheck ?? []).map(
      ({ gradeName, languages, roundId, roundTestId, subjectName }) => ({
        key: roundTestId,
        line: [subjectName, gradeName]
          .map((name) => readName({ language, languages, name }))
          .join(", "),
        open: { href: getRoundTestPath({ roundId, roundTestId }) },
        picture: getKindPicture("loginCode"),
        title: t({
          description:
            "To whoever made a test: a teacher says the answer key of one of its questions is wrong.",
          message: "Answer key to check",
        }),
      }),
    ),
    ...(tests?.tests ?? []).map((test) => toTestThing(test)),
    ...others.map((one) => toSchoolThing(one)),
  ];

  return { first, things };
}

/** All of it, on a page of its own, with the school Today puts first. */
export function TownWaiting(facts: TownFacts) {
  const { first, things } = useTownThings(facts);
  const all = [...(first ? [toSchoolThing(first)] : []), ...things];
  return all.length > 0 && <WaitingList things={all} />;
}

/** What a town's office opens on: the one school to call and why, then the tests it gives and what else waits. */
export function TownCovers({
  leaderOf,
  ...facts
}: TownFacts & {
  /** Who runs the first school to call, by its id. */
  leaderOf: Partial<Record<string, LeaderToCall>>;
}) {
  const t = useExtracted();
  const { first, things } = useTownThings(facts);
  const isCounted = facts.schools.some(({ here }) => here);

  return (
    <CoverShelf>
      {first ? (
        <SchoolToCall
          leader={leaderOf[first.school.id] ?? null}
          need={first.need}
          school={first.school}
        />
      ) : (
        <SchoolCover
          picture={getKindPicture("nothing")}
          title={
            isCounted
              ? t({
                  description:
                    "A town's office: every school took attendance and none needs a call.",
                  message: "Every school is fine",
                })
              : t({ description: "Over a day when no class meets.", message: "No classes today" })
          }
        />
      )}
      <WaitingCards moreHref={WAITING_PATH} things={things} />
    </CoverShelf>
  );
}
