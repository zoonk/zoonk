import { isUuid } from "@zoonk/utils/uuid";

const PARTS = 3;
const UUID_BYTES = 16;

export type DeliveryReference = { deliveryId: string; schoolId: string; tryId: string };

/** What a provider sends back with each report. Its own signature says it's from them, so this only names. */
export function toReference({ deliveryId, schoolId, tryId }: DeliveryReference): string {
  const ids = [schoolId, deliveryId, tryId].join("").replaceAll("-", "");
  return Buffer.from(ids, "hex").toString("base64url");
}

export function readReference(reference: string): DeliveryReference | null {
  const bytes = Buffer.from(reference, "base64url");

  if (bytes.length !== PARTS * UUID_BYTES) {
    return null;
  }

  const [schoolId = "", deliveryId = "", tryId = ""] = [0, 1, 2].map((index) =>
    bytes
      .subarray(index * UUID_BYTES, (index + 1) * UUID_BYTES)
      .toString("hex")
      .replace(
        /^(?<a>.{8})(?<b>.{4})(?<c>.{4})(?<d>.{4})(?<e>.{12})$/u,
        "$<a>-$<b>-$<c>-$<d>-$<e>",
      ),
  );

  return [schoolId, deliveryId, tryId].every((id) => isUuid(id))
    ? { deliveryId, schoolId, tryId }
    : null;
}
