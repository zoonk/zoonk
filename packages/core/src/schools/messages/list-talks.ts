import "server-only";
import { type Filter, type Guardian, asc, desc, max, tables } from "@zoonk/db";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { type SchoolReach } from "../access/reach";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName, getInitials, mapFirstNames } from "../day/shown-name";
import { composeMessage } from "./compose-message";
import { getSides, toConversationKey } from "./conversation";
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
  /** The copy that opens it: what they last talked about began with it. */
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

type Talk = {
  id: string;
  isNew: boolean;
  /** One for all the talks of the same two people about the same children. */
  key: string;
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
  talk: Talk;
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

function newestFirst(a: ListedTalk, b: ListedTalk): number {
  return b.at.localeCompare(a.at);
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
async function readTalks({ personIds, reach }: Mine): Promise<Talk[]> {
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
    // The copies they began with, which say who each is between.
    reach.messageDeliveries.findMany({
      where: {
        message: { threadId: { isNull: true } },
        talkId: { in: newest.map(({ talkId }) => talkId) },
      },
      with: { message: true },
    }),
  ]);

  const lastOf = new Map(last.map((row) => [row.talkId, row]));
  const firstOf = new Map(firsts.map((first) => [first.talkId, first]));
  const isNew = new Set(unread.map(({ talkId }) => talkId));
  const own = new Set(personIds);

  return [...lastOf].map(([talkId, row]) => {
    const first = firstOf.get(talkId) ?? row;
    // To the staff a letter to many opens only itself, so what was said since opens the conversation.
    const isLetter = first.message.aboutId === null && !own.has(getSides(first).adultId);

    return {
      id: isLetter ? row.id : first.id,
      isNew: isNew.has(talkId),
      key: toConversationKey({ first, own }),
      row,
    };
  });
}

/**
 * Everyone this person is talking with, in every school they're in, the last to write first and each once for the same
 * children. A message to many is one row for whoever sent it, and what a family wrote back is with that family.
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
      readTalks({ personIds, reach }),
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
      const { key } = talk;
      return school ? [{ key, talk: toListed({ guardians, names, now, own, school, talk }) }] : [];
    });

    const conversations = [...Map.groupBy(listed, ({ key }) => key).values()].flatMap((same) => {
      const [last] = same.map(({ talk }) => talk).toSorted(newestFirst);
      return last ? [{ ...last, isNew: same.some(({ talk }) => talk.isNew) }] : [];
    });

    return [...letters, ...conversations].toSorted(newestFirst);
  },
});
