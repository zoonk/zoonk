"use server";

import {
  checkOwnDomain,
  connectOwnDomain,
  disconnectOwnDomain,
} from "@zoonk/core/people/addresses/own-domain";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function connectDomainAction(hostname: Unchecked<string>) {
  return typeof hostname === "string" ? connectOwnDomain(hostname) : { status: "invalid" as const };
}

export async function disconnectDomainAction(id: Unchecked<string>) {
  return typeof id === "string" ? disconnectOwnDomain(id) : { status: "gone" as const };
}

export async function checkDomainAction() {
  return checkOwnDomain();
}
