import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";

export function TickCircle({ isDone = false }: { isDone?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-5 -translate-x-0.5 place-items-center rounded-full forced-color-adjust-none",
        isDone ? "bg-success text-background" : "ring-input ring-[1.5px] ring-inset",
      )}
    >
      {isDone && <CheckIcon className="size-3" strokeWidth={3} />}
    </span>
  );
}
