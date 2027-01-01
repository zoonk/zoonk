"use client";

import { PersonFace } from "@zoonk/learn/_components/person-face";
import { type PrivateCount, usePrivateCounts } from "../use-private-counts";
import { type WaitingSchool } from "../use-waiting-lines";
import { type SchoolLineKind, WAITING_ORDER } from "../waiting-order";
import { type Drawn, type LeaderThing } from "./draw-thing";
import { useFamilyThings, useOfficeThings } from "./use-office-things";
import { type FamilyRequest } from "./use-request-words";
import { useStudentThings } from "./use-student-things";

const NO_REQUESTS: readonly FamilyRequest[] = [];

/** What waits for whoever runs a school, answers its phone or looks after its students, the most urgent first. */
export function useLeaderThings({
  counts,
  now,
  requests = NO_REQUESTS,
  schoolId,
  schools,
}: {
  counts: Promise<PrivateCount[]> | null;
  now: number;
  /** What families asked the school that's open to change. */
  requests?: readonly FamilyRequest[];
  schoolId: string;
  schools: readonly WaitingSchool[];
}): LeaderThing[] {
  const latest = usePrivateCounts(counts);
  const students = useStudentThings();
  const office = useOfficeThings();
  const drawFamilies = useFamilyThings();

  const things = schools.flatMap((school) => {
    const own = latest.filter((one) => one.schoolId === school.id);
    const absent = students.absent(school);

    const drawn: Record<SchoolLineKind, Drawn[]> = {
      absent: school.absent.isAlarm ? [] : absent,
      ask: own.flatMap((one) => students.ask(one)),
      families: drawFamilies({ requests: school.id === schoolId ? requests : [], school }),
      goneHelper: office.goneHelper(school),
      guessedAt: students.guessedAt(school),
      joinAsk: office.joinAsk(school),
      late: office.late(school),
      lockedOut: students.lockedOut(school),
      missing: school.absent.isAlarm ? absent : [],
      notTaken: office.notTaken(school, now),
      plansToRead: office.plansToRead(school),
      talk: own.flatMap((one) => students.talk(one)),
      townAsk: office.townAsk(school),
    };

    return WAITING_ORDER[school.reads].flatMap((kind, rank) =>
      drawn[kind].map((thing, index) => ({
        ...thing,
        art: thing.person && <PersonFace isNamed person={thing.person} size="88cqw" />,
        crest: schools.length > 1 ? school.crest : null,
        key: `${school.id}:${kind}:${index}`,
        kind,
        open: { href: thing.href },
        rank,
      })),
    );
  });

  return things.toSorted((a, b) => a.rank - b.rank);
}
