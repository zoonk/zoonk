import { cn } from "@zoonk/ui/lib/utils";
import { KindPicture } from "../look/picture";

/** What a child does when only a grown-up can help: a hand, and one line. */
export function HandUp({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-6 text-center",
        className,
      )}
    >
      <span className="bg-warning/15 flex size-44 items-center justify-center rounded-full">
        <KindPicture className="size-28" kind="askAdult" size={112} />
      </span>
      <div role="status">
        <h1 className="max-w-sm text-3xl font-semibold tracking-tight text-balance">{children}</h1>
      </div>
    </div>
  );
}
