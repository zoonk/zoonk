import { type ReactNode } from "react";
import { Field, Headline } from "./poster-field";

/** `isLong` for an amount that leaves no room beside it: it's set smaller, and `per` goes under it. */
export function SitePrice({
  children,
  isLong,
  per,
}: {
  children: ReactNode;
  isLong: boolean;
  per?: ReactNode;
}) {
  return (
    <p className="st-price" data-long={isLong || undefined}>
      <span className="st-price-amount">{children}</span>
      {per && <span className="st-price-per">{per}</span>}
    </p>
  );
}

/** `first` is the prices page's own first screen. */
export function SitePricesField({
  children,
  first,
  headline,
}: {
  children: ReactNode;
  first: boolean;
  headline: ReactNode;
}) {
  return (
    <Field first={first} tone="peach">
      <div className="st-wrap st-room">
        <Headline
          as={first ? "h1" : "h2"}
          className="text-center"
          size={first ? "wide" : "section"}
        >
          {headline}
        </Headline>
        {children}
      </div>
    </Field>
  );
}

type PriceLine = { name: string; note?: string; price: string };

export function SitePriceLines({ lines }: { lines: readonly PriceLine[] }) {
  return (
    <dl className="st-plan-lines">
      {lines.map(({ name, note, price }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{price}</dd>
          {note && <dd className="st-plan-note">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}
