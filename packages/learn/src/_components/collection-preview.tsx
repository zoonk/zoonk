import { cn } from "@zoonk/ui/lib/utils";
import { BookOpenIcon, NotebookIcon, XIcon } from "lucide-react";
import { useFormatter } from "next-intl";
import { DoneMark } from "./status-mark";

export function CollectionPreview({ kind }: { kind: "fixed" | "lessons" | "open" }) {
  const format = useFormatter();
  const Icon = kind === "lessons" ? BookOpenIcon : NotebookIcon;
  const open = kind === "open";

  return (
    <div className="flex items-center gap-4" data-slot="collection-preview">
      <div
        aria-hidden="true"
        className={cn(
          "relative flex size-16 shrink-0 items-center justify-center rounded-full",
          open ? "bg-muted text-muted-foreground" : "bg-success/10 text-success",
        )}
      >
        <Icon className="size-8" />
        <span className="bg-background absolute inset-e-0 bottom-0 flex size-6 items-center justify-center rounded-full">
          {open ? <XIcon className="text-destructive size-5" /> : <DoneMark className="size-5" />}
        </span>
      </div>
      <span className="text-4xl font-semibold tabular-nums">{format.number(0)}</span>
    </div>
  );
}
