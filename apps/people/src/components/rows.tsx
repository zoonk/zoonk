import { cn } from "@zoonk/ui/lib/utils";

/** Rows with a hairline between them, as in the app, with nothing to press. */
export function Rows({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul className={cn("divided-rows flex flex-col", className)} {...props} />;
}

export function Row({ className, ...props }: React.ComponentProps<"li">) {
  return <li className={cn("flex items-center gap-3", className)} {...props} />;
}

export function RowWords({ detail, title }: { detail?: string | null; title: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-px py-3">
      <span className="text-sm font-medium wrap-break-word">{title}</span>
      {detail && <span className="text-muted-foreground text-xs">{detail}</span>}
    </span>
  );
}
