"use client";

import {
  type ContractPlan,
  PAY_EVERY_MONTHS,
  PAY_WAYS,
} from "@zoonk/core/contracts/contract-terms";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import {
  type TypedContract,
  getMonthPrice,
  getPriceEach,
  getYearEnd,
  isTrial,
  toPayEvery,
} from "./contract-draft";
import { CONTRACT_CURRENCIES, parseAmount, writeAmount } from "./contract-money";
import {
  PAY_WAY_LABELS,
  PLAN_LABELS,
  type PeopleWords,
  formatMoney,
  payEveryLabel,
  periodWords,
} from "./contract-words";
import { LabeledField } from "./labeled-field";

type FieldsProps = {
  onType: (typed: Partial<TypedContract>) => void;
  people: PeopleWords;
  typed: TypedContract;
};

function PickField({
  disabled,
  label,
  onPick,
  options,
  value,
}: {
  disabled?: boolean;
  label: string;
  onPick: (value: string) => void;
  options: readonly { label: string; value: string }[];
  value: string;
}) {
  return (
    <LabeledField label={label}>
      {(id) => (
        <NativeSelect
          className="w-full"
          disabled={disabled}
          id={id}
          onChange={(event) => onPick(event.target.value)}
          value={value}
        >
          {options.map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </LabeledField>
  );
}

/** What they get, for how many, and on which days. */
export function PlanFields({
  onType,
  people,
  plans,
  typed,
}: FieldsProps & { plans: readonly ContractPlan[] }) {
  const { endsOn, startsOn } = typed;

  function start(next: string) {
    // A year follows its start until staff pick another end.
    const isWholeYear = Boolean(startsOn) && endsOn === getYearEnd(startsOn);
    onType({ startsOn: next, ...(next && isWholeYear && { endsOn: getYearEnd(next) }) });
  }

  return (
    <>
      {plans.length > 1 && (
        <PickField
          label="Plan"
          onPick={(value) => onType({ plan: plans.find((plan) => plan === value) })}
          options={plans.map((plan) => ({ label: PLAN_LABELS[plan], value: plan }))}
          value={typed.plan}
        />
      )}

      <LabeledField label={people.many}>
        {(id) => (
          <Input
            id={id}
            inputMode="numeric"
            min={1}
            onChange={(event) => onType({ people: event.target.value })}
            required
            type="number"
            value={typed.people}
          />
        )}
      </LabeledField>

      <LabeledField label="Starts">
        {(id) => (
          <Input
            id={id}
            onChange={(event) => start(event.target.value)}
            required
            type="date"
            value={startsOn}
          />
        )}
      </LabeledField>

      <LabeledField label="Ends">
        {(id) => (
          <Input
            id={id}
            min={startsOn}
            onChange={(event) => onType({ endsOn: event.target.value })}
            required
            type="date"
            value={endsOn}
          />
        )}
      </LabeledField>
    </>
  );
}

/** "Price a year", or for each of them when it's agreed that way. */
function toPriceLabel({ endsOn, startsOn, unit }: TypedContract): string {
  if (unit === "personMonth") {
    return "Price each, a month";
  }

  return startsOn && endsOn ? `Price ${periodWords({ endsOn, startsOn })}` : "Price";
}

function PriceField({ onType, people, typed }: FieldsProps) {
  const { currency, price } = typed;
  const each = getPriceEach(typed);
  const month = getMonthPrice(typed);

  function tidy() {
    const amount = parseAmount(price, currency);

    if (amount !== null) {
      onType({ price: writeAmount(amount, currency) });
    }
  }

  return (
    <LabeledField
      label={toPriceLabel(typed)}
      note={
        (each !== null && `${formatMoney(each, currency)} a ${people.one}`) ||
        (month !== null && `${formatMoney(month, currency)} a month`) ||
        null
      }
    >
      {(id) => (
        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
          <NativeSelect
            aria-label="Currency"
            className="w-full"
            onChange={(event) => onType({ currency: event.target.value })}
            value={currency}
          >
            {CONTRACT_CURRENCIES.map((code) => (
              <NativeSelectOption key={code} value={code}>
                {code}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Input
            autoComplete="off"
            id={id}
            inputMode="decimal"
            onBlur={tidy}
            onChange={(event) => onType({ price: event.target.value })}
            placeholder="None for a trial"
            value={price}
          />
        </div>
      )}
    </LabeledField>
  );
}

const ON_THEIR_BILL = "bill";
const IN_THE_PRICE = "price";

/** For a product that sells AI apart: a price for each person, and who pays for the AI they use. */
export function UseFields({ onType, people, typed }: FieldsProps) {
  const { aiInside, aiUpTo, currency, unit } = typed;

  if (aiInside === null) {
    return null;
  }

  return (
    <>
      <PickField
        disabled={isTrial(typed)}
        label="Priced"
        onPick={(picked) => onType({ unit: picked === "everyone" ? "everyone" : "personMonth" })}
        options={[
          { label: `For each ${people.one}, a month`, value: "personMonth" },
          { label: "One amount for everybody", value: "everyone" },
        ]}
        value={unit}
      />

      <PickField
        label="The AI they use"
        onPick={(picked) => onType({ aiInside: picked === IN_THE_PRICE })}
        options={[
          { label: "On their bill", value: ON_THEIR_BILL },
          { label: "In the price", value: IN_THE_PRICE },
        ]}
        value={aiInside ? IN_THE_PRICE : ON_THEIR_BILL}
      />

      {aiInside && (
        <LabeledField label={`Up to, a month (${currency})`}>
          {(id) => (
            <Input
              autoComplete="off"
              id={id}
              inputMode="decimal"
              onChange={(event) => onType({ aiUpTo: event.target.value })}
              required
              value={aiUpTo}
            />
          )}
        </LabeledField>
      )}
    </>
  );
}

/** Any price and way to pay. With no price it's a trial, and there's nothing to say about paying. */
export function PriceFields({ onType, people, typed }: FieldsProps) {
  return (
    <>
      <PriceField onType={onType} people={people} typed={typed} />

      <PickField
        disabled={isTrial(typed)}
        label="Pays by"
        onPick={(payHow) => onType({ payHow })}
        options={PAY_WAYS.map((way) => ({ label: PAY_WAY_LABELS[way], value: way }))}
        value={typed.payHow}
      />

      <PickField
        disabled={isTrial(typed)}
        label="Payments"
        onPick={(payEvery) => onType({ payEvery })}
        options={[...PAY_EVERY_MONTHS, null].map((months) => ({
          label: payEveryLabel(months),
          value: toPayEvery(months),
        }))}
        value={typed.payEvery}
      />

      <LabeledField label="Order number">
        {(id) => (
          <Input
            autoComplete="off"
            id={id}
            onChange={(event) => onType({ orderNumber: event.target.value })}
            placeholder="If they gave you one"
            value={typed.orderNumber}
          />
        )}
      </LabeledField>
    </>
  );
}
