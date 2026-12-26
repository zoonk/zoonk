import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";

/** Lines of a sheet still being read, under whatever `children` stands for its top. */
export function LinesSkeleton({
  children,
  className,
}: {
  children?: React.ReactNode;
  className: string;
}) {
  return (
    <div aria-hidden="true" className={cn("flex flex-col", className)}>
      {children}
      {["w-3/4", "w-2/3", "w-4/5"].map((width) => (
        <Skeleton className={`h-4 rounded-sm ${width}`} key={width} />
      ))}
    </div>
  );
}
