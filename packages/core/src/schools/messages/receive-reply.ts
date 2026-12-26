import "server-only";
import { type Filter, matching, tables } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { returnTry, takeTry } from "../access/daily-tries";
import { askByLink, changeByLink } from "../access/run-by-link";
import { digestSecret } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { makeDeliveryLink, readDeliveryLink } from "../sessions/delivery-link";
import { answerMessage } from "./answer-message";
import { bringWords } from "./bring-words";
import { type ProviderEvent } from "./channels/channel";
import { openChannels } from "./channels/open-channels";
import { readWhatsAppVoice } from "./channels/whatsapp";
import { readTries } from "./delivery-tries";
import { getFamilyWords } from "./family-words/family-words";
import { MAX_WORDS } from "./message-asks";
import { type StoredFile } from "./message-files";
import { type GotCopy, digestPhone, listGot } from "./reply-keys";
import { type SeenMessage, seeMessage } from "./see-message";
import { storeAnswerFile } from "./store-answer-file";
import { type GotTalk, readGotTalks } from "./talked-about";
import { getPageUrl } from "./to-outgoing";

type Replied = Extract<ProviderEvent, { kind: "reply" }>;

/** One of a school's messages, by the try that brought it to this phone. */
type Copy = { deliveryId: string; schoolId: string; way: number };

/** One that its own link still opens, as it reads today. */
type Open = Copy & { about: string; link: string; seen: SeenMessage };

/** Each page leads to all the others, and a longer text costs a school several. */
const MOST_ASKED = 3;
/** Enough of a message to know it again. */
const FIRST_WORDS = 40;

/** The ways a person says "stop" to a school that writes in their language. Twilio reads its own list too. */
const STOP_WORDS = new Set([
  "alto",
  "arret",
  "dur",
  "para",
  "pare",
  "parar",
  "stop",
  "stopp",
  "توقف",
  "停止",
]);

function readStop({ stops, words }: Replied): boolean {
  const word = words
    .trim()
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll(/[.!]+$/gu, "");

  return stops || STOP_WORDS.has(word);
}

/** What a button of ours carries: the message's own link, then what was tapped. */
function readChoice(choice: string | null): { key: string; link: string } | null {
  const [link, key] = choice?.split(":") ?? [];
  return link && key ? { key, link } : null;
}

/** They said stop to the whole phone, so nothing of that school's goes there and what it had open is closed. */
async function stopPhone({ copy, from }: { copy: Copy; from: string }): Promise<void> {
  const { deliveryId, schoolId, way } = copy;

  await workInSchool(schoolId, async ({ db }) => {
    const delivery = await db.query.messageDeliveries.findFirst({ where: { id: deliveryId } });
    const id = readTries(delivery?.tries ?? [])[way]?.contactId;
    // As the school wrote it, which isn't always as the provider does.
    const written = id ? await db.query.contacts.findFirst({ where: { id } }) : null;

    const contact = {
      address: { in: [from, written?.address ?? from] },
      channel: { in: ["text", "whatsapp"] },
    } satisfies Filter<"contacts">;

    await db
      .update(tables.contacts)
      .set({ stoppedAt: new Date() })
      .where(matching.contacts(contact));

    await db.delete(tables.schoolSessions).where(matching.schoolSessions({ contact }));
  });
}

/** Their own voice, kept where one recorded on the page is, for the office to hear. */
async function keepVoice({
  deliveryId,
  schoolId,
  voice,
}: {
  deliveryId: string;
  schoolId: string;
  voice: string | null;
}): Promise<StoredFile | null> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;

  if (!voice || !accessToken) {
    return null;
  }

  const upload = { ...(await readWhatsAppVoice({ accessToken, id: voice })), name: "voice" };
  const stored = await storeAnswerFile({ deliveryId, schoolId, upload });

  if (stored.status !== "ready") {
    // A family spoke and nobody can hear it, so somebody of ours has to look.
    reportFailure("A family's voice couldn't be kept", { key: "schoolVoiceReply" });
    return null;
  }

  return stored.file;
}

/**
 * The same key each time a provider tells us of one reply, so telling us twice saves it once where it goes: at the copy
 * it answers, or beside a child's case.
 */
function toKey({ channel, id }: Replied, savedAt: string): string {
  return digestSecret(`reply:${channel}:${id}:${savedAt}`).replace(
    /^(?<a>.{8})(?<b>.{4})(?<c>.{4})(?<d>.{4})(?<e>.{12}).*$/u,
    "$<a>-$<b>-$<c>-$<d>-$<e>",
  );
}

