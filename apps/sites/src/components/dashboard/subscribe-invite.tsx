import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/**
 * What paying adds where names would be. Someone who started before it stays a number until they
 * accept what the company sees, so it promises only who comes next.
 */
export function SubscribeInvite({
  isMain = false,
  isOwner,
}: {
  isMain?: boolean;
  isOwner: boolean;
}) {
  const t = useExtracted();

  if (!isOwner) {
    return (
      <p className="text-muted-foreground text-sm">
        {t("Once an owner subscribes, you’ll see names and emails as new learners join.")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm">{t("Subscribe to see names and emails as new learners join.")}</p>
      <LearnLink
        className={cn(buttonVariants({ variant: isMain ? "default" : "outline" }), "shrink-0")}
        href="/dashboard/settings/billing"
      >
        {t("Subscribe")}
      </LearnLink>
    </div>
  );
}
