"use client";

import { type PriceCurrency, getMonthPrice } from "@zoonk/core/schools/billing/prices";
import { type SchoolPlanName } from "@zoonk/core/schools/plans/school-plan";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlanLines, PlanPrice } from "@zoonk/ui/components/site-prices";
import { cn } from "@zoonk/ui/lib/utils";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { formatPriceUnits } from "./format-price-units";

/** Sizes a slider can reach, from one class to a town, each a round number. */
const SIZES = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000];
const FIRST_SIZE = 300;

/** Writes the currency's own amounts, in the page's language. */
function usePriceUnits(currency: PriceCurrency) {
  const locale = useAppLocale();
  return (amount: number) => formatPriceUnits({ amount, currency, locale });
}

/** One plan's price for a student, and its month for the school's size. */
function PlanCard({
  children,
  go,
  href,
  lines,
  main = false,
  name,
  price,
}: {
  /** The month's bill. */
  children: React.ReactNode;
  go: string;
  href: string;
  lines: readonly string[];
  main?: boolean;
  name: string;
  price: React.ReactNode;
}) {
  return (
    <div className="st-card st-plan flex flex-col">
      <h2 className="schools-plan-name">{name}</h2>
      {price}
      <p className="schools-year">{children}</p>
      <a className={cn("st-button", !main && "st-button-ghost")} href={href}>
        {go}
      </a>
      <PlanLines lines={lines} />
    </div>
  );
}

function PaidCard({
  href,
  lines,
  name,
  currency,
  plan,
  students,
}: {
  href: string;
  lines: readonly string[];
  name: string;
  currency: PriceCurrency;
  plan: SchoolPlanName;
  students: number;
}) {
  const t = useExtracted("prices");
  const price = usePriceUnits(currency);
  const month = getMonthPrice({ currency, plan, students });

  return (
    <PlanCard
      go={t({
        description: "The button that starts setting up a school.",
        message: "Open my school",
      })}
      href={href}
      lines={lines}
      main={plan === "schoolAndLessons"}
      name={name}
      price={
        <PlanPrice
          amount={price(month.student)}
          per={t({
            description: "Beside a price: what it pays for, one student for one month.",
            message: "a student, a month",
          })}
        />
      }
    >
      {t({
        description: "On a price card: a month for the number of students chosen above.",
        message: "{bill} a month",
        values: { bill: price(month.bill) },
      })}
    </PlanCard>
  );
}

function SizeSlider({
  onChange,
  students,
}: {
  onChange: (students: number) => void;
  students: number;
}) {
  const t = useExtracted("prices");
  const locale = useAppLocale();

  const words = t({
    description:
      "Over a slider on the prices page: how many students a school has. {amount} is the same number, written the language's way.",
    message: "{count, plural, one {{amount} student} other {{amount} students}}",
    values: {
      amount: new Intl.NumberFormat(getFormattingLocale(locale)).format(students),
      count: students,
    },
  });

  return (
    <div className="schools-size">
      <span className="schools-size-words">{words}</span>
      <input
        aria-label={t("Students in your school")}
        aria-valuetext={words}
        className="st-range"
        max={SIZES.length - 1}
        min={0}
        onChange={(event) => onChange(SIZES[event.target.valueAsNumber] ?? FIRST_SIZE)}
        step={1}
        type="range"
        value={SIZES.indexOf(students)}
      />
    </div>
  );
}

/** The plans, for the size a visitor picks. */
export function PriceBoard({
  href,
  currency,
}: {
  /** Where a school is set up. */
  href: string;
  currency: PriceCurrency;
}) {
  const [students, setStudents] = useState(FIRST_SIZE);
  const t = useExtracted("prices");
  const price = usePriceUnits(currency);

  return (
    <>
      <SizeSlider onChange={setStudents} students={students} />
      <div className="schools-plans">
        <PlanCard
          go={t({
            description: "[start-button] On the plan for one teacher alone: opens it.",
            message: "Start",
          })}
          href={href}
          lines={[
            t("Lessons and plans for your curriculum, from age 6"),
            t("Worksheets and tests on paper"),
            t("Your own classes"),
          ]}
          name={t({
            description: "The name of the plan for a teacher on their own.",
            message: "One teacher",
          })}
          price={<PlanPrice amount={price(0)} />}
        >
          {t("Nothing to pay")}
        </PlanCard>
        <PaidCard
          href={href}
          lines={[
            t("Attendance, grades, report cards and class records"),
            t("Messages to families, in their language"),
            t("Results for the whole school"),
            t("Everything a teacher alone has"),
          ]}
          name={t({
            description: "The name of the plan that runs a school, without lessons for students.",
            message: "School",
          })}
          currency={currency}
          plan="school"
          students={students}
        />
        <PaidCard
          href={href}
          lines={[
            t("Everything in School"),
            t("Lessons each student does on their own"),
            t("Homework and writing they hand in on a screen"),
            t("Practice on what your students still get wrong"),
          ]}
          name={t({
            description: "The name of the plan that runs a school and teaches every student.",
            message: "School and lessons",
          })}
          currency={currency}
          plan="schoolAndLessons"
          students={students}
        />
      </div>
      <p className="st-note schools-bill-note">
        {t({
          description: "Under the schools' prices: no contract holds a school.",
          message: "Stop any month.",
        })}
      </p>
    </>
  );
}
