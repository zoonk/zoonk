import "server-only";
import { timingSafeEqual } from "node:crypto";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isUuid } from "@zoonk/utils/uuid";
import { digestSecret } from "../access/seal";

const UUID_BYTES = 16;
const DAY_BYTES = 2;
const WAY_BYTES = 1;
const NAMED_BYTES = UUID_BYTES + UUID_BYTES + DAY_BYTES + WAY_BYTES;
/** 128 bits that nobody can guess, short enough for a text message. */
const SIGNATURE_BYTES = 16;
const WORKS_FOR_DAYS = 30;

type Delivery = {
  deliveryId: string;
  schoolId: string;
  /** Which of the copy's tries it left with, which says the phone or address it went to. */
  way: number;
};

/** What a link is for is part of what's signed, so one that only stops messages never opens any. */
type LinkUse = "delivery" | "stop";

function sign(use: LinkUse, named: Buffer): Buffer {
  const digest = digestSecret(`${use}:${named.toString("hex")}`);
  return Buffer.from(digest, "hex").subarray(0, SIGNATURE_BYTES);
}

function toUuid(bytes: Buffer): string {
  return bytes
    .toString("hex")
    .replace(/^(?<a>.{8})(?<b>.{4})(?<c>.{4})(?<d>.{4})(?<e>.{12})$/u, "$<a>-$<b>-$<c>-$<d>-$<e>");
}

const countDays = (now: Date) => Math.floor(now.getTime() / MS_PER_DAY);

function makeLink(
  use: LinkUse,
  { deliveryId, now, schoolId, way }: Delivery & { now: Date },
): string {
  const rest = Buffer.alloc(DAY_BYTES + WAY_BYTES);
  rest.writeUInt16BE(countDays(now) + WORKS_FOR_DAYS);
  rest.writeUInt8(way, DAY_BYTES);

  const named = Buffer.concat([
    Buffer.from(`${schoolId}${deliveryId}`.replaceAll("-", ""), "hex"),
    rest,
  ]);

  return Buffer.concat([named, sign(use, named)]).toString("base64url");
}

function readLink(use: LinkUse, link: string): (Delivery & { lastDay: number }) | null {
  const bytes = Buffer.from(link, "base64url");

  if (bytes.length !== NAMED_BYTES + SIGNATURE_BYTES) {
    return null;
  }

  const named = bytes.subarray(0, NAMED_BYTES);

  if (!timingSafeEqual(sign(use, named), bytes.subarray(NAMED_BYTES))) {
    return null;
  }

  const [schoolId, deliveryId] = [
    toUuid(named.subarray(0, UUID_BYTES)),
    toUuid(named.subarray(UUID_BYTES, UUID_BYTES + UUID_BYTES)),
  ];

  const lastDay = named.readUInt16BE(UUID_BYTES + UUID_BYTES);
  const way = named.readUInt8(UUID_BYTES + UUID_BYTES + DAY_BYTES);
  return isUuid(schoolId) && isUuid(deliveryId) ? { deliveryId, lastDay, schoolId, way } : null;
}

/**
 * What a message's address carries: which school's delivery it is, where it went and its last day, signed, so none
 * can be made up. Whoever holds it may read that message and answer it, so nobody signs in to say a child is ill.
 */
export function makeDeliveryLink(delivery: Delivery & { now: Date }): string {
  return makeLink("delivery", delivery);
}

/** Null for one nobody signed. An old one still says whom to send a code to, and opens nothing. */
export function readDeliveryLink(
  link: string,
  now: Date,
): (Delivery & { hasEnded: boolean }) | null {
  const read = readLink("delivery", link);

  if (!read) {
    return null;
  }

  const { lastDay, ...delivery } = read;
  return { ...delivery, hasEnded: lastDay < countDays(now) };
}

/**
 * For a mail app's own "unsubscribe", which calls a server that writes its address down. It stops what goes to
 * that inbox, for as long as somebody keeps the email, and opens nothing.
 */
export function makeStopLink(delivery: Delivery & { now: Date }): string {
  return makeLink("stop", delivery);
}

export function readStopLink(link: string): Delivery | null {
  const read = readLink("stop", link);
  return read && { deliveryId: read.deliveryId, schoolId: read.schoolId, way: read.way };
}
