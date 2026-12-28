"use client";

import { type DomainRecord, type OwnDomain } from "@zoonk/core/domains/connect";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { RecordCard } from "./record-card";

/** Shows what the check changed by itself; the rest has to be said. */
const SHOWN_BY_THE_PAGE = new Set(["empty", "live", "proved", "removed"]);

function DoneRecord({ record: { name, type } }: { record: DomainRecord }) {
  return (
    <li className="text-muted-foreground flex items-center gap-2 text-sm">
      <DoneMark />
      <span className="min-w-0 truncate font-mono">
        {type} {name}
      </span>
    </li>
  );
}

/** The one record to add now, after the ones that are there. Its check brings the next, or opens the address. */
export function DomainSteps({
  check,
  domain: { managedAt, records, recordsMissing },
}: {
  /** Looks for the records and draws the page again. */
  check: () => Promise<{ status: string }>;
  domain: OwnDomain;
}) {
  const t = useExtracted();
  const [isPending, startTransition] = useTransition();
  const done = records.filter(({ isDone }) => isDone);
  const next = records.find(({ isDone }) => !isDone);

  const waiting = recordsMissing
    ? t("We couldn’t load the next record. Come back in a few minutes.")
    : t("Your records are there. It opens in a few minutes.");

  const title = next ? t("Add this where you manage {domain}", { domain: managedAt }) : waiting;

  function look() {
    startTransition(async () => {
      const { data } = await safeAsync(check);

      if (!data || !SHOWN_BY_THE_PAGE.has(data.status)) {
        showErrorToast(
          data?.status === "taken"
            ? t("Another page already uses this address.")
            : t("We can’t see it yet. It can take an hour to show."),
        );
      }
    });
  }

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      {done.length > 0 && (
        <ul className="flex flex-col gap-2">
          {done.map((record) => (
            <DoneRecord key={`${record.type} ${record.name}`} record={record} />
          ))}
        </ul>
      )}
      {next && <RecordCard record={next} />}
      <Button busy={isPending} className="self-start" onClick={look} variant="outline">
        {t({ description: "Looks for the DNS record somebody added.", message: "Check now" })}
      </Button>
    </PageSection>
  );
}