/** What was saved of these very words before, wherever it went then. */
async function listSaved({ got, reply }: { got: readonly GotCopy[]; reply: Replied }) {
  const saved = await Promise.all(
    [...Map.groupBy(got, ({ schoolId }) => schoolId)].map(([schoolId, ofSchool]) => {
      const places = ofSchool.flatMap(({ delivery }) => [delivery.id, ...delivery.childIds]);

      return workInSchool(schoolId, ({ db }) =>
        db.query.schoolReceipts.findMany({
          columns: { createdAt: true, key: true },
          where: { key: { in: places.map((place) => toKey(reply, place)) } },
        }),
      );
    }),
  );

  return saved.flatMap((receipts) => receipts ?? []);
}

const toCopy = ({ delivery, schoolId, way }: GotCopy): Copy => ({
  deliveryId: delivery.id,
  schoolId,
  way,
});

/** Null where the link opens nothing anymore, or nobody may answer there. */
async function openCopy(got: GotCopy): Promise<Open | null> {
  const copy = toCopy(got);
  const { deliveryId, schoolId, way } = copy;
  const about = got.delivery.childIds.toSorted().join(",");
  const link = makeDeliveryLink({ deliveryId, now: new Date(), schoolId, way });
  const seen = await askByLink(link, seeMessage, { deliveryId });
  const isOpen = seen.status === "ready" && seen.data.mayAnswer;
  return isOpen ? { ...copy, about, link, seen: seen.data } : null;
}

/** The newest that still opens. */
async function openTalk({ copies }: Pick<GotTalk, "copies">): Promise<Open | null> {
  const opened = await Promise.all(copies.map((copy) => openCopy(copy)));
  return opened.find((one) => one !== null) ?? null;
}

function toLines({ link, seen: { kind, language, school, title, words } }: Open): string {
  const start = words.replaceAll(/\s+/gu, " ").slice(0, FIRST_WORDS).trimEnd();
  // The title already says all of an absence.
  const quoted = kind === "absence" || !start ? [] : [`“${start}${start === words ? "" : "…"}”`];

  return [`${school.name}: ${title}`, ...quoted, getPageUrl({ language, link })].join("\n");
}

/** One about each child, or the same few, before a second about any. */
function pickAsked(talks: readonly Open[]): Open[] {
  const byChild = [...Map.groupBy(talks, ({ about }) => about).values()];

  return [
    ...byChild.flatMap(([newest]) => newest ?? []),
    ...byChild.flatMap(([, ...others]) => others),
  ].slice(0, MOST_ASKED);
}

/**
 * Nobody can tell which message this answers, so it answers none: one child's words under another's name are worse
 * than a question. They get a link to each, once for the same messages, however many texts they write in a row.
 */
async function askWhich({
  reply: { channel, from },
  talks,
}: {
  reply: Replied;
  talks: readonly GotTalk[];
}): Promise<void> {
  const opened = await Promise.all(talks.map((talk) => openTalk(talk)));
  const asked = pickAsked(opened.filter((one) => one !== null));
  const [newest] = asked;
  const writeBack = openChannels().get(channel)?.writeBack;

  if (!newest || !writeBack) {
    reportFailure("An answer by phone couldn't be kept", { key: "schoolReply" });
    return;
  }

  const about = asked.map(({ deliveryId }) => deliveryId).join(",");
  const taken = await takeTry({ key: `school-which:${digestPhone(`${from}:${about}`)}`, limit: 1 });

  if (!taken) {
    return;
  }

  const { which } = getFamilyWords(newest.seen.language);
  const words = [which, ...asked.map((one) => toLines(one))].join("\n\n");
  const { result } = await writeBack({ address: from, words });

  if (result !== "sent") {
    // Whoever wrote thinks the school knows, so the next time they write we ask again, and somebody of ours looks.
    await returnTry(taken);
    reportFailure("A family couldn't be asked which message it answers", { key: "schoolReply" });
  }
}

/** Whether it's saved, now or when we were first told. */
const isKept = (answer: { reason?: string; status: string }) =>
  answer.status === "ready" || (answer.status === "refused" && answer.reason === "alreadySent");

/** Saves their words where a tap on the page would. */
async function saveAnswer({ copy, reply }: { copy: Copy; reply: Replied }): Promise<void> {
  const { deliveryId, schoolId, way } = copy;
  const tapped = readChoice(reply.choice);
  const link = makeDeliveryLink({ deliveryId, now: new Date(), schoolId, way });

  const sent = {
    choice: tapped?.key ?? null,
    deliveryId,
    voice: await keepVoice({ deliveryId, schoolId, voice: reply.voice }),
    words: tapped ? null : reply.words,
  };

  const answer = await changeByLink(link, answerMessage, sent, { key: toKey(reply, deliveryId) });

  if (!isKept(answer)) {
    // Their phone was taken out, or the child left: nobody at the school sees it, so somebody of ours knows.
    reportFailure("An answer by phone couldn't be kept", { key: "schoolReply" });
  }
}

