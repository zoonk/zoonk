import {
  type DrawnLook,
  OUR_COLORS,
  getColorSheet,
  getLookSheet,
} from "@zoonk/ui/lib/company-look";
import { cn } from "@zoonk/ui/lib/utils";
import { useId } from "react";

type Scheme = keyof typeof OUR_COLORS;

type Shown = {
  /** Null for a page in our own design. */
  look: DrawnLook | null;
  /** Shows one side of it on any device. Left out, the device picks. */
  scheme?: Scheme;
};

function getSheet({ look, scheme, selector }: Shown & { selector: string }): string {
  if (!look) {
    return scheme ? getColorSheet(OUR_COLORS[scheme], selector) : "";
  }

  const colors = scheme === "dark" && look.dark ? look.dark : look.colors;
  return getLookSheet(scheme ? { ...look, colors, dark: null } : look, selector);
}

/** Part of a screen of ours that wears a company's look, so its page can be seen before it's live. */
export function LookScope({
  children,
  className,
  look,
  scheme,
  ...props
}: React.ComponentProps<"div"> & Shown) {
  const id = useId();
  const sheet = getSheet({ look, scheme, selector: `[data-look-scope="${id}"]` });

  return (
    <div
      className={cn("bg-background text-foreground font-sans", className)}
      data-look-scope={id}
      {...props}
    >
      {sheet && <style>{sheet}</style>}
      {children}
    </div>
  );
}
