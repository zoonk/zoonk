import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { cn } from "@zoonk/ui/lib/utils";

/** Rows with a hairline between them, as in the app. */
export function PersonRows({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul className={cn("divided-rows flex w-full flex-col", className)} {...props} />;
}

export const PERSON_ROW_CLASS = "flex items-center gap-3";

export function PersonRowWords({
  facts,
  isMuted = false,
  title,
}: {
  facts?: readonly string[];
  /** One that others don't see, on one's own page. */
  isMuted?: boolean;
  title: string;
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-px py-3">
      <span
        className={cn("text-sm font-medium wrap-break-word", isMuted && "text-muted-foreground")}
      >
        {title}
      </span>
      {facts && facts.length > 0 && (
        <span className="text-muted-foreground text-xs">
          <FactSegments facts={facts} />
        </span>
      )}
    </span>
  );
}
