"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { CurrentPageLoginLink } from "../components/current-page-login-link";
import { useLearnerSummary } from "../lib/learner/use-learner-summary";
import { FollowButton, type FollowedCompany } from "./follow-button";
import { readFollow } from "./read-follow";

type Follow = Awaited<ReturnType<typeof readFollow>>;

/**
 * Follow on the page of a company or a product, which is the same for everyone: a learner's own
 * state arrives after the page, and a visitor logs in first.
 */
export function ProfileFollow({
  brand,
  product,
}: {
  brand: FollowedCompany;
  product?: { id: string; name: string };
}) {
  const t = useExtracted();
  const { status } = useLearnerSummary();
  // Null until it's asked and answered; what couldn't be read is `{ read: null }`.
  const [answer, setAnswer] = useState<{ read: Follow } | null>(null);
  const kind = product ? "product" : "brand";
  const id = product?.id ?? brand.id;

  useEffect(() => {
    let left = false;

    if (status === "ready") {
      void readFollow({ id, kind }).then((read) => {
        if (!left) {
          setAnswer({ read });
        }
      });
    }

    return () => {
      left = true;
    };
  }, [id, kind, status]);

  if (status === "visitor") {
    return (
      <CurrentPageLoginLink
        className={buttonVariants({ size: "bar" })}
        icon={<PlusIcon aria-hidden="true" />}
      >
        {t({ description: "The button that follows a brand.", message: "Follow" })}
      </CurrentPageLoginLink>
    );
  }

  return (
    // Whoever has a session may follow it already, so the button waits, in its place, to say which.
    <span className={cn("contents", !answer && "signed-in:*:invisible")}>
      <FollowButton
        brand={brand}
        isFollowing={answer?.read?.following}
        needsAgreement={answer?.read?.needsAgreement}
        product={product}
      />
    </span>
  );
}
