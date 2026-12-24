"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The box that opens a page of its own to type in. What's typed never goes in an address. */
function PracticeBox({
  href,
  label,
  placeholder,
}: Record<"href" | "label" | "placeholder", string>) {
  return (
    <LearnLink
      className="bg-card ring-border hover:ring-foreground/30 focus-visible:ring-ring/50 flex items-end gap-4 rounded-2xl p-5 text-lg shadow-sm ring-1 outline-none ring-inset focus-visible:ring-[3px]"
      href={href}
    >
      <span className="min-w-0 flex-1 text-pretty">
        <span className="font-semibold">{label}</span>{" "}
        <span className="text-muted-foreground">{placeholder}</span>
      </span>
      <span className="bg-foreground text-background flex size-9 shrink-0 items-center justify-center rounded-lg">
        <ArrowUpIcon aria-hidden="true" className="size-4" />
      </span>
    </LearnLink>
  );
}

/** Where somebody brings a conversation of their own. */
export function OwnBox({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <PracticeBox
      href={getCompanyPath(company, "/practice/own")}
      label={t("I have to")}
      placeholder={t("tell a customer their table is two weeks late…")}
    />
  );
}

/** Where whoever writes for the company says what its people should be ready for. */
export function MakeBox({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <PracticeBox
      href={getCompanyPath(company, "/practice/make")}
      label={t("Our team should be ready for")}
      placeholder={t("a customer who wants a refund after 45 days…")}
    />
  );
}
