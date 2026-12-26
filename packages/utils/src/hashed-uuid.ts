import { sha256 } from "./sha256";

const HASH_AS_UUID = /^(?<p1>.{8})(?<p2>.{4}).(?<p3>.{3}).(?<p4>.{3})(?<p5>.{12}).*$/u;

/** The same UUID for the same key, for a UUID column keyed by something that isn't one. */
export function getHashedUuid(key: string): string {
  return sha256(key).replace(HASH_AS_UUID, "$<p1>-$<p2>-8$<p3>-8$<p4>-$<p5>");
}
