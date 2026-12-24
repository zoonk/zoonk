"use client";

import { checkDomainAction } from "@/lib/dashboard/settings-actions";
import { type DomainRecord } from "@zoonk/core/brands/domains/actions";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { ConfirmDialog } from "../confirm-dialog";
import { useBrandAction } from "../use-brand-action";
import { RecordCard } from "./record-card";

const EXAMPLE = "learn.example.com";

/** Asks for an address of the company's own. The page then shows the record that proves it. */
export function ConnectDomain() {
  const t = useExtracted();
  const id = useId();
  const [hostname, setHostname] = useState("");
  const { pending, run } = useBrandAction();
  const value = hostname.trim().toLowerCase();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        if (value) {
          run({ input: { hostname: value }, kind: "connectDomain" });
        }
      }}
    >
      <Field>
        <FieldLabel htmlFor={id}>{t("Use your own domain")}</FieldLabel>
        <div className="flex gap-2">
          <Input
            autoCapitalize="none"
            autoComplete="off"
            className="flex-1"
            id={id}
            inputMode="url"
            onChange={(event) => setHostname(event.target.value)}
            placeholder={EXAMPLE}
            spellCheck={false}
            value={hostname}
          />
          <Button
            busy={pending}
            className="min-w-24"
            disabled={!value}
            type="submit"
            variant="outline"
          >
            {t({ description: "Connects a company's own web address.", message: "Connect" })}
          </Button>
        </div>
      </Field>
    </form>
  );
}

/** What a connected address still waits for: its records, and a check once they're added. */
export function PendingRecords({
  domain,
  records,
  recordsMissing,
}: {
  domain: string;
  records: DomainRecord[];
  /** More are needed, and they couldn't be read this time. */
  recordsMissing: boolean;
}) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  function check() {
    startTransition(async () => {
      const { data } = await safeAsync(checkDomainAction);

      if (data?.status !== "live") {
        showErrorToast(
          data?.status === "taken"
            ? t("Another page already uses this address.")
            : t("We can’t see the records yet. They can take an hour to show."),
        );
      }
    });
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Add this where you manage {domain}", { domain })}</PageSectionTitle>
      <div className="flex flex-col gap-3">
        {records.map((record) => (
          <RecordCard key={`${record.type} ${record.name}`} record={record} />
        ))}
      </div>
      {recordsMissing && (
        <p className="text-muted-foreground text-sm">
          {t("We couldn’t load the other records. Come back in a few minutes.")}
        </p>
      )}
      <Button busy={pending} className="self-start" onClick={check} variant="outline">
        {t({ description: "Looks for the DNS records a company added.", message: "Check now" })}
      </Button>
    </PageSection>
  );
}

export function DisconnectDomain({ hostname, id }: { hostname: string; id: string }) {
  const t = useExtracted();
  const { pending, run } = useBrandAction();
  const [asking, setAsking] = useState(false);

  const label = t({
    description: "Stops using a company's own web address.",
    message: "Disconnect",
  });

  return (
    <>
      <Button
        aria-label={t("Disconnect {hostname}", { hostname })}
        onClick={() => setAsking(true)}
        size="sm"
        variant="outline"
      >
        {label}
      </Button>
      <ConfirmDialog
        busy={pending}
        confirm={label}
        description={t("Links to it stop working. Your zoonk.app address stays.")}
        onConfirm={() =>
          run({ input: { id }, kind: "disconnectDomain" }, { onDone: () => setAsking(false) })
        }
        onOpenChange={setAsking}
        open={asking}
        title={t("Stop using this domain?")}
        variant="destructive"
      />
    </>
  );
}
