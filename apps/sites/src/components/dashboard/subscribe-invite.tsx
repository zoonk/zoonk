import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@zoonk/ui/components/empty";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const BILLING = "/dashboard/settings/billing";

/** On a computer an offer that is the page's whole content is centered in its bar's width, as a login gate is. */
const LONE_OFFER_CLASS =
  "lg:has-[+[data-slot=bottom-bar]:last-child]:**:data-[slot=empty-header]:items-center lg:has-[+[data-slot=bottom-bar]:last-child]:**:data-[slot=empty]:text-center lg:has-[+[data-slot=bottom-bar]:last-child]:grid lg:has-[+[data-slot=bottom-bar]:last-child]:flex-1 lg:has-[+[data-slot=bottom-bar]:last-child]:place-items-center lg:has-[+[data-slot=bottom-bar]:last-child]:[--page-measure:100%]";

/**
 * What paying adds, where it would be; with `isMain`, subscribing is the page's one way on, in its
 * bar, whatever the page lists after it. Someone who learned before it stays a number until they accept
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
    edit: t("Subscribe to write and change lessons."),
    jobs: t("Subscribe to help people prepare for your jobs."),
    names: t("Subscribe to see names and emails as new learners join."),
    sources: t("Subscribe to teach from your own files and folders too."),
    tools: t("Subscribe to work on your page from your own AI."),
  };

  if (isMain) {
    return (
      <>
        <div className={LONE_OFFER_CLASS}>
          <Empty className="w-auto">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <LockIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{offers[reason]}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        </div>
        <BottomBar>
          <BottomBarActions>
            <EnterLink href={BILLING} size="lg">
              {t("Subscribe")}
            </EnterLink>
          </BottomBarActions>
        </BottomBar>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm">{offers[reason]}</p>
      <LearnLink
        className={buttonVariants({ className: "shrink-0", variant: "outline" })}
        href={BILLING}
      >
        {t("Subscribe")}
      </LearnLink>
    </div>
  );
}
