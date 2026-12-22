"use client";

import { followCompanyAction } from "@/lib/page-actions";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { safeAsync } from "@zoonk/utils/error";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";

/** `following` is null for someone without an account, which following needs. */
export function FollowButton({ following: initial }: { following: boolean | null }) {
  const t = useExtracted();
  const signUpHref = useSignUpHref("/news");
  const [saved, setSaved] = useState(initial);
  const [following, setFollowing] = useOptimistic(saved);
  const [, startTransition] = useTransition();

  if (following === null) {
    return (
      <PendingLink
        className={buttonVariants({ size: "bar", variant: "outline" })}
        href={signUpHref}
      >
        {t("Follow")}
      </PendingLink>
    );
  }

  const change = () =>
    startTransition(async () => {
      setFollowing(!following);
      const { data } = await safeAsync(() => followCompanyAction(!following));

      if (data?.status === "saved") {
        startTransition(() => setSaved(!following));
      } else {
        showErrorToast(t("That didn’t save. Try again."));
      }
    });

  return (
    <Button
      aria-pressed={following}
      icon={following ? <CheckIcon aria-hidden="true" /> : undefined}
      onClick={change}
      size="bar"
      variant="outline"
    >
      {following ? t("Following") : t("Follow")}
    </Button>
  );
}
