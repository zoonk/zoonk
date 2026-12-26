import "server-only";
import { type z } from "zod";
import { isOwnStop, readTries } from "../messages/delivery-tries";
import { readDeliveryLink } from "../sessions/delivery-link";
import { type SchoolArea } from "./areas";
import {
  type ChangeCapability,
  type SchoolCapability,
  type SeeCapability,
} from "./define-school-capability";
import { type SchoolReader } from "./reader";
import { runChange } from "./run-change";
import { runRead } from "./run-read";
import { type Outcome, type SchoolAnswer } from "./school-answer";
import { readSchoolsAndTheirs } from "./school-facts";
import { workInSchool } from "./work-in-school";

export type LinkAnswer<Data> = SchoolAnswer<Data> | { status: "linkEnded" };

/**
 * Whoever holds a message's link, whatever session their browser has: they're its person for that message
 * alone, for as long as the school writes to the phone or address that link went to. Custody is read by the runner
 * with each use, as for everyone.
 */
async function readLinkReader(
  link: string,
  { isUndo }: { isUndo: boolean },
): Promise<SchoolReader | "linkEnded" | null> {
  const opened = readDeliveryLink(link, new Date());

  if (!opened || opened.hasEnded) {
    return opened && "linkEnded";
  }

  const { deliveryId, schoolId, way } = opened;

  const delivery = await workInSchool(schoolId, async ({ db }) => {
    const found = await db.query.messageDeliveries.findFirst({
      columns: { personId: true, tries: true },
      where: { id: deliveryId },
    });

    const tried = readTries(found?.tries ?? []).at(way);

    const contact =
      tried &&
      (await db.query.contacts.findFirst({
        columns: { stoppedAt: true },
        where: { id: tried.contactId },
      }));

    // Taken out, it may never have been theirs, so there's nobody here to send a code to either.
    return found && contact ? { contact, personId: found.personId, tried } : null;
  });

  if (!delivery) {
    return null;
  }

  const { contact, personId, tried } = delivery;

  if (contact.stoppedAt && !(isUndo && isOwnStop({ contact, now: new Date(), tried }))) {
    return "linkEnded";
  }

  return {
    caller: { kind: "family", places: [{ deliveryId, personId, schoolId }] },
    schools: await readSchoolsAndTheirs([schoolId]),
  };
}

/** Turning messages back on is the one thing left to do at an address that was just stopped from here. */
function isTurningBackOn({
  capability,
  sent,
}: {
  capability: Pick<SchoolCapability, "name">;
  sent: Record<string, unknown>;
}): boolean {
  return capability.name === "stopMessages" && sent.stops === false;
}

async function withLink<Data>(
  link: string,
  run: (reader: SchoolReader) => Promise<Outcome>,
  { isUndo = false }: { isUndo?: boolean } = {},
): Promise<LinkAnswer<Data>> {
  const reader = await readLinkReader(link, { isUndo });

  if (reader === "linkEnded") {
    return { status: "linkEnded" };
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability's own `output` parsed it.
  return reader ? ((await run(reader)) as SchoolAnswer<Data>) : { status: "notFound" };
}

/** Reads the one message a link is for. */
export function askByLink<
  Area extends SchoolArea,
  Input extends z.ZodObject,
  Output extends z.ZodType,
>(
  link: string,
  capability: SeeCapability<Area, Input, Output>,
  sent: z.input<Input>,
): Promise<LinkAnswer<z.output<Output>>> {
  return withLink(link, (reader) => runRead({ capability, reader, sent }));
}

/** Changes what the one message a link is for lets its person change, such as their answer. */
export function changeByLink<
  Area extends SchoolArea,
  Input extends z.ZodObject,
  Output extends z.ZodType,
>(
  link: string,
  capability: ChangeCapability<Area, Input, Output>,
  sent: z.input<Input>,
  { key }: { key?: string } = {},
): Promise<LinkAnswer<z.output<Output>>> {
  const isUndo = isTurningBackOn({ capability, sent });
  return withLink(link, (reader) => runChange({ capability, key, reader, sent }), { isUndo });
}

/** The same for one picked by name. The permission test tries every capability there is with a link. */
export function runByLink({
  capability,
  key,
  link,
  sent,
}: {
  capability: SchoolCapability;
  key?: string;
  link: string;
  sent: Record<string, unknown>;
}): Promise<LinkAnswer<unknown>> {
  return withLink(
    link,
    (reader) =>
      capability.action === "change"
        ? runChange({ capability, key, reader, sent })
        : runRead({ capability, reader, sent }),
    { isUndo: isTurningBackOn({ capability, sent }) },
  );
}
