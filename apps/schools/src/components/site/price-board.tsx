"use client";

import {
  LARGE_SCHOOL,
  PRICES,
  type PricePlace,
  getYearPrice,
} from "@zoonk/core/schools/billing/prices";
import { type SchoolPlanName } from "@zoonk/core/schools/plans/school-plan";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { cn } from "@zoonk/ui/lib/utils";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { formatPlacePrice } from "./place-price";

/** Sizes a slider can reach from a small school to a town, each a round number. */
const SIZES = [50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000];
const FIRST_SIZE = 300;

type Year = ReturnType<typeof getYearPrice>;

/** Writes the place's own amounts, in the page's language. */
function usePlacePrice(place: PricePlace) {
  const locale = useAppLocale();
  const { currency } = PRICES[place];

  return (amount: number) => formatPlacePrice({ amount, currency, locale });
}

/** One plan's price for a student, and its year for the school's size. */
function PlanCard({
  children,
  go,
  href,
  lines,
  main = false,
  name,
  price,
}: {
  /** The year's bill. */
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

const LONG_PRICE = 4;

function PriceTag({ amount, per }: { amount: string; per?: string }) {
  return (
    <p className="st-price" data-long={amount.length > LONG_PRICE || undefined}>
      <span className="st-price-amount">
        <b>{amount}</b>
      </span>
      {per && <span className="st-price-per">{per}</span>}
    </p>
  );
}

function YearBill({ place, year }: { place: PricePlace; year: Year }) {
  const t = useExtracted("prices");
  const price = usePlacePrice(place);
  const bill = price(year.bill);

  if (year.isSmallest) {
    return t({
      description: "On a price card, for a small school: the least a school pays.",
      message: "{bill} a year, the smallest bill",
      values: { bill },
    });
  }

  return year.large
    ? t({
        description: "On a price card: a year for a large school, already with its discount.",
        message: "{bill} a year, with a third off",
        values: { bill },
      })
    : t({
        description: "On a price card: a year for the number of students chosen above.",
        message: "{bill} a year",
        values: { bill },
      });
}

function PaidCard({
  href,
  lines,
  name,
  place,
  plan,
  students,
}: {
  href: string;
  lines: readonly string[];
  name: string;
  place: PricePlace;
  plan: SchoolPlanName;
  students: number;
}) {
  const t = useExtracted("prices");
  const price = usePlacePrice(place);
  const year = getYearPrice({ place, plan, students });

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
        <PriceTag
          amount={price(year.student)}
          per={t({
            description: "Beside a price: what it pays for, one student for one year.",
            message: "a student, a year",
          })}
        />
      }
    >
      <YearBill place={place} year={year} />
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

/** What the bill does at each end, said once under the cards. */
function BillNotes({ place }: { place: PricePlace }) {
  const t = useExtracted("prices");
  const price = usePlacePrice(place);
  const locale = useAppLocale();
  const { smallestBill } = PRICES[place];

  return (
    <div className="st-note schools-bill-notes">
      <p>
        {t({
          description: "Under the prices: the least a school pays in a year.",
          message: "The smallest bill is {bill} a year.",
          values: { bill: price(smallestBill) },
        })}
      </p>
      {!("sizeIncluded" in PRICES[place]) && (
        <p>
          {t({
            description: "Under the prices: a plan costs less for large schools and networks.",
            message: "From {count} students, School and lessons is a third off.",
            values: {
              count: new Intl.NumberFormat(getFormattingLocale(locale)).format(LARGE_SCHOOL),
            },
          })}
        </p>
      )}
    </div>
  );
}

/** The plans, for the place and the size a visitor picks. Nothing about the visitor is looked up. */
export function PriceBoard({
  first,
  href,
  places,
}: {
  first: PricePlace;
  /** Where a school is set up. */
  href: string;
  /** What the menu offers, in its order. */
  places: readonly { name: string; place: PricePlace }[];
}) {
  const [place, setPlace] = useState(first);
  const [students, setStudents] = useState(FIRST_SIZE);
  const t = useExtracted("prices");
  const price = usePlacePrice(place);

  return (
    <>
      <div className="schools-choose">
        <SizeSlider onChange={setStudents} students={students} />
        <NativeSelect
          aria-label={t("Country")}
          onChange={(event) => {
            const picked = places.find((item) => item.place === event.target.value);
            setPlace(picked?.place ?? first);
          }}
          value={place}
        >
          {places.map((item) => (
            <NativeSelectOption key={item.place} value={item.place}>
              {item.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="schools-plans">
        <PlanCard
          go={t({
            description: "[start-button] On the plan for one teacher alone: opens it.",
            message: "Start",
          })}
          href={href}
          lines={[
            t("Lessons and plans for your curriculum, from age 8"),
            t("Worksheets and tests on paper"),
            t("Your own classes"),
          ]}
          name={t({
            description: "The name of the plan for a teacher on their own.",
            message: "One teacher",
          })}
          price={<PriceTag amount={price(0)} />}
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
          place={place}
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
          place={place}
          plan="schoolAndLessons"
          students={students}
        />
      </div>
      <BillNotes place={place} />
    </>
  );
}
