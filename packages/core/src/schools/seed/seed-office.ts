import "server-only";
import { tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { workInSchool } from "../access/work-in-school";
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

const fullName = (name: SeededName) => name.filter(Boolean).join(" ");

/** A family wrote and somebody at school answered, or hasn't yet, so whoever reads messages has one. */
export async function seedTalks(
  { key }: SeededSchool,
  talks: readonly SeededTalk[],
): Promise<void> {
  if (talks.length === 0) {
    return;
  }

  const now = Date.now();
  const person = (name: SeededName) => seededPersonId(key, name);

  await workInSchool(seededId(key, "school"), async ({ db }) => {
    const written = talks.flatMap(({ about, adult, answer, language, staff, words }, index) => {
      const id = seededId(key, "talk", ...staff, ...adult);
      const askedAt = new Date(now - (index + 1) * MS_PER_DAY - MS_PER_HOUR);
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
