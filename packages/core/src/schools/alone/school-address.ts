import { isDisposableEmail, isPrivateRelay } from "@zoonk/auth/disposable-email";
import { z } from "zod";
import { isSharedMailDomain } from "../../_utils/shared-mail-domains";

const MAX_ADDRESS = 200;

export const schoolAddressSchema = z.string().trim().toLowerCase().pipe(z.email().max(MAX_ADDRESS));

export function getMailDomain(address: string): string {
  return address.slice(address.lastIndexOf("@") + 1).toLowerCase();
}

/** An address anybody can get, such as Gmail's, or one that hides whose it is. It says nothing of a school. */
export function isPublicAddress(address: string): boolean {
  const domain = getMailDomain(address);
  return isSharedMailDomain(domain) || isPrivateRelay(domain) || isDisposableEmail(address);
}

/** One mailbox, however it's written: many services ignore dots and whatever comes after a plus. */
function toMailbox(address: string): string {
  const domain = getMailDomain(address);

  const [name = ""] = address
    .toLowerCase()
    .slice(0, -domain.length - 1)
    .split("+");

  return `${name.replaceAll(".", "")}@${domain}`;
}

export function isSameMailbox(one: string, other: string): boolean {
  return toMailbox(one) === toMailbox(other);
}
