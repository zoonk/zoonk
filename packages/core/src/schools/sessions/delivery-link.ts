import "server-only";
import { timingSafeEqual } from "node:crypto";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isUuid } from "@zoonk/utils/uuid";
import { digestSecret } from "../access/seal";

const UUID_BYTES = 16;
const DAY_BYTES = 2;
const NAMED_BYTES = UUID_BYTES + UUID_BYTES + DAY_BYTES;
/** 128 bits that nobody can guess, short enough for a text message. */
const SIGNATURE_BYTES = 16;
const WORKS_FOR_DAYS = 30;

type Delivery = { deliveryId: string; schoolId: string };

function sign(named: Buffer): Buffer {
  const digest = digestSecret(`delivery:${named.toString("hex")}`);
  return Buffer.from(digest, "hex").subarray(0, SIGNATURE_BYTES);
}

function toUuid(bytes: Buffer): string {
  return bytes
    .toString("hex")
    .replace(/^(?<a>.{8})(?<b>.{4})(?<c>.{4})(?<d>.{4})(?<e>.{12})$/u, "$<a>-$<b>-$<c>-$<d>-$<e>");
}

const countDays = (now: Date) => Math.floor(now.getTime() / MS_PER_DAY);

/**
 * What a message's address carries: which school's delivery it is and its last day, signed, so none can be
 * made up. Whoever holds it may read that message and answer it, so nobody signs in to say a child is ill.
 */
export function makeDeliveryLink({ deliveryId, now, schoolId }: Delivery & { now: Date }): string {
  const day = Buffer.alloc(DAY_BYTES);
  day.writeUInt16BE(countDays(now) + WORKS_FOR_DAYS);

  const named = Buffer.concat([
    Buffer.from(`${schoolId}${deliveryId}`.replaceAll("-", ""), "hex"),
    day,
  ]);

  return Buffer.concat([named, sign(named)]).toString("base64url");
}

/** Null for one nobody signed. An old one still says whom to send a code to, and opens nothing. */
export function readDeliveryLink(
  link: string,
  now: Date,
): (Delivery & { hasEnded: boolean }) | null {
  const bytes = Buffer.from(link, "base64url");

  if (bytes.length !== NAMED_BYTES + SIGNATURE_BYTES) {
    return null;
  }

  const named = bytes.subarray(0, NAMED_BYTES);

  if (!timingSafeEqual(sign(named), bytes.subarray(NAMED_BYTES))) {
    return null;
  }

  const [schoolId, deliveryId] = [
    toUuid(named.subarray(0, UUID_BYTES)),
    toUuid(named.subarray(UUID_BYTES, UUID_BYTES + UUID_BYTES)),
  ];

  const hasEnded = named.readUInt16BE(UUID_BYTES + UUID_BYTES) < countDays(now);
  return isUuid(schoolId) && isUuid(deliveryId) ? { deliveryId, hasEnded, schoolId } : null;
}
