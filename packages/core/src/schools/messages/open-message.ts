import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { readTries } from "./delivery-tries";

const onDelivery = z.strictObject({ deliveryId: uuidSchema() });
const target = ({ deliveryId }: { deliveryId: string }) => ({ delivery: deliveryId });

/**
 * Somebody touched the page a message opened. Being fetched never counts, since WhatsApp and mail scanners
 * fetch every link: a school would believe a mother knows when only a machine does.
 */
export const openMessage = defineSchoolChange({
  area: "messages",
  audiences: ["family", "staff"],
  input: onDelivery,
  isPassing: true,
  name: "openMessage",
  output: z.object({}),
  run: async ({ actor, db, now }, { deliveryId }) => {
    await db.messageDelivery.updateMany({
      data: { openedAt: now },
      where: { id: deliveryId, openedAt: null, personId: actor.personId },
    });

    return { after: {}, before: null, output: {} };
  },
  target,
});

/** "Stop" on a message: nothing more of this school's goes where this one went. */
export const stopMessages = defineSchoolChange({
  alsoChanges: ["contacts"],
  area: "messages",
  audiences: ["family"],
  input: onDelivery.extend({
    stops: z.boolean().default(true),
    /** Which try the page's own link went out with. Null for whoever is signed in: the last one. */
    way: z.int().min(0).nullable().default(null),
  }),
  name: "stopMessages",
  output: z.object({ stopped: z.boolean() }),
  run: async ({ actor, db, now }, { deliveryId, stops, way }) => {
    const delivery = await db.messageDelivery.findUniqueOrThrow({ where: { id: deliveryId } });
    const went = readTries(delivery.tries).at(way ?? -1);

    if (!went || delivery.personId !== actor.personId) {
      return refuse("neverSent");
    }

    const { count } = await db.contact.updateMany({
      data: { stoppedAt: stops ? now : null },
      where: { id: went.contactId, personId: actor.personId },
    });

    if (stops) {
      await db.schoolSession.deleteMany({ where: { contactId: went.contactId } });
    }

    return {
      after: { channel: went.channel, stopped: stops },
      before: { channel: went.channel, stopped: !stops },
      output: { stopped: stops && count > 0 },
    };
  },
  target,
});
