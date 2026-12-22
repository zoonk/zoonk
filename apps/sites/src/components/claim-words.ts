"use client";

import { type beginClaimAction, type finishClaimAction } from "@/lib/page-actions";
import { useExtracted } from "next-intl";

export type WebMethod = "dns" | "file" | "tag";

export type Begun = Awaited<ReturnType<typeof beginClaimAction>>;

/** What stopped a claim, said where the person can fix it. */
export type Refusal =
  | Exclude<Begun["status"], "proof" | "sent">
  | Exclude<Awaited<ReturnType<typeof finishClaimAction>>["status"], "claimed">
  | "failed";

export function useRefusalText() {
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
      case "refused":
        return t({
          description:
            "When an email or a code doesn't prove that someone is from the company whose page they want.",
          message: "That didn’t work. Use your own email at the company, or another way.",
        });
      case "disputed":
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
