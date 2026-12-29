"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useOptimisticSave } from "@zoonk/learn/_utils/use-optimistic-save";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { CheckIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { getLoginPath } from "../lib/auth/login-href";
import { followPersonAction } from "./follow-person-action";
import { getPersonHref } from "./person-href";

function FollowToggle({ isFollowing, username }: { isFollowing: boolean; username: string }) {
  const t = useExtracted();
  const { run } = useOptimisticSave();
  const [follows, setFollows] = useOptimistic(isFollowing);

  return (
    <Button
      icon={follows ? <CheckIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
      onClick={() =>
        run(
          () => setFollows(!follows),
          () => followPersonAction({ follows: !follows, username }),
        )
      }
      size="bar"
      variant={follows ? "outline" : "default"}
    >
      {follows
        ? t({
            description: "The button beside somebody the person follows. Pressing it stops that.",
            message: "Following",
          })
        : t({ description: "The button that follows a brand.", message: "Follow" })}
    </Button>
  );
}

/** Nobody is told who follows them, so there's nothing to agree to. */
export function PersonFollow({
  isFollowing,
  username,
}: {
  isFollowing: boolean | null;
  username: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return isFollowing === null ? (
    <PendingLink
      className={buttonVariants({ size: "bar" })}
      href={getLoginPath({ locale, next: getPersonHref(username) })}
      icon={<PlusIcon aria-hidden="true" />}
    >
      {t({ description: "The button that follows a brand.", message: "Follow" })}
    </PendingLink>
  ) : (
    <FollowToggle isFollowing={isFollowing} username={username} />
  );
}
