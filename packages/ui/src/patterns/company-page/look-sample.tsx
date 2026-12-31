import { type DrawnLook, getLookSheet } from "@zoonk/ui/lib/company-look";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps, useId } from "react";

/** A piece of a company's page in its own look, on a screen that keeps ours. */
export function LookSample({
  children,
  className,
  look,
  ...props
}: ComponentProps<"div"> & { look: DrawnLook | null }) {
  const id = useId();

  return (
    <div className={cn("text-foreground font-sans", className)} data-look-sample={id} {...props}>
      {look && <style>{getLookSheet(look, `[data-look-sample="${id}"]`)}</style>}
      {children}
    </div>
  );
}
