/**
 * A bottom bar's button that spends, with about how much: beside it where there's room, and under it on a phone, where
 * it has a line of its own, so the price is never the next button's.
 */
export function PricedAction({
  children,
  price,
}: {
  children: React.ReactNode;
  /** Said again while it works. */
  price: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 *:data-[slot=button]:w-full max-lg:w-full max-lg:flex-col lg:ms-6 lg:flex-row-reverse lg:*:data-[slot=button]:w-auto">
      {children}
      <span
        className="text-muted-foreground min-w-0 text-sm max-lg:text-center max-lg:text-xs"
        role="status"
      >
        {price}
      </span>
    </div>
  );
}
