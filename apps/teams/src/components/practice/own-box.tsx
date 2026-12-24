"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Where somebody brings a conversation of their own. What they type goes in the page it opens, never in its address. */
export function OwnBox({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <LearnLink
      className="bg-card ring-border hover:ring-foreground/30 focus-visible:ring-ring/50 flex items-end gap-4 rounded-2xl p-5 text-lg shadow-sm ring-1 outline-none ring-inset focus-visible:ring-[3px]"
      href={getCompanyPath(company, "/practice/own")}
    >
      <span className="min-w-0 flex-1 text-pretty">
        <span className="font-semibold">{t("I have to")}</span>{" "}
        <span className="text-muted-foreground">
          {t("tell a customer their table is two weeks late…")}
        </span>
      </span>
      <span className="bg-foreground text-background flex size-9 shrink-0 items-center justify-center rounded-lg">
        <ArrowUpIcon aria-hidden="true" className="size-4" />
      </span>
    </LearnLink>
  );
}
