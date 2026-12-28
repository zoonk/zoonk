import "server-only";
import { timingSafeEqual } from "node:crypto";
import { type SchoolKeyKind } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { digestSecret } from "../access/seal";
import { CODE_LENGTH, CODE_LETTERS, INVITATION_LENGTH } from "./key-code";
import { KEY_PICTURES, type KeyPicture, PICTURES_TO_TAP } from "./key-pictures";

/**
 * What opens is worked out from a key's id with our own secret, and never stored. So a card is printed
 * again as it was and a class's code is shown each morning, while a copy of the database opens nothing.
 */
type Key = { id: string; kind: SchoolKeyKind };

const HEX = 16;
const HEX_PER_NUMBER = 8;

/** Numbers under `size`, always the same for one key. */
function drawNumbers({ count, key, size }: { count: number; key: Key; size: number }): number[] {
  const digest = digestSecret(`key:${key.kind}:${key.id}`);

  return Array.from({ length: count }, (_, index) => {
    const start = index * HEX_PER_NUMBER;
    return Number.parseInt(digest.slice(start, start + HEX_PER_NUMBER), HEX) % size;
  });
}

export function deriveCode(key: Key): string {
  const count = key.kind === "invitation" ? INVITATION_LENGTH : CODE_LENGTH;

  return drawNumbers({ count, key, size: CODE_LETTERS.length })
    .map((index) => CODE_LETTERS[index])
    .join("");
}

export function derivePictures(id: string): KeyPicture[] {
  return drawNumbers({
    count: PICTURES_TO_TAP,
    key: { id, kind: "pictures" },
    size: KEY_PICTURES.length,
  }).flatMap((index) => KEY_PICTURES[index] ?? []);
}

/**
 * What finds a key again. A code that opens alone is found by itself. A card's code and a child's pictures
 * are only ever tried against that child's own key, so theirs is the id's.
 */
export function digestKey(key: Key): string {
  return key.kind === "classCode" || key.kind === "invitation"
    ? digestCode({ code: deriveCode(key), kind: key.kind })
    : digestSecret(`${key.kind}:${key.id}`);
}

export function digestCode({
  code,
  kind,
}: {
  code: string;
  kind: "classCode" | "invitation";
}): string {
  return digestSecret(`${kind}:${code}`);
}

export function isSame(expected: string, given: string): boolean {
  const [a, b] = [Buffer.from(expected), Buffer.from(given)];
  return a.length === b.length && timingSafeEqual(a, b);
}

const ID_BYTES = 16;
/** 96 bits that nobody can guess, short enough for a square a cheap camera reads. */
const SIGNATURE_BYTES = 12;

function sign({ id, kind }: Key): Buffer {
  return Buffer.from(digestSecret(`link:${kind}:${id}`), "hex").subarray(0, SIGNATURE_BYTES);
}

/** What the square on a card or an invitation holds after the address: which key, signed. */
export function makeKeyLink(key: Key): string {
  return Buffer.concat([Buffer.from(key.id.replaceAll("-", ""), "hex"), sign(key)]).toString(
    "base64url",
  );
}

/**
 * What the link in an email adds to the one a school prints: whoever holds it has the mailbox it went to. It's never
 * shown to the school, which could otherwise sign in as anybody whose address it types.
 */
export function signMailbox({ email, link }: { email: string; link: string }): string {
  return Buffer.from(digestSecret(`mailbox:${link}:${email}`), "hex")
    .subarray(0, SIGNATURE_BYTES)
    .toString("base64url");
}

/** Which key a link names, or null for one nobody signed. */
export function readKeyLink({ kind, link }: { kind: SchoolKeyKind; link: string }): string | null {
  const bytes = Buffer.from(link, "base64url");

  if (bytes.length !== ID_BYTES + SIGNATURE_BYTES) {
    return null;
  }

  const id = bytes
    .subarray(0, ID_BYTES)
    .toString("hex")
    .replace(/^(?<a>.{8})(?<b>.{4})(?<c>.{4})(?<d>.{4})(?<e>.{12})$/u, "$<a>-$<b>-$<c>-$<d>-$<e>");

  return isUuid(id) && timingSafeEqual(sign({ id, kind }), bytes.subarray(ID_BYTES)) ? id : null;
}
