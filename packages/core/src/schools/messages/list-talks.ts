import "server-only";
import { type Filter, type Guardian, asc, desc, max, tables } from "@zoonk/db";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { type SchoolReach } from "../access/reach";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName, getInitials, mapFirstNames } from "../day/shown-name";
import { composeMessage } from "./compose-message";
import { readAnswer, readAsks, readTranslations } from "./message-asks";
import { audienceSchema, readAudience } from "./message-audience";
import { getPastDay, pickLanguage } from "./read-message";

/** As far back as somebody scrolls. What they haven't read is there however old it is. */
const MOST_TALKS = 200;
const MOST_LETTERS = 30;
/** Enough of the words to know which one it is. */
const PREVIEW = 120;

/** What's said, the oldest first. */
function readSaid(reach: SchoolReach, where: Filter<"messageDeliveries">) {
  return reach.messageDeliveries.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where,
    with: {
      message: { with: { absence: { columns: { day: true } }, sender: true } },
      person: { with: { contacts: { columns: { language: true } } } },
    },
  });
}

type Row = Awaited<ReturnType<typeof readSaid>>[number];

const talkSchema = z.object({
  at: z.iso.datetime(),
  /** Whom a message to many went to. Null for a talk with one person. */
  audience: audienceSchema.nullable(),
  childIds: z.array(z.string()),
  /** What each child it's about is called. */
  children: z.array(z.string()),
  /** One copy of its first message, which is its address. */
  id: z.string(),
  initials: z.string().nullable(),
  /** Whoever is asking said the last thing. */
  isMine: z.boolean(),
  /** Someone wrote and this person hasn't seen it. */
  isNew: z.boolean(),
  /** What the words are in. */
  language: z.string(),
  /** The other person. Null for the school itself, and for many at once. */
  name: z.string().nullable(),
  /** Who they are to the first child it's about, such as `mother`. Null for whoever isn't their family. */
  relation: z.string().nullable(),
  schoolId: z.string(),
  /** The other person's id. */
  withId: z.string().nullable(),
  /** The last thing said, which may be the answer somebody tapped. */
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
  guardians,
  names,
  now,
  own,
  school,
  talk,
}: {
  guardians: readonly Pick<Guardian, "adultId" | "childId" | "relation">[];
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

  const { answeredAt } = talk.row;
  const tapped = composed.choices.find(({ key }) => key === readAnswer(talk.row.answer)?.choice);
  const answer = answeredAt && tapped ? { at: answeredAt, words: tapped.label } : null;

  return {
    at: (answer?.at ?? message.createdAt).toISOString(),
    audience: null,
    childIds: talk.row.childIds,
    children,
    id: talk.id,
    initials: other && getInitials(other),
    isMine: answer ? !isMine : isMine,
    isNew: talk.isNew,
    language: composed.language,
    name: other && getFullName(other),
    relation:
      guardians.find(
        ({ adultId, childId }) => adultId === other?.id && childId === talk.row.childIds[0],
      )?.relation ?? null,
    schoolId: school.id,
    withId: other?.id ?? null,
    words: (
      answer?.words ?? (message.absenceId || !composed.words ? composed.title : composed.words)
    ).slice(0, PREVIEW),
  };
}

type Mine = { personIds: readonly string[]; reach: SchoolReach };

/** What this person sent to many at once: one row each, whatever its size, by any one of its copies. */
async function listLetters({ personIds, reach }: Mine): Promise<ListedTalk[]> {
  const letters = await reach.schoolMessages.findMany({
    limit: MOST_LETTERS,
    orderBy: { createdAt: "desc" },
    where: {
      audience: { isNotNull: true },
      senderId: { in: [...personIds] },
      threadId: { isNull: true },
    },
    with: { deliveries: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } } },
  });

  return letters.flatMap(({ audience, createdAt, deliveries, language, schoolId, words }) =>
    deliveries.map(({ id }) => ({
      at: createdAt.toISOString(),
      audience: readAudience(audience),
      childIds: [],
      children: [],
      id,
      initials: null,
      isMine: true,
      isNew: false,
      language,
      name: null,
      relation: null,
      schoolId,
      withId: null,
      words: words.slice(0, PREVIEW),
    })),
  );
}

/** Each talk with one family or one of the staff, by the last thing said in it. */
async function listConversations({ personIds, reach }: Mine): Promise<Conversation[]> {
  const mine = { in: [...personIds] };
  const got = { personId: mine, state: { ne: "stopped" as const } };

  // A letter's copies are the letter's row, until a family writes back.
  const wrote = {
    message: {
      OR: [{ audience: { isNull: true as const } }, { threadId: { isNotNull: true as const } }],
      senderId: mine,
    },
  };

  const { createdAt: saidAt, talkId: ofTalk } = tables.messageDeliveries;

  const listNewest = (where: Filter<"messageDeliveries">) =>
    reach.messageDeliveries
      .select({ createdAt: max(saidAt), talkId: ofTalk }, where)
      .groupBy(ofTalk)
      .orderBy(desc(max(saidAt)))
      .limit(MOST_TALKS);

  // None needs another, so they share a trip.
  const [unread, gotLast, wroteLast] = await Promise.all([
    listNewest({ ...got, openedAt: { isNull: true } }),
    listNewest(got),
    listNewest(wrote),
  ]);

  const newest = [...unread, ...gotLast, ...wroteLast];

  const lastAt = newest.flatMap(({ createdAt, talkId }) =>
    createdAt ? [{ createdAt: { eq: createdAt }, talkId }] : [],
  );

  if (lastAt.length === 0) {
    return [];
  }

  const [last, firsts] = await Promise.all([
    readSaid(reach, { AND: [{ OR: lastAt }, { OR: [got, wrote] }] }),
    // The copy that began it, so the address stays the same as the talk grows.
    reach.messageDeliveries.findMany({
      columns: { id: true, talkId: true },
      where: {
        message: { threadId: { isNull: true } },
        talkId: { in: newest.map(({ talkId }) => talkId) },
      },
    }),
  ]);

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
    const [talks, letters] = await Promise.all([
      listConversations({ personIds, reach }),
      listLetters({ personIds, reach }),
    ]);

    const children = await reach.schoolPeople.findMany({
      where: { id: { in: [...new Set(talks.flatMap(({ row }) => row.childIds))] } },
    });

    const names = mapFirstNames(children);

    const guardians = await reach.guardians.findMany({
      columns: { adultId: true, childId: true, relation: true },
      where: { childId: { in: children.map(({ id }) => id) } },
    });

    const own = new Set(personIds);

    const listed = talks.flatMap((talk) => {
      const school = schools.find(({ id }) => id === talk.row.schoolId);
      return school ? [toListed({ guardians, names, now, own, school, talk })] : [];
    });

    return [...letters, ...listed].toSorted((a, b) => b.at.localeCompare(a.at));
  },
});
