import "server-only";
import { timingSafeEqual } from "node:crypto";
import { isUuid } from "@zoonk/utils/uuid";
import { digestSecret } from "../access/seal";

const UUID_BYTES = 16;

type Delivery = { deliveryId: string; schoolId: string };

function sign(ids: string): string {
  return Buffer.from(digestSecret(`delivery:${ids}`), "hex").toString("base64url");
}

function toUuid(bytes: Buffer): string {
  return bytes
    .toString("hex")
    .replace(/^(?<a>.{8})(?<b>.{4})(?<c>.{4})(?<d>.{4})(?<e>.{12})$/u, "$<a>-$<b>-$<c>-$<d>-$<e>");
}

/** What a message's address carries: which school's delivery it is, signed, so none can be made up. */
export function makeDeliveryLink({ deliveryId, schoolId }: Delivery): string {
  const ids = Buffer.from(`${schoolId}${deliveryId}`.replaceAll("-", ""), "hex").toString(
    "base64url",
  );

  return `${ids}.${sign(ids)}`;
}

export function readDeliveryLink(link: string): Delivery | null {
  const [ids = "", signature = ""] = link.split(".");
  const [expected, given] = [Buffer.from(sign(ids)), Buffer.from(signature)];

  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return null;
  }

  const bytes = Buffer.from(ids, "base64url");
  const schoolId = toUuid(bytes.subarray(0, UUID_BYTES));
  const deliveryId = toUuid(bytes.subarray(UUID_BYTES));
  return isUuid(schoolId) && isUuid(deliveryId) ? { deliveryId, schoolId } : null;
}
