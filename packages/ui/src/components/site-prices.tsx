import { type ReactNode } from "react";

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
