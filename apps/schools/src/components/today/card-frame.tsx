/** The one thing Today puts first, with its button beside it, or under it on a phone. */
export function CardFrame({
  children,
  slot,
}: {
  children: React.ReactNode;
  /** Names it for what else is on the page. */
  slot?: string;
}) {
  return (
    <section
      data-slot={slot}
      className="ring-border flex flex-col gap-6 rounded-2xl p-5 ring-1 ring-inset sm:flex-row sm:items-end sm:justify-between sm:p-7"
    >
      {children}
    </section>
  );
}
