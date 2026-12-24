"use client";

import { saveJobsPageAction } from "@/lib/dashboard/job-actions";
import { type CompanyJobs } from "@zoonk/core/brands/openings/list-company-jobs";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Field, FieldError } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { toWebAddress } from "./web-address";

type JobsPage = NonNullable<CompanyJobs["jobsPage"]>;

/** Where the company lists its jobs, read as soon as it's saved and every day after. */
export function JobsPageForm({
  domain,
  jobsPage,
  onSaved,
}: {
  domain: string;
  jobsPage: JobsPage | null;
  onSaved?: () => void;
}) {
  const t = useExtracted();
  const saved = jobsPage?.url ?? "";
  const [url, setUrl] = useState(saved);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, startTransition] = useTransition();
  const isSame = toWebAddress(url) === saved;

  const problems: Partial<Record<JobsPage["state"], string>> = {
    empty: t("We found no open jobs on this page."),
    unreadable: t("We couldn’t open this page."),
  };

  const problem = refusal ?? (isSame && jobsPage ? problems[jobsPage.state] : undefined);
  const canSave = Boolean(url.trim()) && (!isSame || Boolean(problem));

  function save() {
    setRefusal(null);

    startTransition(async () => {
      const { data } = await safeAsync(() => saveJobsPageAction(toWebAddress(url)));

      if (data?.status === "saved") {
        onSaved?.();
        return;
      }

      setRefusal(
        data?.status === "invalid"
          ? t("Use a page on {domain}, your own website.", { domain })
          : t("That didn’t go through. Try again."),
      );
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        if (canSave && !saving) {
          save();
        }
      }}
    >
      <Field data-invalid={Boolean(problem) || undefined}>
        <div className="flex gap-2">
          <Input
            aria-invalid={Boolean(problem) || undefined}
            aria-label={t("Your jobs page")}
            autoCapitalize="none"
            autoComplete="off"
            className="flex-1"
            inputMode="url"
            onChange={(event) => {
              setRefusal(null);
              setUrl(event.target.value);
            }}
            placeholder={`${domain}/careers`}
            spellCheck={false}
            value={url}
          />
          <EnterButton
            busy={saving}
            className="h-control"
            disabled={!canSave}
            size="lg"
            type="submit"
          >
            {isSame && problem
              ? t({ description: "Reads a website's pages again now.", message: "Read again" })
              : t({
                  description: "Saves the address of a company's own jobs page.",
                  message: "Save",
                })}
          </EnterButton>
        </div>
        {problem && <FieldError>{problem}</FieldError>}
      </Field>
    </form>
  );
}
