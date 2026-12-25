import "server-only";
import { DbNull, type MessageDeliveryGetPayload, type MessageDeliveryInclude } from "@zoonk/db";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { type SchoolReach } from "../access/reach";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName, getInitials } from "../day/shown-name";
import { composeMessage } from "./compose-message";
import { readAsks, readTranslations } from "./message-asks";
import { audienceSchema, readAudience } from "./message-audience";
import { getPastDay, pickLanguage } from "./read-message";

/** As far back as somebody scrolls. What they haven't read is there however old it is. */
const MOST_TALKS = 200;
const MOST_LETTERS = 30;
/** Enough of the words to know which one it is. */
const PREVIEW = 120;

const include = {
  message: { include: { absence: { select: { day: true } }, sender: true } },
  person: { include: { contacts: { select: { language: true } } } },
} satisfies MessageDeliveryInclude;

type Row = MessageDeliveryGetPayload<{ include: typeof include }>;

const talkSchema = z.object({
  at: z.iso.datetime(),
  /** Whom a message to many went to. Null for a talk with one person. */
  audience: audienceSchema.nullable(),
  /** What each child it's about is called. */
  children: z.array(z.string()),
  /** One copy of its first message, which is its address. */
  id: z.string(),
  initials: z.string().nullable(),
  /** Someone wrote and this person hasn't seen it. */
  isNew: z.boolean(),
  /** What the words are in. */
  language: z.string(),
  /** The other person. Null for the school itself, and for many at once. */
  name: z.string().nullable(),
  schoolId: z.string(),
  words: z.string(),
});
export type ListedTalk = z.output<typeof talkSchema>;

type Conversation = {
  id: string;
  isNew: boolean;
  /** The last thing said. */
  row: Row;
};

function toListed({
  names,
  now,
  own,
  school,
  talk,
}: {
  names: ReadonlyMap<string, string>;
  now: Date;
  own: ReadonlySet<string>;
  school: SchoolFacts;
  talk: Conversation;
}): ListedTalk {
  const { message, person } = talk.row;
  const { sender } = message;
  const isMine = own.has(message.senderId ?? "");
  const other = isMine ? person : sender;

  // A message this person wrote is shown as they wrote it, and one they got in their own language.
  const language = isMine
    ? message.language
    : pickLanguage({ contacts: person.contacts, person, school });

  const asks = readAsks(message.asks);
  const children = talk.row.childIds.flatMap((id) => names.get(id) ?? []);

  const composed = composeMessage({
    asks,
    children,
    language,
    original: { language: message.language, words: message.words },
    past: getPastDay({ absence: message.absence, now, timeZone: school.timeZone }),
    teacher: sender ? getFullName(sender) : "",
    translations: readTranslations(message.translations),
  });

  return {
    at: message.createdAt.toISOString(),
    audience: null,
    children,
    id: talk.id,
    initials: other && getInitials(other),
    isNew: talk.isNew,
    language: composed.language,
    name: other && getFullName(other),
    schoolId: school.id,
    words: (message.absenceId || !composed.words ? composed.title : composed.words).slice(
      0,
      PREVIEW,
    ),
  };
}

type ListedWhere = NonNullable<Parameters<SchoolReach["messageDelivery"]["findMany"]>[0]>["where"];

type Mine = { personIds: readonly string[]; reach: SchoolReach };

/** What this person sent to many at once: one row each, whatever its size, by any one of its copies. */
async function listLetters({ personIds, reach }: Mine): Promise<ListedTalk[]> {
  const letters = await reach.schoolMessage.findMany({
    include: { deliveries: { select: { id: true }, take: 1 } },
    orderBy: { createdAt: "desc" },
    take: MOST_LETTERS,
    where: { audience: { not: DbNull }, senderId: { in: [...personIds] }, threadId: null },
  });

  return letters.flatMap(({ audience, createdAt, deliveries, language, schoolId, words }) =>
    deliveries.map(({ id }) => ({
      at: createdAt.toISOString(),
      audience: readAudience(audience),
      children: [],
      id,
      initials: null,
      isNew: false,
      language,
      name: null,
      schoolId,
      words: words.slice(0, PREVIEW),
    })),
  );
}

/** Each talk with one family or one of the staff, by the last thing said in it. */
async function listConversations({ personIds, reach }: Mine): Promise<Conversation[]> {
  const mine = { in: [...personIds] };
  const got = { personId: mine, state: { not: "stopped" as const } };

  // A letter's copies are the letter's row, until a family writes back.
  const wrote = {
    message: {
      OR: [{ audience: { equals: DbNull } }, { threadId: { not: null } }],
      senderId: mine,
    },
  };

  const listNewest = (where: ListedWhere) =>
    reach.messageDelivery.groupBy({
      _max: { createdAt: true },
      by: ["talkId"],
      orderBy: { _max: { createdAt: "desc" } },
      take: MOST_TALKS,
      where,
    });

  const unread = await listNewest({ ...got, openedAt: null });
  const gotLast = await listNewest(got);
  const wroteLast = await listNewest(wrote);
  const newest = [...unread, ...gotLast, ...wroteLast];

  const lastAt = newest.flatMap(({ _max: { createdAt }, talkId }) =>
    createdAt ? [{ createdAt, talkId }] : [],
  );

  const last = await reach.messageDelivery.findMany({
    include,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { AND: [{ OR: lastAt }, { OR: [got, wrote] }] },
  });

  // The copy that began it, so the address stays the same as the talk grows.
  const firsts = await reach.messageDelivery.findMany({
    select: { id: true, talkId: true },
    where: { message: { threadId: null }, talkId: { in: newest.map(({ talkId }) => talkId) } },
  });

  const lastOf = new Map(last.map((row) => [row.talkId, row]));
  const firstOf = new Map(firsts.map(({ id, talkId }) => [talkId, id]));
  const isNew = new Set(unread.map(({ talkId }) => talkId));

  return [...lastOf].map(([talkId, row]) => ({
    id: firstOf.get(talkId) ?? row.id,
    isNew: isNew.has(talkId),
    row,
  }));
}

/**
 * Everyone this person is talking with, in every school they're in, the last to write first. A message to many
 * is one row for whoever sent it, and each family that wrote back is a talk of its own.
 */
export const listTalks = defineSchoolList({
  area: "messages",
  audiences: ["family", "staff"],
  from: () => "everySchool",
  input: z.strictObject({}),
  isOnPhone: true,
  name: "listTalks",
  output: z.array(talkSchema),
  run: async ({ now, personIds, reach, schools }) => {
    const talks = await listConversations({ personIds, reach });

    const children = await reach.schoolPerson.findMany({
      where: { id: { in: [...new Set(talks.flatMap(({ row }) => row.childIds))] } },
    });

    const names = new Map(
      children.map(({ calledName, givenName, id }) => [id, calledName ?? givenName]),
    );

    const own = new Set(personIds);

    const listed = talks.flatMap((talk) => {
      const school = schools.find(({ id }) => id === talk.row.schoolId);
      return school ? [toListed({ names, now, own, school, talk })] : [];
    });

    return [...(await listLetters({ personIds, reach })), ...listed].toSorted((a, b) =>
      b.at.localeCompare(a.at),
    );
  },
});
