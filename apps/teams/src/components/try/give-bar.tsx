import { NEW_COMPANY_PATH } from "@/lib/company-paths";
import { findGivingCompany } from "@/lib/giving-company";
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

/** Where the account starts, and what it costs said before it. */
export async function GiveBar({
  isSecond = false,
  need,
}: {
  /** Something else on the page comes first, such as answering a customer. */
  isSecond?: boolean;
  need: string;
}) {
  const [t, locale, company, { country }] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    findGivingCompany(),
    getRequestPlace(),
  ]);

  const currency = getBillCurrency(country);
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
    <BottomBar
      note={t({
        description:
          "Over “Give it to my team”, before somebody makes an account. {price} is a price, such as $5.",
        message:
          "Free while it’s only you. With your team, {price} a month for each person, plus the AI you use.",
        values: { price: formatPrice(TEAM_PRICES[currency].person, currency, locale) },
      })}
    >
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
