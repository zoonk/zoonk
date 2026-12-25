import { cn } from "@zoonk/ui/lib/utils";

function Marker({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "text-muted-foreground relative flex min-h-4 w-full items-center gap-2 text-left text-sm [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      data-slot="marker"
      {...props}
    />
  );
}

function MarkerContent({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="marker-content"
      className={cn(
        "*:[a]:hover:text-foreground *:[a]:soft-link min-w-0 wrap-break-word",
        className,
      )}
      {...props}
    />
  );
}

export { Marker, MarkerContent };
