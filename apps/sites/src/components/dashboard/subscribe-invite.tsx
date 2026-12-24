import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/**
 * What paying adds, where it would be. Someone who learned before it stays a number until they accept
 * what the company sees, so it promises names only for who comes next.
 */
export function SubscribeInvite({
  isMain = false,
  isOwner = true,
  reason = "names",
}: {
  isMain?: boolean;
  isOwner?: boolean;
  reason?: "domain" | "edit" | "jobs" | "names" | "sources" | "tools";
}) {
  const t = useExtracted();

  if (!isOwner) {
    return (
      <p className="text-muted-foreground text-sm">
        {reason === "names"
          ? t("Once an owner subscribes, you’ll see names and emails as new learners join.")
          : t("Once an owner subscribes, you can change this.")}
      </p>
    );
  }

  const offers = {
    domain: t("Subscribe to use an address of your own."),
    edit: t("Subscribe to change your page and its courses."),
    jobs: t("Subscribe to help people prepare for your jobs."),
    names: t("Subscribe to see names and emails as new learners join."),
    sources: t("Subscribe to teach from your own files and folders too."),
    tools: t("Subscribe to work on your page from your own AI."),
  };

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm">{offers[reason]}</p>
      <LearnLink
        className={cn(buttonVariants({ variant: isMain ? "default" : "outline" }), "shrink-0")}
        href="/dashboard/settings/billing"
      >
        {t("Subscribe")}
      </LearnLink>
    </div>
  );
}
