import { cn } from "@zoonk/ui/lib/utils";

const COLUMNS_CLASS = "grid gap-x-12 @3xl:grid-cols-2 @7xl:grid-cols-3";

/** As wide as one of the list's columns, so its edges are the titles'. */
export function TitleColumn({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container">
      <div className={COLUMNS_CLASS}>{children}</div>
    </div>
  );
}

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
        className={cn(COLUMNS_CLASS, hasPhotos ? "gap-y-5 @3xl:gap-y-6" : "gap-y-5.5 @3xl:gap-y-6")}
      >
        {items.map((item) => (
          <li key={item.id}>{children(item)}</li>
        ))}
      </ul>
    </div>
  );
}

/** Courses stand further apart than lessons, since each says more. */
export function CourseRows<Item extends { id: string }>({
  children,
  items,
}: {
  children: (item: Item) => React.ReactNode;
  items: readonly Item[];
}) {
  return (
    <div className="@container">
      <ul className={cn(COLUMNS_CLASS, "gap-y-8 @3xl:gap-y-10")}>
        {items.map((item) => (
          <li key={item.id}>{children(item)}</li>
        ))}
      </ul>
    </div>
  );
}
