import { LAST_COMPANY_COOKIE, NEW_COMPANY_PATH } from "@/lib/company-paths";
import { getRequestPlace } from "@/lib/request-place";
import { NEED_PARAM } from "@/lib/site-paths";
import { getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { formatPrice } from "@zoonk/utils/currency";
import { getExtracted } from "next-intl/server";
import { cookies } from "next/headers";
import { GiveToCompany } from "./give-it";

/** The company it goes to: the one they had open last, of those where they may add a course. */
async function findCompany(): Promise<string | null> {
  const [mine, sent] = await Promise.all([getMyCompanies(), cookies()]);
  const theirs = mine?.companies.filter(({ role }) => role !== "learns") ?? [];
  const last = sent.get(LAST_COMPANY_COOKIE)?.value;
  const company = theirs.find(({ address }) => address === last) ?? theirs[0];
  return company?.address ?? null;
}

/** Where the account starts, and what it costs said before it. */
export async function GiveBar({ need }: { need: string }) {
  const [t, locale, company, { country }] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    findCompany(),
    getRequestPlace(),
  ]);

  const currency = getBillCurrency(country);

  const label = t({
    description:
      "[button] Under a course or a conversation somebody tried before they had an account: it goes to their company.",
    message: "Give it to my team",
  });

  if (company) {
    return (
      <BottomBar>
        <BottomBarActions>
          <GiveToCompany company={company} need={need}>
            {label}
          </GiveToCompany>
        </BottomBarActions>
      </BottomBar>
    );
  }

  return (
    <BottomBar
      note={t({
        description:
          "Over “Give it to my team”, before somebody makes an account. {price} is a price, such as $5.",
        message: "Free while it’s only you. With your team, {price} a month for each person.",
        values: { price: formatPrice(TEAM_PRICES[currency].person, currency, locale) },
      })}
    >
      <BottomBarActions>
        <EnterLink href={`${NEW_COMPANY_PATH}?${NEED_PARAM}=${encodeURIComponent(need)}`}>
          {label}
        </EnterLink>
      </BottomBarActions>
    </BottomBar>
  );
}
