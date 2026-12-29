import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";

export function OTP({ children, className }: React.ComponentProps<"div">) {
  return (
    <div className={cn("flex w-full flex-col items-center gap-6 text-center", className)}>
      {children}
    </div>
  );
}

export function OTPDescriptionSkeleton() {
  return <Skeleton as="span" className="h-5 w-60 max-w-full rounded-md" />;
}

export function OTPActions({ children, className }: React.ComponentProps<"div">) {
  return (
    <div className={cn("flex w-full flex-col items-stretch gap-2", className)}>{children}</div>
  );
}

export function OTPLinks({ children, className }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn("-mt-4 flex flex-wrap items-center justify-center gap-x-4 text-sm", className)}
    >
      {children}
    </p>
  );
}

export const OTP_LINK_CLASS =
  "group/busy text-foreground focus-visible:ring-ring/50 relative inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-md px-1 font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] aria-busy:cursor-progress aria-disabled:pointer-events-none aria-disabled:not-aria-busy:opacity-50 [&_svg:not([class*='size-'])]:size-4";

function OTPGroupSkeleton() {
  return (
    <div className="flex flex-1 gap-2">
      <Skeleton className="h-14 flex-1 rounded-lg" />
      <Skeleton className="h-14 flex-1 rounded-lg" />
      <Skeleton className="h-14 flex-1 rounded-lg" />
    </div>
  );
}

export function OTPCodeSkeleton() {
  return (
    <div aria-hidden="true" className="flex w-full gap-3">
      <OTPGroupSkeleton />
      <OTPGroupSkeleton />
    </div>
  );
}

export function OTPFormSkeleton() {
  return (
    <div aria-hidden="true" className="flex w-full flex-col items-center gap-2">
      <OTPCodeSkeleton />

      <Skeleton className="mt-2 h-11 w-full rounded-lg" />
      <div className="h-5" />
      <Skeleton className="mt-1 mb-3 h-5 w-52 rounded-md" />
    </div>
  );
}
