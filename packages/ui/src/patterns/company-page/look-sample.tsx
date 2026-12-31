import { type DrawnLook, getLookSheet } from "@zoonk/ui/lib/company-look";
import { useId } from "react";

/** A piece of a company's page in its own look, on a screen that keeps ours. */
export function LookSample({
  children,
  look,
  ...props
}: React.ComponentProps<"div"> & { look: DrawnLook | null }) {
  const id = useId();

  return (
    <div data-look-sample={id} {...props}>
      {look && <style>{getLookSheet(look, `[data-look-sample="${id}"]`)}</style>}
      {children}
    </div>
  );
}
