import { NEW_COMPANY_PATH } from "@/lib/company-paths";
import { getRequestPlace } from "@/lib/request-place";
import { NEED_PARAM } from "@/lib/site-paths";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { formatPrice } from "@zoonk/utils/currency";
import { getExtracted } from "next-intl/server";
import { GiveToCompany } from "./give-it";

/** Where the account starts, or what somebody takes to the company they have. */
export async function GiveBar({
  company,
  isSecond = false,
  need,
}: {
  /** Theirs already. */
  company: string | null;
  /** Something else on the page comes first, such as answering a customer. */
  isSecond?: boolean;
  need: string;
}) {
  const t = await getExtracted();
  const href = `${NEW_COMPANY_PATH}?${NEED_PARAM}=${encodeURIComponent(need)}`;

  const label = t({
    description:
      "[button] Under a course or a conversation somebody tried before they had an account: it goes to their company.",
    message: "Give it to my team",
  });

  if (company) {
    return (
      <BottomBar>
        <BottomBarActions>
          <GiveToCompany company={company} need={need} />
        </BottomBarActions>
      </BottomBar>
    );
  }

  return (
    <BottomBar>
      <BottomBarActions>
        {isSecond ? (
          <LearnLink
            className={buttonVariants({
              className: "w-full lg:w-auto",
              size: "xl",
              variant: "outline",
            })}
            href={href}
          >
            {label}
          </LearnLink>
        ) : (
          <EnterLink href={href}>{label}</EnterLink>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}

/** What it costs, at the end of what somebody tried and before they make an account. */
export async function GivePrice() {
  const [t, locale, { country }] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getRequestPlace(),
  ]);

  const currency = getBillCurrency(country);

  return (
    <p className="text-muted-foreground text-sm text-balance">
      {t({
        description:
          "Ends the page somebody tries before they make an account. {price} is a price, such as $5.",
        message:
          "Free while it’s only you. With your team, {price} a month for each person, plus new lessons and practice.",
        values: { price: formatPrice(TEAM_PRICES[currency].person, currency, locale) },
      })}
    </p>
  );
}
