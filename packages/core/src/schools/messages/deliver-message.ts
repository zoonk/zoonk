import "server-only";
import { randomUUID } from "node:crypto";
import {
  type MessageDeliveryGetPayload,
  type MessageDeliveryInclude,
  type MessageDeliveryUpdateInput,
} from "@zoonk/db";
import { isValidLocale } from "@zoonk/utils/locale";
import { API_URL, SCHOOLS_URL } from "@zoonk/utils/url";
import { checkOpen } from "../access/check-open";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { delaySchoolWork, finishSchoolWork } from "../due/school-due";
import { makeDeliveryLink } from "../sessions/delivery-link";
import { toJson } from "../work/to-json";
import { type Channel, type OutgoingMessage, type SendOutcome } from "./channels/channel";
import { openChannels } from "./channels/open-channels";
import { toReference } from "./delivery-reference";
import { type DeliveryTry, readTries } from "./delivery-tries";
import { getFamilyWords, joinNames } from "./family-words/family-words";
import { readAsks, showsMarks } from "./message-asks";
import { SENDING_MS, type SendingChannel, listWaysToReach, planDelivery } from "./plan-delivery";
import { afterQuietHours } from "./quiet-hours";
import { pickLanguage, readChildNames, readMessageFor } from "./read-message";
import { rememberSent } from "./reply-keys";

export const DELIVERY_WORK = "sendDelivery";

type DeliveryWork = { rowId: string; schoolId: string };

/** More ways than anybody has, so a mistake here can't write to someone for ever. */
const MOST_STEPS = 12;

const include = {
  message: { include: { absence: { select: { state: true } } } },
  person: { include: { contacts: { orderBy: { createdAt: "asc" } } } },
} satisfies MessageDeliveryInclude;

type DeliveryRow = MessageDeliveryGetPayload<{ include: typeof include }>;

/** Held until the transaction ends, so two workers never decide about one copy together. */
async function holdDelivery(db: SchoolsDb, id: string): Promise<DeliveryRow | null> {
  await db.$queryRaw`SELECT id FROM message_deliveries WHERE id = ${id}::uuid FOR UPDATE`;

  // The class can't see the child in between: it waits for this, or this sees that it did.
  await db.$queryRaw`
    SELECT absence.id FROM absences absence JOIN school_messages message ON message.absence_id = absence.id
      JOIN message_deliveries delivery ON delivery.message_id = message.id
    WHERE delivery.id = ${id}::uuid FOR SHARE OF absence`;

  return db.messageDelivery.findUnique({ include, where: { id } });
}

/** The children of this copy its person may hear about right now. Custody is read at the moment it goes. */
async function listTheirChildren(db: SchoolsDb, delivery: DeliveryRow): Promise<string[]> {
  const guardians = await db.guardian.findMany({
    select: { childId: true },
    where: {
      adultId: delivery.personId,
      childId: { in: delivery.childIds },
      getsMessages: true,
      ...(showsMarks(delivery.message.asks) && { maySee: true }),
    },
  });

  return guardians.map(({ childId }) => childId);
}

/** Nothing is left to say: they answered, or the child turned up or was explained by someone else. */
function isOver({ answeredAt, message }: DeliveryRow): boolean {
  const isAbout = readAsks(message.asks)?.kind === "absence";
  return answeredAt !== null || (isAbout && message.absence?.state !== "asked");
}

function getPageUrl({ language, link }: { language: string; link: string }): string {
  const path = isValidLocale(language) && language !== "en" ? `/${language}/m` : "/m";
  return `${SCHOOLS_URL}${path}#${link}`;
}

