import "server-only";
import { type z } from "zod";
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

type LinkAnswer<Data> = SchoolAnswer<Data> | { status: "linkEnded" };

/**
 * Whoever holds a message's link, whatever session their browser has: they're its person for that message
 * alone. Custody is read by the runner with each use, as for everyone.
 */
async function readLinkReader(link: string): Promise<SchoolReader | "linkEnded" | null> {
  const opened = readDeliveryLink(link, new Date());

  if (!opened || opened.hasEnded) {
    return opened && "linkEnded";
  }

  const { deliveryId, schoolId } = opened;

  const delivery = await workInSchool(schoolId, ({ db }) =>
    db.messageDelivery.findUnique({ select: { personId: true }, where: { id: deliveryId } }),
  );

  return (
    delivery && {
      caller: { kind: "family", places: [{ deliveryId, personId: delivery.personId, schoolId }] },
      schools: await readSchoolsAndTheirs([schoolId]),
    }
  );
}

async function withLink<Data>(
  link: string,
  run: (reader: SchoolReader) => Promise<Outcome>,
): Promise<LinkAnswer<Data>> {
  const reader = await readLinkReader(link);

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
  return withLink(link, (reader) => runChange({ capability, key, reader, sent }));
}

/** The same for one picked by name, as the permission test does. */
export function runByLink({
  capability,
  link,
  sent,
}: {
  capability: SchoolCapability;
  link: string;
  sent: unknown;
}): Promise<LinkAnswer<unknown>> {
  return withLink(link, (reader) =>
    capability.action === "change"
      ? runChange({ capability, reader, sent })
      : runRead({ capability, reader, sent }),
  );
}
