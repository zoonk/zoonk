"use client";

import { useLearnerSite } from "@zoonk/learner-web/components/learn/learner-site";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Spinner } from "@zoonk/ui/components/spinner";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The page just became theirs, while the browser signs in at its address and opens the dashboard. */
export function PageIsYours() {
  const t = useExtracted();
  const { company } = useLearnerSite();

  return (
    <main
      className="bg-background duration-base flex min-h-dvh flex-col items-center justify-center gap-6 px-4 transition-opacity starting:opacity-0"
      role="status"
    >
      {company && (
        <span className="relative">
          <CompanyMark
            className="size-20"
            color={company.color}
            logo={company.logo}
            name={company.name}
          />
          <span className="bg-success text-background ring-background animate-settle absolute -inset-e-2 -bottom-2 flex size-8 items-center justify-center rounded-full ring-4">
            <CheckIcon aria-hidden="true" className="size-4.5" strokeWidth={3} />
          </span>
        </span>
      )}
      <h1 className="text-headline text-center text-balance">
        {t({
          description:
            "Said to the person who just took over their company's page, while their dashboard opens. “Yours” is that person's.",
          message: "This page is yours",
        })}
      </h1>
      <Spinner className="size-5" />
    </main>
  );
}