async function toOutgoing({
  childIds,
  db,
  delivery,
  school,
  tried,
}: {
  childIds: string[];
  db: SchoolsDb;
  delivery: DeliveryRow;
  school: SchoolFacts;
  tried: DeliveryTry;
}): Promise<OutgoingMessage> {
  const { message, person } = delivery;

  const contacts = person.contacts.toSorted(
    (a, b) => Number(b.id === tried.contactId) - Number(a.id === tried.contactId),
  );

  const language = pickLanguage({ contacts, person, school });
  const composed = await readMessageFor({ childIds, db, language, message });
  const link = makeDeliveryLink({ deliveryId: delivery.id, now: tried.at, schoolId: school.id });
  const url = getPageUrl({ language, link });

  return {
    action: composed.action,
    child: joinNames(await readChildNames(db, childIds), language),
    choices:
      message.absenceId === null
        ? []
        : composed.choices.map(({ key, label }) => ({ label, payload: `${link}:${key}` })),
    language,
    reference: toReference({ deliveryId: delivery.id, schoolId: school.id, tryId: tried.id }),
    school: school.name,
    stop: {
      oneClickUrl: `${API_URL}/messages/stop?link=${link}`,
      url,
      words: getFamilyWords(language).stop,
    },
    title: composed.title,
    url,
    words: composed.words,
  };
}

type Step =
  | {
      address: string;
      channel: Channel;
      outgoing: OutgoingMessage;
      personId: string;
      tried: DeliveryTry;
      what: "send";
    }
  | { address: string; channel: Channel | null; tried: DeliveryTry; url: string; what: "lookUp" }
  | { what: "over" };

const OVER: Step = { what: "over" };

/**
 * Decides what to do for one copy now, and writes it down before anything leaves. Whatever happens after, the
 * next one to look knows what was tried. Null right to hear about the child, and nothing goes.
 */
async function planStep({
  channels,
  db,
  now,
  school,
  work: { rowId },
}: {
  channels: ReadonlyMap<SendingChannel, Channel>;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
  work: DeliveryWork;
}): Promise<Step> {
  const due = { kind: DELIVERY_WORK, rowId } as const;
  const delivery = await holdDelivery(db, rowId);

  if (!delivery || isOver(delivery)) {
    await finishSchoolWork(db, due);
    return OVER;
  }

  const save = (data: MessageDeliveryUpdateInput) =>
    db.messageDelivery.update({ data, where: { id: rowId } });

  const childIds = await listTheirChildren(db, delivery);
  const asked = { action: "change", area: "messages", audiences: ["staff"] } as const;

  if (childIds.length === 0 || checkOpen(school, asked) !== "open") {
    await save({ state: "stopped" });
    await finishSchoolWork(db, due);
    return OVER;
  }

  const { isUrgent } = delivery.message;
  const { quietHours: quiet } = school.settings;
  const mayGoAt = isUrgent ? now : afterQuietHours({ now, quiet, timeZone: school.timeZone });

  if (mayGoAt > now) {
    await delaySchoolWork(db, { ...due, dueAt: mayGoAt });
    return OVER;
  }

  const tries = readTries(delivery.tries);
  const { contacts } = delivery.person;
  const ways = listWaysToReach({ channels: new Set(channels.keys()), contacts });

  const plan = planDelivery({ isOpened: delivery.openedAt !== null, isUrgent, now, tries, ways });

  switch (plan.what) {
    case "done":
      await finishSchoolWork(db, due);
      return OVER;

    case "unreached":
      await save({ state: "unreached" });
      await finishSchoolWork(db, due);
      return OVER;

    case "wait":
      await delaySchoolWork(db, { ...due, dueAt: plan.until });
      return OVER;

    case "lookUp": {
      const { tried } = plan;
      const contact = contacts.find(({ id }) => id === tried.contactId);
      const channel = tried.channel === "call" ? null : (channels.get(tried.channel) ?? null);
      const link = makeDeliveryLink({ deliveryId: rowId, now: tried.at, schoolId: school.id });
      return { address: contact?.address ?? "", channel, tried, url: link, what: "lookUp" };
    }

    case "send": {
      const { contact } = plan;
      const channel = channels.get(contact.channel);

      if (!channel) {
        throw new Error(`Nothing sends by ${contact.channel} here`);
      }

      const tried: DeliveryTry = {
        at: now,
        channel: contact.channel,
        contactId: contact.id,
        id: randomUUID(),
        providerId: null,
        result: null,
      };

      await save({ state: "sending", tries: toJson([...tries, tried]) });
      // Sooner than a sweep's own ten minutes: if this worker dies now, someone looks at it right after.
      await delaySchoolWork(db, { ...due, dueAt: new Date(now.getTime() + SENDING_MS) });

      const outgoing = await toOutgoing({ childIds, db, delivery, school, tried });
      const { personId } = delivery;
      return { address: contact.address, channel, outgoing, personId, tried, what: "send" };
    }

    default:
      return plan satisfies never;
  }
}

