import { ContractView } from "@/components/settings/contract-view";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";
import { SchoolApp } from "./school-app";
import { toId } from "./school-data";

const SCHOOLS_COVERED = 14;
const AGREED = 3000;
const STUDENTS = 2941;

const PAYMENTS = [
  { dueOn: "2027-08-10", state: "next" },
  { dueOn: "2027-02-10", state: "paid" },
] as const;

/** What a town agreed to, and nothing to buy. No amount: each town's price is its own. */
export async function TownContract() {
  const t = await getExtracted("schoolDemo");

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
              amount: null,
              currency: "usd",
              endsOn: "2027-12-31",
              hasFile: true,
              id: toId(1),
              isYear: true,
              payments: PAYMENTS.map(({ dueOn, state }, index) => ({
                amount: null,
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
