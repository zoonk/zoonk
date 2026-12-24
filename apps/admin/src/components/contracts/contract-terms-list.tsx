import { DetailField, DetailFields } from "@/components/detail-field";
import { formatDay } from "@/lib/format";
import { type ShownContract } from "@zoonk/core/contracts/shown-contract";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { PaperclipIcon } from "lucide-react";
import {
  type PeopleWords,
  formatMoney,
  payEveryLabel,
  payHowLabel,
  periodWords,
  planLabel,
} from "./contract-words";

function toIsoDay(day: Date): string {
  return day.toISOString().slice(0, "YYYY-MM-DD".length);
}

/** "R$ 270,000 a year, R$ 90 a student". A trial has none. */
function describePrice(contract: ShownContract, { one }: PeopleWords): string | null {
  const { currency, endsOn, people, price, priceUnit, startsOn } = contract;

  if (price === null || !currency || !startsOn || !endsOn) {
    return null;
  }

  if (priceUnit === "personMonth") {
    return `${formatMoney(price, currency)} a ${one}, each month`;
  }

  const each = people ? `, ${formatMoney(Math.round(price / people), currency)} a ${one}` : "";
  const days = { endsOn: toIsoDay(endsOn), startsOn: toIsoDay(startsOn) };
  return `${formatMoney(price, currency)} ${periodWords(days)}${each}`;
}

/** How many there are beside how many were agreed. Over it is a note for us and closes nothing. */
function PeopleMeter({ agreed, now }: { agreed: number; now: number | null }) {
  if (now === null) {
    return <span className="font-sans text-sm">{agreed.toLocaleString("en")} agreed</span>;
  }

  return (
    <span className="flex max-w-xs items-center gap-4 font-sans text-sm">
      <span className="whitespace-nowrap">
        {now.toLocaleString("en")} of {agreed.toLocaleString("en")}
      </span>
      <Meter as="span" className="flex-1">
        <MeterFill
          as="span"
          className={cn(now > agreed ? "bg-warning" : "bg-success")}
          share={now / agreed}
        />
      </Meter>
    </span>
  );
}

/** Which days, and nothing for one that was replaced before it started. */
export function describeDays({ endsOn, startsOn }: Pick<ShownContract, "endsOn" | "startsOn">) {
  return startsOn && endsOn && endsOn >= startsOn
    ? `${formatDay(startsOn)} to ${formatDay(endsOn)}`
    : null;
}

export function ContractTermsList({
  contract,
  covers,
  fileHref,
  people,
  peopleNow,
}: {
  contract: ShownContract;
  /** The places it's for, in words: "all 14 schools". */
  covers: string | null;
  fileHref: string;
  people: PeopleWords;
  peopleNow: number | null;
}) {
  const price = describePrice(contract, people);

  return (
    <DetailFields>
      <DetailField label="Plan">
        {[planLabel(contract.plan), covers && `for ${covers}`].filter(Boolean).join(", ")}
      </DetailField>
      {contract.people !== null && (
        <DetailField label={people.many} mono={false}>
          <PeopleMeter agreed={contract.people} now={peopleNow} />
        </DetailField>
      )}
      <DetailField label="From">{describeDays(contract)}</DetailField>
      <DetailField label="Price">{price ?? "None, it's a trial"}</DetailField>
      {contract.aiInside !== null && contract.currency && (
        <DetailField label="AI">
          {contract.aiInside && contract.aiInsideUpTo !== null
            ? `In the price, up to ${formatMoney(contract.aiInsideUpTo, contract.currency)} a month`
            : "On their bill"}
        </DetailField>
      )}
      {price && (
        <DetailField label="Pays by">
          {payHowLabel(contract.payHow)}, {payEveryLabel(contract.payEveryMonths).toLowerCase()}
        </DetailField>
      )}
      {contract.orderNumber && (
        <DetailField label="Order number" mono>
          {contract.orderNumber}
        </DetailField>
      )}
      {contract.fileUrl && (
        <DetailField label="Signed contract" mono={false}>
          <a className="hover:underline" href={fileHref}>
            <PaperclipIcon
              aria-hidden="true"
              className="text-muted-foreground me-2 inline size-4 align-[-0.2em]"
            />
            {contract.fileName}
          </a>
        </DetailField>
      )}
    </DetailFields>
  );
}