/** Puts them beside a child's open case, for the office to read. */
async function bringTo({
  childId,
  copies,
  reply,
}: {
  childId: string;
  copies: readonly GotCopy[];
  reply: Replied;
}): Promise<void> {
  const copy = await openTalk({ copies });

  // Whoever has this phone hears nothing about that child anymore.
  if (!copy) {
    return;
  }

  const { deliveryId, link, schoolId } = copy;
  const voice = await keepVoice({ deliveryId, schoolId, voice: reply.voice });
  const sent = { childId, deliveryId, voice, words: reply.words };
  const answer = await changeByLink(link, bringWords, sent, { key: toKey(reply, childId) });

  // Closed while they were on their way, there's nobody left to look for.
  if (!isKept(answer) && !(answer.status === "refused" && answer.reason === "noOpenCase")) {
    reportFailure("Words about a missing child couldn't be kept", { key: "schoolReply" });
  }
}

/**
 * A child of this phone may be missing today, so whoever looks for them reads what was written there, whatever it
 * answers. One that fails stops no other: the provider then tells us again.
 */
async function bringToCases({
  got,
  known,
  reply,
}: {
  got: readonly GotCopy[];
  /** Children whose case has these words already, as an answer. */
  known: readonly string[];
  reply: Replied;
}): Promise<void> {
  const childIds = new Set(got.flatMap(({ withCase }) => withCase));

  // oxlint-disable-next-line zoonk/no-silent-catch -- The first that failed is thrown again below.
  const brought = await Promise.allSettled(
    [...childIds]
      .filter((childId) => !known.includes(childId))
      .map((childId) =>
        bringTo({ childId, copies: got.filter((one) => one.withCase.includes(childId)), reply }),
      ),
  );

  const failed = brought.find((one) => one.status === "rejected");

  if (failed) {
    throw failed.reason;
  }
}

/** The children whose absence a copy asks about, when these words were its answer. */
const listAnswered = (copies: readonly GotCopy[]) =>
  copies.flatMap(({ delivery }) => (delivery.message.absenceId ? delivery.childIds : []));

/** The very message they tapped a button of, or quoted. */
function findNamed({ got, reply }: { got: readonly GotCopy[]; reply: Replied }): Copy | null {
  const tapped = readChoice(reply.choice);

  const quoted =
    reply.quotes === null
      ? undefined
      : got.find(
          ({ delivery, way }) => readTries(delivery.tries)[way]?.providerId === reply.quotes,
        );

  return (tapped && readDeliveryLink(tapped.link, new Date())) ?? (quoted ? toCopy(quoted) : null);
}

/**
 * Words that say nothing about which message they answer. They're an answer only when one thing is still being talked
 * about on that phone, in any school: which message went there last says nothing.
 */
async function placeWords({ got, reply }: { got: readonly GotCopy[]; reply: Replied }) {
  const { live, talks } = readGotTalks({ got, now: new Date() });
  const [only, other] = live;

  if (!only || other || reply.quotes !== null) {
    await askWhich({ reply, talks: live.length > 0 ? live : talks });
    await bringToCases({ got, known: [], reply });
    return;
  }

  const [newest] = only.copies;
  const copy = (await openTalk(only)) ?? (newest && toCopy(newest));

  if (copy) {
    await saveAnswer({ copy, reply });
    await bringToCases({ got, known: listAnswered(only.copies), reply });
  }
}

/** An answer by text or WhatsApp, saved where it says it belongs or where it can only belong. */
export async function receiveReply(event: Replied): Promise<void> {
  // A phone sends longer ones than the page takes, and the start of what they said is better than nothing.
  const reply = { ...event, words: event.words.slice(0, MAX_WORDS) };
  const got = await listGot({ now: new Date(), phone: reply.from });
  const named = findNamed({ got, reply });

  if (got.length === 0 && !named) {
    // Nobody we wrote to this month. The words are nobody's to read here, so only that it happened is kept.
    reportFailure("An answer came from a phone no school wrote to", { key: "schoolReply" });
    return;
  }

  if (readStop(reply)) {
    const copies = named ? [named] : got.map((one) => toCopy(one));
    await Promise.all(copies.map((copy) => stopPhone({ copy, from: reply.from })));
    return;
  }

  if (named) {
    await saveAnswer({ copy: named, reply });
    return;
  }

  const saved = await listSaved({ got, reply });

  if (saved.length === 0) {
    await placeWords({ got, reply });
    return;
  }

  // Told of it again. A case it didn't reach gets it now, and what was sent since isn't what it's about.
  const keys = new Set(saved.map(({ key }) => key));

  const before = got.filter(({ delivery }) =>
    saved.some(({ createdAt }) => delivery.message.createdAt < createdAt),
  );

  const answered = before.filter(({ delivery }) => keys.has(toKey(reply, delivery.id)));
  await bringToCases({ got: before, known: listAnswered(answered), reply });
}
