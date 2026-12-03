import { cn } from "@zoonk/ui/lib/utils";

function Skeleton({
  as: Element = "div",
  className,
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: "div" | "span" }) {
  return (
    <Element
      className={cn(
        "bg-muted block animate-pulse rounded-xl motion-reduce:animate-none",
        className,
      )}
      data-slot="skeleton"
      {...props}
    />
  );
}

export { Skeleton };
