import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";

const LINE_CLASS =
  "hover:text-foreground focus-visible:ring-ring/50 hit-area relative rounded-md text-start outline-none focus-visible:ring-[3px]";

function LineChevron() {
  return (
    <ChevronRightIcon
      aria-hidden="true"
      className="ms-0.5 inline-block size-4 align-[-0.1875em] rtl:rotate-180"
    />
  );
}

/** A cover's own line that opens what it says, such as "3 questions ›". */
export function OpenLineButton({ children, className, ...button }: React.ComponentProps<"button">) {
  return (
    <button className={cn(LINE_CLASS, className)} type="button" {...button}>
      {children}
      <LineChevron />
    </button>
  );
}

/** The same, for what has a page. */
export function OpenLineLink({
  children,
  className,
  ...link
}: React.ComponentProps<typeof LearnLink>) {
  return (
    <LearnLink className={cn(LINE_CLASS, className)} {...link}>
      {children}
      <LineChevron />
    </LearnLink>
  );
}
