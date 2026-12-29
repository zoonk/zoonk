"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { type FollowedCompany } from "./follow-button";

/** Shown once per company, before the first follow: the only thing it changes is what they see. */
export default function FollowAgreement({
  brand,
  busy,
  onAgree,
  onClose,
}: {
  brand: FollowedCompany;
  busy: boolean;
  onAgree: () => void;
  onClose: () => void;
}) {
  const t = useExtracted();

  return (
    <AlertDialog
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose();
        }
      }}
      open
    >
      <AlertDialogContent>
        <AlertDialogHeader className="gap-3">
          <div className="flex items-center gap-3">
            <CompanyMark color={brand.color} logo={brand.logo} name={brand.name} />
            <div className="min-w-0 wrap-anywhere">
              <AlertDialogTitle>{t("Follow {brand}?", { brand: brand.name })}</AlertDialogTitle>
              {brand.domain && <p className="text-muted-foreground text-sm">{brand.domain}</p>}
            </div>
          </div>
          <AlertDialogDescription>
            {t({
              description:
                "Asked once, before someone first follows a company: what the company will see about them.",
              message: "{brand} sees your name and email.",
              values: { brand: brand.name },
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction busy={busy} onClick={onAgree}>
            {t({ description: "The button that follows a brand.", message: "Follow" })}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
