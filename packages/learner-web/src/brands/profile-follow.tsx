"use client";

import { type BrandSummary } from "@zoonk/core/brands/directory/contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { CurrentPageLoginLink } from "../components/current-page-login-link";
import { useLearnerSummary } from "../lib/learner/use-learner-summary";
import { FollowButton } from "./follow-button";
import { readFollow } from "./follow-request";

type Follow = Awaited<ReturnType<typeof readFollow>>;

/**
 * Follow on a brand's public page, which is the same for everyone: a learner's own state arrives
 * after the page, in the same place, and a visitor logs in first.
 */
export function ProfileFollow({
  brand,
  className,
}: {
  brand: Pick<BrandSummary, "color" | "id" | "logo" | "name">;
  className?: string;
}) {
  const t = useExtracted();
  const { status } = useLearnerSummary();
  const [follow, setFollow] = useState<Follow>(null);

  useEffect(() => {
    let left = false;

    if (status === "ready") {
      void readFollow(brand.id).then((read) => {
        if (!left) {
          setFollow(read);
        }
      });
    }

    return () => {
      left = true;
    };
  }, [brand.id, status]);

  if (status === "visitor") {
    return (
      <CurrentPageLoginLink
        className={cn(buttonVariants({ variant: "outline" }), className)}
        icon={<PlusIcon aria-hidden="true" />}
      >
        {t({ description: "The button that follows a brand.", message: "Follow" })}
      </CurrentPageLoginLink>
    );
  }

  return (
    <FollowButton
      brand={brand}
      className={className}
      isFollowing={follow?.following}
      key={follow ? "read" : "unread"}
      needsAgreement={follow?.needsAgreement}
    />
  );
}
