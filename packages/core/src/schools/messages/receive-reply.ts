import "server-only";
import { type ContactWhereInput } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { returnTry, takeTry } from "../access/daily-tries";
import { askByLink, changeByLink } from "../access/run-by-link";
import { digestSecret } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { makeDeliveryLink, readDeliveryLink } from "../sessions/delivery-link";
import { answerMessage } from "./answer-message";
import { type ProviderEvent } from "./channels/channel";
import { openChannels } from "./channels/open-channels";
import { readWhatsAppVoice } from "./channels/whatsapp";
import { readTries } from "./delivery-tries";
import { getFamilyWords } from "./family-words/family-words";
import { type StoredFile } from "./message-files";
import { type Answerable, digestPhone, listAnswerable } from "./reply-keys";
import { type SeenMessage, seeMessage } from "./see-message";
import { storeAnswerFile } from "./store-answer-file";
import { getPageUrl } from "./to-outgoing";

type Replied = Extract<ProviderEvent, { kind: "reply" }>;

/** One of a school's messages, by the try that brought it to this phone. */
type Copy = Pick<Answerable, "deliveryId" | "schoolId" | "way">;
/** One that its own link still opens, as it reads today. */
type Open = Answerable & { link: string; seen: SeenMessage };

/** As many as somebody reads on a phone. The page of each one leads to all of them. */
const MOST_ASKED = 6;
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

/** The same key each time a provider tells us of one message, so telling us twice saves it once. */
function toKey({ channel, id }: Replied): string {
  return digestSecret(`reply:${channel}:${id}`).replace(
    /^(?<a>.{8})(?<b>.{4})(?<c>.{4})(?<d>.{4})(?<e>.{12}).*$/u,
    "$<a>-$<b>-$<c>-$<d>-$<e>",
  );
}

async function wasHeard({ copies, key }: { copies: readonly Copy[]; key: string }) {
  const schoolIds = [...new Set(copies.map(({ schoolId }) => schoolId))];

  const heard = await Promise.all(
    schoolIds.map((schoolId) =>
      workInSchool(schoolId, ({ db }) => db.schoolReceipt.count({ where: { key } })),
    ),
  );

  return heard.some((count) => (count ?? 0) > 0);
}

/** Null where the link opens nothing anymore, or nobody may answer there. */
async function open(copy: Answerable): Promise<Open | null> {
  const { deliveryId, schoolId, way } = copy;
  const link = makeDeliveryLink({ deliveryId, now: new Date(), schoolId, way });
  const seen = await askByLink(link, seeMessage, { deliveryId });
  return seen.status === "ready" && seen.data.mayAnswer ? { ...copy, link, seen: seen.data } : null;
}

/** The newest that still opens. Two parents who share a phone each got a copy of the same message. */
async function openTalk(copies: readonly Answerable[]): Promise<Open | null> {
  const opened = await Promise.all(copies.map((copy) => open(copy)));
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
  talks: readonly Answerable[][];
}): Promise<void> {
  const opened = await Promise.all(talks.map((copies) => openTalk(copies)));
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

/** Saves their words where a tap on the page would. Telling us twice of one reply saves it once. */
async function saveReply({ copy, reply }: { copy: Copy; reply: Replied }): Promise<void> {
  const { deliveryId, schoolId, way } = copy;
  const tapped = readChoice(reply.choice);
  const link = makeDeliveryLink({ deliveryId, now: new Date(), schoolId, way });

  const sent = {
    choice: tapped?.key ?? null,
    deliveryId,
    voice: await keepVoice({ deliveryId, schoolId, voice: reply.voice }),
    words: tapped ? null : reply.words,
  };

  const answer = await changeByLink(link, answerMessage, sent, { key: toKey(reply) });

  if (answer.status !== "ready") {
    // Their phone was taken out, or the child left: nobody at the school sees it, so somebody of ours knows.
    reportFailure("An answer by phone couldn't be kept", { key: "schoolReply" });
  }
}

/** The very message they tapped a button of, or quoted. A quote we don't know is no reason to pick another. */
function findNamed({ got, reply }: { got: readonly Answerable[]; reply: Replied }): Copy | null {
  const tapped = readChoice(reply.choice);

  return (
    (tapped && readDeliveryLink(tapped.link, new Date())) ??
    got.find(({ providerId }) => providerId !== null && providerId === reply.quotes) ??
    null
  );
}

/**
 * An answer by text or WhatsApp. It's saved where it says it belongs, or where it can only belong: the one talk
 * that phone has. Which message went there last says nothing, since a phone may have children in two schools.
 */
export async function receiveReply(reply: Replied): Promise<void> {
  const got = await listAnswerable(reply.from);
  const named = findNamed({ got, reply });
  const copies = named ? [named] : got;

  if (copies.length === 0) {
    // Nobody we wrote to this month. The words are nobody's to read here, so only that it happened is kept.
    reportFailure("An answer came from a phone no school wrote to", { key: "schoolReply" });
    return;
  }

  if (readStop(reply)) {
    await Promise.all(copies.map((copy) => stopPhone({ copy, from: reply.from })));
    return;
  }

  // Another message may have gone there since we first heard this one, and it still isn't about that.
  if (await wasHeard({ copies, key: toKey(reply) })) {
    return;
  }

  const talks = [
    ...Map.groupBy(got, ({ about, schoolId, talkId }) =>
      [schoolId, talkId, about].join(","),
    ).values(),
  ];

  const [only = [], other] = talks;
  const isOnlyOne = !other && !reply.quotes;
  const copy = named ?? (isOnlyOne ? ((await openTalk(only)) ?? only[0]) : null);

  await (copy ? saveReply({ copy, reply }) : askWhich({ reply, talks }));
}
