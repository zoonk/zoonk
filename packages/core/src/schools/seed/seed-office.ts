import "server-only";
import { tables } from "@zoonk/db";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { seal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { DAYS_TO_HELP } from "../attention/see-to-talk";
import { TALK } from "../attention/talk-reasons";
import { toInstant } from "../day/school-time";
import { toJson } from "../work/to-json";
import { type SeededName, seededClassId, seededId, seededPersonId } from "./seeded-ids";
import { type SeededSchool } from "./write-school";

/** One talk between somebody at a school and a child's adult, the first words first. */
export type SeededTalk = {
  about: SeededName;
  /** The child's adult, one of the school's `families`. */
  adult: SeededName;
  /** Null while nobody at the school opened it, which waits on their day. */
  answer: string | null;
  language: string;
  staff: SeededName;
  words: string;
};

const BEFORE_SCHOOL = "7:40";

const fullName = (name: SeededName) => name.filter(Boolean).join(" ");

/** A family wrote and somebody at school answered, or hasn't yet, so whoever reads messages has one. */
export async function seedTalks(
  { key }: SeededSchool,
  talks: readonly SeededTalk[],
): Promise<void> {
  if (talks.length === 0) {
    return;
  }

  const person = (name: SeededName) => seededPersonId(key, name);

  await workInSchool(seededId(key, "school"), async ({ db, school: { timeZone } }) => {
    const today = getIsoDay({ now: new Date(), timeZone });

    const written = talks.flatMap(({ about, adult, answer, language, staff, words }, index) => {
      const id = seededId(key, "talk", ...staff, ...adult);
      const day = addIsoDays({ day: today, days: -index - 1 });
      const askedAt = toInstant({ day, time: BEFORE_SCHOOL, timeZone });
      const base = { aboutId: person(about), language };
      const copy = { childIds: [person(about)], state: "sent" as const, talkId: id };
      const question = { ...base, createdAt: askedAt, fromFamily: true, id, words };

      const asked = {
        copy: {
          ...copy,
          createdAt: askedAt,
          messageId: id,
          openedAt: answer ? askedAt : null,
          personId: person(staff),
        },
        message: { ...question, senderId: person(adult) },
      };

      const replyId = seededId(key, "reply", ...staff, ...adult);
      const createdAt = new Date(askedAt.getTime() + MS_PER_HOUR);

      return answer
        ? [
            asked,
            {
              copy: {
                ...copy,
                createdAt,
                messageId: replyId,
                openedAt: createdAt,
                personId: person(adult),
              },
              message: {
                ...base,
                createdAt,
                fromFamily: false,
                id: replyId,
                senderId: person(staff),
                threadId: id,
                words: answer,
              },
            },
          ]
        : [asked];
    });

    await db
      .insert(tables.schoolMessages)
      .values(written.map(({ message }) => message))
      .onConflictDoNothing();

    await db
      .insert(tables.messageDeliveries)
      .values(written.map(({ copy }) => ({ ...copy, id: seededId(key, "copy", copy.messageId) })))
      .onConflictDoNothing();
  });
}

/** What the school's team agreed to do about a student, and whose it is. */
export async function seedSteps(
  { key }: SeededSchool,
  steps: readonly {
    about: SeededName;
    by: SeededName;
    /** Null while it's still to do. After two weeks the team says whether it helped. */
    daysSince: number | null;
    /** Why the team talked about them. */
    said: string;
    step: string;
  }[],
): Promise<void> {
  const now = Date.now();

  await workInSchool(seededId(key, "school"), ({ db }) =>
    db
      .insert(tables.concerns)
      .values(
        steps.map(({ about, by, daysSince, said, step }) => ({
          id: seededId(key, "step", ...about),
          lookAgainOn:
            daysSince === null ? null : new Date(now + (DAYS_TO_HELP - daysSince) * MS_PER_DAY),
          nextStep: step,
          ownerId: seededPersonId(key, by),
          personId: seededPersonId(key, about),
          seen: toJson([{ byId: seededPersonId(key, by), is: "said", words: seal(said) }]),
          why: TALK,
        })),
      )
      .onConflictDoNothing(),
  );
}

/** Who joined each school and with what job, which is where every school's history begins: our team asks the first in. */
export async function seedHistory({ classes, key, staff }: SeededSchool): Promise<void> {
  const [first, ...others] = staff;

  if (!first) {
    return;
  }

  const schoolId = seededId(key, "school");
  const started = new Date("2026-08-03T12:00:00Z").getTime();
  const row = { action: "change" as const, area: "roles", targetId: schoolId };

  await workInSchool(schoolId, async ({ db }) => {
    await db
      .insert(tables.schoolHistories)
      .values([
        {
          ...row,
          actorName: "Zoonk",
          actorRole: "",
          after: toJson({ name: fullName(first.name), role: first.role ?? "" }),
          capability: "inviteSchoolLeaders",
          createdAt: new Date(started),
          id: seededId(key, "history", "first"),
          personId: seededPersonId(key, first.name),
        },
        ...classes.map(({ name }, index) => ({
          ...row,
          actorId: seededPersonId(key, first.name),
          actorName: fullName(first.name),
          actorRole: first.role ?? "",
          after: toJson({ name }),
          area: "classes",
          capability: "makeClass",
          classId: seededClassId(key, name),
          createdAt: new Date(started + MS_PER_DAY + index * MS_PER_HOUR),
          id: seededId(key, "history", "class", name),
        })),
        ...others.map(({ name, role = "" }, index) => ({
          ...row,
          actorId: seededPersonId(key, first.name),
          actorName: fullName(first.name),
          actorRole: first.role ?? "",
          after: toJson({ lastDay: null, person: fullName(name), role }),
          before: toJson({ lastDay: null, person: null, role: null }),
          capability: "giveRole",
          createdAt: new Date(started + (index + 1) * MS_PER_HOUR),
          id: seededId(key, "history", ...name, String(index)),
          personId: seededPersonId(key, name),
        })),
      ])
      .onConflictDoNothing();
  });
}
