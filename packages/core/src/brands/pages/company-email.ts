import mailboxProviders from "email-providers/all.json";
import freeDomains from "free-email-domains";
import { z } from "zod";

/** Neither list knows them all: each has hundreds of services the other misses. */
const sharedDomains = new Set<string>([...freeDomains, ...mailboxProviders]);

/** A mail service anybody can have an address at, so the domain names nobody's company. */
export function isSharedDomain(domain: string): boolean {
  return sharedDomains.has(domain);
}

const role =
  /^(?:abuse|catchall|all|everyone|accounts?|admin(?:istrator)?|billing|care|careers?|contact|customers?(?:ervice|success|support)?|desk|enquiries|feedback|general|hello|help(?:desk)?|hi|hr|info|inquiries|jobs?|legal|mail|marketing|news|noreply|office|orders?|postmaster|press|privacy|reception|sales|security|service|support|team|tickets?|webmaster|atendimento|contato|suporte|ayuda|soporte|contacto)$/u;

/** Whether an address shows its owner works at the company: a person's own, at its website's domain. */
export function eligibleAddress({ email, domain }: { email: string; domain: string }) {
  const [name, host] = email.toLowerCase().split("@");

  if (
    !name ||
    host !== domain ||
    !z.email().safeParse(email).success ||
    isSharedDomain(domain) ||
    /(?:^|\.)(?:edu|ac|school)(?:\.[a-z]{2})?$/u.test(domain)
  ) {
    return false;
  }

  const local = name.split("+")[0] ?? "";

  return (
    !role.test(local.replaceAll(/[._-]/gu, "")) &&
    !local.split(/[._-]/u).some((word) => role.test(word))
  );
}
