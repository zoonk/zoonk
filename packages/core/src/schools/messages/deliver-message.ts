import "server-only";
import { randomUUID } from "node:crypto";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { isStillNews } from "../absences/who-heard";
import { checkOpen } from "../access/check-open";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { delaySchoolWork, finishSchoolWork } from "../due/school-due";
import { makeDeliveryLink } from "../sessions/delivery-link";
import { toJson } from "../work/to-json";
import { type Channel, type OutgoingMessage, type SendOutcome } from "./channels/channel";
import { openChannels } from "./channels/open-channels";
import { type DeliveryTry, readTries } from "./delivery-tries";
import { readAsks, showsMarks } from "./message-asks";
import { SENDING_MS, type SendingChannel, listWaysToReach, planDelivery } from "./plan-delivery";
import { afterQuietHours } from "./quiet-hours";
import { getPastDay } from "./read-message";
import { expectReply, settleReply } from "./reply-keys";
import { type DeliveryRow, findDelivery, toOutgoing } from "./to-outgoing";

export const DELIVERY_WORK = "sendDelivery";
export const URGENT_WORK = "sendUrgent";

/** Which line a copy waits in. A missing child's is never behind a school's letter to everyone. */
export function toDeliveryKind({
  isUrgent = false,
}: {
  isUrgent?: boolean;
}): typeof DELIVERY_WORK | typeof URGENT_WORK {
  return isUrgent ? URGENT_WORK : DELIVERY_WORK;
}

type DeliveryWork = { rowId: string; schoolId: string };

/** More ways than anybody has, so a mistake here can't write to someone for ever. */
const MOST_STEPS = 12;

/** Held until the transaction ends, so two workers never decide about one copy together. */
async function holdDelivery(db: SchoolsDb, id: string): Promise<DeliveryRow | null> {
  await db.execute(sql`SELECT id FROM message_deliveries WHERE id = ${id}::uuid FOR UPDATE`);

  // The class can't see the child in between: it waits for this, or this sees that it did.
  await db.execute(sql`
    SELECT absence.id FROM absences absence JOIN school_messages message ON message.absence_id = absence.id
      JOIN message_deliveries delivery ON delivery.message_id = message.id
    WHERE delivery.id = ${id}::uuid FOR SHARE OF absence`);

  const delivery = await findDelivery(db, id);
  return delivery ?? null;
}

/** The children of this copy its person may hear about right now. Custody is read at the moment it goes. */
async function listTheirChildren(db: SchoolsDb, delivery: DeliveryRow): Promise<string[]> {
  const guardians = await db.query.guardians.findMany({
    columns: { childId: true },
    where: {
      adultId: delivery.personId,
      childId: { in: [...delivery.childIds] },
      getsMessages: true,
      ...(showsMarks(delivery.message.asks) && { maySee: true }),
    },
  });

  return guardians.map(({ childId }) => childId);
}

/** Nothing is left to say: they answered, or it isn't so anymore. */
function isOver(delivery: DeliveryRow): boolean {
  const { answeredAt, message } = delivery;
  const { absence } = message;

  return (
    answeredAt !== null ||
    (absence !== null && !isStillNews({ absence, asks: readAsks(message.asks), copy: delivery }))
  );
}

type Step =
  | {
      address: string;
      channel: Channel;
      outgoing: OutgoingMessage;
      tried: DeliveryTry;
      what: "send";
    }
  | { address: string; channel: Channel | null; tried: DeliveryTry; url: string; what: "lookUp" }
  | { what: "over" };

const OVER: Step = { what: "over" };

type Asked = {
  channels: ReadonlyMap<SendingChannel, Channel>;
  db: SchoolsDb;
  delivery: DeliveryRow;
  now: Date;
  school: SchoolFacts;
};

const dueFor = ({ id, message }: Pick<DeliveryRow, "id" | "message">) => ({
  kind: toDeliveryKind(message),
  rowId: id,
});

/** Nothing more to do for this copy, with what its sender sees when it never got there. */
async function endWork({
  db,
  delivery,
  state,
}: Pick<Asked, "db" | "delivery"> & { state?: "stopped" | "unreached" }): Promise<Step> {
  if (state) {
    foundRow(
      await db
        .update(tables.messageDeliveries)
        .set({ state })
        .where(eq(tables.messageDeliveries.id, delivery.id))
        .returning({ id: tables.messageDeliveries.id }),
    );
  }

  await finishSchoolWork(db, dueFor(delivery));
  return OVER;
}

async function waitUntil({
  at,
  db,
  delivery,
}: Pick<Asked, "db" | "delivery"> & { at: Date }): Promise<Step> {
  await delaySchoolWork(db, { ...dueFor(delivery), dueAt: at });
  return OVER;
}

/** Writes a new try down before it leaves, with everything it says. */
async function startTry({
  channels,
  childIds,
  contact,
  db,
  delivery,
  now,
  school,
}: Asked & {
  childIds: string[];
  contact: { address: string; channel: SendingChannel; id: string };
}): Promise<Step> {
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

  foundRow(
    await db
      .update(tables.messageDeliveries)
      .set({ state: "sending", tries: toJson([...readTries(delivery.tries), tried]) })
      .where(eq(tables.messageDeliveries.id, delivery.id))
      .returning({ id: tables.messageDeliveries.id }),
  );

  // Sooner than a sweep's own ten minutes: if this worker dies now, someone looks at it right after.
  await waitUntil({ at: new Date(now.getTime() + SENDING_MS), db, delivery });

  const { address } = contact;

  if (contact.channel !== "email") {
    const way = readTries(delivery.tries).length;
    const { id: deliveryId, personId } = delivery;
    await expectReply({ db, deliveryId, personId, phone: address, tried, way });
  }

  const outgoing = await toOutgoing({ childIds, db, delivery, school, tried });
  return { address, channel, outgoing, tried, what: "send" };
}

