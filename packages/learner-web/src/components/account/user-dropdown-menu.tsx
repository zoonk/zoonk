"use client";

import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { SendFeedbackItem } from "@zoonk/learn/feedback/report-problem-item";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@zoonk/ui/components/dropdown-menu";
import { useExtracted } from "next-intl";
import { CompanyDashboardItem } from "../../frame/company-dashboard-item";
import { Link } from "../../i18n/navigation";
import { type LearnerSummaryState } from "../../lib/learner/learner-snapshot";
import { useLearnerSummary } from "../../lib/learner/use-learner-summary";
import { getMenu } from "../../lib/menu";
import { getPersonHref } from "../../people/person-href";
import { type SitePlace, useLearnerSite } from "../learn/learner-site";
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
          {account.name && <span className="truncate text-sm font-medium">{account.name}</span>}
          <span className="text-muted-foreground text-xs wrap-anywhere">{account.email}</span>
        </span>
      </div>
      <DropdownMenuSeparator />
    </>
  );
}

/** A page this site has nowhere to send someone for isn't in the menu. */
function MenuPageItem({ children, page }: { children: React.ReactNode; page: SitePlace }) {
  const { places } = useLearnerSite();
  const { icon: Icon } = getMenu(page);
  const href = places[page];

  if (!href) {
    return null;
  }

  return (
    <DropdownMenuItem render={<Link href={href} />}>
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

/** One's own page, at the address others know it by once there's a username. */
function OwnPageItem({ username }: { username: string | null }) {
  const t = useExtracted();
  const { places } = useLearnerSite();
  const { icon: Icon } = getMenu("page");

  return (
    places.page && (
      <DropdownMenuItem render={<Link href={username ? getPersonHref(username) : places.page} />}>
        <Icon aria-hidden="true" />
        {t({ description: "Somebody's own page about themselves.", message: "Your page" })}
      </DropdownMenuItem>
    )
  );
}

function getAccountStatus(learner: LearnerSummaryState) {
  if (learner.status !== "ready") {
    return "visitor";
  }

  return learner.summary.identity.isAnonymous ? "guest" : "account";
}

/**
 * A guest is offered an account instead of signing out, which would lose their plan. In the public
 * pages' bar (`publicBar`), which has no search but has Pricing, the menu adds search and leaves a
 * guest's Pricing to the bar.
 */
export function UserDropdownMenu({
  align = "end",
  includeFeedback = true,
  publicBar = false,
  side = "bottom",
}: {
  align?: "end" | "start";
  includeFeedback?: boolean;
  publicBar?: boolean;
  side?: "bottom" | "top";
}) {
  const t = useExtracted();
  const learner = useLearnerSummary();
  const summary = learner.status === "ready" ? learner.summary : null;
  const status = getAccountStatus(learner);
  const settings = getMenu("settings");
  const isAccount = summary !== null && status === "account";

  return (
    <DropdownMenuContent align={align} className="w-64" keepMounted side={side}>
      {isAccount && <AccountIdentity account={summary.account} />}
      {isAccount && <OwnPageItem username={summary.analytics.username} />}
      {publicBar && <SearchDropdownItem />}
      <CompanyDashboardItem />
      {status !== "visitor" && <MenuPageItem page="stats">{t("Statistics")}</MenuPageItem>}
      {status !== "visitor" && <MenuPageItem page="certificates">{t("Certificates")}</MenuPageItem>}
      <DropdownMenuItem render={<Link href={settings.url} />}>
        <settings.icon aria-hidden="true" />
        {t("Settings")}
      </DropdownMenuItem>
      {(isAccount || !publicBar) && (
        <PlanItem isAccount={isAccount} plus={summary?.tier === "plus"} />
      )}
      <MenuPageItem page="download">{t("Get the app")}</MenuPageItem>
      <MenuPageItem page="support">
        {t({ description: "[support] The help area for contacting Zoonk.", message: "Help" })}
      </MenuPageItem>
      {includeFeedback && <SendFeedbackItem screen="account-menu" />}
      <DropdownMenuSeparator />
      <AccountDropdownItem status={status} />
    </DropdownMenuContent>
  );
}
