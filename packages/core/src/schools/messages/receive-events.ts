import "server-only";
import { type ContactWhereInput } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { changeByLink } from "../access/run-by-link";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import { oweSchoolWork } from "../due/school-due";
import { makeDeliveryLink, readDeliveryLink } from "../sessions/delivery-link";
import { answerMessage } from "./answer-message";
import { type ProviderEvent } from "./channels/channel";
import { readWhatsAppVoice } from "./channels/whatsapp";
import { saveTryResult, toDeliveryKind } from "./deliver-message";
import { readReference } from "./delivery-reference";
import { type StoredFile } from "./message-files";
import { findAnswered } from "./reply-keys";
import { storeAnswerFile } from "./store-answer-file";

type Reported = Extract<ProviderEvent, { kind: "report" }>;
type Replied = Extract<ProviderEvent, { kind: "reply" }>;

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

/**
 * What became of one we sent. An address nobody has sends the message another way at once, and one the person
 * read counts as opened.
 */
async function receiveReport({ reference, result }: Reported): Promise<void> {
  const named = readReference(reference);

  if (!named) {
    return;
  }

  const { deliveryId, schoolId, tryId } = named;
  const now = new Date();

  await workInSchool(schoolId, async ({ db }) => {
    const outcome = { result: result === "read" ? ("sent" as const) : result };
    const saved = await saveTryResult({ db, now, outcome, rowId: deliveryId, tryId });

    if (result === "read") {
      await db.messageDelivery.updateMany({
        data: { openedAt: now },
        where: { id: deliveryId, openedAt: null },
      });
    }

    if (saved?.isLast && outcome.result !== "sent") {
      await oweSchoolWork(db, { dueAt: now, kind: toDeliveryKind(saved), rowId: deliveryId });
    }
  });

  revalidateCacheTags([getSchoolTag({ area: "messages", schoolId })]);
}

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
async function stopPhone({ phone, schoolId }: { phone: string; schoolId: string }): Promise<void> {
  const contact = {
    address: phone,
    channel: { in: ["text", "whatsapp"] },
  } satisfies ContactWhereInput;

  await workInSchool(schoolId, async ({ db }) => {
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

/** An answer by text or WhatsApp, which lands where a tap on the page would. */
async function receiveReply(reply: Replied): Promise<void> {
  const now = new Date();
  const tapped = readChoice(reply.choice);
  const named = tapped && readDeliveryLink(tapped.link, now);
  const found = named ?? (await findAnswered({ phone: reply.from, quotes: reply.quotes }));

  if (!found) {
    // Nobody we wrote to this month. The words are nobody's to read here, so only that it happened is kept.
    reportFailure("An answer came from a phone no school wrote to", { key: "schoolReply" });
    return;
  }

  const { deliveryId, schoolId, way } = found;

  if (readStop(reply)) {
    await stopPhone({ phone: reply.from, schoolId });
    return;
  }

  const link = makeDeliveryLink({ deliveryId, now, schoolId, way });

  const answer = await changeByLink(link, answerMessage, {
    choice: tapped?.key ?? null,
    deliveryId,
    voice: await keepVoice({ deliveryId, schoolId, voice: reply.voice }),
    words: tapped ? null : reply.words,
  });

  if (answer.status !== "ready") {
    // Their phone was taken out, or the child left: nobody at the school sees it, so somebody of ours knows.
    reportFailure("An answer by phone couldn't be kept", { key: "schoolReply" });
  }
}

/** Everything a provider told us in one call. One that fails is asked for again by the provider itself. */
export async function receiveEvents(events: readonly ProviderEvent[]): Promise<void> {
  for (const event of events) {
    // oxlint-disable-next-line no-await-in-loop -- In the order they happened: read comes after sent.
    await (event.kind === "report" ? receiveReport(event) : receiveReply(event));
  }
}
