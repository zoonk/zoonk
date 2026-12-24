import "server-only";
import { type MessageDeliveryGetPayload, type MessageDeliveryInclude } from "@zoonk/db";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName, getInitials } from "../day/shown-name";
import { composeMessage } from "./compose-message";
import { readAsks, readTranslations } from "./message-asks";
import { audienceSchema, readAudience } from "./message-audience";
import { getPastDay, pickLanguage } from "./read-message";

const MOST_COPIES = 400;
/** Enough of the words to know which one it is. */
const PREVIEW = 120;

const include = {
  message: {
    include: {
      absence: { select: { day: true } },
      deliveries: { select: { id: true, personId: true } },
      sender: true,
      thread: { select: { deliveries: { select: { id: true, personId: true } } } },
    },
  },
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

/** The adult of the family a copy is to or from. */
function getAdultId({ message: { fromFamily, senderId }, personId }: Row): string {
  return fromFamily ? (senderId ?? "") : personId;
}

/** A talk is a first message and one family's side of it. */
function toKey(row: Row): string {
  return `${row.message.threadId ?? row.message.id}:${getAdultId(row)}`;
}

/** That family's copy of the first message, so the address stays the same as the talk grows. */
function toTalkId(row: Row): string {
  const first = row.message.thread?.deliveries ?? row.message.deliveries;
  const adultId = getAdultId(row);
  return first.find(({ personId }) => personId === adultId)?.id ?? first[0]?.id ?? row.id;
}

function toListed({
  names,
  now,
  own,
  row,
  school,
  unread,
}: {
  names: ReadonlyMap<string, string>;
  now: Date;
  own: ReadonlySet<string>;
  row: Row;
  school: SchoolFacts;
  unread: ReadonlySet<string>;
}): ListedTalk {
  const { message, person } = row;
  const { fromFamily, sender } = message;
  const isMine = own.has(message.senderId ?? "");
  const other = isMine ? person : sender;

  const audience =
    isMine && !fromFamily && !message.threadId ? readAudience(message.audience) : null;

  // A message this person wrote is shown as they wrote it, and one they got in their own language.
  const language = isMine
    ? message.language
    : pickLanguage({ contacts: person.contacts, person, school });

  const asks = readAsks(message.asks);
  const children = row.childIds.flatMap((id) => names.get(id) ?? []);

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
    audience,
    children: audience ? [] : children,
    id: toTalkId(row),
    initials: other && !audience ? getInitials(other) : null,
    isNew: unread.has(toKey(row)),
    language: composed.language,
    name: other && !audience ? getFullName(other) : null,
    schoolId: school.id,
    words: (message.absenceId || !composed.words ? composed.title : composed.words).slice(
      0,
      PREVIEW,
    ),
  };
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
  name: "listTalks",
  output: z.array(talkSchema),
  run: async ({ now, personIds, reach, schools }) => {
    const mine = { in: [...personIds] };

    const rows = await reach.messageDelivery.findMany({
      include,
      orderBy: { createdAt: "desc" },
      take: MOST_COPIES,
      where: {
        OR: [{ personId: mine, state: { not: "stopped" } }, { message: { senderId: mine } }],
      },
    });

    const own = new Set(personIds);

    const unread = new Set(
      rows.filter((row) => own.has(row.personId) && !row.openedAt).map((row) => toKey(row)),
    );

    const seen = new Set<string>();

    const talks = rows.filter((row) => {
      const { audience, id, senderId, threadId } = row.message;
      const isToMany = audience !== null && !threadId && own.has(senderId ?? "");
      const key = isToMany ? id : toKey(row);
      const isFirst = !seen.has(key);
      seen.add(key);
      return isFirst;
    });

    const children = await reach.schoolPerson.findMany({
      where: { id: { in: [...new Set(talks.flatMap(({ childIds }) => childIds))] } },
    });

    const names = new Map(
      children.map(({ calledName, givenName, id }) => [id, calledName ?? givenName]),
    );

    return talks.flatMap((row) => {
      const school = schools.find(({ id }) => id === row.schoolId);
      return school ? [toListed({ names, now, own, row, school, unread })] : [];
    });
  },
});
