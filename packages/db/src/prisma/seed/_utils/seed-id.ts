import { sha256 } from "@zoonk/utils/sha256";

/** UUID version 8 marks ids built from custom data instead of time or randomness. */
const UUID_VERSION = "8";

/** RFC 9562 variant bits (10xx), so the id passes every UUID check. */
const UUID_VARIANT = "8";

export function seedId(key: string): string {
  // Every seeded row's id comes from this prefix: changing it makes re-seeding an existing database collide with its rows.
  const hex = sha256(`zoonk-seed-v2:${key}`);

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `${UUID_VERSION}${hex.slice(13, 16)}`,
    `${UUID_VARIANT}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}
