import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { CheckIcon } from "lucide-react";
import { type ReactNode } from "react";

/** The prices on a site's home page. `first` is the prices page's own first screen. */
export function SitePrices({
  children,
  first,
  title,
}: {
  children: ReactNode;
  first: boolean;
  title: ReactNode;
}) {
  return (
    <Field first={first} tone="peach">
      <div className="st-wrap st-room">
        <Headline
          as={first ? "h1" : "h2"}
          className="text-center"
          size={first ? "wide" : "section"}
        >
          {title}
        </Headline>
        {children}
      </div>
    </Field>
  );
}

/** “$49” or “49 $”: a longer one, such as “US$ 49”, leaves no room for the words beside it. */
const SHORT_PRICE = 4;

export function PlanPrice({ amount, per }: { amount: string; per?: string }) {
  return (
    <p className="st-price" data-long={amount.length > SHORT_PRICE || undefined}>
      <span className="st-price-amount">
        <b>{amount}</b>
      </span>
      {per && <span className="st-price-per">{per}</span>}
    </p>
  );
}

/** What a plan's card says it has. */
export function PlanLines({ lines }: { lines: readonly string[] }) {
  return (
    <ul className="st-plan-inc">
      {lines.map((line) => (
        <li className="flex gap-3" key={line}>
          <CheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          {line}
        </li>
      ))}
    </ul>
  );
}
