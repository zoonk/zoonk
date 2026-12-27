import { ContractView } from "@/components/settings/contract-view";
import { PRICES, getMonthPrice } from "@zoonk/core/schools/billing/prices";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { SchoolApp } from "./school-app";
import { toId } from "./school-data";

const SCHOOLS_COVERED = 14;
const AGREED = 3000;
const STUDENTS = 2941;
const CENTS = 100;
const MONTHS = 12;

const PAYMENTS = [
  { dueOn: "2027-08-10", state: "next" },
  { dueOn: "2027-02-10", state: "paid" },
] as const;

/** What a town agreed to, for a year at the price our own page gives. */
export async function TownContract() {
  const [t, language] = await Promise.all([getExtracted("schoolDemo"), getAppLocale()]);
  const place = language === "pt" ? "br" : "us";
  const { currency } = PRICES[place];
  const { bill } = getMonthPrice({ place, plan: "schoolAndLessons", students: AGREED });
  const amount = bill * MONTHS * CENTS;

  return (
    <SchoolApp at="/settings" who="principal">
      <PlaceChildPage
        back={{ href: "#", label: t("Settings") }}
        measure="column"
        title={t("Plan and billing")}
      >
        <ContractView
          bill={null}
          contract={{
            contract: {
              amount,
              currency,
              endsOn: "2027-12-31",
              hasFile: true,
              id: toId(1),
              isYear: true,
              payments: PAYMENTS.map(({ dueOn, state }, index) => ({
                amount: amount / PAYMENTS.length,
                dueOn,
                hasInvoice: true,
                id: toId(index),
                paidOn: state === "paid" ? dueOn : null,
                state,
              })),
              people: AGREED,
              schools: SCHOOLS_COVERED,
            },
            daysLeft: null,
            ends: null,
            firstChargeOn: null,
            isCard: false,
            lentBy: null,
            nextOn: null,
            offers: null,
            plan: "schoolAndLessons",
            state: "active",
            students: STUDENTS,
            until: "2027-12-31",
          }}
          schoolId={toId(1)}
        />
      </PlaceChildPage>
    </SchoolApp>
  );
}
