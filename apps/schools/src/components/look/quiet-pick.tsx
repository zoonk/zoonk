import { Button } from "@zoonk/ui/components/button";
import { ChevronsUpDownIcon } from "lucide-react";

/** What a page's own line says, as the press that changes it: a plan's time, or a class's minutes a week. */
export function QuietPick({
  children,
  label,
  onPick,
}: {
  children: React.ReactNode;
  /** Says what a press does, where the words alone don't. */
  label?: string;
  onPick: () => void;
}) {
  return (
    <Button
      aria-label={label}
      className="text-muted-foreground -ms-2 h-auto min-h-9 max-w-[calc(100%+0.5rem)] shrink-0 gap-1 px-2 text-start text-base font-normal"
      onClick={onPick}
      variant="ghost"
    >
      {children}
      <ChevronsUpDownIcon aria-hidden="true" className="size-4" />
    </Button>
  );
}
