import "server-only";
import { type ContactWhereInput } from "@zoonk/db";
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
import { type StoredFile } from "./message-files";
import { type GotCopy, digestPhone, listGot } from "./reply-keys";
import { type SeenMessage, seeMessage } from "./see-message";
import { storeAnswerFile } from "./store-answer-file";
import { type GotTalk, listGotTalks } from "./talked-about";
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
    const delivery = await db.messageDelivery.findUnique({ where: { id: deliveryId } });
    const id = readTries(delivery?.tries ?? [])[way]?.contactId;
    // As the school wrote it, which isn't always as the provider does.
    const written = id ? await db.contact.findUnique({ where: { id } }) : null;

    const contact = {
      address: { in: [from, written?.address ?? from] },
      channel: { in: ["text", "whatsapp"] },
    } satisfies ContactWhereInput;

    await db.contact.updateMany({ data: { stoppedAt: new Date() }, where: contact });
    await db.schoolSession.deleteMany({ where: { contact } });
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

/** The same key each time a provider tells us of one reply, so telling us twice saves it once where it goes. */
function toKey({ channel, id }: Replied, { deliveryId }: Copy): string {
  return digestSecret(`reply:${channel}:${id}:${deliveryId}`).replace(
    /^(?<a>.{8})(?<b>.{4})(?<c>.{4})(?<d>.{4})(?<e>.{12}).*$/u,
    "$<a>-$<b>-$<c>-$<d>-$<e>",
  );
}

/** When these very words were first saved, wherever they went then. Null the first time we're told of them. */
async function findHeardAt({
  copies,
  reply,
}: {
  copies: readonly Copy[];
  reply: Replied;
}): Promise<Date | null> {
  const heard = await Promise.all(
    [...Map.groupBy(copies, ({ schoolId }) => schoolId)].map(([schoolId, ofSchool]) =>
      workInSchool(schoolId, ({ db }) =>
        db.schoolReceipt.findFirst({
          orderBy: { createdAt: "asc" },
          where: { key: { in: ofSchool.map((copy) => toKey(reply, copy)) } },
        }),
      ),
    ),
  );

  const [first = null] = heard
    .flatMap((receipt) => receipt?.createdAt ?? [])
    .toSorted((a, b) => a.getTime() - b.getTime());

  return first;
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
async function openTalk({ copies }: GotTalk): Promise<Open | null> {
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

/** Saves their words where a tap on the page would, or only brings them to the office when they may be about more. */
async function saveReply({
  copy,
  isSure,
  reply,
}: {
  copy: Copy;
  isSure: boolean;
  reply: Replied;
}): Promise<void> {
  const { deliveryId, schoolId, way } = copy;
  const tapped = readChoice(reply.choice);
  const link = makeDeliveryLink({ deliveryId, now: new Date(), schoolId, way });
  const voice = await keepVoice({ deliveryId, schoolId, voice: reply.voice });
  const { words } = reply;
  const key = toKey(reply, copy);

  const answer = await (isSure
    ? changeByLink(
        link,
        answerMessage,
        { choice: tapped?.key ?? null, deliveryId, voice, words: tapped ? null : words },
        { key },
      )
    : changeByLink(link, bringWords, { deliveryId, voice, words }, { key }));

  const isKept =
    answer.status === "ready" || (answer.status === "refused" && answer.reason === "alreadySent");

  if (!isKept) {
    // Their phone was taken out, or the child left: nobody at the school sees it, so somebody of ours knows.
    reportFailure("An answer by phone couldn't be kept", { key: "schoolReply" });
  }
}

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

/** The words reach every one of these, and one that fails stops no other: the provider then tells us again. */
async function saveEach({
  isSure,
  reply,
  talks,
}: {
  isSure: boolean;
  reply: Replied;
  talks: readonly GotTalk[];
}): Promise<void> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The first that failed is thrown again below.
  const saved = await Promise.allSettled(
    talks.map(async (talk) => {
      const [newest] = talk.copies;
      const copy = (await openTalk(talk)) ?? (newest && toCopy(newest));
      return copy && saveReply({ copy, isSure, reply });
    }),
  );

  const failed = saved.find((one) => one.status === "rejected");

  if (failed) {
    throw failed.reason;
  }
}

/**
 * Words that say nothing about which message they answer. They're an answer only when one thing is still being talked
 * about on that phone, in any school: which message went there last says nothing. A missing child's office reads them
 * either way.
 */
async function placeWords({ got, reply }: { got: readonly GotCopy[]; reply: Replied }) {
  const talks = listGotTalks({ got, now: new Date() });
  const live = talks.filter(({ isOpen }) => isOpen);

  if (live.length === 1 && reply.quotes === null) {
    await saveEach({ isSure: true, reply, talks: live });
    return;
  }

  await askWhich({ reply, talks: live.length > 0 ? live : talks });
  await saveEach({ isSure: false, reply, talks: live.filter(({ isMissing }) => isMissing) });
}

/** An answer by text or WhatsApp, saved where it says it belongs or where it can only belong. */
export async function receiveReply(reply: Replied): Promise<void> {
  const got = await listGot({ now: new Date(), phone: reply.from });
  const named = findNamed({ got, reply });
  const copies = named ? [named] : got.map((one) => toCopy(one));

  if (copies.length === 0) {
    // Nobody we wrote to this month. The words are nobody's to read here, so only that it happened is kept.
    reportFailure("An answer came from a phone no school wrote to", { key: "schoolReply" });
    return;
  }

  if (readStop(reply)) {
    await Promise.all(copies.map((copy) => stopPhone({ copy, from: reply.from })));
    return;
  }

  const heardAt = await findHeardAt({ copies, reply });

  if (!heardAt) {
    await (named ? saveReply({ copy: named, isSure: true, reply }) : placeWords({ got, reply }));
    return;
  }

  // Told of it again. A missing child it didn't reach gets it now, and what was sent since isn't what it's about.
  const before = got.filter(({ delivery }) => delivery.message.createdAt < heardAt);
  const missing = listGotTalks({ got: before, now: new Date() }).filter((one) => one.isMissing);
  await saveEach({ isSure: false, reply, talks: named ? [] : missing });
}