/** Keeps what became of a try. A report that comes later says more than what we were told as it left. */
export async function saveTryResult({
  db,
  now,
  outcome,
  rowId,
  tryId,
}: {
  db: SchoolsDb;
  now: Date;
  outcome: { providerId?: string | null; result: NonNullable<DeliveryTry["result"]> };
  rowId: string;
  tryId: string;
}): Promise<{ isLast: boolean; tried: DeliveryTry } | null> {
  const delivery = await holdDelivery(db, rowId);
  const tries = delivery ? readTries(delivery.tries) : [];
  const tried = tries.find(({ id }) => id === tryId);

  if (!delivery || !tried) {
    return null;
  }

  const { providerId = tried.providerId, result } = outcome;
  const isLast = tries.at(-1)?.id === tryId;
  const isWaiting = delivery.state === "sending" || delivery.state === "waiting";

  await db.messageDelivery.update({
    data: {
      ...(isLast && result === "sent" && delivery.state !== "stopped" && { state: "sent" }),
      ...(isLast && result !== "sent" && isWaiting && { state: "waiting" }),
      tries: toJson(tries.map((one) => (one === tried ? { ...one, providerId, result } : one))),
    },
    where: { id: rowId },
  });

  if (result === "gone" || result === "stopped") {
    await db.contact.updateMany({
      data: result === "gone" ? { returnedAt: now } : { stoppedAt: now },
      where: { id: tried.contactId },
    });
  }

  return { isLast, tried };
}

async function takeStep(step: Exclude<Step, { what: "over" }>): Promise<SendOutcome> {
  const { address, channel, tried } = step;

  if (step.what === "send") {
    const outcome = await step.channel.send({ ...step.outgoing, address });

    if (outcome.result !== "unknown") {
      return outcome;
    }
  }

  const url = step.what === "send" ? step.outgoing.url : step.url;
  return (await channel?.lookUp?.({ address, at: tried.at, url })) ?? { result: "unknown" };
}

/**
 * Sends one person's copy of a message, by one way at a time until one takes it. The try is written before it
 * leaves and never sent again, so a worker that dies in the middle leaves a question, not a second message.
 */
export async function deliverMessage(work: DeliveryWork): Promise<void> {
  const { rowId, schoolId } = work;
  const channels = openChannels();

  for (let taken = 0; taken < MOST_STEPS; taken += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Each way waits for what the one before it said.
    const step = await workInSchool(schoolId, ({ db, school }) =>
      planStep({ channels, db, now: new Date(), school, work }),
    );

    if (!step || step.what === "over") {
      return;
    }

    // oxlint-disable-next-line no-await-in-loop -- As above.
    const outcome = await takeStep(step);

    // oxlint-disable-next-line no-await-in-loop -- As above.
    const saved = await workInSchool(schoolId, ({ db }) =>
      saveTryResult({ db, now: new Date(), outcome, rowId, tryId: step.tried.id }),
    );

    if (
      saved &&
      outcome.result === "sent" &&
      step.what === "send" &&
      step.channel.kind !== "email"
    ) {
      const { address: phone, personId, tried } = step;
      const { providerId } = outcome;
      const sent = { deliveryId: rowId, now: tried.at, personId, phone, providerId, schoolId };
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await rememberSent(sent);
    }
  }
}
