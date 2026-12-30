import { isWebUrl } from "@zoonk/utils/is-web-url";
import { MAX_ADDRESS } from "./draft-contract";

const EMAIL = /^(?:mailto:)?(?<address>[^\s:/?#@]+@[^\s:/?#@]+\.[^\s:/?#@]{2,})$/iu;
const PHONE = /^(?:tel:)?(?<number>\+?[\d\s().-]{6,24})$/iu;
const WEB = /^https?:\/\//iu;
const HOST = /^(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}\.?$/u;
const MIN_DIGITS = 6;

function readWeb(typed: string): string | null {
  const address = WEB.test(typed) ? typed.replace(/^http:/iu, "https:") : `https://${typed}`;

  if (!isWebUrl(address)) {
    return null;
  }

  const url = new URL(address);
  // Typed without its dot, or half typed: "https://zoonk" opens nothing.
  return HOST.test(url.hostname) ? url.toString() : null;
}

/**
 * Where a button goes, from what someone types: a web address with or without its https, an email
 * or a phone number. Null while it isn't one yet.
 */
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

/** The same address as someone reads it. */
export function toShownAddress(url: string): string {
  return url.replace(/^(?:https:\/\/|mailto:|tel:)/u, "").replace(/\/$/u, "");
}
