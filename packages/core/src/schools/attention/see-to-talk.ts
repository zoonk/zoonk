import "server-only";
import { matching, tables } from "@zoonk/db";
import { addIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getRoleAccess } from "../access/roles";
import { getSchoolDay, openOn, pickPlacesNow } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { unseal } from "../access/seal";
import { byClassAndName } from "../classes/class-order";
import { getFullName, getInitials } from "../day/shown-name";
import { findPlace } from "../places/find-place";
import { localizedSchema, scaleSchema } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { yearRulesSchema } from "../places/year-schema";
import { liveRole } from "../roles/role-rules";
import { isForDay, listOpenTalks, readSaid, readSeen, readTalked } from "./hold-talk";
import { type Seen } from "./notice-rules";
import { readNoticed } from "./read-noticed";
import { RULES, toRule } from "./talk-reasons";

/** Long enough for what was agreed to change something. */
export const DAYS_TO_HELP = 14;
/** A tick stays on the list for the rest of its week. */
const DAYS_TICKED = 6;

const fallSchema = z.object({
  /** Null for whoever doesn't see marks here. */
  marks: z.object({ from: z.number(), to: z.number() }).nullable(),
  subject: localizedSchema,
});

const reasonSchema = z.discriminatedUnion("is", [
  z.object({ away: z.int(), is: z.literal("awayOften"), of: z.int() }),
  z.object({
    away: z.int(),
    is: z.literal("awayWeekday"),
    of: z.int(),
    /** Sunday is 0. */
    weekday: z.int(),
  }),
  z.object({ falls: z.array(fallSchema), is: z.literal("marksFell") }),
  z.object({ count: z.int(), is: z.literal("notHandedIn") }),
  z.object({
    is: z.literal("nearMinimum"),
    /** The least the law asks for, from 0 to 1. */
    least: z.number(),
    missed: z.int(),
    standing: z.enum(["below", "close", "plan"]),
  }),
  z.object({ by: z.string().nullable(), is: z.literal("said"), words: z.string() }),
]);

const talkSchema = z.object({
  /** Whether the place's law names somebody to tell about it. */
  canRefer: z.boolean(),
  className: z.string(),
  initials: z.string(),
  /** The day a step that was done is looked at again. */
  lookAgainOn: z.iso.date().nullable(),
  name: z.string(),
  nextStep: z.string().nullable(),
  owner: z.object({ id: z.string(), initials: z.string(), name: z.string() }).nullable(),
  /** Who can do it: whoever has this student, by id. */
  ownerIds: z.array(z.string()),
  personId: z.string(),
  reasons: z.array(reasonSchema),
  scale: scaleSchema.nullable(),
  /** `back` asks if it helped, two weeks after it was done. */
  state: z.enum(["back", "done", "new", "planned"]),
});
export type TalkRow = z.output<typeof talkSchema>;
export type TalkReason = z.output<typeof reasonSchema>;

const inSchool = z.strictObject({ schoolId: uuidSchema() });
const STATES = ["back", "new", "planned", "done"] as const;

type Opened = Awaited<ReturnType<typeof listOpenTalks>>;

function getState([first]: Opened, today: string): TalkRow["state"] {
  if (!first?.nextStep) {
    return "new";
  }

  if (!first.lookAgainOn || isForDay(first)) {
    return "planned";
  }

  return toIsoDay(first.lookAgainOn) <= today ? "back" : "done";
}

/**
 * Everything the rules see about each student and everything the team said: one entry for each step that was agreed, and
 * one for whatever nobody decided about yet, so a new worry never waits behind an older step.
 */
async function readTalks({ db, now, school }: { db: SchoolsDb; now: Date; school: SchoolFacts }) {
  const today = toIsoDay(getSchoolDay({ now, timeZone: school.timeZone }));
  const [talked, open] = await Promise.all([readTalked(db), listOpenTalks(db)]);

  // What somebody left for a day of their own comes up on that day.
  const waiting = open.filter(
    (one) => !isForDay(one) || !one.lookAgainOn || toIsoDay(one.lookAgainOn) <= today,
  );

  const noticed = await readNoticed({ db, now, school, talked });
  const openOf = Map.groupBy(waiting, ({ personId }) => personId);

  return [...new Set([...openOf.keys(), ...noticed.keys()])].flatMap((personId) => {
    const all = openOf.get(personId) ?? [];
    const live = noticed.get(personId) ?? [];
    const known = new Set(all.map(({ why }) => why));
    const news = live.filter(({ is }) => !known.has(is));

    const steps = Map.groupBy(all, ({ lookAgainOn, nextStep }) =>
      nextStep === null ? null : `${nextStep}:${lookAgainOn?.toISOString()}`,
    );

    if (news.length > 0 && !steps.has(null)) {
      steps.set(null, []);
    }

    return [...steps.values()].flatMap((own) => {
      const state = getState(own, today);
      const ticked = own[0]?.lookAgainOn;

      const isOver =
        state === "done" &&
        ticked !== undefined &&
        ticked !== null &&
        toIsoDay(ticked) < addIsoDays({ day: today, days: DAYS_TO_HELP - DAYS_TICKED });

      const about = new Set(own.map(({ why }) => why));

      // The numbers of today, and what was seen then for a thing that isn't so anymore.
      const seen = [
        ...(state === "new" ? news : []),
        ...live.filter(({ is }) => about.has(is)),
        ...own.flatMap((one) => readSeen(one)),
      ].filter((one, index, every) => every.findIndex(({ is }) => is === one.is) === index);

      return isOver ? [] : [{ open: own, personId, seen, state }];
    });
  });
}

