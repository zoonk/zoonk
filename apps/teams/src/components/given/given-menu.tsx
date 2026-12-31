import { buttonVariants } from "@zoonk/ui/components/button";
import { EllipsisIcon } from "lucide-react";

/** The menu's room in a row that has none, so what's before it lines up with the rows that do. */
export function GivenMenuSpace() {
  return (
    <span
      aria-hidden="true"
      className={buttonVariants({
        className: "invisible self-center",
        edge: "end",
        size: "icon-sm",
        variant: "ghost",
      })}
    >
      <EllipsisIcon />
    </span>
  );
}
