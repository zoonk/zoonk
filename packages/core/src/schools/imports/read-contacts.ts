import {
  type CountryCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
} from "libphonenumber-js/max";
import { type ListContact } from "./list-contract";

const EMAIL = /^[^\s"@]{1,64}@[^\s"'@.]{1,63}(?:\.[^\s"'@.]{1,63})+$/u;
const BETWEEN_EMAILS = /[\s<>,;:()"/|]+/u;
const APART = /\s*(?:[/;,|\n]|\bou\b|\bor\b|\bo\b|\be\b|\by\b|\band\b|\bund\b|\bet\b)\s*/iu;
const FEWEST_DIGITS = 6;

export function toPhoneCountry(place: string): CountryCode | undefined {
  const country = place.slice(0, 2);
  return isSupportedCountry(country) ? country : undefined;
}

/** A phone as people there write it, and one from another country with its code. An email stays as it is. */
export function showAddress({ address, place }: { address: string; place: string }): string {
  const phone = parsePhoneNumberFromString(address);

  if (!phone) {
    return address;
  }

  return phone.country === toPhoneCountry(place)
    ? phone.formatNational()
    : phone.formatInternational();
}

/** Only a whole word is an address: part of "o'brien@…" would be somebody else's. */
export function readEmails(text: string): ListContact[] {
  const found = text
    .toLowerCase()
    .split(BETWEEN_EMAILS)
    .map((word) => word.replaceAll(/^['.]+|['.]+$/gu, ""))
    .filter((word) => EMAIL.test(word));

  return [...new Set(found)].map((address) => ({ address, channel: "email" }));
}

/** "55 1234 5678 / 55 8765 4321" is two. `unread` keeps those no phone here could have. */
export function readPhones({ place, text }: { place: string; text: string }): {
  contacts: ListContact[];
  unread: string[];
} {
  const country = toPhoneCountry(place);

  const read = text
    .split(APART)
    .filter((part) => (part.match(/\d/gu)?.length ?? 0) >= FEWEST_DIGITS)
    .map((part) => ({ part, phone: parsePhoneNumberFromString(part, country) }));

  const contacts = read.flatMap(({ phone }): ListContact[] => {
    if (!phone?.isValid()) {
      return [];
    }

    return [{ address: phone.number, channel: phone.getType() === "FIXED_LINE" ? "call" : "text" }];
  });

  return {
    contacts: [...new Map(contacts.map((contact) => [contact.address, contact])).values()],
    unread: read.filter(({ phone }) => !phone?.isValid()).map(({ part }) => part),
  };
}