/** Whoever works with a student: the whole school's people, and those of their class. */
async function readOwners({ db, now, school }: { db: SchoolsDb; now: Date; school: SchoolFacts }) {
  const roles = await db.query.schoolRoles.findMany({
    orderBy: { person: { searchName: "asc" } },
    where: liveRole(now),
    with: { classSubject: { columns: { classId: true } }, person: true },
  });

  return roles
    .filter(({ role }) => getRoleAccess({ role, roles: school.settings.roles }).notes === "change")
    .map(({ classId, classSubject, person, reach, studentId }) => ({
      classId: classId ?? classSubject?.classId ?? null,
      hasSchool: reach === "school",
      person,
      studentId,
    }));
}

/** The short list for the week's meeting: what was seen of each student, what's next and who does it. */
export const seeToTalk = defineSchoolRead({
  area: "care",
  input: inSchool,
  name: "seeToTalk",
  output: z.object({
    canChange: z.boolean(),
    languages: z.array(z.string()),
    people: z.array(z.object({ id: z.string(), initials: z.string(), name: z.string() })),
    talks: z.array(talkSchema),
  }),
  run: async ({ db, may, now, school }) => {
    const talks = await readTalks({ db, now, school });
    const place = findPlace({ changes: school.settings.place, code: school.place });

    const enrollments = await db.query.enrollments.findMany({
      where: {
        AND: [openOn({ now, schools: [school] })],
        kind: "main",
        personId: { in: talks.map(({ personId }) => personId) },
      },
      with: { person: true, schoolClass: { with: { year: true } } },
    });

    const day = getSchoolDay({ now, timeZone: school.timeZone });
    const placeOf = new Map(pickPlacesNow(enrollments, day).map((one) => [one.personId, one]));
    const owners = await readOwners({ db, now, school });
    const staff = new Map(owners.map(({ person }) => [person.id, person]));

    const said = talks.flatMap(({ open }) => open.flatMap((one) => readSaid(one)));

    const speakers = await db.query.schoolPeople.findMany({
      where: {
        id: {
          in: [
            ...said.map(({ byId }) => byId),
            ...talks.flatMap(({ open }) => open.flatMap(({ ownerId }) => ownerId ?? [])),
          ],
        },
      },
    });

    const nameOf = new Map(speakers.map((person) => [person.id, person]));
    const seesMarks = may("see", "marks");

    const rows = talks.flatMap(({ open, personId, seen, state }): TalkRow[] => {
      const enrollment = placeOf.get(personId);

      // Whoever left the school isn't this meeting's anymore.
      if (!enrollment) {
        return [];
      }

      const { classId, gradeKey: grade, person, schoolClass } = enrollment;
      const rules = yearRulesSchema.parse(schoolClass.year.rules);
      const planned = open.find(({ nextStep }) => nextStep);
      const owner = nameOf.get(planned?.ownerId ?? "");

      const toReason = (one: Seen): TalkReason =>
        one.is === "marksFell"
          ? {
              falls: one.falls.map(({ from, subjectKey, to }) => ({
                marks: seesMarks ? { from, to } : null,
                subject: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? {
                  en: subjectKey,
                },
              })),
              is: one.is,
            }
          : one;

      return [
        {
          canRefer:
            place.absenceNotice !== undefined && seen.some(({ is }) => is === "nearMinimum"),
          className: schoolClass.name,
          initials: getInitials(person),
          lookAgainOn: planned?.lookAgainOn ? toIsoDay(planned.lookAgainOn) : null,
          name: getFullName(person),
          nextStep: planned?.nextStep ?? null,
          owner: owner
            ? { id: owner.id, initials: getInitials(owner), name: getFullName(owner) }
            : null,
          ownerIds: [
            ...new Set(
              owners
                .filter(
                  (one) => one.hasSchool || one.classId === classId || one.studentId === personId,
                )
                .map((one) => one.person.id),
            ),
          ],
          personId,
          reasons: [
            ...seen
              .toSorted(
                (a, b) => RULES.indexOf(toRule(a.is) ?? a.is) - RULES.indexOf(toRule(b.is) ?? b.is),
              )
              .map((one) => toReason(one)),
            ...open.flatMap((one) =>
              readSaid(one).map(({ byId, is, words }) => {
                const by = nameOf.get(byId);
                return { by: by ? getFullName(by) : null, is, words: unseal(words) };
              }),
            ),
          ],
          scale: ruleFor({ grade, rules: rules.scales, stages: rules.stages }),
          state,
        },
      ];
    });

    return {
      canChange: may("change", "care"),
      languages: place.languages,
      people: [...staff.values()].map((person) => ({
        id: person.id,
        initials: getInitials(person),
        name: getFullName(person),
      })),
      talks: rows.toSorted(
        (a, b) => STATES.indexOf(a.state) - STATES.indexOf(b.state) || byClassAndName(a, b),
      ),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** How many students wait for the team: seen and with no next step, or back to say if it helped. */
export const countToTalk = defineSchoolRead({
  area: "care",
  input: inSchool,
  name: "countToTalk",
  namesNobody: true,
  output: z.object({ waiting: z.int() }),
  run: async ({ db, now, school }) => {
    const talks = await readTalks({ db, now, school });

    const waiting = talks.flatMap(({ personId, state }) =>
      state === "new" || state === "back" ? [personId] : [],
    );

    const here = await db.$count(
      tables.schoolPeople,
      matching.schoolPeople({
        enrollments: { AND: [openOn({ now, schools: [school] })], kind: "main" },
        id: { in: waiting },
      }),
    );

    return { waiting: here };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
