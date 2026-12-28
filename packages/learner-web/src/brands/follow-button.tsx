"use client";

import { type BrandSummary } from "@zoonk/core/brands/directory/contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { CheckIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { type FollowTarget, sendFollow, sendUnfollow } from "./follow-request";

export type FollowedCompany = Pick<BrandSummary, "color" | "domain" | "id" | "logo" | "name">;

/** Only someone about to share their name with a company sees it, so no visitor downloads it. */
const FollowAgreement = dynamic(() => import("./follow-agreement"));

/**
 * Follows a company, or one of its products (`product`), and says so in place; pressed again, it
 * stops. Either way the company is the one that sees who follows.
 */
export function FollowButton({
  brand,
  isFollowing = false,
  needsAgreement = false,
  product,
}: {
  brand: FollowedCompany;
  isFollowing?: boolean;
  needsAgreement?: boolean;
  product?: { id: string; name: string };
}) {
  const t = useExtracted();
  const { name } = product ?? brand;

  const target: FollowTarget = product
    ? { id: product.id, kind: "product" }
    : { id: brand.id, kind: "brand" };

  // `isFollowing` can arrive after a press, which must keep what the press opened.
  const [changed, setChanged] = useState<boolean | null>(null);
  const following = changed ?? isFollowing;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const failed = useChangeSaveFailed();

  useEffect(() => {
    // Ahead of the press; one that fails here is asked for again by the press.
    if (needsAgreement) {
      import("./follow-agreement").catch(() => null);
    }
  }, [needsAgreement]);

  const follow = async (agreed: boolean) => {
    setBusy(true);
    const outcome = await sendFollow({ agreed, target });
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
    const saved = await sendUnfollow(target);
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
          following ? t("Following {brand}", { brand: name }) : t("Follow {brand}", { brand: name })
        }
        aria-pressed={following}
        busy={busy && !asking}
        icon={following ? <CheckIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
        onClick={press}
        size="bar"
        variant={following ? "outline" : "default"}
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
