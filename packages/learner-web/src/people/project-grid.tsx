import { cn } from "@zoonk/ui/lib/utils";

/** As wide as each picture is drawn in it. */
export const PROJECT_GRID_SIZES = "(width >= 80rem) 24rem, (width >= 40rem) 45vw, 100vw";

export function ProjectGrid({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      className={cn("grid gap-x-6 gap-y-9 sm:grid-cols-2 xl:grid-cols-3", className)}
      {...props}
    />
  );
}
