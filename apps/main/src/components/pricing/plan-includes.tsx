import { CheckItem } from "@/components/public/check-mark";
import { PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";

/** A number never ends a line apart from the word it counts, such as "10 messages". */
export function keepNumbersWithWords(text: string) {
  return text.replaceAll(/(?<=\d) /gu, "\u00A0");
}

const SUMMARY_DOT = /\s*(?<dot>[·・])\s*/u;

/**
 * A plan's summary ("Every goal · every lesson") on one line where it fits. Where it doesn't, it
 * breaks between its parts and the dot goes with the break: each part carries the dot in a slot at
 * its start, and the start of a line clips that slot.
 */
export function PlanSummary({ summary }: { summary: string }) {
  const dot = SUMMARY_DOT.exec(summary)?.groups?.dot ?? "·";

  return (
    <span className="block overflow-hidden">
      <span className="ms-[-0.8em] flex flex-wrap">
        {summary.split(/\s*[·・]\s*/u).map((part) => (
          <span
            className="relative ps-[0.8em] before:absolute before:inset-s-0 before:w-[0.8em] before:text-center before:content-[attr(data-dot)]"
            data-dot={dot}
            key={part}
          >
            {part}
          </span>
        ))}
      </span>
    </span>
  );
}

/** In a plan's card the summary is the card's own line; on a page it is a section's title. */
export function PlanIncludes({
  items,
  summary,
  summaryAs = "card",
}: {
  items: { id: string; text: string }[];
  summary: string;
  summaryAs?: "card" | "section";
}) {
  return (
    <div className={cn("flex flex-col", summaryAs === "card" ? "gap-3.5" : "gap-3")}>
      {summaryAs === "card" ? (
        <p className="text-base leading-snug font-semibold tracking-[-0.015em]">
          <PlanSummary summary={summary} />
        </p>
      ) : (
        <PageSectionHeader>
          <PageSectionTitle>
            <PlanSummary summary={summary} />
          </PageSectionTitle>
        </PageSectionHeader>
      )}

      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <CheckItem className="text-sm leading-5" key={item.id}>
            {keepNumbersWithWords(item.text)}
          </CheckItem>
        ))}
      </ul>
    </div>
  );
}

export function PlanPrice({ amount, per }: { amount: string; per?: string }) {
  return (
    <p className="flex items-baseline gap-2">
      <BigQuantity>{amount}</BigQuantity>
      {per && <span className="text-muted-foreground text-compact">{per}</span>}
    </p>
  );
}

export const PLAN_CARD_CLASS = "flex flex-col p-6 sm:p-7";

/**
 * Side by side, a card's four parts (name, price, next step, what it includes) sit on the rows of
 * the grid around the cards, so each part starts on one line in both.
 */
export const PLAN_CARD_ROWS_CLASS = "@3xl:row-span-4 @3xl:grid @3xl:grid-rows-subgrid @3xl:gap-y-0";

export const PLAN_NAME_ROW_CLASS = "flex flex-wrap items-center justify-between gap-3";

export const PLAN_PRICE_CLASS = "mt-4 flex flex-col gap-2";
