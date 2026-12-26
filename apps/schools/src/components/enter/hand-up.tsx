import { cn } from "@zoonk/ui/lib/utils";
import { HandIcon } from "lucide-react";

/** What a child does when only a grown-up can help: a hand, and one line. */
export function HandUp({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-6 text-center",
        className,
      )}
    >
      <span className="flex size-32 items-center justify-center rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
        <HandIcon aria-hidden="true" className="size-16" strokeWidth={1.5} />
      </span>
      <div role="status">
        <h1 className="max-w-sm text-3xl font-semibold tracking-tight text-balance">{children}</h1>
      </div>
    </div>
  );
}
