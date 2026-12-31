import { cn } from "@zoonk/ui/lib/utils";

/** What a company's page teaches, as many in a line as whole titles fit. */
export function TitleRows<Item extends { id: string }>({
  children,
  hasPhotos,
  items,
}: {
  children: (item: Item) => React.ReactNode;
  hasPhotos: boolean;
  items: readonly Item[];
}) {
  return (
    <div className="@container">
      <ul
        className={cn(
          "grid gap-x-12 @3xl:grid-cols-2 @7xl:grid-cols-3",
          hasPhotos ? "gap-y-5 @3xl:gap-y-6" : "gap-y-5.5 @3xl:gap-y-5",
        )}
      >
        {items.map((item) => (
          <li key={item.id}>{children(item)}</li>
        ))}
      </ul>
    </div>
  );
}
