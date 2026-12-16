import { cn } from "@zoonk/ui/lib/utils";

/** Why a call can't go on, under its screen's or its sheet's own title. */
export function CallReason({
  children,
  className,
  role,
  title,
}: {
  children: React.ReactNode;
  className?: string;
  role?: "alert";
  title?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1", className)} role={role}>
      {title && <p className="font-medium">{title}</p>}
      {children}
    </div>
  );
}
