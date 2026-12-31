import { z } from "zod";
import { isSharedMailDomain } from "../../_utils/shared-mail-domains";

const role =
  /^(?:abuse|catchall|all|everyone|accounts?|admin(?:istrator)?|billing|care|careers?|contact|customers?(?:ervice|success|support)?|desk|enquiries|feedback|general|hello|help(?:desk)?|hi|hr|info|inquiries|jobs?|legal|mail|marketing|news|noreply|office|orders?|postmaster|press|privacy|reception|sales|security|service|support|team|tickets?|webmaster|atendimento|contato|suporte|ayuda|soporte|contacto)$/u;

/** Whether an address shows its owner works at the company: a person's own, at its website's domain. */
export function eligibleAddress({ email, domain }: { email: string; domain: string }) {
  const [name, host] = email.toLowerCase().split("@");

  if (
    !name ||
    host !== domain ||
    !z.email().safeParse(email).success ||
    isSharedMailDomain(domain) ||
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
