"use client";

import { type SharedCompany } from "@zoonk/core/brands/directory/contract";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SettingRow } from "@zoonk/learn/_components/setting-rows";
import { useFocusOnRemovedControl } from "@zoonk/learn/_components/suggestion-focus";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "../i18n/navigation";
import { sendStopSharing } from "./follow-request";

const COMPANIES_ID = "companies";

/** A company someone shares with. Its row leaves once they stop. */
function SharedCompanyRow({ company }: { company: SharedCompany }) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [open, setOpen] = useState(false);
  const [busy, startStopping] = useTransition();
  const { color, id, logo, name } = company;

  const stop = () =>
    startStopping(async () => {
      const stopped = await sendStopSharing(id).catch(() => false);

      if (stopped) {
        router.refresh();
      } else {
        failed();
      }
    });

  return (
    <AlertDialog onOpenChange={(next) => !busy && setOpen(next)} open={open}>
      <SettingRow label={name} leading={<CompanyMark color={color} logo={logo} name={name} />}>
        <AlertDialogTrigger
          aria-label={t("Stop sharing with {brand}", { brand: name })}
          render={<Button size="lg" variant="outline" />}
        >
          {t("Stop sharing")}
        </AlertDialogTrigger>
      </SettingRow>

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">
            {t("Stop sharing with {brand}?", { brand: name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t({
              description:
                "Asked before someone stops sharing their details with a company they learn with or follow. Their plans with it stay in their Zoonk account.",
              message: "{brand} no longer sees you. You keep your plans on zoonk.com.",
              values: { brand: name },
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction busy={busy} onClick={stop}>
            {t("Stop sharing")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The companies someone shares their details with, each with the way to stop. */
export function SharedCompaniesSection({ companies }: { companies: readonly SharedCompany[] }) {
  const t = useExtracted();
  const section = useRef<HTMLElement>(null);
  useFocusOnRemovedControl(section, () => section.current?.querySelector("button") ?? null);

  return (
    <PageSection aria-labelledby={COMPANIES_ID} ref={section}>
      <PageSectionHeader>
        <PageSectionTitle id={COMPANIES_ID}>
          {t({
            description:
              "Over the companies the person shares their details with, in Settings, Privacy.",
            message: "Companies",
          })}
        </PageSectionTitle>
      </PageSectionHeader>
      <ListGroup>
        {companies.map((company) => (
          <SharedCompanyRow company={company} key={company.id} />
        ))}
      </ListGroup>
    </PageSection>
  );
}
