import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { toJson } from "../work/to-json";
import { isOwnStop, readTries } from "./delivery-tries";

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
  isOnPhone: true,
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

/** "Stop" on a message: nothing more of this school's goes where this one went, until they take it back there. */
export const stopMessages = defineSchoolChange({
  alsoChanges: ["contacts"],
  area: "messages",
  audiences: ["family"],
  input: onDelivery.extend({
    stops: z.boolean().default(true),
    /** Which try the page's own link went out with. Null for whoever is signed in: the last one. */
    way: z.int().min(0).nullable().default(null),
  }),
  isOnPhone: true,
  name: "stopMessages",
  output: z.object({ stopped: z.boolean() }),
  run: async ({ actor, db, now }, { deliveryId, stops, way }) => {
    await db.$queryRaw`SELECT id FROM message_deliveries WHERE id = ${deliveryId}::uuid FOR UPDATE`;
    const delivery = await db.messageDelivery.findUniqueOrThrow({ where: { id: deliveryId } });
    const tries = readTries(delivery.tries);
    const went = tries.at(way ?? -1);

    if (!went || delivery.personId !== actor.personId) {
      return refuse("neverSent");
    }

    await db.$queryRaw`SELECT id FROM contacts WHERE id = ${went.contactId}::uuid FOR UPDATE`;

    const contact = await db.contact.findFirst({
      where: { id: went.contactId, personId: actor.personId },
    });

    if (!contact) {
      return refuse("neverSent");
    }

    const isStopped = contact.stoppedAt !== null;

    // The school's own stop, or an older one, is the school's to take back.
    if (!stops && isStopped && !isOwnStop({ contact, now, tried: went })) {
      return refuse("notYourStop");
    }

    if (stops !== isStopped) {
      await db.contact.update({
        data: { stoppedAt: stops ? now : null },
        where: { id: contact.id },
      });

      const said = { ...went, stoppedAt: stops ? now : undefined };

      await db.messageDelivery.update({
        data: { tries: toJson(tries.map((one) => (one === went ? said : one))) },
        where: { id: deliveryId },
      });
    }

    if (stops) {
      await db.schoolSession.deleteMany({ where: { contactId: contact.id } });
    }

    return {
      after: { channel: went.channel, stopped: stops },
      before: { channel: went.channel, stopped: isStopped },
      output: { stopped: stops },
    };
  },
  target,
});
