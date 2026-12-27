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
  currency,
  href,
  lines,
  name,
  plan,
  students,
}: {
  currency: PriceCurrency;
  href: string;
  lines: readonly string[];
  name: string;
  plan: SchoolPlanName;
  students: number;
}) {
  const t = useExtracted("prices");
  const price = usePriceUnits(currency);
  const month = getMonthPrice({ currency, plan, students });

  return (
    <div className="st-card st-plan flex flex-col">
      <h2 className="schools-plan-name">{name}</h2>
      <PlanPrice
        amount={price(month.student)}
        per={t({
          description: "Beside a price: what it pays for, one student for one month.",
          message: "a student, a month",
        })}
      />
      <p className="schools-month">
        {t({
          description: "On a price card: a month for the number of students chosen above.",
          message: "{bill} a month",
          values: { bill: price(month.bill) },
        })}
      </p>
      <a className={cn("st-button", plan === "school" && "st-button-ghost")} href={href}>
        {t({
          description:
            "The button on each plan of the schools' prices: opens a school with a trial.",
          message: "Try it for 30 days",
        })}
      </a>
      <PlanLines lines={lines} />
    </div>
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

  return (
    <>
      <SizeSlider onChange={setStudents} students={students} />
      <div className="schools-plans">
        <PlanCard
          href={href}
          lines={[
            t("Attendance, grades, report cards and class records"),
            t("Messages to families, in their language"),
            t("Results for the whole school"),
            t("Your own tests on paper, graded by phone"),
          ]}
          name={t({
            description: "The name of the plan that runs a school, without lessons for students.",
            message: "School",
          })}
          currency={currency}
          plan="school"
          students={students}
        />
        <PlanCard
          href={href}
          lines={[
            t("Everything in School"),
            t("Classes, worksheets and tests ready for your curriculum"),
            t("Lessons and practice each student does on their own"),
            t({
              description:
                "On the plan with lessons: AI marks answers and writing, explains mistakes and helps teachers, at no other cost.",
              message: "AI that grades, explains and helps, all included",
            }),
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
