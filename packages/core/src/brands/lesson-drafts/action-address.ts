import { isWebUrl } from "@zoonk/utils/is-web-url";
import { isLocalAddress } from "@zoonk/utils/local-address";
import { MAX_ADDRESS } from "./draft-contract";

const EMAIL = /^(?:mailto:)?(?<address>[^\s:/?#@]+@[^\s:/?#@]+\.[^\s:/?#@]{2,})$/iu;
const PHONE = /^(?:tel:)?(?<number>\+?[\d\s().-]{6,24})$/iu;
const WEB = /^https?:\/\//iu;
const HOST = /^(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}\.?$/u;
const MIN_DIGITS = 6;

function readWeb(typed: string): string | null {
  const local = typed.replace(/^(?!https?:)/iu, "http://");

  if (isLocalAddress(local)) {
    return URL.canParse(local) ? new URL(local).toString() : null;
  }

  const address = WEB.test(typed) ? typed.replace(/^http:/iu, "https:") : `https://${typed}`;

  if (!isWebUrl(address)) {
    return null;
  }

  const url = new URL(address);
  // Typed without its dot, or half typed: "https://zoonk" opens nothing.
  return HOST.test(url.hostname) ? url.toString() : null;
}

export function toActionUrl(typed: string): string | null {
  const text = typed.trim();
  const email = EMAIL.exec(text)?.groups?.address;

  if (email) {
    return `mailto:${email}`;
  }

  const digits = PHONE.exec(text)?.groups?.number?.replaceAll(/[^\d+]/gu, "") ?? "";

  if (digits.length >= MIN_DIGITS) {
    return `tel:${digits}`;
  }

  const url = readWeb(text);
  return url && url.length <= MAX_ADDRESS ? url : null;
}

/** As someone types it. Only a site's own slash goes: any other is part of where it leads. */
export function toShownAddress(url: string): string {
  return url
    .replace(/^(?:https?:\/\/|mailto:|tel:)/u, "")
    .replace(/^(?<host>[^/?#]+)\/$/u, "$<host>");
}
