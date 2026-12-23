"use client";

import { type BrandSummary } from "@zoonk/core/brands/directory/contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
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
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { CheckIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { sendFollow, sendUnfollow } from "./follow-request";

type Brand = Pick<BrandSummary, "color" | "domain" | "id" | "logo" | "name">;

/** Shown once per company, before the first follow: the only thing it changes is what they see. */
function FollowAgreement({
  brand,
  busy,
  onAgree,
  onClose,
}: {
  brand: Brand;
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
              message: "{brand} sees your name and email. Adults only.",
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

/** Follows a brand and says so in place; pressed again, it stops. */
export function FollowButton({
  brand,
  className,
  isFollowing = false,
  needsAgreement = false,
}: {
  brand: Brand;
  className?: string;
  isFollowing?: boolean;
  needsAgreement?: boolean;
}) {
  const t = useExtracted();
  // `isFollowing` can arrive after a press, which must keep what the press opened.
  const [changed, setChanged] = useState<boolean | null>(null);
  const following = changed ?? isFollowing;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const failed = useChangeSaveFailed();

  const follow = async (agreed: boolean) => {
    setBusy(true);
    const outcome = await sendFollow({ agreed, brandId: brand.id });
    setBusy(false);

    if (outcome === "agreementNeeded") {
      setAsking(true);
      return;
    }

    setAsking(false);

    if (outcome === "saved") {
      setChanged(true);
    } else {
      failed();
    }
  };

  const unfollow = async () => {
    setBusy(true);
    const saved = await sendUnfollow(brand.id);
    setBusy(false);

    if (saved) {
      setChanged(false);
    } else {
      failed();
    }
  };

  const press = () => {
    if (following) {
      void unfollow();
    } else if (needsAgreement) {
      setAsking(true);
    } else {
      void follow(false);
    }
  };

  return (
    <>
      <Button
        aria-label={
          following
            ? t("Following {brand}", { brand: brand.name })
            : t("Follow {brand}", { brand: brand.name })
        }
        aria-pressed={following}
        busy={busy && !asking}
        className={className}
        icon={following ? <CheckIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
        onClick={press}
        variant="outline"
      >
        {following
          ? t({
              description:
                "On a button beside one brand, once the person follows it: the same words as “Following (brand)”, without the name.",
              message: "Following",
            })
          : t({ description: "The button that follows a brand.", message: "Follow" })}
      </Button>
      {asking && (
        <FollowAgreement
          brand={brand}
          busy={busy}
          onAgree={() => void follow(true)}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
