import { cn } from "@zoonk/ui/lib/utils";

/** The room under a company's header. It holds the gutter its bottom bar reaches back over. */
export function CompanyMain({
  bar,
  children,
  className,
}: {
  bar?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <main className="flex w-full flex-1 flex-col px-(--page-gutter) lg:[--page-gutter:--spacing(8)]">
      <div className={cn("mx-auto w-full flex-1 pb-10", className)}>{children}</div>
      {bar}
    </main>
  );
}
