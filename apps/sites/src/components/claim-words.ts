"use client";

import { type FinishedClaim } from "@/lib/finish-claim";
import { type beginClaimAction } from "@/lib/page-actions";
import { useExtracted } from "next-intl";

export type WebMethod = "dns" | "file" | "tag";

export type Begun = Awaited<ReturnType<typeof beginClaimAction>>;

/** What stopped a claim, said where the person can fix it. */
export type Refusal =
  | Exclude<Begun["status"], "proof" | "sent" | "signIn" | "yours">
  | Exclude<FinishedClaim["status"], "claimed" | "disputed">
  | "failed";

export function useRefusalText(website: string) {
  const t = useExtracted();

  return function refusalText(refusal: Refusal): string {
    switch (refusal) {
      case "taken":
      case "lookalike":
        return t({
          description: "Another company already has this address, or one that looks the same.",
          message: "Someone else has this address. Try another.",
        });
      case "reserved":
        return t("This address can’t be used. Try another.");
      case "unrelated":
        return t({
          description:
            "When someone taking over a company's page asks for an address its website doesn't have, such as famous.zoonk.app for the website acme.com.",
          message: "This address doesn’t match {website}. Write to hello@zoonk.com to ask for it.",
          values: { website },
        });
      case "mailLimited":
        return t({
          description:
            "When too many codes were emailed to people at a company today, so only its website can show whose it is.",
          message:
            "We’ve sent too many codes to {website} today. Show it’s your website in one of these ways.",
          values: { website },
        });
      case "limited":
        return t("Too many tries. Try again in a while.");
      case "expired":
        return t("That took too long. Start again.");
      case "pending":
        return t({
          description:
            "After someone says they've put our text on their website or domain, and we don't find it.",
          message: "We can’t see it yet. It can take a few minutes.",
        });
      case "address":
        return t({
          description:
            "When someone types an address many people read, such as info@, to prove they're from a company.",
          message: "Use your own email at the company, or another way.",
        });
      case "hasOwner":
        return t({
          description:
            "When a company's page is already run by someone, so an email isn't enough to take it over.",
          message: "Someone already runs this page. Use your website to show the page is yours.",
        });
      case "refused":
        return t({
          description: "When the code someone typed isn't the one we emailed them.",
          message: "That code didn’t work. Send a new one.",
        });
      case "changed":
      case "failed":
        return t("Something went wrong. Try again in a moment.");
      default:
        return refusal satisfies never;
    }
  };
}

export function useMethodNames(): Record<WebMethod, string> {
  const t = useExtracted();

  return {
    dns: t("Add a DNS record"),
    file: t("Upload a file"),
    tag: t("Add a tag to your home page"),
  };
}
