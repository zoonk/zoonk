"use client";

import { Link } from "@/i18n/navigation";
import { type LearnerSummaryState } from "@/lib/learner/learner-snapshot";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { getMenu } from "@/lib/menu";
import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { SendFeedbackItem } from "@zoonk/learn/feedback/report-problem-item";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@zoonk/ui/components/dropdown-menu";
import { useExtracted } from "next-intl";
import { AccountDropdownItem } from "./account-dropdown-item";
import { SearchDropdownItem } from "./search-dropdown-item";
import { UserAvatar } from "./user-avatar";

function AccountIdentity({ account }: { account: LearnerSummary["account"] }) {
  return (
    <>
      <div className="flex items-center gap-2.5 px-3 py-2">
        <span className="flex size-8 shrink-0 overflow-hidden rounded-full">
          <UserAvatar image={account.image} name={account.name || account.email} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{account.name}</span>
          <span className="text-muted-foreground text-xs wrap-anywhere">{account.email}</span>
        </span>
      </div>
      <DropdownMenuSeparator />
    </>
  );
}

function MenuPageItem({
  children,
  className,
  page,
}: {
  children: React.ReactNode;
  className?: string;
  page: Parameters<typeof getMenu>[0];
}) {
  const { icon: Icon, url } = getMenu(page);

  return (
    <DropdownMenuItem className={className} render={<Link href={url} />}>
      <Icon aria-hidden="true" />
      {children}
    </DropdownMenuItem>
  );
}

/** A guest has no account to subscribe with yet, so Pricing says what one would cost. */
function PlanItem({ isAccount, plus }: { isAccount: boolean; plus: boolean }) {
  const t = useExtracted();

  if (!isAccount) {
    return <MenuPageItem page="pricing">{t("Pricing")}</MenuPageItem>;
  }

  return (
    <MenuPageItem page="subscription">
      {t("Subscription")}
      {plus && (
        <span className="text-muted-foreground ml-auto">
          {t({
            description:
              "The plan's name beside Subscription in a menu, shown only to subscribers: the plan they have.",
            id: "subscriberPlanName",
            message: "Plus",
          })}
        </span>
      )}
    </MenuPageItem>
  );
}

function getAccountStatus(learner: LearnerSummaryState) {
  if (learner.status !== "ready") {
    return "visitor";
  }

  return learner.summary.identity.isAnonymous ? "guest" : "account";
}

/** A guest is offered an account instead of signing out, which would lose their plan. */
export function UserDropdownMenu({
  align = "end",
  includeFeedback = true,
  includePublicLinks = false,
  includeSearch = false,
  side = "bottom",
}: {
  align?: "end" | "start";
  includeFeedback?: boolean;
  includePublicLinks?: boolean;
  includeSearch?: boolean;
  side?: "bottom" | "top";
}) {
  const t = useExtracted();
  const learner = useLearnerSummary();
  const summary = learner.status === "ready" ? learner.summary : null;
  const status = getAccountStatus(learner);
  const isAccount = summary !== null && status === "account";

  return (
    <DropdownMenuContent align={align} className="w-64" keepMounted side={side}>
      {isAccount && <AccountIdentity account={summary.account} />}
      {includeSearch && <SearchDropdownItem />}
      {includePublicLinks && (
        <MenuPageItem className="sm:hidden" page="courses">
          {t("Courses")}
        </MenuPageItem>
      )}
      {includePublicLinks && isAccount && (
        <MenuPageItem className="sm:hidden" page="pricing">
          {t("Pricing")}
        </MenuPageItem>
      )}
      {status !== "visitor" && <MenuPageItem page="stats">{t("Statistics")}</MenuPageItem>}
      {status !== "visitor" && <MenuPageItem page="certificates">{t("Certificates")}</MenuPageItem>}
      <MenuPageItem page="settings">{t("Settings")}</MenuPageItem>
      <PlanItem isAccount={isAccount} plus={summary?.tier === "plus"} />
      <MenuPageItem page="support">
        {t({ description: "[support] The help area for contacting Zoonk.", message: "Help" })}
      </MenuPageItem>
      {includeFeedback && <SendFeedbackItem screen="account-menu" />}
      <DropdownMenuSeparator />
      <AccountDropdownItem status={status} />
    </DropdownMenuContent>
  );
}
