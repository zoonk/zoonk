"use client";

import { type PlanPrices, quoteMonth } from "@zoonk/core/schools/billing/prices";
import { type SchoolPlanName } from "@zoonk/core/schools/plans/school-plan";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { SitePrice } from "@zoonk/ui/components/site-prices";
import { cn } from "@zoonk/ui/lib/utils";
import { formatPrice } from "@zoonk/utils/currency";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Sizes a slider can reach, from one class to a town, each a round number. */
const SIZES = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000];
const FIRST_SIZE = 300;
/** “$2” or “£2”: a longer one, such as “R$ 9”, leaves no room for the words beside it. */
const SHORT_PRICE = 4;

/** One plan's price for a student, and its month for the school's size. */
function PlanCard({
  href,
  lines,
  name,
  plan,
  prices,
  students,
}: {
  href: string;
  lines: readonly string[];
  name: string;
  plan: SchoolPlanName;
  prices: PlanPrices;
  students: number;
}) {
  const t = useExtracted("prices");
  const locale = useAppLocale();
  const { amount, currency, perStudent } = quoteMonth({ plan, prices, students });
  const price = formatPrice(perStudent, currency, locale);

  return (
    <div className="st-card st-plan flex flex-col">
      <h2 className="schools-plan-name">{name}</h2>
      <SitePrice
        isLong={price.length > SHORT_PRICE}
        per={t({
          description: "Beside a price: what it pays for, one student for one month.",
          message: "per student, per month",
        })}
      >
        <b>{price}</b>
      </SitePrice>
      <p className="schools-month">
        {t({
          description: "[price] On a price card: a month for the number of students chosen above.",
          message: "{bill} a month",
          values: { bill: formatPrice(amount, currency, locale) },
        })}
      </p>
      <a className={cn("st-button", plan === "school" && "st-button-ghost")} href={href}>
        {t({
          description:
            "The button on each plan of the schools' prices: opens a school with a trial.",
          message: "Try it for 30 days",
        })}
      </a>
      <ul className="st-plan-inc">
        {lines.map((line) => (
          <li className="flex gap-3" key={line}>
            <CheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            {line}
          </li>
        ))}
      </ul>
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
  prices,
}: {
  /** Where a school is set up. */
  href: string;
  prices: PlanPrices;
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
          plan="school"
          prices={prices}
          students={students}
        />
        <PlanCard
          href={href}
          lines={[
            t("Everything in School"),
            t("Lesson plans, worksheets and tests ready for your curriculum"),
            t("Lessons and practice each student does on their own"),
            t("Languages, with each student at their own place"),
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
          plan="schoolAndLessons"
          prices={prices}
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
