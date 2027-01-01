import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";

/** What a press does. Left out, the piece can't be pressed. */
export type Opens = { href: string } | { isExpanded?: boolean; onClick: () => void };

const FOCUS_CLASS = "focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]";

/** A piece as a link, a button or neither, in one box that looks the same. */
export function OpensBox({
  children,
  className,
  open,
}: Pick<React.ComponentProps<"span">, "children" | "className"> & { open?: Opens }) {
  if (!open) {
    return <span className={className}>{children}</span>;
  }

  return "href" in open ? (
    <LearnLink className={cn(FOCUS_CLASS, className)} href={open.href}>
      {children}
    </LearnLink>
  ) : (
    <button
      aria-expanded={open.isExpanded}
      className={cn(FOCUS_CLASS, className)}
      onClick={open.onClick}
      type="button"
    >
      {children}
    </button>
  );
}