function toLookUp({
  channels,
  delivery,
  school,
  tried,
}: Pick<Asked, "channels" | "delivery" | "school"> & { tried: DeliveryTry }): Step {
  const contact = delivery.person.contacts.find(({ id }) => id === tried.contactId);
  const channel = tried.channel === "call" ? null : (channels.get(tried.channel) ?? null);
  const way = readTries(delivery.tries).findIndex(({ id }) => id === tried.id);

  const link = makeDeliveryLink({
    deliveryId: delivery.id,
    now: tried.at,
    schoolId: school.id,
    way,
  });

  return { address: contact?.address ?? "", channel, tried, url: link, what: "lookUp" };
}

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
}: Omit<Asked, "delivery"> & { work: DeliveryWork }): Promise<Step> {
  const delivery = await holdDelivery(db, rowId);

  if (!delivery) {
    await finishSchoolWork(db, { kind: DELIVERY_WORK, rowId });
    await finishSchoolWork(db, { kind: URGENT_WORK, rowId });
    return OVER;
  }

  if (isOver(delivery)) {
    return endWork({ db, delivery });
  }

  const childIds = await listTheirChildren(db, delivery);
  const asked = { action: "change", area: "messages", audiences: ["staff"] } as const;

  if (childIds.length === 0 || checkOpen(school, asked) !== "open") {
    return endWork({ db, delivery, state: "stopped" });
  }

  // What's said about another day wakes nobody up.
  const isUrgent =
    delivery.message.isUrgent &&
    getPastDay({ absence: delivery.message.absence, now, timeZone: school.timeZone }) === null;

  const { quietHours: quiet } = school.settings;
  const mayGoAt = isUrgent ? now : afterQuietHours({ now, quiet, timeZone: school.timeZone });

  if (mayGoAt > now) {
    return waitUntil({ at: mayGoAt, db, delivery });
  }

  const plan = planDelivery({
    isOpened: delivery.openedAt !== null,
    isUrgent,
    now,
    tries: readTries(delivery.tries),
    ways: listWaysToReach({
      channels: new Set(channels.keys()),
      contacts: delivery.person.contacts,
    }),
  });

  switch (plan.what) {
    case "done":
      return endWork({ db, delivery });

    case "unreached":
      return endWork({ db, delivery, state: "unreached" });

    case "wait":
      return waitUntil({ at: plan.until, db, delivery });

    case "lookUp":
      return toLookUp({ channels, delivery, school, tried: plan.tried });

    case "send":
      return startTry({ channels, childIds, contact: plan.contact, db, delivery, now, school });

    default:
      return plan satisfies never;
  }
}

/** What a provider only says once it's sure, which being taken by it never undoes. */
const FAILED = new Set<DeliveryTry["result"]>(["gone", "returned", "stopped"]);

/**
 * Keeps what became of a try, whichever comes first: a provider may tell us that it came back before it answers that it
 * took it.
 */
export async function saveTryResult({
  db,
  now,
  outcome,
  rowId,
  tryId,
}: {
  db: SchoolsDb;
  now: Date;
  outcome: {
    phone?: string;
    providerId?: string | null;
    result: NonNullable<DeliveryTry["result"]>;
  };
  rowId: string;
  tryId: string;
}): Promise<{ isLast: boolean; isUrgent: boolean } | null> {
  const delivery = await holdDelivery(db, rowId);
  const tries = delivery ? readTries(delivery.tries) : [];
  const tried = tries.find(({ id }) => id === tryId);

  if (!delivery || !tried) {
    return null;
  }

  const { phone, providerId = tried.providerId } = outcome;
  const result = tried.result && FAILED.has(tried.result) ? tried.result : outcome.result;
  const isLast = tries.at(-1)?.id === tryId;
  // One that was taken and came back later is waiting again: nobody has it.
  const isOpen = delivery.state !== "stopped" && delivery.state !== "unreached";

  foundRow(
    await db
      .update(tables.messageDeliveries)
      .set({
        ...(isLast && result === "sent" && delivery.state !== "stopped" && { state: "sent" }),
        ...(isLast && result !== "sent" && isOpen && { state: "waiting" }),
        tries: toJson(tries.map((one) => (one === tried ? { ...one, providerId, result } : one))),
      })
      .where(eq(tables.messageDeliveries.id, rowId))
      .returning({ id: tables.messageDeliveries.id }),
  );

  await settleReply({ db, outcome: { phone, result }, tryId });

  if (result === "gone" || result === "stopped") {
    await db
      .update(tables.contacts)
      .set(result === "gone" ? { returnedAt: now } : { stoppedAt: now })
      .where(eq(tables.contacts.id, tried.contactId));
  }

  return { isLast, isUrgent: delivery.message.isUrgent };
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
    await workInSchool(schoolId, ({ db }) =>
      saveTryResult({ db, now: new Date(), outcome, rowId, tryId: step.tried.id }),
    );
  }
}
