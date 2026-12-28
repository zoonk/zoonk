import { isWebUrl } from "@zoonk/utils/web-url";

const EMAIL = /^[^\s@:/?#]+@[^\s@:/?#]+$/u;

/** Where Contact leads: a message to an email address, or a web address as it is. */
export function getContactHref(contact: string | null): string | null {
  if (!contact) {
    return null;
  }

  if (EMAIL.test(contact)) {
    return `mailto:${contact}`;
  }

  return isWebUrl(contact) ? contact : null;
}
