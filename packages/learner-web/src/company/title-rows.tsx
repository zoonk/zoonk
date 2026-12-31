/** What a company's page teaches, two in a line where the page has room for whole titles. */
export function TitleRows<Item extends { id: string }>({
  children,
  items,
}: {
  children: (item: Item) => React.ReactNode;
  items: readonly Item[];
}) {
  return (
    <div className="@container">
      <ul className="grid gap-x-12 gap-y-6 @3xl:grid-cols-2 @3xl:gap-y-7">
        {items.map((item) => (
          <li key={item.id}>{children(item)}</li>
        ))}
      </ul>
    </div>
  );
}
