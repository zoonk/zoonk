/** What a company's page teaches, as many in a line as whole titles fit. */
export function TitleRows<Item extends { id: string }>({
  children,
  items,
}: {
  children: (item: Item) => React.ReactNode;
  items: readonly Item[];
}) {
  return (
    <div className="@container">
      <ul className="grid gap-x-12 gap-y-6 @3xl:grid-cols-2 @3xl:gap-y-7 @7xl:grid-cols-3">
        {items.map((item) => (
          <li key={item.id}>{children(item)}</li>
        ))}
      </ul>
    </div>
  );
}
