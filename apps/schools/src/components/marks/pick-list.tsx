"use client";

import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";

/** A class beside one of its students, on a computer. On a phone the page goes from one to the next. */
export function PickList({
  children,
  current,
  label,
  onPick,
  people,
}: {
  children: React.ReactNode;
  current: string | undefined;
  label: string;
  onPick: (id: string) => void;
  people: readonly { id: string; isDone: boolean; name: string }[];
}) {
  return (
    <div className="grid gap-x-12 lg:grid-cols-[13rem_minmax(0,38rem)]">
      <nav aria-label={label} className="hidden lg:block">
        <ol className="-mx-2.5 flex flex-col gap-0.5">
          {people.map(({ id, isDone, name }) => (
            <li key={id}>
              <button
                aria-current={id === current || undefined}
                className={cn(
                  "text-compact hover:bg-muted focus-visible:ring-ring/50 min-h-control flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-1 text-start font-medium outline-none focus-visible:ring-[3px]",
                  id === current ? "bg-muted" : "text-muted-foreground",
                )}
                onClick={() => onPick(id)}
                type="button"
              >
                <span className="truncate">{name}</span>
                {isDone && <DoneMark />}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex min-w-0 flex-col gap-7">{children}</div>
    </div>
  );
}
