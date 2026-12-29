import { toWebAddress } from "./to-web-address";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export function isEmail(contact: string): boolean {
  return EMAIL.test(contact);
}

/** An email as it is, and anything else as a web address. Null when it's neither. */
export function toContact(typed: string): string | null {
  const text = typed.trim();
  return !text || isEmail(text) ? text : toWebAddress(text);
}
